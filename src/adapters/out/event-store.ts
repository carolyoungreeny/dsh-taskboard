import { join } from 'node:path'
import { DomainError } from '../../domain/errors.js'
import { isCardEventType } from '../../domain/events.js'
import type { CardEvent } from '../../domain/events.js'
import type { EventStore } from '../../domain/ports.js'
import type { TaskboardConfig } from './config.js'
import { splitFrontmatter } from './frontmatter.js'
import type { Fs } from '../host-types.js'

const CREATE_ONLY: FsWriteIntent = Object.freeze({ kind: 'createIfAbsent' })

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** `HHmmss` from an ISO timestamp; falls back to zeros for hand-made events. */
function stampOf(at: string): string {
  const time = at.slice(11, 19).replace(/:/g, '')
  return /^\d{6}$/.test(time) ? time : '000000'
}

function dayOf(at: string): string {
  const day = at.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '1970-01-01'
}

function serializeEvent(event: CardEvent): string {
  return [
    '---',
    `cardId: ${JSON.stringify(event.cardId)}`,
    `projectId: ${JSON.stringify(event.projectId)}`,
    `title: ${JSON.stringify(event.title)}`,
    `type: ${JSON.stringify(event.type)}`,
    `at: ${JSON.stringify(event.at)}`,
    `from: ${event.from === null ? 'null' : JSON.stringify(event.from)}`,
    `to: ${event.to === null ? 'null' : JSON.stringify(event.to)}`,
    '---',
    '',
  ].join('\n')
}

function parseEvent(text: string): CardEvent | null {
  const parsed = splitFrontmatter(text)
  if (parsed === null) return null
  const read = (key: string): string | null => {
    const raw = parsed.fields.get(key)
    if (raw === undefined || raw === 'null') return null
    try {
      const value: unknown = JSON.parse(raw)
      return typeof value === 'string' ? value : null
    } catch {
      return null
    }
  }
  const cardId = read('cardId')
  const projectId = read('projectId')
  const title = read('title')
  const type = read('type')
  const at = read('at')
  if (cardId === null || projectId === null || title === null || at === null) return null
  if (!isCardEventType(type)) return null
  return Object.freeze({ cardId, projectId, title, type, at, from: read('from'), to: read('to') })
}

/**
 * Append-only history under `events/<day>/<HHmmss>-<cardId>-<type>.md`.
 * `createIfAbsent` means an existing event file is never rewritten; a
 * same-second collision gets a numeric suffix instead (R-09).
 */
export function createEventStore(fs: Fs, config: TaskboardConfig): EventStore {
  async function listForCard(cardId: string): Promise<readonly CardEvent[]> {
    const rows: { event: CardEvent; name: string }[] = []
    let days: readonly { name: string; type: string; target: FsTargetLike }[] = []
    try {
      days = await fs.listDir(await fs.resolve(config.eventsDir))
    } catch {
      return Object.freeze([])
    }
    for (const day of days) {
      if (day.type !== 'directory') continue
      let files: readonly { name: string; type: string; target: FsTargetLike }[] = []
      try {
        files = await fs.listDir(day.target)
      } catch {
        continue
      }
      for (const file of files) {
        if (file.type !== 'file' || !file.name.endsWith('.md')) continue
        try {
          const event = parseEvent(await fs.readText(file.target))
          if (event !== null && event.cardId === cardId) rows.push({ event, name: file.name })
        } catch {
          // A broken history file must never hide the card.
        }
      }
    }
    rows.sort((left, right) => {
      if (left.event.at !== right.event.at) return left.event.at < right.event.at ? -1 : 1
      return left.name < right.name ? -1 : left.name > right.name ? 1 : 0
    })
    return Object.freeze(rows.map((row) => row.event))
  }

  return Object.freeze({
    listForCard,
    async append(event: CardEvent): Promise<void> {
      const folder = join(config.eventsDir, dayOf(event.at))
      const base = `${stampOf(event.at)}-${event.cardId}-${event.type}`
      const content = serializeEvent(event)
      let lastError: unknown = null
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const name = attempt === 0 ? `${base}.md` : `${base}-${pad(attempt)}.md`
        try {
          const target = await fs.resolve(join(folder, name))
          await fs.writeText(target, content, CREATE_ONLY, undefined, config.sandboxPolicy)
          return
        } catch (error) {
          lastError = error
        }
      }
      throw new DomainError(
        'conflict',
        `事件写入失败：${lastError instanceof Error ? lastError.message : String(lastError)}`,
      )
    },
  })
}

/** Local structural alias so this module does not need the ambient type name. */
interface FsTargetLike {
  readonly targetKey: string
  readonly displayPath: string
}
