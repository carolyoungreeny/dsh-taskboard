import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHttpApi } from '../../src/adapters/in/http-api.js'
import type { CardEvent } from '../../src/domain/events.js'
import type { CardRepository, EventStore, ProjectRepository, TemplateRepository } from '../../src/domain/ports.js'
import type { Card, Project, Template } from '../../src/domain/types.js'
import type { BoardDeps, Clock, IdSource } from '../../src/application/ports.js'
import { createAddComment } from '../../src/application/use-cases/add-comment.js'
import { createCreateCard } from '../../src/application/use-cases/create-card.js'
import { createCreateFromTemplate } from '../../src/application/use-cases/create-from-template.js'
import { createCreateProject } from '../../src/application/use-cases/create-project.js'
import { createGetBadge } from '../../src/application/use-cases/get-badge.js'
import { createGetHome } from '../../src/application/use-cases/get-home.js'
import { createListBoard } from '../../src/application/use-cases/list-board.js'
import { createListEvents } from '../../src/application/use-cases/list-events.js'
import { createUpdateCard } from '../../src/application/use-cases/update-card.js'
import { createUpdateProject } from '../../src/application/use-cases/update-project.js'

const NOW = '2026-12-06T10:00:00+08:00'
const TODAY = '2026-12-06'

class CardRepo implements CardRepository {
  readonly rows = new Map<string, Card>()
  readonly saves: Card[] = []
  failOnSave = false
  constructor(seed: readonly Card[]) {
    for (const card of seed) this.rows.set(card.id, card)
  }
  async listAll(): Promise<readonly Card[]> {
    return [...this.rows.values()]
  }
  async listByProject(projectId: string): Promise<readonly Card[]> {
    return [...this.rows.values()].filter((card) => card.projectId === projectId)
  }
  async get(id: string): Promise<Card | null> {
    return this.rows.get(id) ?? null
  }
  async save(card: Card): Promise<void> {
    if (this.failOnSave) throw new Error('disk full')
    this.saves.push(card)
    this.rows.set(card.id, card)
  }
}

class ProjectRepo implements ProjectRepository {
  readonly rows = new Map<string, Project>()
  readonly saves: Project[] = []
  constructor(seed: readonly Project[]) {
    for (const project of seed) this.rows.set(project.id, project)
  }
  async list(): Promise<readonly Project[]> {
    return [...this.rows.values()]
  }
  async get(id: string): Promise<Project | null> {
    return this.rows.get(id) ?? null
  }
  async save(project: Project): Promise<void> {
    this.saves.push(project)
    this.rows.set(project.id, project)
  }
}

class TemplateRepo implements TemplateRepository {
  constructor(readonly rows: Template[] = []) {}
  async list(): Promise<readonly Template[]> {
    return this.rows
  }
}

class EventStoreFake implements EventStore {
  readonly rows: CardEvent[] = []
  fail = false
  async append(event: CardEvent): Promise<void> {
    if (this.fail) throw new Error('disk full')
    this.rows.push(event)
  }
  async listForCard(cardId: string): Promise<readonly CardEvent[]> {
    return this.rows.filter((event) => event.cardId === cardId)
  }

}

let idCounter = 0
const clock: Clock = { now: () => NOW, today: () => TODAY }
const ids: IdSource = {
  cardId: () => `c_new_${String((idCounter += 1))}`,
  projectId: () => 'p_new',
  subtaskId: () => `s_new_${String((idCounter += 1))}`,
  commentId: () => 'cm_new',
}

function makeCard(input: {
  id: string
  column: string
  rank: string
  title?: string
  start?: string | null
  due?: string | null
  estimateMinutes?: number | null
  done?: boolean
}): Card {
  return Object.freeze({
    id: input.id,
    projectId: 'p_1',
    column: input.column,
    rank: input.rank,
    title: input.title ?? input.id,
    description: '',
    start: input.start ?? null,
    due: input.due ?? null,
    estimateMinutes: input.estimateMinutes ?? null,
    labels: [],
    subtasks: [],
    done: input.done ?? false,
    completedAt: null,
    priority: null,
    assignee: null,
    type: null,
    source: null,
    comments: [],
    createdAt: NOW,
    updatedAt: NOW,
  })
}

const TEMPLATE: Template = Object.freeze({
  id: 'demo',
  name: '示例模板',
  description: '2 组 · 3 个任务',
  groups: [
    Object.freeze({
      name: '准备',
      tasks: [
        Object.freeze({ title: '任务一', description: '说明一', assignee: '甲', priority: 'high' as const, subtasks: Object.freeze(['子任务一']) }),
        Object.freeze({ title: '任务二', description: '', assignee: null, priority: 'medium' as const, subtasks: Object.freeze([]) }),
      ],
    }),
    Object.freeze({
      name: '验收',
      tasks: [
        Object.freeze({ title: '任务三', description: '', assignee: '乙', priority: null, subtasks: Object.freeze([]) }),
      ],
    }),
  ],
})

function harness(
  cards: readonly Card[],
  stages: Project['stages'] = [
    { key: 's_req', name: '需求反馈' },
    { key: 's_design', name: '设计中' },
  ],
  templates: readonly Template[] = [TEMPLATE],
  me = '我',
) {
  const project: Project = Object.freeze({
    id: 'p_1',
    name: '线上商城需求管理',
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    createdAt: NOW,
    archivedAt: null,
    stages,
    schemaVersion: 2,
  })
  const cardRepo = new CardRepo(cards)
  const projectRepo = new ProjectRepo([project])
  const templateRepo = new TemplateRepo([...templates])
  const events = new EventStoreFake()
  const deps: BoardDeps = {
    cards: cardRepo,
    projects: projectRepo,
    events,
    templates: templateRepo,
    clock,
    ids,
    warn: () => {},
  }
  const api = createHttpApi({
    listBoard: createListBoard(deps),
    createCard: createCreateCard(deps),
    updateCard: createUpdateCard(deps),
    createProject: createCreateProject(deps),
    updateProject: createUpdateProject(deps),
    addComment: createAddComment(deps),
    listEvents: createListEvents(deps),
    getHome: createGetHome(deps),
    createFromTemplate: createCreateFromTemplate(deps),
    getBadge: createGetBadge(deps),
    me,
  })
  return { api, cardRepo, projectRepo, templateRepo, events }
}

interface Captured {
  status: number
  body: Record<string, unknown>
}

async function call(
  api: ReturnType<typeof harness>['api'],
  path: string,
  method: string,
  body?: unknown,
): Promise<Captured> {
  const route = api.routes.find((entry) => entry.path === path.split('?')[0])
  assert.ok(route !== undefined, `route ${path} not registered`)
  if (!('handler' in route)) throw new Error('expected handler route')
  const payload = body === undefined ? [] : [Buffer.from(JSON.stringify(body))]
  const request = Object.assign(Readable.from(payload), {
    method,
    url: path,
  }) as unknown as IncomingMessage
  const captured: Captured = { status: 0, body: {} }
  const response = {
    writeHead(status: number) {
      captured.status = status
      return this
    },
    end(text?: string) {
      captured.body = text === undefined ? {} : (JSON.parse(text) as Record<string, unknown>)
    },
  } as unknown as ServerResponse
  await route.handler(request, response)
  return captured
}

test('GET /board 返回项目阶段、卡片与 0.4 扩展字段', async () => {
  const { api } = harness([makeCard({ id: 'c_1', column: 's_req', rank: 'A' })])
  const result = await call(api, '/api/taskboard/board', 'GET')
  assert.equal(result.status, 200)
  const columns = result.body['columns'] as { name: string; count: number }[]
  assert.deepEqual(columns.map((column) => [column.name, column.count]), [['需求反馈', 1], ['设计中', 0]])
  assert.equal((result.body['project'] as { id: string }).id, 'p_1')
  assert.deepEqual(result.body['progress'], { done: 0, total: 1, rate: 0 })
  assert.equal(result.body['projects'], undefined)
})

test('PATCH /cards 未知阶段返回 400，零写盘', async () => {
  const { api, cardRepo } = harness([makeCard({ id: 'c_1', column: 's_req', rank: 'V' })])
  const result = await call(api, '/api/taskboard/cards', 'PATCH', {
    id: 'c_1',
    column: 'blocked',
  })
  assert.equal(result.status, 400)
  assert.equal(result.body['code'], 'invalid-stage')
  assert.equal(cardRepo.saves.length, 0)
})

test('POST /cards 事件写入失败仍返回 200，带 warning', async () => {
  const { api, cardRepo, events } = harness([])
  events.fail = true
  const result = await call(api, '/api/taskboard/cards', 'POST', {
    projectId: 'p_1',
    column: 's_req',
    title: '只写卡不写事件',
  })
  assert.equal(result.status, 200)
  assert.equal(result.body['warning'], 'event-append-failed')
  assert.equal(cardRepo.saves.length, 1)
})

test('POST /comments 追加评论；GET /events 读回事件', async () => {
  const h = harness([makeCard({ id: 'c_1', column: 's_req', rank: 'A' })])
  const comment = await call(h.api, '/api/taskboard/comments', 'POST', {
    id: 'c_1',
    text: '先出空态',
  })
  assert.equal(comment.status, 200)
  const card = comment.body['card'] as { comments: { text: string }[] }
  assert.deepEqual(card.comments.map((row) => row.text), ['先出空态'])

  const events = await call(h.api, '/api/taskboard/events?cardId=c_1', 'GET')
  assert.equal(events.status, 200)
  const rows = events.body['events'] as { type: string }[]
  assert.deepEqual(rows.map((row) => row.type), ['comment'])
})

test('PATCH /projects 改阶段；删有卡的阶段返回 409', async () => {
  const h = harness([makeCard({ id: 'c_1', column: 's_design', rank: 'A' })])
  const renamed = await call(h.api, '/api/taskboard/projects', 'PATCH', {
    id: 'p_1',
    stages: [
      { key: 's_req', name: '需求收集' },
      { key: 's_design', name: '设计评审' },
    ],
  })
  assert.equal(renamed.status, 200)
  assert.deepEqual(
    h.projectRepo.rows.get('p_1')?.stages.map((stage) => stage.name),
    ['需求收集', '设计评审'],
  )

  const removed = await call(h.api, '/api/taskboard/projects', 'PATCH', {
    id: 'p_1',
    stages: [{ key: 's_req', name: '需求收集' }],
  })
  assert.equal(removed.status, 409)
  assert.equal(removed.body['code'], 'conflict')
})

test('PATCH /projects 说明与星标：200 / 400 / 404', async () => {
  const h = harness([])
  const ok = await call(h.api, '/api/taskboard/projects', 'PATCH', {
    id: 'p_1', description: '一段说明', starred: true,
  })
  assert.equal(ok.status, 200)
  assert.equal(h.projectRepo.rows.get('p_1')?.description, '一段说明')
  assert.equal(h.projectRepo.rows.get('p_1')?.starred, true)

  const badStarred = await call(h.api, '/api/taskboard/projects', 'PATCH', {
    id: 'p_1', starred: 'yes',
  })
  assert.equal(badStarred.status, 400)
  const badDescription = await call(h.api, '/api/taskboard/projects', 'PATCH', {
    id: 'p_1', description: 'x'.repeat(501),
  })
  assert.equal(badDescription.status, 400)
  const missing = await call(h.api, '/api/taskboard/projects', 'PATCH', {
    id: 'p_nope', description: '',
  })
  assert.equal(missing.status, 404)
  const empty = await call(h.api, '/api/taskboard/projects', 'PATCH', {
    id: 'p_1', description: '',
  })
  assert.equal(empty.status, 200)
  assert.equal(h.projectRepo.rows.get('p_1')?.description, '')
})

test('PATCH /cards 接受计划开始与预计耗时；开始晚于截止返回 400', async () => {
  const h = harness([makeCard({ id: 'c_1', column: 's_req', rank: 'A', due: '2026-12-10' })])
  const ok = await call(h.api, '/api/taskboard/cards', 'PATCH', {
    id: 'c_1',
    start: '2026-12-08',
    estimateMinutes: 90,
  })
  assert.equal(ok.status, 200)
  const saved = h.cardRepo.rows.get('c_1')
  assert.equal(saved?.start, '2026-12-08')
  assert.equal(saved?.estimateMinutes, 90)

  const before = h.cardRepo.saves.length
  const bad = await call(h.api, '/api/taskboard/cards', 'PATCH', {
    id: 'c_1',
    start: '2026-12-11',
  })
  assert.equal(bad.status, 400)
  assert.equal(h.cardRepo.saves.length, before)
})

test('GET /config 返回项目色板与 me', async () => {
  const { api } = harness([], undefined, undefined, '鲁泽良')
  const result = await call(api, '/api/taskboard/config', 'GET')
  assert.equal(result.status, 200)
  assert.ok(Array.isArray(result.body['projectColors']))
  assert.equal(result.body['me'], '鲁泽良')
})

test('个人视图路由已删除', () => {
  const { api } = harness([])
  const paths = api.routes.map((route) => route.path)
  assert.equal(paths.includes('/api/taskboard/overview'), false)
  assert.equal(paths.includes('/api/taskboard/activity'), false)
  assert.equal(paths.includes('/api/taskboard/home'), true)
  assert.equal(paths.includes('/api/taskboard/templates/create'), true)
})

test('GET /home 返回摘要、模板（空白项目在最后）与计数', async () => {
  const { api } = harness([makeCard({ id: 'c_1', column: 's_req', rank: 'A' })])
  const result = await call(api, '/api/taskboard/home', 'GET')
  assert.equal(result.status, 200)
  assert.equal(result.body['today'], TODAY)
  const projects = result.body['projects'] as { id: string; groups: number; total: number; done: number; members: number; updatedAt: string; starred: boolean; description: string }[]
  assert.equal(projects.length, 1)
  assert.equal(projects[0]?.groups, 2)
  assert.equal(projects[0]?.total, 1)
  assert.equal(projects[0]?.done, 0)
  assert.equal(projects[0]?.members, 0)
  assert.equal(projects[0]?.updatedAt, NOW)
  assert.equal(projects[0]?.starred, false)
  assert.equal(projects[0]?.description, '')
  const templates = result.body['templates'] as { id: string; groups: number; tasks: number }[]
  assert.deepEqual(templates.map((row) => row.id), ['demo', 'blank'])
  assert.deepEqual(templates[0] && [templates[0].groups, templates[0].tasks], [2, 3])
  assert.deepEqual(result.body['counts'], { projects: 1, tasks: 1 })
})

test('POST /templates/create 未知模板 404、空/超长项目名 400、缺 templateId 400', async () => {
  const h = harness([])
  const unknown = await call(h.api, '/api/taskboard/templates/create', 'POST', { templateId: 'nope' })
  assert.equal(unknown.status, 404)
  assert.equal(unknown.body['code'], 'not-found')
  assert.equal(h.projectRepo.saves.length, 0)
  assert.equal(h.cardRepo.saves.length, 0)

  const empty = await call(h.api, '/api/taskboard/templates/create', 'POST', { templateId: 'demo', name: ' ' })
  assert.equal(empty.status, 400)
  const long = await call(h.api, '/api/taskboard/templates/create', 'POST', { templateId: 'demo', name: 'x'.repeat(41) })
  assert.equal(long.status, 400)
  const missing = await call(h.api, '/api/taskboard/templates/create', 'POST', {})
  assert.equal(missing.status, 400)
  assert.equal(h.projectRepo.saves.length, 0)
})

test('POST /templates/create 从模板建项目：g1..gN、rank 递增、字段齐全', async () => {
  const h = harness([])
  const result = await call(h.api, '/api/taskboard/templates/create', 'POST', { templateId: 'demo' })
  assert.equal(result.status, 200)
  const project = result.body['project'] as { id: string; name: string; description: string; starred: boolean; stages: { key: string; name: string }[] }
  assert.equal(project.name, '示例模板')
  assert.equal(project.description, '2 组 · 3 个任务')
  assert.equal(project.starred, false)
  assert.deepEqual(project.stages.map((stage) => [stage.key, stage.name]), [['g1', '准备'], ['g2', '验收']])
  assert.equal(h.projectRepo.saves.length, 1)
  assert.equal(h.cardRepo.saves.length, 3)
  const first = h.cardRepo.saves.filter((card) => card.column === 'g1')
  assert.equal(first.length, 2)
  assert.ok(first[0] !== undefined && first[1] !== undefined && first[0].rank < first[1].rank)
  assert.equal(first[0].assignee, '甲')
  assert.equal(first[0].priority, 'high')
  assert.equal(first[0].subtasks.length, 1)
  assert.ok(first[0].subtasks[0]?.id.startsWith('s_new_'))
  assert.equal(first[1].priority, 'medium')
  assert.equal(first[0].done, false)
  assert.equal(first[0].createdAt, NOW)
  assert.equal(first[0].updatedAt, NOW)
})

test('POST /templates/create 空白项目：3 组 0 卡', async () => {
  const h = harness([])
  const result = await call(h.api, '/api/taskboard/templates/create', 'POST', { templateId: 'blank', name: '我的项目' })
  assert.equal(result.status, 200)
  const project = result.body['project'] as { name: string; stages: { key: string; name: string }[] }
  assert.equal(project.name, '我的项目')
  assert.deepEqual(project.stages.map((stage) => stage.key), ['g1', 'g2', 'g3'])
  assert.deepEqual(project.stages.map((stage) => stage.name), ['待办', '进行中', '待验收'])
  assert.equal(h.cardRepo.saves.length, 0)
})

test('POST /templates/create 写卡失败返回 500 write-failed，消息含项目与剩余卡数', async () => {
  const h = harness([])
  h.cardRepo.failOnSave = true
  const result = await call(h.api, '/api/taskboard/templates/create', 'POST', { templateId: 'demo' })
  assert.equal(result.status, 500)
  assert.equal(result.body['code'], 'write-failed')
  assert.match(String(result.body['message']), /示例模板/)
  assert.match(String(result.body['message']), /p_new/)
  assert.match(String(result.body['message']), /3 张卡片未写成/)
})
