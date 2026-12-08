import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { DomainError } from '../../domain/errors.js'
import { PRIORITIES } from '../../domain/types.js'
import type { Badge, Priority, Stage, Subtask } from '../../domain/types.js'
import { boardConfig } from '../../application/config-view.js'
import type {
  CreateCardCommand,
  CreateFromTemplateCommand,
  CreateProjectCommand,
  UpdateCardCommand,
  UpdateProjectCommand,
} from '../../application/dto.js'
import type { AddComment } from '../../application/use-cases/add-comment.js'
import type { GetBadge } from '../../application/use-cases/get-badge.js'
import type { CreateCard } from '../../application/use-cases/create-card.js'
import type { CreateProject } from '../../application/use-cases/create-project.js'
import type { CreateFromTemplate } from '../../application/use-cases/create-from-template.js'
import type { GetHome } from '../../application/use-cases/get-home.js'
import type { ListBoard } from '../../application/use-cases/list-board.js'
import type { ListEvents } from '../../application/use-cases/list-events.js'
import type { UpdateCard } from '../../application/use-cases/update-card.js'
import type { UpdateProject } from '../../application/use-cases/update-project.js'
import type { WebHandler, WebRoute } from '../host-types.js'

export interface HttpApiDeps {
  readonly listBoard: ListBoard
  readonly createCard: CreateCard
  readonly updateCard: UpdateCard
  readonly createProject: CreateProject
  readonly updateProject: UpdateProject
  readonly addComment: AddComment
  readonly listEvents: ListEvents
  readonly getHome: GetHome
  readonly createFromTemplate: CreateFromTemplate
  readonly getBadge: GetBadge
  /** Plugin config: the name behind the "only mine" filter. */
  readonly me: string
}

export interface HttpApi {
  readonly routes: readonly WebRoute[]
}

const MAX_BODY_BYTES = 64 * 1024

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function statusFor(error: unknown): number {
  if (error instanceof DomainError) {
    if (error.code === 'not-found') return 404
    if (error.code === 'conflict') return 409
    if (error.code === 'write-failed') return 500
    return 400
  }
  return 500
}

function bodyFor(error: unknown): Record<string, unknown> {
  if (error instanceof DomainError) {
    if (error.code === 'write-failed') return { code: 'write-failed', message: error.message }
    return { code: error.code, message: error.message }
  }
  return { code: 'internal', message: '服务器内部错误' }
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    total += buffer.length
    if (total > MAX_BODY_BYTES) throw new DomainError('invalid-input', '请求内容过大')
    chunks.push(buffer)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (raw.length === 0) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new DomainError('invalid-input', '请求内容不是合法 JSON')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new DomainError('invalid-input', '请求内容格式不正确')
  }
  return parsed as Record<string, unknown>
}

function requireString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError('invalid-input', `缺少字段 ${key}`)
  }
  return value
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new DomainError('invalid-input', `字段 ${key} 格式不正确`)
  return value
}

function optionalNullableString(
  record: Record<string, unknown>,
  key: string,
): string | null | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') throw new DomainError('invalid-input', `字段 ${key} 格式不正确`)
  return value
}

function optionalDate(record: Record<string, unknown>, key: string): string | null | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') throw new DomainError('invalid-input', `字段 ${key} 格式不正确`)
  return value
}

function optionalLabels(record: Record<string, unknown>): readonly string[] | undefined {
  const value = record['labels']
  if (value === undefined) return undefined
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new DomainError('invalid-input', '标签格式不正确')
  }
  return value
}

function optionalSubtasks(record: Record<string, unknown>): readonly Subtask[] | undefined {
  const value = record['subtasks']
  if (value === undefined) return undefined
  if (!Array.isArray(value)) throw new DomainError('invalid-input', '子任务格式不正确')
  return value.map((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new DomainError('invalid-input', '子任务格式不正确')
    }
    const row = item as Record<string, unknown>
    const id =
      typeof row['id'] === 'string' && row['id'].trim().length > 0
        ? row['id']
        : `s_${randomBytes(3).toString('hex')}`
    const title = row['title']
    if (typeof title !== 'string') throw new DomainError('invalid-input', '子任务缺少标题')
    return Object.freeze({ id, title, done: row['done'] === true })
  })
}

function optionalBadge(record: Record<string, unknown>, key: string): Badge | null | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('invalid-input', `字段 ${key} 格式不正确`)
  }
  const row = value as Record<string, unknown>
  if (typeof row['name'] !== 'string' || typeof row['icon'] !== 'string') {
    throw new DomainError('invalid-input', `字段 ${key} 需要 name 与 icon`)
  }
  return Object.freeze({ name: row['name'], icon: row['icon'] })
}

function optionalPriority(record: Record<string, unknown>): Priority | null | undefined {
  const value = record['priority']
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string' || !(PRIORITIES as readonly string[]).includes(value)) {
    throw new DomainError('invalid-input', '优先级格式不正确')
  }
  return value as Priority
}

function optionalEstimate(record: Record<string, unknown>): number | null | undefined {
  const value = record['estimateMinutes']
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 1_440) {
    throw new DomainError('invalid-input', '预计耗时应为 1–1440 分钟')
  }
  return value
}

function requireColumn(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError('invalid-stage', '缺少阶段')
  }
  return value
}

function optionalStages(record: Record<string, unknown>): readonly Stage[] | undefined {
  const value = record['stages']
  if (value === undefined) return undefined
  if (!Array.isArray(value)) throw new DomainError('invalid-input', '阶段格式不正确')
  return value.map((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new DomainError('invalid-input', '阶段格式不正确')
    }
    const row = item as Record<string, unknown>
    return Object.freeze({
      key: typeof row['key'] === 'string' ? row['key'] : '',
      name: typeof row['name'] === 'string' ? row['name'] : '',
    })
  })
}

/** Booleans are read strictly; a missing flag is "unchanged", not false. */
function optionalBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw new DomainError('invalid-input', `字段 ${key} 格式不正确`)
  return value
}

function parseCreateCard(record: Record<string, unknown>): CreateCardCommand {
  const description = optionalString(record, 'description')
  const start = optionalDate(record, 'start')
  const due = optionalDate(record, 'due')
  const estimateMinutes = optionalEstimate(record)
  const labels = optionalLabels(record)
  const subtasks = optionalSubtasks(record)
  const priority = optionalPriority(record)
  const assignee = optionalNullableString(record, 'assignee')
  const type = optionalBadge(record, 'type')
  const source = optionalBadge(record, 'source')
  return {
    projectId: requireString(record, 'projectId'),
    column: requireColumn(record, 'column'),
    title: requireString(record, 'title'),
    ...(description === undefined ? {} : { description }),
    ...(start === undefined ? {} : { start }),
    ...(due === undefined ? {} : { due }),
    ...(estimateMinutes === undefined ? {} : { estimateMinutes }),
    ...(labels === undefined ? {} : { labels }),
    ...(subtasks === undefined ? {} : { subtasks }),
    ...(priority === undefined ? {} : { priority }),
    ...(assignee === undefined ? {} : { assignee }),
    ...(type === undefined ? {} : { type }),
    ...(source === undefined ? {} : { source }),
  }
}

function parseUpdateCard(record: Record<string, unknown>): UpdateCardCommand {
  const beforeIdRaw = record['beforeId']
  if (beforeIdRaw !== undefined && beforeIdRaw !== null && typeof beforeIdRaw !== 'string') {
    throw new DomainError('invalid-input', 'beforeId 格式不正确')
  }
  const title = optionalString(record, 'title')
  const description = optionalString(record, 'description')
  const start = optionalDate(record, 'start')
  const due = optionalDate(record, 'due')
  const estimateMinutes = optionalEstimate(record)
  const labels = optionalLabels(record)
  const subtasks = optionalSubtasks(record)
  const rank = optionalString(record, 'rank')
  const done = optionalBoolean(record, 'done')
  const priority = optionalPriority(record)
  const assignee = optionalNullableString(record, 'assignee')
  const type = optionalBadge(record, 'type')
  const source = optionalBadge(record, 'source')
  return {
    id: requireString(record, 'id'),
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    ...(start === undefined ? {} : { start }),
    ...(due === undefined ? {} : { due }),
    ...(estimateMinutes === undefined ? {} : { estimateMinutes }),
    ...(labels === undefined ? {} : { labels }),
    ...(subtasks === undefined ? {} : { subtasks }),
    ...(record['column'] === undefined ? {} : { column: requireColumn(record, 'column') }),
    ...(rank === undefined ? {} : { rank }),
    ...(done === undefined ? {} : { done }),
    ...(priority === undefined ? {} : { priority }),
    ...(assignee === undefined ? {} : { assignee }),
    ...(type === undefined ? {} : { type }),
    ...(source === undefined ? {} : { source }),
    ...(beforeIdRaw === undefined ? {} : { beforeId: beforeIdRaw === null ? null : String(beforeIdRaw) }),
  }
}

function parseCreateProject(record: Record<string, unknown>): CreateProjectCommand {
  const color = optionalString(record, 'color')
  return {
    name: requireString(record, 'name'),
    ...(color === undefined ? {} : { color }),
  }
}

function parseUpdateProject(record: Record<string, unknown>): UpdateProjectCommand {
  const order = record['order']
  if (order !== undefined && (typeof order !== 'number' || !Number.isFinite(order))) {
    throw new DomainError('invalid-input', '排序号不合法')
  }
  const name = optionalString(record, 'name')
  const color = optionalString(record, 'color')
  const description = optionalString(record, 'description')
  const starred = optionalBoolean(record, 'starred')
  const archived = optionalBoolean(record, 'archived')
  const stages = optionalStages(record)
  return {
    id: requireString(record, 'id'),
    ...(name === undefined ? {} : { name }),
    ...(color === undefined ? {} : { color }),
    ...(description === undefined ? {} : { description }),
    ...(starred === undefined ? {} : { starred }),
    ...(order === undefined ? {} : { order: order as number }),
    ...(archived === undefined ? {} : { archived }),
    ...(stages === undefined ? {} : { stages }),
  }
}

function parseCreateFromTemplate(record: Record<string, unknown>): CreateFromTemplateCommand {
  const name = optionalString(record, 'name')
  return {
    templateId: requireString(record, 'templateId'),
    ...(name === undefined ? {} : { name }),
  }
}

export function createHttpApi(deps: HttpApiDeps, options: { onInternalError?: (error: unknown) => void } = {}): HttpApi {
  const report = options.onInternalError

  function fail(res: ServerResponse, error: unknown): void {
    if (!(error instanceof DomainError)) {
      report?.(error)
    }
    sendJson(res, statusFor(error), bodyFor(error))
  }

  const board: WebHandler = async (req, res) => {
    try {
      if (req.method !== 'GET') {
        sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
        return
      }
      const url = new URL(req.url ?? '/', 'http://local')
      const projectId = url.searchParams.get('projectId')
      const view = await deps.listBoard(projectId === null ? {} : { projectId })
      sendJson(res, 200, view)
    } catch (error) {
      fail(res, error)
    }
  }

  const home: WebHandler = async (req, res) => {
    try {
      if (req.method !== 'GET') {
        sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
        return
      }
      sendJson(res, 200, await deps.getHome())
    } catch (error) {
      fail(res, error)
    }
  }

  const templatesCreate: WebHandler = async (req, res) => {
    try {
      if (req.method !== 'POST') {
        sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
        return
      }
      const record = await readBody(req)
      const result = await deps.createFromTemplate(parseCreateFromTemplate(record))
      sendJson(res, 200, { ok: true, project: result.value })
    } catch (error) {
      fail(res, error)
    }
  }

  const badge: WebHandler = async (req, res) => {
    try {
      if (req.method !== 'GET') {
        sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
        return
      }
      sendJson(res, 200, await deps.getBadge())
    } catch (error) {
      fail(res, error)
    }
  }

  const cards: WebHandler = async (req, res) => {
    try {
      const record = await readBody(req)
      if (req.method === 'POST') {
        const result = await deps.createCard(parseCreateCard(record))
        sendJson(res, 200, {
          ok: true,
          card: result.value,
          ...(result.warning === undefined ? {} : { warning: result.warning }),
        })
        return
      }
      if (req.method === 'PATCH') {
        const result = await deps.updateCard(parseUpdateCard(record))
        sendJson(res, 200, {
          ok: true,
          card: result.value,
          ...(result.warning === undefined ? {} : { warning: result.warning }),
        })
        return
      }
      sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
    } catch (error) {
      fail(res, error)
    }
  }

  const comments: WebHandler = async (req, res) => {
    try {
      if (req.method !== 'POST') {
        sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
        return
      }
      const record = await readBody(req)
      const result = await deps.addComment({
        id: requireString(record, 'id'),
        text: requireString(record, 'text'),
      })
      sendJson(res, 200, {
        ok: true,
        card: result.value,
        ...(result.warning === undefined ? {} : { warning: result.warning }),
      })
    } catch (error) {
      fail(res, error)
    }
  }

  const events: WebHandler = async (req, res) => {
    try {
      if (req.method !== 'GET') {
        sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
        return
      }
      const url = new URL(req.url ?? '/', 'http://local')
      const cardId = url.searchParams.get('cardId')
      if (cardId === null || cardId.length === 0) {
        throw new DomainError('invalid-input', '缺少 cardId')
      }
      sendJson(res, 200, { events: await deps.listEvents(cardId) })
    } catch (error) {
      fail(res, error)
    }
  }

  const projects: WebHandler = async (req, res) => {
    try {
      const record = await readBody(req)
      if (req.method === 'POST') {
        const result = await deps.createProject(parseCreateProject(record))
        sendJson(res, 200, { ok: true, project: result.value })
        return
      }
      if (req.method === 'PATCH') {
        await deps.updateProject(parseUpdateProject(record))
        sendJson(res, 200, { ok: true })
        return
      }
      sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
    } catch (error) {
      fail(res, error)
    }
  }

  const config: WebHandler = async (req, res) => {
    try {
      if (req.method !== 'GET') {
        sendJson(res, 405, { code: 'method-not-allowed', message: '方法不支持' })
        return
      }
      sendJson(res, 200, boardConfig(deps.me))
    } catch (error) {
      fail(res, error)
    }
  }

  function route(path: string, handler: WebHandler): WebRoute {
    return Object.freeze({ kind: 'exact' as const, path, auth: 'anonymous' as const, handler })
  }

  return Object.freeze({
    routes: Object.freeze([
      route('/api/taskboard/home', home),
      route('/api/taskboard/templates/create', templatesCreate),
      route('/api/taskboard/board', board),
      route('/api/taskboard/badge', badge),
      route('/api/taskboard/projects', projects),
      route('/api/taskboard/cards', cards),
      route('/api/taskboard/comments', comments),
      route('/api/taskboard/events', events),
      route('/api/taskboard/config', config),
    ]),
  })
}
