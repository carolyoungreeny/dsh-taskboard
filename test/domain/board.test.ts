import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardsInStage, sortByRank, stageCounts, stageOrder, visualOrder } from '../../src/domain/board.js'
import type { Card, Stage } from '../../src/domain/types.js'

const NOW = '2026-12-06T10:00:00+08:00'

const STAGES: readonly Stage[] = [
  { key: 's_a', name: '需求反馈' },
  { key: 's_b', name: '设计中' },
]

function card(input: {
  id: string
  column?: string
  rank: string
  done?: boolean
  title?: string
}): Card {
  return Object.freeze({
    id: input.id,
    projectId: 'p_1',
    column: input.column ?? 's_a',
    rank: input.rank,
    title: input.title ?? `卡片 ${input.id}`,
    description: '',
    start: null,
    due: null,
    estimateMinutes: null,
    labels: [],
    subtasks: [],
    done: input.done ?? false,
    completedAt: input.done === true ? NOW : null,
    priority: null,
    assignee: null,
    type: null,
    source: null,
    comments: [],
    createdAt: NOW,
    updatedAt: NOW,
  })
}

test('sortByRank 按 rank 升序，同 rank 用 id 稳定排序', () => {
  const rows = sortByRank([
    card({ id: 'c_2', rank: 'B' }),
    card({ id: 'c_1', rank: 'B' }),
    card({ id: 'c_3', rank: 'A' }),
  ])
  assert.deepEqual(rows.map((row) => row.id), ['c_3', 'c_1', 'c_2'])
})

test('stageOrder 未完成在前、已完成沉底，各自按 rank', () => {
  const rows = stageOrder([
    card({ id: 'c_done', rank: 'A', done: true }),
    card({ id: 'c_2', rank: 'C' }),
    card({ id: 'c_1', rank: 'B' }),
  ])
  assert.deepEqual(rows.map((row) => row.id), ['c_1', 'c_2', 'c_done'])
})

test('cardsInStage 只取该阶段并排序', () => {
  const rows = cardsInStage(
    [
      card({ id: 'c_1', column: 's_a', rank: 'B' }),
      card({ id: 'c_2', column: 's_b', rank: 'A' }),
      card({ id: 'c_3', column: 's_a', rank: 'A' }),
    ],
    's_a',
  )
  assert.deepEqual(rows.map((row) => row.id), ['c_3', 'c_1'])
})

test('visualOrder 按阶段顺序串起来', () => {
  const rows = visualOrder(
    [
      card({ id: 'c_b', column: 's_b', rank: 'A' }),
      card({ id: 'c_a1', column: 's_a', rank: 'B' }),
      card({ id: 'c_a2', column: 's_a', rank: 'A' }),
    ],
    STAGES,
  )
  assert.deepEqual(rows.map((row) => row.id), ['c_a2', 'c_a1', 'c_b'])
})

test('stageCounts 只统计已知阶段', () => {
  const counts = stageCounts(
    [
      card({ id: 'c_1', column: 's_a', rank: 'A' }),
      card({ id: 'c_2', column: 's_a', rank: 'B' }),
      card({ id: 'c_3', column: 's_b', rank: 'A' }),
      card({ id: 'c_4', column: 'legacy', rank: 'A' }),
    ],
    STAGES,
  )
  assert.deepEqual(counts, { s_a: 2, s_b: 1 })
})
