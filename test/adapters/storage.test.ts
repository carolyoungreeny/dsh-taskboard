import assert from 'node:assert/strict'
import { test } from 'node:test'
import { access, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CardEvent } from '../../src/domain/events.js'
import type { Card, Project } from '../../src/domain/types.js'
import type { CardRepository, EventStore, ProjectRepository } from '../../src/domain/ports.js'
import { createConfig, type TaskboardConfig } from '../../src/adapters/out/config.js'
import { createCardRepository } from '../../src/adapters/out/card-repo.js'
import { createProjectRepository } from '../../src/adapters/out/project-repo.js'
import { createEventStore } from '../../src/adapters/out/event-store.js'
import { createIndexWriter, type IndexWriter } from '../../src/adapters/out/index-cache.js'
import { createTempBoard, type TempBoard } from '../support/fake-fs.js'

const NOW = '2026-12-06T10:00:00+08:00'

function card(input: {
  readonly id: string
  readonly projectId: string
  readonly rank: string
  readonly column?: string
  readonly title?: string
  readonly done?: boolean
}): Card {
  const done = input.done ?? false
  return Object.freeze({
    id: input.id,
    projectId: input.projectId,
    column: input.column ?? 'todo',
    rank: input.rank,
    title: input.title ?? `卡片 ${input.id}`,
    description: '描述',
    start: null,
    due: null,
    estimateMinutes: null,
    labels: ['工作'],
    subtasks: [{ id: 's_1', title: '子任务', done: true }],
    done,
    completedAt: done ? NOW : null,
    priority: null,
    assignee: null,
    type: { name: '任务', icon: 'check' },
    source: null,
    comments: [],
    createdAt: NOW,
    updatedAt: NOW,
  })
}

function project(input: { readonly id: string; readonly name?: string; readonly stages?: Project['stages'] }): Project {
  return Object.freeze({
    id: input.id,
    name: input.name ?? `项目 ${input.id}`,
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    createdAt: NOW,
    archivedAt: null,
    stages: input.stages ?? [
      { key: 'todo', name: '待办' },
      { key: 'doing', name: '进行中' },
    ],
    schemaVersion: 2,
  })
}

interface StorageHarness {
  readonly board: TempBoard
  readonly boardRoot: string
  readonly config: TaskboardConfig
  readonly cards: CardRepository
  readonly projects: ProjectRepository
  readonly events: EventStore
  readonly index: IndexWriter
}

function setup(): StorageHarness {
  const board = createTempBoard()
  const boardRoot = join(board.root, 'board')
  const config = createConfig({ boardRoot }, { workspaceRoot: board.root })
  return {
    board,
    boardRoot,
    config,
    cards: createCardRepository(board.fs, config),
    projects: createProjectRepository(board.fs, config),
    events: createEventStore(board.fs, config),
    index: createIndexWriter(board.fs, config),
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

function idsOf(rows: readonly { readonly id: string }[]): readonly string[] {
  return rows.map((row) => row.id).sort()
}

test('card-repo：一张卡一个文件，读写字段完整', async () => {
  const h = setup()
  const c1 = card({ id: 'c_1', projectId: 'p_a', rank: 'A', title: '中文标题' })
  const c2 = card({ id: 'c_2', projectId: 'p_b', rank: 'A', done: true })
  await h.cards.save(c1)
  await h.cards.save(c2)

  assert.equal(await exists(join(h.boardRoot, 'cards', 'p_a', 'c_1.md')), true)
  assert.deepEqual(idsOf(await h.cards.listByProject('p_a')), ['c_1'])
  assert.deepEqual(idsOf(await h.cards.listAll()), ['c_1', 'c_2'])
  assert.deepEqual(await h.cards.get('c_2'), c2)
  assert.equal(h.board.fs.policies.every((policy) => policy.mode === 'workspace-write'), true)
})

test('card-repo：损坏文件被跳过，不影响其他卡片', async () => {
  const h = setup()
  await h.cards.save(card({ id: 'c_ok', projectId: 'p_a', rank: 'A' }))
  const folder = join(h.boardRoot, 'cards', 'p_a')
  await writeFile(join(folder, 'broken.md'), 'not a card', 'utf8')
  const skipped: string[] = []
  const cards = createCardRepository(h.board.fs, h.config, {
    onSkip: (message: string) => skipped.push(message),
  })
  assert.deepEqual(idsOf(await cards.listByProject('p_a')), ['c_ok'])
  assert.equal(skipped.length, 1)
})

test('project-repo：阶段按顺序读回', async () => {
  const h = setup()
  const p = project({
    id: 'p_1',
    stages: [
      { key: 's_req', name: '需求反馈' },
      { key: 's_design', name: '设计中' },
    ],
  })
  await h.projects.save(p)
  assert.deepEqual(await h.projects.get('p_1'), p)
  assert.deepEqual((await h.projects.list()).map((row) => row.id), ['p_1'])
})

test('event-store：追加后可读回，同秒冲突自动加后缀', async () => {
  const h = setup()
  const event = (type: CardEvent['type']): CardEvent => ({
    cardId: 'c_1',
    projectId: 'p_1',
    title: '卡片',
    type,
    at: NOW,
    from: 'todo',
    to: 'doing',
  })
  await h.events.append(event('move'))
  await h.events.append(event('edit'))
  await h.events.append(event('complete'))
  const rows = await h.events.listForCard('c_1')
  // Same-second events have no finer timestamp; the reader orders by name,
  // so assert the set rather than an invented sequence.
  assert.deepEqual(rows.map((row) => row.type).sort(), ['complete', 'edit', 'move'])
  assert.equal((await h.events.listForCard('c_other')).length, 0)

  const dayDir = join(h.boardRoot, 'events', '2026-12-06')
  assert.equal((await readdir(dayDir)).length, 3)
})

test('index-cache：写出派生快照，含版本、卡片与项目', async () => {
  const h = setup()
  await h.index.write([card({ id: 'c_1', projectId: 'p_1', rank: 'A' })], [project({ id: 'p_1' })])
  const snapshot = JSON.parse(await readFile(h.config.indexPath, 'utf8')) as {
    version: number
    cards: { id: string }[]
    projects: { id: string }[]
  }
  assert.equal(snapshot.version, 1)
  assert.deepEqual(snapshot.cards.map((row) => row.id), ['c_1'])
  assert.deepEqual(snapshot.projects.map((row) => row.id), ['p_1'])
})
