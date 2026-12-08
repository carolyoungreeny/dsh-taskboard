import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectMembers, sortProjectSummaries, summarizeProject, summaryOf } from '../../src/domain/project.js'
import type { ProjectSummary } from '../../src/domain/project.js'
import type { Card, Project } from '../../src/domain/types.js'

const CREATED = '2026-12-01T09:00:00+08:00'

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
    createdAt: CREATED,
    updatedAt: CREATED,
    ...input,
  })
}

function project(input: Partial<Project> & { id: string }): Project {
  return Object.freeze({
    name: input.id,
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    createdAt: CREATED,
    archivedAt: null,
    stages: [{ key: 'g1', name: '一' }, { key: 'g2', name: '二' }],
    schemaVersion: 2,
    ...input,
  })
}

function summary(input: Partial<ProjectSummary> & { id: string }): ProjectSummary {
  return Object.freeze({
    name: input.id,
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    groups: 0,
    total: 0,
    done: 0,
    members: 0,
    updatedAt: CREATED,
    rate: 0,
    ...input,
  })
}

test('summarizeProject：分组数、总数、完成数、执行人去重、更新时间取 max、完成率', () => {
  const p = project({ id: 'p_1', stages: [{ key: 'g1', name: '一' }, { key: 'g2', name: '二' }, { key: 'g3', name: '三' }] })
  const stats = summarizeProject(p, [
    card({ id: 'c_1', assignee: '甲', done: true, updatedAt: '2026-12-03T10:00:00+08:00' }),
    card({ id: 'c_2', assignee: '甲' }),
    card({ id: 'c_3', assignee: '乙', updatedAt: '2026-12-05T10:00:00+08:00' }),
    card({ id: 'c_4', assignee: ' ' }),
    card({ id: 'other', projectId: 'p_2', done: true }),
  ])
  assert.deepEqual(stats, {
    groups: 3,
    total: 4,
    done: 1,
    members: 2,
    updatedAt: '2026-12-05T10:00:00+08:00',
    rate: 0.25,
  })
})

test('summarizeProject：旧项目回退四列；空项目 rate=0 且 updatedAt 为项目创建时间', () => {
  const legacy = project({ id: 'p_old', stages: [] })
  assert.deepEqual(summarizeProject(legacy, []), {
    groups: 4, total: 0, done: 0, members: 0, updatedAt: CREATED, rate: 0,
  })
  assert.deepEqual(summarizeProject(project({ id: 'p_1' }), []), {
    groups: 2, total: 0, done: 0, members: 0, updatedAt: CREATED, rate: 0,
  })
})

test('projectMembers：数量倒序、名字升序，忽略空执行人', () => {
  assert.deepEqual(
    projectMembers([
      card({ id: 'c_1', assignee: '乙' }),
      card({ id: 'c_2', assignee: '甲' }),
      card({ id: 'c_3', assignee: '甲' }),
      card({ id: 'c_4', assignee: ' ' }),
      card({ id: 'c_5', assignee: null }),
    ]),
    [{ name: '甲', count: 2 }, { name: '乙', count: 1 }],
  )
})

test('sortProjectSummaries：星标倒序 → updatedAt 倒序 → order 升序', () => {
  const rows = [
    summary({ id: 'p_old', updatedAt: '2026-12-02T10:00:00+08:00', order: 0 }),
    summary({ id: 'p_star_old', starred: true, updatedAt: '2026-12-01T10:00:00+08:00', order: 2 }),
    summary({ id: 'p_star_new', starred: true, updatedAt: '2026-12-05T10:00:00+08:00', order: 1 }),
    summary({ id: 'p_same_a', updatedAt: '2026-12-03T10:00:00+08:00', order: 3 }),
    summary({ id: 'p_same_b', updatedAt: '2026-12-03T10:00:00+08:00', order: 1 }),
  ]
  assert.deepEqual(
    sortProjectSummaries(rows).map((row) => row.id),
    ['p_star_new', 'p_star_old', 'p_same_b', 'p_same_a', 'p_old'],
  )
})

test('summaryOf 携带项目身份字段与派生值', () => {
  const row = summaryOf(project({ id: 'p_1', name: '项目', description: '说明', starred: true, order: 7 }), [])
  assert.equal(row.name, '项目')
  assert.equal(row.description, '说明')
  assert.equal(row.starred, true)
  assert.equal(row.order, 7)
  assert.equal(row.rate, 0)
  assert.equal(row.groups, 2)
})
