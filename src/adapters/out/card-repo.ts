import { join } from 'node:path'
import type { CardRepository } from '../../domain/ports.js'
import type { Card } from '../../domain/types.js'
import type { TaskboardConfig } from './config.js'
import { parseCard, serializeCard } from './frontmatter.js'
import type { Fs, FsDirEntry } from '../host-types.js'

export interface CardRepositoryOptions {
  /** Called after a successful write so the derived index can be refreshed. */
  readonly onChanged?: () => void
  /** Non-fatal read diagnostics (a malformed file is skipped, never deleted). */
  readonly onSkip?: (message: string) => void
}

async function entriesOf(fs: Fs, dir: string): Promise<readonly FsDirEntry[]> {
  try {
    return await fs.listDir(await fs.resolve(dir))
  } catch {
    // A missing directory is the empty board, not an error.
    return []
  }
}

export function createCardRepository(
  fs: Fs,
  config: TaskboardConfig,
  options: CardRepositoryOptions = {},
): CardRepository {
  async function readFolder(projectId: string): Promise<readonly Card[]> {
    const folder = join(config.cardsDir, projectId)
    const cards: Card[] = []
    for (const entry of await entriesOf(fs, folder)) {
      if (entry.type !== 'file' || !entry.name.endsWith('.md')) continue
      try {
        const text = await fs.readText(entry.target)
        const card = parseCard(text)
        if (card === null) {
          options.onSkip?.(`taskboard: skipped malformed card ${folder}/${entry.name}`)
          continue
        }
        cards.push(card)
      } catch {
        options.onSkip?.(`taskboard: unreadable card ${folder}/${entry.name}`)
      }
    }
    return cards
  }

  async function listAll(): Promise<readonly Card[]> {
    const folders = await entriesOf(fs, config.cardsDir)
    const cards: Card[] = []
    for (const folder of folders) {
      if (folder.type !== 'directory') continue
      cards.push(...(await readFolder(folder.name)))
    }
    return cards
  }

  return Object.freeze({
    listAll,
    listByProject: readFolder,
    async get(id: string): Promise<Card | null> {
      const cards = await listAll()
      return cards.find((card) => card.id === id) ?? null
    },
    async save(card: Card): Promise<void> {
      const path = join(config.cardsDir, card.projectId, `${card.id}.md`)
      const target = await fs.resolve(path)
      await fs.writeText(target, serializeCard(card), undefined, undefined, config.sandboxPolicy)
      options.onChanged?.()
    },
  })
}
