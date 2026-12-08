import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { createConfig, type TaskboardConfig } from '../../src/adapters/out/config.js'
import { createTemplateRepository } from '../../src/adapters/out/template-repo.js'
import type { TemplateRepository } from '../../src/domain/ports.js'
import { createTempBoard, type TempBoard } from '../support/fake-fs.js'

function setup(): { board: TempBoard; config: TaskboardConfig; warnings: string[]; templates: TemplateRepository } {
  const board = createTempBoard()
  const config = createConfig({ boardRoot: join(board.root, 'board') }, { workspaceRoot: board.root })
  const warnings: string[] = []
  const templates = createTemplateRepository(board.fs, config, {
    onSkip: (message) => { warnings.push(message) },
  })
  return { board, config, warnings, templates }
}

const ONE = {
  name: '模板一',
  description: '1 组 · 1 个任务',
  groups: [{ name: '准备', tasks: [{ title: '任务', priority: 'medium', subtasks: [] }] }],
}

test('模板目录不存在时返回空数组且不告警', async () => {
  const { templates, warnings } = setup()
  assert.deepEqual(await templates.list(), [])
  assert.deepEqual(warnings, [])
})

test('按文件名升序读取合法模板，id 为文件名去 .json', async () => {
  const { config, templates, warnings } = setup()
  await mkdir(config.templatesDir, { recursive: true })
  await writeFile(join(config.templatesDir, 'b.json'), JSON.stringify({ ...ONE, name: '模板二' }), 'utf8')
  await writeFile(join(config.templatesDir, 'a.json'), JSON.stringify(ONE), 'utf8')
  await writeFile(join(config.templatesDir, 'ignored.txt'), 'not a template', 'utf8')
  const rows = await templates.list()
  assert.deepEqual(rows.map((row) => row.id), ['a', 'b'])
  assert.deepEqual(rows.map((row) => row.name), ['模板一', '模板二'])
  assert.equal(rows[0]?.groups[0]?.tasks[0]?.priority, 'medium')
  assert.deepEqual(warnings, [])
})

test('非法 JSON / 缺 groups / 越界名称被跳过并告警，不阻断其余模板', async () => {
  const { config, templates, warnings } = setup()
  await mkdir(config.templatesDir, { recursive: true })
  await writeFile(join(config.templatesDir, 'a-broken.json'), '{ not json', 'utf8')
  await writeFile(join(config.templatesDir, 'b-nogroups.json'), JSON.stringify({ name: '无分组' }), 'utf8')
  await writeFile(join(config.templatesDir, 'c-longname.json'), JSON.stringify({ ...ONE, name: 'x'.repeat(41) }), 'utf8')
  await writeFile(join(config.templatesDir, 'd-ok.json'), JSON.stringify(ONE), 'utf8')
  const rows = await templates.list()
  assert.deepEqual(rows.map((row) => row.id), ['d-ok'])
  assert.equal(warnings.length, 3)
  assert.match(warnings[0] ?? '', /skipped template a-broken\.json/)
  assert.match(warnings[1] ?? '', /skipped template b-nogroups\.json/)
  assert.match(warnings[2] ?? '', /skipped template c-longname\.json/)
})

test('config 的 templatesDir 与 me 默认值', () => {
  const { config } = setup()
  assert.equal(config.templatesDir, join(config.boardRoot, 'templates'))
  assert.equal(config.me, '我')
  const custom = createConfig({ boardRoot: config.boardRoot, me: ' 鲁泽良 ' }, { workspaceRoot: config.boardRoot })
  assert.equal(custom.me, '鲁泽良')
})
