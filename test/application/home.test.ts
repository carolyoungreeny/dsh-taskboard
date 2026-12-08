import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DomainError } from '../../src/domain/errors.js'
import type { CardEvent } from '../../src/domain/events.js'
import type { CardRepository, EventStore, ProjectRepository, TemplateRepository } from '../../src/domain/ports.js'
import { blankTemplate } from '../../src/domain/template.js'
import type { Card, Project, Template } from '../../src/domain/types.js'
import type { BoardDeps, Clock, IdSource } from '../../src/application/ports.js'
import { createCreateFromTemplate } from '../../src/application/use-cases/create-from-template.js'
import { createGetHome } from '../../src/application/use-cases/get-home.js'
import { createListBoard } from '../../src/application/use-cases/list-board.js'

const NOW = '2026-12-06T10:00:00+08:00'
const TODAY = '2026-12-06'

class Cards implements CardRepository {
  readonly rows = new Map<string, Card>()
  readonly saves: Card[] = []
  failOnSave = false
  constructor(seed: readonly Card[] = []) {
    for (const card of seed) this.rows.set(card.id, card)
  }
  async listAll(): Promise<readonly Card[]> { return [...this.rows.values()] }
  async listByProject(projectId: string): Promise<readonly Card[]> {
    return [...this.rows.values()].filter((card) => card.projectId === projectId)
  }
  async get(id: string): Promise<Card | null> { return this.rows.get(id) ?? null }
  async save(card: Card): Promise<void> {
    if (this.failOnSave) throw new Error('disk full')
    this.saves.push(card)
    this.rows.set(card.id, card)
  }
}

class Projects implements ProjectRepository {
  readonly rows = new Map<string, Project>()
  readonly saves: Project[] = []
  failOnSave = false
  constructor(seed: readonly Project[] = []) {
    for (const project of seed) this.rows.set(project.id, project)
  }
  async list(): Promise<readonly Project[]> { return [...this.rows.values()] }
  async get(id: string): Promise<Project | null> { return this.rows.get(id) ?? null }
  async save(project: Project): Promise<void> {
    if (this.failOnSave) throw new Error('disk full')
    this.saves.push(project)
    this.rows.set(project.id, project)
  }
}

class Templates implements TemplateRepository {
  constructor(readonly rows: readonly Template[]) {}
  async list(): Promise<readonly Template[]> { return this.rows }
}

class Events implements EventStore {
  readonly rows: CardEvent[] = []
  async append(event: CardEvent): Promise<void> { this.rows.push(event) }
  async listForCard(cardId: string): Promise<readonly CardEvent[]> { return this.rows.filter((row) => row.cardId === cardId) }
}

function fakeIds(): IdSource {
  let cards = 0
  let projects = 0
  let subtasks = 0
  return {
    cardId: () => `c_${String((cards += 1)).padStart(4, '0')}`,
    projectId: () => `p_${String((projects += 1)).padStart(4, '0')}`,
    subtaskId: () => `st_${String((subtasks += 1)).padStart(4, '0')}`,
    commentId: () => 'cm_0001',
  }
}

const clock: Clock = { now: () => NOW, today: () => TODAY }

function project(input: Partial<Project> & { id: string }): Project {
  return Object.freeze({
    name: input.id,
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    createdAt: '2026-12-01T09:00:00+08:00',
    archivedAt: null,
    stages: [{ key: 'g1', name: '待办' }],
    schemaVersion: 2,
    ...input,
  })
}

function card(input: Partial<Card> & { id: string }): Card {
  return Object.freeze({
    projectId: 'p_1',
    column: 'g1',
    rank: 'A',
    title: input.id,
    description: '',
    start: null,
    due: null,
    estimateMinutes: null,
    labels: [],
    subtasks: [],
    done: false,
    completedAt: null,
    priority: null,
    assignee: null,
    type: null,
    source: null,
    comments: [],
    createdAt: NOW,
    updatedAt: NOW,
    ...input,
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
        Object.freeze({ title: '任务一', description: '说明一', assignee: '甲', priority: 'urgent' as const, subtasks: Object.freeze(['子一', '子二']) }),
        Object.freeze({ title: '任务二', description: '', assignee: '乙', priority: 'medium' as const, subtasks: Object.freeze([]) }),
      ],
    }),
    Object.freeze({
      name: '验收',
      tasks: [
        Object.freeze({ title: '任务三', description: '', assignee: null, priority: null, subtasks: Object.freeze([]) }),
      ],
    }),
  ],
})

interface Harness {
  readonly cards: Cards
  readonly projects: Projects
  readonly templates: Templates
  readonly warnings: string[]
  readonly deps: BoardDeps
}

function harness(options: {
  readonly cards?: readonly Card[]
  readonly projects?: readonly Project[]
  readonly templates?: readonly Template[]
} = {}): Harness {
  const cards = new Cards(options.cards ?? [])
  const projects = new Projects(options.projects ?? [])
  const templates = new Templates(options.templates ?? [TEMPLATE])
  const warnings: string[] = []
  const deps: BoardDeps = {
    cards, projects, templates,
    events: new Events(),
    clock,
    ids: fakeIds(),
    warn: (message) => { warnings.push(message) },
  }
  return { cards, projects, templates, warnings, deps }
}

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => { throw new Error('预期操作被拒绝，但它成功了') },
    (reason: unknown) => reason,
  )
}

function expectCode(error: unknown, code: DomainError['code']): void {
  assert.ok(error instanceof DomainError, `应抛 DomainError，实际：${String(error)}`)
  assert.equal(error.code, code)
}

test('get-home：摘要排序、模板顺序与计数', async () => {
  const h = harness({
    projects: [
      project({ id: 'p_a', order: 0, description: '甲说明' }),
      project({ id: 'p_b', order: 1, starred: true }),
      project({ id: 'p_arch', order: 2, archivedAt: NOW }),
    ],
    cards: [
      card({ id: 'c_1', projectId: 'p_a', assignee: '甲', done: true, updatedAt: '2026-12-05T10:00:00+08:00' }),
      card({ id: 'c_2', projectId: 'p_a', assignee: '甲', updatedAt: '2026-12-02T10:00:00+08:00' }),
      card({ id: 'c_3', projectId: 'p_arch' }),
    ],
    templates: [TEMPLATE],
  })
  const view = await createGetHome(h.deps)()
  assert.equal(view.today, TODAY)
  assert.deepEqual(view.counts, { projects: 2, tasks: 2 })
  assert.deepEqual(view.projects.map((row) => row.id), ['p_b', 'p_a'])
  const first = view.projects[1]
  assert.deepEqual(
    first && [first.groups, first.total, first.done, first.members, first.updatedAt, first.description],
    [1, 2, 1, 1, '2026-12-05T10:00:00+08:00', '甲说明'],
  )
  assert.deepEqual(view.templates.map((row) => row.id), ['demo', 'blank'])
  assert.deepEqual(view.templates[0] && [view.templates[0].groups, view.templates[0].tasks], [2, 3])
  assert.equal(view.templates.at(-1)?.name, '空白项目')
})

test('get-home：无项目时给空摘要、内置空白模板与 0 计数', async () => {
  const h = harness({ templates: [] })
  const view = await createGetHome(h.deps)()
  assert.deepEqual(view.projects, [])
  assert.deepEqual(view.counts, { projects: 0, tasks: 0 })
  assert.deepEqual(view.templates.map((row) => row.id), ['blank'])
  assert.equal(createGetHome(h.deps) instanceof Function, true)
  assert.equal(blankTemplate().groups.length, 3)
})

test('list-board：progress rate 在 total=0 时为 0，project members 聚合', async () => {
  const h = harness({
    projects: [project({ id: 'p_1', description: '说明', starred: true })],
    cards: [card({ id: 'c_1', assignee: '甲', done: true }), card({ id: 'c_2', assignee: '甲' })],
  })
  const view = await createListBoard(h.deps)()
  assert.deepEqual(view.progress, { done: 1, total: 2, rate: 0.5 })
  assert.equal(view.project?.description, '说明')
  assert.deepEqual(view.project?.members, [{ name: '甲', count: 2 }])
  const empty = harness({ projects: [project({ id: 'p_1' })] })
  assert.deepEqual((await createListBoard(empty.deps)()).progress, { done: 0, total: 0, rate: 0 })
})

test('create-from-template：未知模板 404、非法名称 400，零写盘', async () => {
  const h = harness()
  const create = createCreateFromTemplate(h.deps)
  const unknown = await rejectionOf(create({ templateId: 'nope' }))
  expectCode(unknown, 'not-found')
  const empty = await rejectionOf(create({ templateId: 'demo', name: '  ' }))
  expectCode(empty, 'invalid-input')
  const long = await rejectionOf(create({ templateId: 'demo', name: 'x'.repeat(41) }))
  expectCode(long, 'invalid-input')
  assert.equal(h.projects.saves.length, 0)
  assert.equal(h.cards.saves.length, 0)
})

test('create-from-template：g1..gN、rank 组内递增、卡片字段与子任务 id', async () => {
  const h = harness()
  const result = await createCreateFromTemplate(h.deps)({ templateId: 'demo' })
  assert.equal(result.value.name, '示例模板')
  assert.equal(result.value.description, '2 组 · 3 个任务')
  assert.equal(result.value.starred, false)
  assert.deepEqual(result.value.stages.map((stage) => [stage.key, stage.name]), [['g1', '准备'], ['g2', '验收']])
  assert.equal(h.projects.saves.length, 1)
  assert.equal(h.cards.saves.length, 3)
  const group1 = h.cards.saves.filter((row) => row.column === 'g1')
  assert.equal(group1.length, 2)
  assert.ok(group1[0] !== undefined && group1[1] !== undefined && group1[0].rank < group1[1].rank)
  assert.equal(group1[0].title, '任务一')
  assert.equal(group1[0].description, '说明一')
  assert.equal(group1[0].assignee, '甲')
  assert.equal(group1[0].priority, 'urgent')
  assert.deepEqual(group1[0].subtasks.map((row) => row.id), ['st_0001', 'st_0002'])
  assert.deepEqual(group1[0].subtasks.map((row) => row.title), ['子一', '子二'])
  assert.equal(group1[0].done, false)
  assert.equal(group1[0].createdAt, NOW)
  assert.equal(group1[0].updatedAt, NOW)
  assert.equal(group1[1].priority, 'medium')
  assert.equal(h.cards.saves[2]?.column, 'g2')
})

test('create-from-template：空白项目、自定义名称与项目数轮转颜色', async () => {
  const h = harness({ projects: [project({ id: 'p_existing' })] })
  const result = await createCreateFromTemplate(h.deps)({ templateId: 'blank', name: '新项目' })
  assert.equal(result.value.name, '新项目')
  assert.equal(result.value.order, 1)
  assert.equal(result.value.color, '#22B8A6')
  assert.deepEqual(result.value.stages.map((stage) => stage.key), ['g1', 'g2', 'g3'])
  assert.equal(h.cards.saves.length, 0)
})

test('create-from-template：写卡失败抛 write-failed，消息含项目与未写成卡数', async () => {
  const h = harness()
  h.cards.failOnSave = true
  const error = await rejectionOf(createCreateFromTemplate(h.deps)({ templateId: 'demo' }))
  expectCode(error, 'write-failed')
  assert.match((error as Error).message, /示例模板/)
  assert.match((error as Error).message, /p_0001/)
  assert.match((error as Error).message, /3 张卡片未写成/)
  assert.equal(h.projects.saves.length, 1)
  assert.equal(h.cards.saves.length, 0)
  assert.equal(h.warnings.length, 1)
})

test('create-from-template：项目文件写失败也抛 write-failed', async () => {
  const h = harness()
  h.projects.failOnSave = true
  const error = await rejectionOf(createCreateFromTemplate(h.deps)({ templateId: 'demo' }))
  expectCode(error, 'write-failed')
  assert.equal(h.cards.saves.length, 0)
})
