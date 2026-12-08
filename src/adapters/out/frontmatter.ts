import { DEFAULT_CARD_TYPE } from '../../domain/card.js'
import { normalizeStages } from '../../domain/stage.js'
import { PRIORITIES } from '../../domain/types.js'
import type {
  Badge,
  Card,
  Comment,
  Priority,
  Project,
  Stage,
  Subtask,
} from '../../domain/types.js'

/**
 * Card and project files are Markdown with a small, fixed frontmatter dialect:
 * one `key: value` pair per line, strings quoted with JSON rules, arrays inline
 * as JSON, and map lists written by hand (stages, subtasks, comments). It is a
 * deliberate subset — enough for round-tripping every field, readable by a
 * person, and never a generic YAML dependency. `docs/DETAIL.md` documents the
 * exact shape.
 */

function quote(value: string): string {
  return JSON.stringify(value)
}

function unquote(raw: string): string {
  const value = raw.trim()
  if (!value.startsWith('"')) return value
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed === 'string') return parsed
  } catch {
    // Fall through: strip surrounding quotes for hand-edited files.
  }
  return value.slice(1, value.endsWith('"') ? -1 : undefined)
}

function scalar(raw: string): string | null {
  const value = raw.trim()
  if (value === 'null' || value === '~' || value === '') return null
  return unquote(value)
}

function boolOf(raw: string | undefined): boolean {
  return raw?.trim() === 'true'
}

function numberOr(raw: string, fallback: number): number {
  const value = Number(raw.trim())
  return Number.isFinite(value) ? value : fallback
}

function stringArray(raw: string): readonly string[] {
  const value = raw.trim()
  if (value === '' || value === '[]') return []
  if (value.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value)
      if (Array.isArray(parsed)) {
        return Object.freeze(parsed.filter((item): item is string => typeof item === 'string'))
      }
    } catch {
      // Fall through to a comma split for hand-edited files.
    }
    return Object.freeze(
      value
        .slice(1, value.endsWith(']') ? -1 : undefined)
        .split(',')
        .map((item) => unquote(item))
        .filter((item) => item.length > 0),
    )
  }
  return Object.freeze([unquote(value)])
}

function badgeOf(raw: string | undefined, fallback: Badge | null): Badge | null {
  if (raw === undefined) return fallback
  const value = raw.trim()
  if (value === '' || value === 'null') return null
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const row = parsed as Record<string, unknown>
    if (typeof row['name'] !== 'string' || typeof row['icon'] !== 'string') return null
    return Object.freeze({ name: row['name'], icon: row['icon'] })
  } catch {
    return null
  }
}

function estimateOf(raw: string | undefined): number | null {
  if (raw === undefined) return null
  const value = Number(unquote(raw.trim()))
  if (!Number.isInteger(value) || value < 1 || value > 1_440) return null
  return value
}

function priorityOf(raw: string | undefined): Priority | null {
  if (raw === undefined) return null
  const value = unquote(raw.trim())
  return (PRIORITIES as readonly string[]).includes(value) ? (value as Priority) : null
}

export interface ParsedFile {
  readonly fields: ReadonlyMap<string, string>
  readonly header: string
  readonly body: string
}

/** Splits a frontmatter document; returns null when the header is malformed. */
export function splitFrontmatter(text: string): ParsedFile | null {
  const normalized = text.replace(/^\uFEFF/, '')
  if (!normalized.startsWith('---\n')) return null
  const headerEnd = normalized.indexOf('\n---', 4)
  if (headerEnd < 0) return null
  const header = normalized.slice(4, headerEnd)
  const afterMarker = normalized.indexOf('\n', headerEnd + 4)
  const rest = afterMarker < 0 ? '' : normalized.slice(afterMarker + 1)
  // `serializeCard` writes `---\n\n<body>`; the blank separator is not content.
  const body = rest.startsWith('\n') ? rest.slice(1) : rest
  const fields = new Map<string, string>()
  for (const line of header.split('\n')) {
    if (line.trim() === '' || line.startsWith('#') || line.startsWith(' ')) continue
    const colon = line.indexOf(':')
    if (colon <= 0) return null
    fields.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim())
  }
  return { fields, header, body: body.replace(/\n$/, '') }
}

function documentOf(lines: readonly string[], body: string): string {
  const head = ['---', ...lines, '---'].join('\n')
  return body.length === 0 ? `${head}\n` : `${head}\n\n${body}\n`
}

/**
 * Reads `key:` followed by `  - a: 1` map items. Returns null when the shape
 * is not understood, so a malformed file is skipped rather than misread.
 */
function parseMapList(header: string, key: string): readonly Record<string, string>[] | null {
  const lines = header.split('\n')
  const start = lines.findIndex((line) => line.startsWith(`${key}:`))
  if (start < 0) return []
  const inline = (lines[start] ?? '').slice(key.length + 1).trim()
  if (inline === '[]') return []
  if (inline !== '') return null
  const items: Record<string, string>[] = []
  let current: Record<string, string> | null = null
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    if (!line.startsWith(' ')) break
    const stripped = line.trim()
    if (stripped.startsWith('- ')) {
      current = {}
      items.push(current)
      assign(current, stripped.slice(2))
      continue
    }
    if (current === null) return null
    assign(current, stripped)
  }
  return items
}

function assign(target: Record<string, string>, line: string): void {
  const colon = line.indexOf(':')
  if (colon <= 0) return
  target[line.slice(0, colon).trim()] = line.slice(colon + 1).trim()
}

function parseStages(header: string): readonly Stage[] | null {
  const items = parseMapList(header, 'stages')
  if (items === null) return null
  if (items.length === 0) return Object.freeze([]) as readonly Stage[]
  const rows = items.map((item) => ({
    key: unquote(item['key'] ?? ''),
    name: unquote(item['name'] ?? ''),
  }))
  try {
    return normalizeStages(rows)
  } catch {
    return null
  }
}

function parseSubtasks(header: string): readonly Subtask[] | null {
  const items = parseMapList(header, 'subtasks')
  if (items === null) return null
  const subtasks = items.map((item) =>
    Object.freeze({
      id: unquote(item['id'] ?? ''),
      title: unquote(item['title'] ?? ''),
      done: boolOf(item['done']),
    }),
  )
  return subtasks.every((subtask) => subtask.id !== '' && subtask.title !== '')
    ? Object.freeze(subtasks)
    : null
}

function parseComments(header: string): readonly Comment[] | null {
  const items = parseMapList(header, 'comments')
  if (items === null) return null
  const comments = items.map((item) =>
    Object.freeze({
      id: unquote(item['id'] ?? ''),
      author: unquote(item['author'] ?? ''),
      at: unquote(item['at'] ?? ''),
      text: unquote(item['text'] ?? ''),
    }),
  )
  return comments.every((comment) => comment.id !== '' && comment.at !== '')
    ? Object.freeze(comments)
    : null
}

export function serializeCard(card: Card): string {
  const lines = [
    `id: ${quote(card.id)}`,
    `projectId: ${quote(card.projectId)}`,
    `column: ${quote(card.column)}`,
    `rank: ${quote(card.rank)}`,
    `title: ${quote(card.title)}`,
    `start: ${card.start === null ? 'null' : quote(card.start)}`,
    `due: ${card.due === null ? 'null' : quote(card.due)}`,
    `estimateMinutes: ${card.estimateMinutes === null ? 'null' : String(card.estimateMinutes)}`,
    `labels: [${card.labels.map((label) => quote(label)).join(', ')}]`,
    `done: ${card.done ? 'true' : 'false'}`,
    `completedAt: ${card.completedAt === null ? 'null' : quote(card.completedAt)}`,
    `priority: ${card.priority === null ? 'null' : quote(card.priority)}`,
    `assignee: ${card.assignee === null ? 'null' : quote(card.assignee)}`,
    `type: ${card.type === null ? 'null' : JSON.stringify(card.type)}`,
    `source: ${card.source === null ? 'null' : JSON.stringify(card.source)}`,
    `createdAt: ${quote(card.createdAt)}`,
    `updatedAt: ${quote(card.updatedAt)}`,
  ]
  if (card.subtasks.length === 0) {
    lines.push('subtasks: []')
  } else {
    lines.push('subtasks:')
    for (const subtask of card.subtasks) {
      lines.push(`  - id: ${quote(subtask.id)}`)
      lines.push(`    title: ${quote(subtask.title)}`)
      lines.push(`    done: ${subtask.done ? 'true' : 'false'}`)
    }
  }
  if (card.comments.length === 0) {
    lines.push('comments: []')
  } else {
    lines.push('comments:')
    for (const comment of card.comments) {
      lines.push(`  - id: ${quote(comment.id)}`)
      lines.push(`    author: ${quote(comment.author)}`)
      lines.push(`    at: ${quote(comment.at)}`)
      lines.push(`    text: ${quote(comment.text)}`)
    }
  }
  return documentOf(lines, card.description)
}

export function parseCard(text: string): Card | null {
  const parsed = splitFrontmatter(text)
  if (parsed === null) return null
  const field = (key: string): string => parsed.fields.get(key) ?? ''
  const id = scalar(field('id'))
  const projectId = scalar(field('projectId'))
  const column = scalar(field('column'))
  const rank = scalar(field('rank'))
  const title = scalar(field('title'))
  const createdAt = scalar(field('createdAt'))
  const updatedAt = scalar(field('updatedAt'))
  if (
    id === null ||
    projectId === null ||
    column === null ||
    rank === null ||
    title === null ||
    createdAt === null ||
    updatedAt === null
  ) {
    return null
  }
  const subtasks = parseSubtasks(parsed.header)
  if (subtasks === null) return null
  const comments = parseComments(parsed.header)
  if (comments === null) return null
  // Legacy files (before 0.2.0) had no `done`; the old done column implies it.
  const done = parsed.fields.has('done') ? boolOf(field('done')) : column === 'done'
  return Object.freeze({
    id,
    projectId,
    column,
    rank,
    title,
    description: parsed.body,
    start: scalar(field('start')),
    due: scalar(field('due')),
    estimateMinutes: estimateOf(parsed.fields.get('estimateMinutes')),
    labels: stringArray(field('labels')),
    subtasks,
    done,
    completedAt: scalar(field('completedAt')),
    priority: priorityOf(parsed.fields.get('priority') ?? 'null'),
    assignee: scalar(field('assignee')),
    type: badgeOf(parsed.fields.get('type'), DEFAULT_CARD_TYPE),
    source: badgeOf(parsed.fields.get('source'), null),
    comments,
    createdAt,
    updatedAt,
  })
}

export function serializeProject(project: Project): string {
  const lines = [
    `schemaVersion: ${String(project.schemaVersion)}`,
    `id: ${quote(project.id)}`,
    `name: ${quote(project.name)}`,
    `color: ${quote(project.color)}`,
    `description: ${quote(project.description)}`,
    `starred: ${project.starred ? 'true' : 'false'}`,
    `order: ${String(project.order)}`,
    `createdAt: ${quote(project.createdAt)}`,
    `archivedAt: ${project.archivedAt === null ? 'null' : quote(project.archivedAt)}`,
  ]
  if (project.stages.length === 0) {
    lines.push('stages: []')
  } else {
    lines.push('stages:')
    for (const stage of project.stages) {
      lines.push(`  - key: ${quote(stage.key)}`)
      lines.push(`    name: ${quote(stage.name)}`)
    }
  }
  return documentOf(lines, '')
}

export function parseProject(text: string): Project | null {
  const parsed = splitFrontmatter(text)
  if (parsed === null) return null
  const field = (key: string): string => parsed.fields.get(key) ?? ''
  const id = scalar(field('id'))
  const name = scalar(field('name'))
  const color = scalar(field('color'))
  const orderRaw = field('order')
  const order = orderRaw.trim() === '' ? Number.NaN : Number(orderRaw)
  const createdAt = scalar(field('createdAt'))
  if (
    id === null ||
    name === null ||
    color === null ||
    !Number.isFinite(order) ||
    createdAt === null
  ) {
    return null
  }
  const stages = parseStages(parsed.header)
  if (stages === null) return null
  return Object.freeze({
    id,
    name,
    color,
    description: parsed.fields.has('description') ? unquote(field('description')) : '',
    starred: parsed.fields.has('starred') ? boolOf(field('starred')) : false,
    order,
    createdAt,
    archivedAt: scalar(field('archivedAt')),
    stages,
    schemaVersion: parsed.fields.has('schemaVersion')
      ? numberOr(field('schemaVersion'), 1)
      : 1,
  })
}
