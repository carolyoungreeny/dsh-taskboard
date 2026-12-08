import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DomainError } from '../../src/domain/errors.js'
import { DEFAULT_STAGES, LEGACY_STAGES, findStage, isValidStageKey, normalizeStages, stagesOf } from '../../src/domain/stage.js'
import type { Project } from '../../src/domain/types.js'

function expectInvalid(run: () => unknown): void {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof DomainError)
    assert.equal(error.code, 'invalid-input')
    return true
  })
}

function project(stages: Project['stages']): Project {
  return Object.freeze({
    id: 'p_1',
    name: '项目',
    color: '#3D7BF7',
    description: '',
    starred: false,
    order: 0,
    createdAt: '2026-12-06T10:00:00+08:00',
    archivedAt: null,
    stages,
    schemaVersion: stages.length === 0 ? 1 : 2,
  })
}

test('normalizeStages 保序并校验 key / 名称 / 数量', () => {
  const stages = normalizeStages([
    { key: 's_a', name: ' 需求反馈 ' },
    { key: 's_b', name: '设计中' },
  ])
  assert.deepEqual(stages, [
    { key: 's_a', name: '需求反馈' },
    { key: 's_b', name: '设计中' },
  ])

  expectInvalid(() => normalizeStages([]))
  assert.equal(normalizeStages(Array.from({ length: 12 }, (_u, i) => ({ key: `s_${String(i)}`, name: 'x' }))).length, 12)
  expectInvalid(() => normalizeStages(Array.from({ length: 13 }, (_u, i) => ({ key: `s_${String(i)}`, name: 'x' }))))
  expectInvalid(() => normalizeStages([{ key: 'Bad Key', name: 'x' }]))
  expectInvalid(() => normalizeStages([{ key: 's_a', name: ' ' }]))
  expectInvalid(() => normalizeStages([{ key: 's_a', name: 'x'.repeat(21) }]))
  expectInvalid(() =>
    normalizeStages([
      { key: 's_a', name: 'a' },
      { key: 's_a', name: 'b' },
    ]),
  )
})

test('isValidStageKey 只接受小写 key', () => {
  assert.equal(isValidStageKey('todo'), true)
  assert.equal(isValidStageKey('s_abc123'), true)
  assert.equal(isValidStageKey('Todo'), false)
  assert.equal(isValidStageKey('s-1'), false)
  assert.equal(isValidStageKey(''), false)
})

test('stagesOf 对旧文件回退默认四列，新项目用三列', () => {
  assert.deepEqual(stagesOf(project([])), LEGACY_STAGES)
  assert.equal(DEFAULT_STAGES.length, 3)
  const own = [{ key: 's_a', name: '需求反馈' }]
  assert.deepEqual(stagesOf(project(own)), own)
})

test('findStage 按 key 命中或返回 null', () => {
  assert.equal(findStage(DEFAULT_STAGES, 'doing')?.name, '进行中')
  assert.equal(findStage(DEFAULT_STAGES, 'nope'), null)
})
