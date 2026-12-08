import { DomainError } from './errors.js'
import { PRIORITIES } from './types.js'
import type { Badge, Card, CardPatch, Comment, Priority, Subtask } from './types.js'
import {
  MAX_ASSIGNEE,
  MAX_BADGE_NAME,
  MAX_COMMENTS,
  MAX_COMMENT_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_ESTIMATE_MINUTES,
  MAX_LABELS,
  MAX_SUBTASKS,
  MAX_TITLE_LENGTH,
} from './types.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ICON_RE = /^[a-z][a-z0-9-]{0,19}$/
const COLUMN_RE = /^[a-z][a-z0-9_]{0,39}$/

/** Quick-added cards get a neutral type so the card face is never bare. */
export const DEFAULT_CARD_TYPE: Badge = Object.freeze({ name: '任务', icon: 'check' })

export interface NewCardInput {
  readonly id: string
  readonly projectId: string
  readonly column: string
  readonly rank: string
  readonly title: string
  readonly description?: string
  readonly start?: string | null
  readonly due?: string | null
  readonly estimateMinutes?: number | null
  readonly labels?: readonly string[]
  readonly subtasks?: readonly Subtask[]
  readonly priority?: Priority | null
  readonly assignee?: string | null
  readonly type?: Badge | null
  readonly source?: Badge | null
}

export function isValidDateKey(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const [year, month, day] = value.split('-').map((part) => Number(part))
  if (year === undefined || month === undefined || day === undefined) return false
  const probe = new Date(Date.UTC(year, month - 1, day))
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  )
}

function requireTitle(value: string, field: string): string {
  const title = value.trim()
  if (title.length === 0) throw new DomainError('invalid-input', `${field}不能为空`)
  if (title.length > MAX_TITLE_LENGTH) {
    throw new DomainError('invalid-input', `${field}不能超过 ${String(MAX_TITLE_LENGTH)} 字`)
  }
  return title
}

function requireDescription(value: string): string {
  if (value.length > MAX_DESCRIPTION_LENGTH) {
    throw new DomainError('invalid-input', `描述不能超过 ${String(MAX_DESCRIPTION_LENGTH)} 字`)
  }
  return value
}

function requireDue(value: string | null): string | null {
  if (value === null) return null
  if (!isValidDateKey(value)) throw new DomainError('invalid-input', '截止日期格式应为 YYYY-MM-DD')
  return value
}

function requireStart(value: string | null, due: string | null): string | null {
  if (value === null) return null
  if (!isValidDateKey(value)) throw new DomainError('invalid-input', '计划开始格式应为 YYYY-MM-DD')
  if (due !== null && value > due) {
    throw new DomainError('invalid-input', '计划开始不能晚于截止日期')
  }
  return value
}

function requireEstimate(value: number | null): number | null {
  if (value === null) return null
  if (!Number.isInteger(value) || value < 1 || value > MAX_ESTIMATE_MINUTES) {
    throw new DomainError('invalid-input', `预计耗时应为 1–${String(MAX_ESTIMATE_MINUTES)} 分钟`)
  }
  return value
}

function requireColumn(value: string): string {
  if (!COLUMN_RE.test(value)) throw new DomainError('invalid-input', '阶段 key 不合法')
  return value
}

function normalizeLabels(value: readonly string[]): readonly string[] {
  const seen = new Set<string>()
  const labels: string[] = []
  for (const raw of value) {
    const label = raw.trim()
    if (label.length === 0) continue
    if (label.length > 24) throw new DomainError('invalid-input', '标签不能超过 24 字')
    if (seen.has(label)) continue
    seen.add(label)
    labels.push(label)
  }
  if (labels.length > MAX_LABELS) {
    throw new DomainError('invalid-input', `标签最多 ${String(MAX_LABELS)} 个`)
  }
  return Object.freeze(labels)
}

export function normalizeBadge(value: Badge | null, field: string): Badge | null {
  if (value === null) return null
  const name = value.name.trim()
  if (name.length === 0) throw new DomainError('invalid-input', `${field}不能为空`)
  if (name.length > MAX_BADGE_NAME) {
    throw new DomainError('invalid-input', `${field}不能超过 ${String(MAX_BADGE_NAME)} 字`)
  }
  const icon = value.icon.trim()
  if (!ICON_RE.test(icon)) throw new DomainError('invalid-input', `${field}的图标不合法`)
  return Object.freeze({ name, icon })
}

function requirePriority(value: Priority | null): Priority | null {
  if (value === null) return null
  if (!PRIORITIES.includes(value)) throw new DomainError('invalid-input', '优先级不合法')
  return value
}

function requireAssignee(value: string | null): string | null {
  if (value === null) return null
  const name = value.trim()
  if (name.length === 0) return null
  if (name.length > MAX_ASSIGNEE) {
    throw new DomainError('invalid-input', `执行者不能超过 ${String(MAX_ASSIGNEE)} 字`)
  }
  return name
}

function normalizeComments(value: readonly Comment[]): readonly Comment[] {
  if (value.length > MAX_COMMENTS) {
    throw new DomainError('invalid-input', `评论最多 ${String(MAX_COMMENTS)} 条`)
  }
  return Object.freeze(
    value.map((comment) =>
      Object.freeze({
        id: comment.id,
        author: comment.author,
        at: comment.at,
        text: requireCommentText(comment.text),
      }),
    ),
  )
}

function requireCommentText(value: string): string {
  const text = value.trim()
  if (text.length === 0) throw new DomainError('invalid-input', '评论不能为空')
  if (text.length > MAX_COMMENT_LENGTH) {
    throw new DomainError('invalid-input', `评论不能超过 ${String(MAX_COMMENT_LENGTH)} 字`)
  }
  return text
}

function normalizeSubtasks(value: readonly Subtask[]): readonly Subtask[] {
  if (value.length > MAX_SUBTASKS) {
    throw new DomainError('invalid-input', `子任务最多 ${String(MAX_SUBTASKS)} 条`)
  }
  const seen = new Set<string>()
  return Object.freeze(
    value.map((subtask) => {
      const id = subtask.id.trim()
      if (id.length === 0) throw new DomainError('invalid-input', '子任务缺少 id')
      if (seen.has(id)) throw new DomainError('invalid-input', '子任务 id 不能重复')
      seen.add(id)
      return Object.freeze({
        id,
        title: requireTitle(subtask.title, '子任务标题'),
        done: subtask.done === true,
      })
    }),
  )
}

function requireRank(value: string): string {
  if (!/^[0-9A-Za-z]+$/.test(value)) {
    throw new DomainError('invalid-input', '排序值只能包含 base62 字符')
  }
  return value
}

export function createCard(input: NewCardInput, now: string): Card {
  if (!input.projectId.startsWith('p_')) {
    throw new DomainError('invalid-input', '项目 id 格式不正确')
  }
  const due = requireDue(input.due ?? null)
  return Object.freeze({
    id: input.id,
    projectId: input.projectId,
    column: requireColumn(input.column),
    rank: requireRank(input.rank),
    title: requireTitle(input.title, '标题'),
    description: requireDescription(input.description ?? ''),
    start: requireStart(input.start ?? null, due),
    due,
    estimateMinutes: requireEstimate(input.estimateMinutes ?? null),
    labels: normalizeLabels(input.labels ?? []),
    subtasks: normalizeSubtasks(input.subtasks ?? []),
    done: false,
    completedAt: null,
    priority: requirePriority(input.priority ?? null),
    assignee: requireAssignee(input.assignee ?? null),
    type: normalizeBadge(input.type ?? null, '任务类型'),
    source: normalizeBadge(input.source ?? null, '来源'),
    comments: [],
    createdAt: now,
    updatedAt: now,
  })
}

function sameLabels(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((label, index) => label === right[index])
}

function sameSubtasks(left: readonly Subtask[], right: readonly Subtask[]): boolean {
  if (left.length !== right.length) return false
  return left.every((subtask, index) => {
    const other = right[index]
    if (other === undefined) return false
    return subtask.id === other.id && subtask.title === other.title && subtask.done === other.done
  })
}

function sameBadge(left: Badge | null, right: Badge | null): boolean {
  if (left === null || right === null) return left === right
  return left.name === right.name && left.icon === right.icon
}

/**
 * Applies every field present in `patch`. The returned card always carries
 * `updatedAt = now`; callers that only want to write on real change compare
 * with `hasCardChanges` first. `done` owns `completedAt`.
 */
export function applyPatch(card: Card, patch: CardPatch, now: string): Card {
  const done = patch.done ?? card.done
  const completedAt = done === card.done ? card.completedAt : done ? now : null
  const due = patch.due === undefined ? card.due : requireDue(patch.due)
  const next: Card = {
    id: card.id,
    projectId: card.projectId,
    column: patch.column === undefined ? card.column : requireColumn(patch.column),
    rank: patch.rank === undefined ? card.rank : requireRank(patch.rank),
    title: patch.title === undefined ? card.title : requireTitle(patch.title, '标题'),
    description:
      patch.description === undefined ? card.description : requireDescription(patch.description),
    start: patch.start === undefined ? requireStart(card.start, due) : requireStart(patch.start, due),
    due,
    estimateMinutes:
      patch.estimateMinutes === undefined
        ? card.estimateMinutes
        : requireEstimate(patch.estimateMinutes),
    labels: patch.labels === undefined ? card.labels : normalizeLabels(patch.labels),
    subtasks:
      patch.subtasks === undefined ? card.subtasks : normalizeSubtasks(patch.subtasks),
    done,
    completedAt,
    priority: patch.priority === undefined ? card.priority : requirePriority(patch.priority),
    assignee: patch.assignee === undefined ? card.assignee : requireAssignee(patch.assignee),
    type: patch.type === undefined ? card.type : normalizeBadge(patch.type, '任务类型'),
    source: patch.source === undefined ? card.source : normalizeBadge(patch.source, '来源'),
    comments: card.comments,
    createdAt: card.createdAt,
    updatedAt: now,
  }
  return Object.freeze(next)
}

export function hasCardChanges(card: Card, patch: CardPatch): boolean {
  if (patch.title !== undefined && patch.title.trim() !== card.title) return true
  if (patch.description !== undefined && patch.description !== card.description) return true
  if (patch.due !== undefined && patch.due !== card.due) return true
  if (patch.start !== undefined && patch.start !== card.start) return true
  if (patch.estimateMinutes !== undefined && patch.estimateMinutes !== card.estimateMinutes) return true
  if (patch.column !== undefined && patch.column !== card.column) return true
  if (patch.rank !== undefined && patch.rank !== card.rank) return true
  if (patch.done !== undefined && patch.done !== card.done) return true
  if (patch.priority !== undefined && patch.priority !== card.priority) return true
  if (patch.assignee !== undefined && requireAssignee(patch.assignee) !== card.assignee) return true
  if (patch.type !== undefined && !sameBadge(normalizeBadge(patch.type, '任务类型'), card.type)) {
    return true
  }
  if (patch.source !== undefined && !sameBadge(normalizeBadge(patch.source, '来源'), card.source)) {
    return true
  }
  if (patch.labels !== undefined && !sameLabels(normalizeLabels(patch.labels), card.labels)) {
    return true
  }
  if (patch.subtasks !== undefined && !sameSubtasks(normalizeSubtasks(patch.subtasks), card.subtasks)) {
    return true
  }
  return false
}

/** Appends one local comment; authorship and timestamp come from the caller. */
export function appendComment(card: Card, comment: Comment, now: string): Card {
  return Object.freeze({
    ...card,
    comments: normalizeComments([...card.comments, comment]),
    updatedAt: now,
  })
}

/** Subtask progress as `{done, total}` for the card face. */
export function subtaskProgress(card: Card): { readonly done: number; readonly total: number } {
  const total = card.subtasks.length
  const done = card.subtasks.filter((subtask) => subtask.done).length
  return { done, total }
}
