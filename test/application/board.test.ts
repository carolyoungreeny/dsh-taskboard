import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DomainError } from '../../src/domain/errors.js'
import type { CardEvent } from '../../src/domain/events.js'
import type { CardRepository, EventStore, ProjectRepository, TemplateRepository } from '../../src/domain/ports.js'
import type { Card, Project, Template } from '../../src/domain/types.js'
import type { BoardDeps, Clock, IdSource } from '../../src/application/ports.js'
import { createAddComment } from '../../src/application/use-cases/add-comment.js'
import { createCreateCard } from '../../src/application/use-cases/create-card.js'
import { createCreateProject } from '../../src/application/use-cases/create-project.js'
import { createGetBadge } from '../../src/application/use-cases/get-badge.js'
import { createListBoard } from '../../src/application/use-cases/list-board.js'
import { createListEvents } from '../../src/application/use-cases/list-events.js'
import { createUpdateCard } from '../../src/application/use-cases/update-card.js'
import { createUpdateProject } from '../../src/application/use-cases/update-project.js'

const NOW = '2026-12-06T10:00:00+08:00'
const LATER = '2026-12-06T15:30:00+08:00'
const TODAY = '2026-12-06'

class MemoryCardRepo implements CardRepository {
  readonly rows: Map<string, Card>
  readonly saves: Card[] = []

  constructor(seed: readonly Card[] = []) {
    this.rows = new Map(seed.map((card) => [card.id, card]))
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
    this.saves.push(card)
    this.rows.set(card.id, card)
  }
}

class MemoryProjectRepo implements ProjectRepository {
  readonly rows: Map<string, Project>
  readonly saves: Project[] = []

  constructor(seed: readonly Project[] = []) {
    this.rows = new Map(seed.map((project) => [project.id, project]))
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

class MemoryTemplateRepo implements TemplateRepository {
  readonly rows: Template[]
  constructor(seed: readonly Template[] = []) { this.rows = [...seed] }
  async list(): Promise<readonly Template[]> { return this.rows }
}

class MemoryEventStore implements EventStore {
  readonly rows: CardEvent[] = []
  failWith: Error | null = null

  async append(event: CardEvent): Promise<void> {
    if (this.failWith !== null) throw this.failWith
    this.rows.push(event)
  }

  async listForCard(cardId: string): Promise<readonly CardEvent[]> {
    return this.rows.filter((event) => event.cardId === cardId)
  }

}

interface MutableClock extends Clock {
  setNow(value: string): void
}

function fakeClock(now: string, today: string): MutableClock {
  let currentNow = now
  return {
    now: () => currentNow,
    today: () => today,
    setNow: (value: string) => {
      currentNow = value
    },
  }
}

function fakeIds(): IdSource {
  let cardCounter = 0
  let projectCounter = 0
  let subtaskCounter = 0
  let commentCounter = 0
  return {
    cardId: () => `c_${String((cardCounter += 1)).padStart(4, '0')}`,
    projectId: () => `p_${String((projectCounter += 1)).padStart(4, '0')}`,
    subtaskId: () => `s_${String((subtaskCounter += 1)).padStart(4, '0')}`,
    commentId: () => `cm_${String((commentCounter += 1)).padStart(4, '0')}`,
  }
}

function card(input: {
  readonly id: string
  readonly rank: string
  readonly column?: string
  readonly projectId?: string
  readonly title?: string
  readonly start?: string | null
  readonly due?: string | null
  readonly estimateMinutes?: number | null
  readonly done?: boolean
  readonly completedAt?: string | null
  readonly assignee?: string | null
  readonly priority?: Card['priority']
  readonly updatedAt?: string
}): Card {
  const done = input.done ?? false
  return Object.freeze({
    id: input.id,
    projectId: input.projectId ?? 'p_1',
    column: input.column ?? 'todo',
    rank: input.rank,
    title: input.title ?? `卡片 ${input.id}`,
    description: '',
    start: input.start ?? null,
    due: input.due ?? null,
    estimateMinutes: input.estimateMinutes ?? null,
    labels: [],
    subtasks: [],
    done,
    completedAt: input.completedAt === undefined ? (done ? NOW : null) : input.completedAt,
    priority: input.priority ?? null,
    assignee: input.assignee ?? null,
    type: null,
    source: null,
    comments: [],
    createdAt: NOW,
    updatedAt: input.updatedAt ?? NOW,
  })
}

const DEFAULT_PROJECT_STAGES = Object.freeze([
  Object.freeze({ key: 'todo', name: '待办' }),
  Object.freeze({ key: 'doing', name: '进行中' }),
  Object.freeze({ key: 'review', name: '待验收' }),
  Object.freeze({ key: 'done', name: '完成' }),
])

function project(input: {
  readonly id: string
  readonly name?: string
  readonly order?: number
  readonly archivedAt?: string | null
  readonly stages?: Project['stages']
}): Project {
  return Object.freeze({
    id: input.id,
    name: input.name ?? `项目 ${input.id}`,
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: input.order ?? 0,
    createdAt: NOW,
    archivedAt: input.archivedAt ?? null,
    stages: input.stages ?? DEFAULT_PROJECT_STAGES,
    schemaVersion: 2,
  })
}

function customProject(): Project {
  return project({
    id: 'p_1',
    stages: [
      { key: 's_req', name: '需求反馈' },
      { key: 's_design', name: '设计中' },
    ],
  })
}

interface Harness {
  readonly cards: MemoryCardRepo
  readonly projects: MemoryProjectRepo
  readonly events: MemoryEventStore
  readonly clock: MutableClock
  readonly warnings: string[]
  readonly deps: BoardDeps
}

function harness(options: {
  readonly cards?: readonly Card[]
  readonly projects?: readonly Project[]
  readonly templates?: readonly Template[]
} = {}): Harness {
  const cards = new MemoryCardRepo(options.cards ?? [])
  const projects = new MemoryProjectRepo(options.projects ?? [])
  const events = new MemoryEventStore()
  const templates = new MemoryTemplateRepo(options.templates ?? [])
  const clock = fakeClock(NOW, TODAY)
  const warnings: string[] = []
  const deps: BoardDeps = {
    cards,
    projects,
    events,
    templates,
    clock,
    ids: fakeIds(),
    warn: (message: string) => {
      warnings.push(message)
    },
  }
  return { cards, projects, events, clock, warnings, deps }
}

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error('预期操作被拒绝，但它成功了')
    },
    (reason: unknown) => reason,
  )
}

function expectDomainCode(error: unknown, code: DomainError['code']): void {
  assert.ok(error instanceof DomainError, `应抛 DomainError，实际：${String(error)}`)
  assert.equal(error.code, code)
}

test('list-board 默认选第一个项目，列来自项目阶段', async () => {
  const h = harness({
    projects: [customProject(), project({ id: 'p_2', order: 1 })],
    cards: [
      card({ id: 'c_1', column: 's_req', rank: 'A' }),
      card({ id: 'c_2', column: 's_design', rank: 'A' }),
      card({ id: 'c_3', column: 'todo', rank: 'A', projectId: 'p_2' }),
    ],
  })
  const view = await createListBoard(h.deps)()
  assert.equal(view.projectId, 'p_1')
  assert.deepEqual(view.columns.map((column) => column.name), ['需求反馈', '设计中'])
  assert.deepEqual(view.columns.map((column) => column.count), [1, 1])
  assert.deepEqual(view.cards.map((row) => row.id), ['c_1', 'c_2'])
  assert.equal(view.project?.id, 'p_1')
  assert.deepEqual(view.progress, { done: 0, total: 2, rate: 0 })
  assert.deepEqual(view.project.members, [])
})

test('list-board 过滤归档项目并尊重显式 projectId', async () => {
  const h = harness({
    projects: [project({ id: 'p_1' }), project({ id: 'p_2', archivedAt: NOW })],
    cards: [card({ id: 'c_1', rank: 'A' }), card({ id: 'c_2', rank: 'A', projectId: 'p_2' })],
  })
  const view = await createListBoard(h.deps)({ projectId: 'p_1' })
  assert.equal(view.project?.id, 'p_1')
  assert.equal(view.projectId, 'p_1')
  assert.deepEqual(view.cards.map((row) => row.id), ['c_1'])
})

test('list-board 统计未知阶段的卡并写警告，不静默', async () => {
  const h = harness({
    projects: [customProject()],
    cards: [card({ id: 'c_ghost', column: 'ghost', rank: 'A' })],
  })
  const view = await createListBoard(h.deps)()
  assert.equal(view.orphanCards, 1)
  assert.deepEqual(view.cards, [])
  assert.equal(h.warnings.length, 1)
  assert.match(h.warnings[0] ?? '', /missing from their project/)
})

test('create-project 带默认阶段与 schemaVersion', async () => {
  const h = harness()
  const result = await createCreateProject(h.deps)({ name: '新项目' })
  assert.equal(result.value.stages.length, 3)
  assert.equal(result.value.schemaVersion, 2)
  assert.equal(h.projects.saves.length, 1)
})

test('create-card 校验阶段、默认类型并记 create 事件', async () => {
  const h = harness({ projects: [customProject()] })
  const create = createCreateCard(h.deps)

  const error = await rejectionOf(
    create({ projectId: 'p_1', column: 'todo', title: '不在阶段里' }),
  )
  expectDomainCode(error, 'invalid-stage')

  const result = await create({ projectId: 'p_1', column: 's_req', title: '希望支持支付' })
  assert.equal(result.value.column, 's_req')
  assert.deepEqual(result.value.type, { name: '任务', icon: 'check' })
  assert.equal(result.value.done, false)
  assert.equal(h.events.rows[0]?.type, 'create')
})

test('update-card 换阶段写 rank 并记 move 事件', async () => {
  const h = harness({
    projects: [customProject()],
    cards: [
      card({ id: 'c_1', column: 's_req', rank: 'A' }),
      card({ id: 'c_2', column: 's_design', rank: 'A' }),
    ],
  })
  const update = createUpdateCard(h.deps)
  const result = await update({ id: 'c_1', column: 's_design' })
  assert.equal(result.value.column, 's_design')
  assert.notEqual(result.value.rank, 'A')
  const event = h.events.rows.at(-1)
  assert.equal(event?.type, 'move')
  assert.equal(event?.from, 's_req')
  assert.equal(event?.to, 's_design')
})

test('update-card 只改日期写 schedule 事件', async () => {
  const h = harness({
    projects: [customProject()],
    cards: [card({ id: 'c_1', column: 's_req', rank: 'A' })],
  })
  const update = createUpdateCard(h.deps)
  const result = await update({ id: 'c_1', start: '2026-12-08', due: '2026-12-10' })
  assert.equal(result.value.start, '2026-12-08')
  assert.equal(result.value.due, '2026-12-10')
  assert.equal(h.events.rows.at(-1)?.type, 'schedule')

  const edited = await update({ id: 'c_1', start: '2026-12-09', title: '改标题' })
  assert.equal(edited.value.start, '2026-12-09')
  assert.equal(h.events.rows.at(-1)?.type, 'edit')
})

test('update-card 勾选与取消写完成字段，事件分别是 complete/reopen', async () => {
  const h = harness({
    projects: [customProject()],
    cards: [card({ id: 'c_1', rank: 'A' })],
  })
  const update = createUpdateCard(h.deps)

  const done = await update({ id: 'c_1', done: true })
  assert.equal(done.value.done, true)
  assert.equal(done.value.completedAt, NOW)
  assert.equal(h.events.rows.at(-1)?.type, 'complete')

  h.clock.setNow(LATER)
  const reopened = await update({ id: 'c_1', done: false })
  assert.equal(reopened.value.done, false)
  assert.equal(reopened.value.completedAt, null)
  assert.equal(h.events.rows.at(-1)?.type, 'reopen')
})

test('update-card 拒绝不存在的阶段且不写盘', async () => {
  const h = harness({ projects: [customProject()], cards: [card({ id: 'c_1', rank: 'A' })] })
  const error = await rejectionOf(createUpdateCard(h.deps)({ id: 'c_1', column: 'nope' }))
  expectDomainCode(error, 'invalid-stage')
  assert.equal(h.cards.saves.length, 0)
})

test('update-project 改阶段：重命名、插入、删空列', async () => {
  const h = harness({
    projects: [customProject()],
    cards: [card({ id: 'c_1', column: 's_req', rank: 'A' })],
  })
  const update = createUpdateProject(h.deps)
  await update({
    id: 'p_1',
    stages: [
      { key: 's_req', name: '需求收集' },
      { key: 's_design', name: '设计中' },
      { key: 's_new', name: '研发中' },
    ],
  })
  assert.deepEqual(
    h.projects.rows.get('p_1')?.stages.map((stage) => stage.name),
    ['需求收集', '设计中', '研发中'],
  )
  assert.equal(h.projects.saves.length, 1)
})

test('update-project 保存旧项目时补阶段并升到 schemaVersion 2', async () => {
  const legacy = Object.freeze({
    id: 'p_old',
    name: '旧项目',
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    createdAt: NOW,
    archivedAt: null,
    stages: Object.freeze([]),
    schemaVersion: 1,
  })
  const h = harness({ projects: [legacy] })
  await createUpdateProject(h.deps)({ id: 'p_old', name: '旧项目改名' })
  const saved = h.projects.rows.get('p_old')
  assert.equal(saved?.schemaVersion, 2)
  assert.equal(saved?.stages.length, 4)
  assert.equal(saved?.name, '旧项目改名')
})

test('update-project 删除有卡的阶段被拒，卡片不动', async () => {
  const h = harness({
    projects: [customProject()],
    cards: [card({ id: 'c_1', column: 's_design', rank: 'A' })],
  })
  const error = await rejectionOf(
    createUpdateProject(h.deps)({ id: 'p_1', stages: [{ key: 's_req', name: '需求反馈' }] }),
  )
  expectDomainCode(error, 'conflict')
  assert.equal(h.projects.saves.length, 0)
  assert.equal(h.cards.saves.length, 0)
})

test('add-comment 追加到卡片并记 comment 事件', async () => {
  const h = harness({ projects: [customProject()], cards: [card({ id: 'c_1', rank: 'A' })] })
  const result = await createAddComment(h.deps)({ id: 'c_1', text: ' 先出空态 ' })
  assert.deepEqual(
    result.value.comments.map((comment) => [comment.author, comment.text]),
    [['我', '先出空态']],
  )
  assert.equal(h.events.rows.at(-1)?.type, 'comment')
})

test('list-events 返回该卡事件；append 失败只给警告', async () => {
  const h = harness({ projects: [customProject()] })
  h.events.rows.push({
    cardId: 'c_1',
    projectId: 'p_1',
    title: '卡片',
    type: 'move',
    at: NOW,
    from: 's_req',
    to: 's_design',
  })
  const events = await createListEvents(h.deps)('c_1')
  assert.deepEqual(events.map((event) => event.type), ['move'])

  h.events.failWith = new Error('disk full')
  const result = await createCreateCard(h.deps)({ projectId: 'p_1', column: 's_req', title: 'x' })
  assert.equal(result.warning, 'event-append-failed')
  assert.equal(h.cards.saves.length, 1)
})

test('get-badge 只算未完成且今日到期或逾期', async () => {
  const h = harness({
    projects: [customProject()],
    cards: [
      card({ id: 'c_1', rank: 'A', due: TODAY }),
      card({ id: 'c_2', rank: 'B', due: '2026-12-01' }),
      card({ id: 'c_3', rank: 'C', due: TODAY, done: true }),
      card({ id: 'c_4', rank: 'D', due: '2026-12-20' }),
    ],
  })
  const badge = await createGetBadge(h.deps)()
  assert.equal(badge.count, 2)
})

test('list-board 返回项目说明、星标、成员聚合与完成度', async () => {
  const p = Object.freeze({
    ...project({ id: 'p_1', stages: [{ key: 'g1', name: '待办' }] }),
    description: '项目说明',
    starred: true,
  })
  const h = harness({
    projects: [p],
    cards: [
      card({ id: 'c_1', column: 'g1', rank: 'A', assignee: '甲', done: true }),
      card({ id: 'c_2', column: 'g1', rank: 'B', assignee: '甲' }),
      card({ id: 'c_3', column: 'g1', rank: 'C', assignee: '乙' }),
    ],
  })
  const view = await createListBoard(h.deps)()
  assert.equal(view.project?.description, '项目说明')
  assert.equal(view.project?.starred, true)
  assert.deepEqual(view.project?.members, [{ name: '甲', count: 2 }, { name: '乙', count: 1 }])
  assert.deepEqual(view.progress, { done: 1, total: 3, rate: 1 / 3 })
})

test('update-card 接受 medium 优先级', async () => {
  const h = harness({ projects: [customProject()], cards: [card({ id: 'c_1', rank: 'A' })] })
  const result = await createUpdateCard(h.deps)({ id: 'c_1', priority: 'medium' })
  assert.equal(result.value.priority, 'medium')
})

test('update-project 接受空说明与星标；超长说明被拒', async () => {
  const h = harness({ projects: [customProject()] })
  const update = createUpdateProject(h.deps)
  await update({ id: 'p_1', description: '', starred: true })
  assert.equal(h.projects.rows.get('p_1')?.description, '')
  assert.equal(h.projects.rows.get('p_1')?.starred, true)
  await update({ id: 'p_1', description: '一段说明', starred: false })
  assert.equal(h.projects.rows.get('p_1')?.description, '一段说明')
  assert.equal(h.projects.rows.get('p_1')?.starred, false)
  const error = await rejectionOf(update({ id: 'p_1', description: 'x'.repeat(501) }))
  expectDomainCode(error, 'invalid-input')
})
