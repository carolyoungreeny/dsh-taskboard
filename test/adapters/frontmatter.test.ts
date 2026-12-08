import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseCard, parseProject, serializeCard, serializeProject } from '../../src/adapters/out/frontmatter.js'
import type { Card, Project } from '../../src/domain/types.js'

const NOW = '2026-12-06T10:00:00+08:00'

function card(overrides: Partial<Card> = {}): Card {
  return Object.freeze({
    id: 'c_1',
    projectId: 'p_1',
    column: 's_req',
    rank: 'A',
    title: '标题: 带冒号',
    description: '第一行\n第二行',
    start: '2026-12-20',
    due: '2026-12-24',
    estimateMinutes: 90,
    labels: ['工作', '家庭'],
    subtasks: [
      { id: 's_1', title: '复现', done: true },
      { id: 's_2', title: '定位', done: false },
    ],
    done: false,
    completedAt: null,
    priority: 'high',
    assignee: '凯',
    type: { name: '需求', icon: 'check' },
    source: { name: '运营建议', icon: 'person' },
    comments: [
      { id: 'cm_1', author: '我', at: NOW, text: '先出空态' },
      { id: 'cm_2', author: '我', at: NOW, text: '多行\n评论' },
    ],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  })
}

test('卡片 round-trip 保留全部字段与多行正文', () => {
  const original = card()
  const text = serializeCard(original)
  const parsed = parseCard(text)
  assert.deepEqual(parsed, original)
})

test('done / completedAt / 徽标可读回', () => {
  const done = card({ done: true, completedAt: NOW })
  assert.equal(parseCard(serializeCard(done))?.done, true)
  assert.equal(parseCard(serializeCard(done))?.completedAt, NOW)

  const cleared = card({ type: null, source: null, priority: null, assignee: null })
  const parsed = parseCard(serializeCard(cleared))
  assert.equal(parsed?.type, null)
  assert.equal(parsed?.source, null)
  assert.equal(parsed?.priority, null)
  assert.equal(parsed?.assignee, null)
})

test('旧卡片缺 done / type 时按旧列与默认类型补齐', () => {
  const legacy = [
    '---',
    'id: "c_legacy"',
    'projectId: "p_1"',
    'column: "done"',
    'rank: "A"',
    'title: "旧卡"',
    'due: null',
    'labels: []',
    'createdAt: "2026-12-06T10:00:00+08:00"',
    'updatedAt: "2026-12-06T10:00:00+08:00"',
    'completedAt: "2026-12-06T10:00:00+08:00"',
    'doingSince: null',
    'subtasks: []',
    '---',
    '',
    '旧正文',
    '',
  ].join('\n')
  const parsed = parseCard(legacy)
  assert.ok(parsed !== null)
  assert.equal(parsed.done, true)
  assert.deepEqual(parsed.type, { name: '任务', icon: 'check' })
  assert.deepEqual(parsed.comments, [])
  assert.equal(parsed.priority, null)
  assert.equal(parsed.start, null)
  assert.equal(parsed.estimateMinutes, null)
  assert.equal(parsed.description, '旧正文')
})

test('畸形 frontmatter 返回 null', () => {
  assert.equal(parseCard('no frontmatter'), null)
  assert.equal(parseCard('---\nid: "c_1"\n---\n'), null)
  assert.equal(parseCard('---\nid: "c_1"\nsubtasks:\n  - bad\n---\n'), null)
})

test('项目 round-trip 保留阶段顺序与 schemaVersion', () => {
  const project: Project = Object.freeze({
    id: 'p_1',
    name: '线上商城需求管理',
    color: '#3D7BF7',
    description: '一行说明\n第二行：带冒号',
    starred: true,
    order: 2,
    createdAt: NOW,
    archivedAt: null,
    stages: [
      { key: 's_req', name: '需求反馈' },
      { key: 's_design', name: '设计中' },
      { key: 's_dev', name: '研发中' },
    ],
    schemaVersion: 2,
  })
  assert.deepEqual(parseProject(serializeProject(project)), project)
})

test('旧项目没有 stages 时读出空数组与 schemaVersion 1', () => {
  const legacy = [
    '---',
    'id: "p_old"',
    'name: "旧项目"',
    'color: "#2F7CF6"',
    'order: 0',
    'createdAt: "2026-12-06T10:00:00+08:00"',
    'archivedAt: null',
    '---',
    '',
  ].join('\n')
  const parsed = parseProject(legacy)
  assert.ok(parsed !== null)
  assert.deepEqual(parsed.stages, [])
  assert.equal(parsed.schemaVersion, 1)
  assert.equal(parsed.description, '')
  assert.equal(parsed.starred, false)
})

test('项目 description / starred 往返，空说明与未星标也写回', () => {
  const base: Project = Object.freeze({
    id: 'p_2',
    name: '项目',
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    createdAt: NOW,
    archivedAt: null,
    stages: [],
    schemaVersion: 2,
  })
  const text = serializeProject(base)
  assert.match(text, /description: ""/)
  assert.match(text, /starred: false/)
  assert.deepEqual(parseProject(text), base)

  const starred = Object.freeze({ ...base, description: '说明', starred: true })
  const starredText = serializeProject(starred)
  assert.match(starredText, /description: "说明"/)
  assert.match(starredText, /starred: true/)
  assert.deepEqual(parseProject(starredText), starred)
})

test('项目阶段 key 重复或为空时整份文件判为损坏', () => {
  const broken = [
    '---',
    'id: "p_1"',
    'name: "项目"',
    'color: "#2F7CF6"',
    'order: 0',
    'createdAt: "2026-12-06T10:00:00+08:00"',
    'archivedAt: null',
    'stages:',
    '  - key: "s_a"',
    '    name: "A"',
    '  - key: "s_a"',
    '    name: "B"',
    '---',
    '',
  ].join('\n')
  assert.equal(parseProject(broken), null)
})
