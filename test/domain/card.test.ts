import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  appendComment,
  applyPatch,
  createCard,
  hasCardChanges,
} from '../../src/domain/card.js'
import { DomainError } from '../../src/domain/errors.js'
import type { Card, Subtask } from '../../src/domain/types.js'
import type { NewCardInput } from '../../src/domain/card.js'

const NOW = '2026-12-06T10:00:00+08:00'
const LATER = '2026-12-06T11:30:00+08:00'

function expectCode(run: () => unknown, code: DomainError['code']): void {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof DomainError, `应抛 DomainError，实际：${String(error)}`)
    assert.equal(error.code, code)
    return true
  })
}

function makeCard(input: Partial<NewCardInput> = {}): Card {
  return createCard(
    {
      id: 'c_1',
      projectId: 'p_1',
      column: 'todo',
      rank: 'V',
      title: '默认标题',
      ...input,
    },
    NOW,
  )
}

function subtasksOf(count: number): readonly Subtask[] {
  return Array.from({ length: count }, (_unused, index) => ({
    id: `s_${String(index + 1)}`,
    title: `子任务 ${String(index + 1)}`,
    done: index % 2 === 0,
  }))
}

test('createCard 默认值与标题清理', () => {
  const card = makeCard({ title: '  买菜  ' })
  assert.equal(card.title, '买菜')
  assert.equal(card.done, false)
  assert.equal(card.completedAt, null)
  assert.equal(card.priority, null)
  assert.equal(card.assignee, null)
  assert.equal(card.type, null)
  assert.equal(card.source, null)
  assert.deepEqual(card.comments, [])
  assert.equal(card.createdAt, NOW)
  assert.equal(card.updatedAt, NOW)
})

test('createCard 拒绝空标题、非法项目 id 与非法阶段 key', () => {
  expectCode(() => makeCard({ title: '   ' }), 'invalid-input')
  expectCode(() => makeCard({ projectId: 'x_1' }), 'invalid-input')
  expectCode(() => makeCard({ column: 'Todo' }), 'invalid-input')
  expectCode(() => makeCard({ rank: 'A B' }), 'invalid-input')
})

test('标签去空白、去重且最多 5 个', () => {
  assert.deepEqual(makeCard({ labels: [' 工作 ', '工作', '', '家庭'] }).labels, ['工作', '家庭'])
  expectCode(() => makeCard({ labels: ['a', 'b', 'c', 'd', 'e', 'f'] }), 'invalid-input')
})

test('子任务最多 20 条、id 必须唯一且标题非空', () => {
  assert.equal(makeCard({ subtasks: subtasksOf(20) }).subtasks.length, 20)
  expectCode(() => makeCard({ subtasks: subtasksOf(21) }), 'invalid-input')
  expectCode(() => makeCard({ subtasks: [{ id: ' ', title: 'x', done: false }] }), 'invalid-input')
  expectCode(
    () =>
      makeCard({
        subtasks: [
          { id: 's_1', title: 'a', done: false },
          { id: 's_1', title: 'b', done: false },
        ],
      }),
    'invalid-input',
  )
})

test('校验优先级、执行者、类型与来源', () => {
  const card = makeCard({
    priority: 'urgent',
    assignee: ' 凯 ',
    type: { name: ' 需求 ', icon: 'check' },
    source: { name: '运营建议', icon: 'person' },
  })
  assert.equal(card.priority, 'urgent')
  assert.equal(card.assignee, '凯')
  assert.deepEqual(card.type, { name: '需求', icon: 'check' })
  assert.deepEqual(card.source, { name: '运营建议', icon: 'person' })

  expectCode(() => makeCard({ priority: 'low' as never }), 'invalid-input')
  expectCode(() => makeCard({ assignee: 'x'.repeat(25) }), 'invalid-input')
  expectCode(() => makeCard({ type: { name: '', icon: 'check' } }), 'invalid-input')
  expectCode(() => makeCard({ source: { name: '来源', icon: 'Bad Icon' } }), 'invalid-input')
})

test('计划开始与预计耗时：范围与先后校验', () => {
  const card = makeCard({ start: '2026-12-01', due: '2026-12-03', estimateMinutes: 90 })
  assert.equal(card.start, '2026-12-01')
  assert.equal(card.estimateMinutes, 90)

  expectCode(() => makeCard({ start: '2026-12-04', due: '2026-12-03' }), 'invalid-input')
  expectCode(() => makeCard({ start: '2026-13-01' }), 'invalid-input')
  expectCode(() => makeCard({ estimateMinutes: 0 }), 'invalid-input')
  expectCode(() => makeCard({ estimateMinutes: 1_441 }), 'invalid-input')
  expectCode(() => makeCard({ estimateMinutes: 1.5 }), 'invalid-input')

  expectCode(() => applyPatch(card, { due: '2026-11-30' }, LATER), 'invalid-input')
  const moved = applyPatch(card, { start: '2026-12-02' }, LATER)
  assert.equal(moved.start, '2026-12-02')
  assert.equal(moved.due, '2026-12-03')
})

test('applyPatch 只改传入字段，done 同步 completedAt', () => {
  const original = makeCard({ title: '旧标题', labels: ['工作'] })
  const patched = applyPatch(original, { title: ' 新标题 ', priority: 'high' }, LATER)
  assert.equal(patched.title, '新标题')
  assert.equal(patched.priority, 'high')
  assert.equal(patched.due, original.due)
  assert.equal(patched.createdAt, NOW)
  assert.equal(patched.updatedAt, LATER)
  assert.equal(patched.completedAt, null)

  const done = applyPatch(patched, { done: true }, LATER)
  assert.equal(done.done, true)
  assert.equal(done.completedAt, LATER)

  const reopened = applyPatch(done, { done: false }, LATER)
  assert.equal(reopened.done, false)
  assert.equal(reopened.completedAt, null)
})

test('hasCardChanges 识别字段、阶段、完成与徽标变化', () => {
  const card = makeCard({
    title: '标题',
    priority: 'high',
    type: { name: '需求', icon: 'check' },
  })
  assert.equal(hasCardChanges(card, {}), false)
  assert.equal(hasCardChanges(card, { title: '  标题 ' }), false)
  assert.equal(hasCardChanges(card, { priority: 'high' }), false)
  assert.equal(hasCardChanges(card, { type: { name: '需求', icon: 'check' } }), false)
  assert.equal(hasCardChanges(card, { title: '新' }), true)
  assert.equal(hasCardChanges(card, { column: 'doing' }), true)
  assert.equal(hasCardChanges(card, { done: true }), true)
  assert.equal(hasCardChanges(card, { priority: null }), true)
  assert.equal(hasCardChanges(card, { assignee: '凯' }), true)
  assert.equal(hasCardChanges(card, { source: { name: '商家反馈', icon: 'box' } }), true)
})

test('appendComment 追加、校验空文本并保留顺序', () => {
  const card = makeCard()
  const first = appendComment(
    card,
    { id: 'cm_1', author: '我', at: NOW, text: ' 第一条 ' },
    NOW,
  )
  const second = appendComment(
    first,
    { id: 'cm_2', author: '我', at: LATER, text: '第二条' },
    LATER,
  )
  assert.deepEqual(
    second.comments.map((comment) => comment.text),
    ['第一条', '第二条'],
  )
  assert.equal(second.updatedAt, LATER)
  expectCode(() => appendComment(card, { id: 'cm_x', author: '我', at: NOW, text: '  ' }, NOW), 'invalid-input')
})
