import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DomainError } from '../../src/domain/errors.js'
import { blankTemplate, normalizeTemplate, templateSummaryOf } from '../../src/domain/template.js'
import type { Template } from '../../src/domain/types.js'

function expectInvalid(run: () => unknown): void {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof DomainError)
    assert.equal(error.code, 'invalid-input')
    return true
  })
}

const VALID = {
  name: '示例模板',
  description: '2 组 · 2 个任务',
  groups: [
    { name: '准备', tasks: [
      { title: '任务一', description: '说明', assignee: '甲', priority: 'high', subtasks: ['核对'] },
      { title: '任务二', description: '', assignee: null, priority: null, subtasks: [] },
    ] },
    { name: '验收', tasks: [] },
  ],
  extra: 'unknown fields are ignored',
}

function parsed(): Template {
  return normalizeTemplate(VALID, 'demo')
}

test('normalizeTemplate 归一化字段、忽略未知字段', () => {
  const template = parsed()
  assert.equal(template.id, 'demo')
  assert.equal(template.name, '示例模板')
  assert.equal(template.description, '2 组 · 2 个任务')
  assert.equal(template.groups.length, 2)
  assert.equal(template.groups[0]?.tasks[0]?.priority, 'high')
  assert.equal(template.groups[0]?.tasks[0]?.assignee, '甲')
  assert.equal(template.groups[0]?.tasks[0]?.description, '说明')
  assert.deepEqual(template.groups[0]?.tasks[0]?.subtasks, ['核对'])
  assert.equal(template.groups[0]?.tasks[1]?.assignee, null)
  assert.equal(template.groups[0]?.tasks[1]?.priority, null)
  assert.equal(template.groups[0]?.tasks[1]?.description, '')
})

test('normalizeTemplate 缺省说明与缺省执行人/优先级/子任务', () => {
  const template = normalizeTemplate({ name: 'T', groups: [{ name: 'G', tasks: [{ title: 'A' }] }] }, 't')
  assert.equal(template.description, '')
  assert.equal(template.groups[0]?.tasks[0]?.description, '')
  assert.equal(template.groups[0]?.tasks[0]?.assignee, null)
  assert.equal(template.groups[0]?.tasks[0]?.priority, null)
  assert.deepEqual(template.groups[0]?.tasks[0]?.subtasks, [])
})

test('normalizeTemplate 拒绝越界的名称、说明、分组与组名', () => {
  expectInvalid(() => normalizeTemplate({ ...VALID, name: '' }, 'x'))
  expectInvalid(() => normalizeTemplate({ ...VALID, name: 'x'.repeat(41) }, 'x'))
  expectInvalid(() => normalizeTemplate({ ...VALID, description: 'x'.repeat(201) }, 'x'))
  expectInvalid(() => normalizeTemplate({ ...VALID, groups: [] }, 'x'))
  expectInvalid(() => normalizeTemplate({ ...VALID, groups: Array.from({ length: 9 }, (_, i) => ({ name: `G${String(i)}`, tasks: [] })) }, 'x'))
  expectInvalid(() => normalizeTemplate(null, 'x'))
  expectInvalid(() => normalizeTemplate({ name: 'T' }, 'x'))
  expectInvalid(() => normalizeTemplate({ name: 'T', groups: [{ name: 'x'.repeat(21), tasks: [] }] }, 'x'))
})

test('normalizeTemplate 拒绝越界的任务字段与非法优先级', () => {
  const task = (override: unknown) =>
    normalizeTemplate({ name: 'T', groups: [{ name: 'G', tasks: [override] }] }, 'x')
  expectInvalid(() => task({ title: '' }))
  expectInvalid(() => task({ title: 'x'.repeat(201) }))
  expectInvalid(() => task({ title: 'A', description: 'x'.repeat(20_001) }))
  expectInvalid(() => task({ title: 'A', assignee: 'x'.repeat(25) }))
  expectInvalid(() => task({ title: 'A', priority: 'low' }))
  expectInvalid(() => task({ title: 'A', subtasks: Array.from({ length: 21 }, () => 'x') }))
  expectInvalid(() => task({ title: 'A', subtasks: [''] }))
  expectInvalid(() => task({ title: 'A', subtasks: ['x'.repeat(201)] }))
  expectInvalid(() => task('not a task'))
  expectInvalid(() => task({ title: 'A', subtasks: ['x', 3] }))
})

test('normalizeTemplate 拒绝超过 200 个任务', () => {
  const tasks = Array.from({ length: 201 }, (_, i) => ({ title: `T${String(i)}` }))
  expectInvalid(() => normalizeTemplate({ name: 'T', groups: [{ name: 'G', tasks }] }, 'x'))
})

test('blankTemplate 由 DEFAULT_STAGES 派生，templateSummaryOf 给摘要', () => {
  const blank = blankTemplate()
  assert.equal(blank.id, 'blank')
  assert.equal(blank.name, '空白项目')
  assert.equal(blank.description, '3 组 · 0 个任务 · 待办 / 进行中 / 待验收')
  assert.deepEqual(blank.groups.map((group) => group.name), ['待办', '进行中', '待验收'])
  assert.deepEqual(templateSummaryOf(blank), {
    id: 'blank', name: '空白项目', description: '3 组 · 0 个任务 · 待办 / 进行中 / 待验收', groups: 3, tasks: 0,
  })
  assert.deepEqual(templateSummaryOf(parsed()), {
    id: 'demo', name: '示例模板', description: '2 组 · 2 个任务', groups: 2, tasks: 2,
  })
})
