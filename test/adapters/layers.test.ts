import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

/**
 * Negative fixtures for the layer guard. The real tree passing is not enough:
 * the P1 review found that `../out/x.js` slipped past the old literal check.
 */

const SCRIPT = join(process.cwd(), 'scripts', 'check-layers.mjs')

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'taskboard-layers-'))
  for (const [name, content] of Object.entries(files)) {
    const path = join(root, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content, 'utf8')
  }
  return root
}

function run(root: string): { status: number | null; stderr: string; stdout: string } {
  const result = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' })
  return { status: result.status, stderr: result.stderr, stdout: result.stdout }
}

const BASE: Record<string, string> = {
  'src/domain/card.ts': 'export type Card = string\n',
  'src/application/view.ts':
    "import type { Card } from '../domain/card.js'\nexport const view: Card = ''\n",
  'src/adapters/host-types.ts': 'export interface Fs { readonly root: string }\n',
  'src/adapters/out/store.ts': 'export type Store = string\n',
  'src/adapters/in/http.ts':
    "import type { Store } from '../out/store.js'\nexport const store: Store = ''\n",
  'src/composition/runtime.ts':
    "import type { Store } from '../adapters/out/store.js'\nexport const store: Store = ''\n",
}

test('干净树通过', () => {
  const root = fixture({
    ...BASE,
    'src/adapters/in/http.ts':
      "import type { Fs } from '../host-types.js'\nexport const fs: Fs | null = null\n",
  })
  const result = run(root)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /import direction clean/)
})

test('inbound → outbound 的 type import 被拦截', () => {
  const result = run(fixture(BASE))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /inbound adapter may not import outbound adapter/)
})

test('outbound → inbound 的 type import 被拦截', () => {
  const root = fixture({
    ...BASE,
    'src/adapters/in/http.ts': "import type { Fs } from '../host-types.js'\nexport const fs: Fs | null = null\n",
    'src/adapters/out/store.ts':
      "import type { WebHandler } from '../in/http.js'\nexport type Store = string\n",
  })
  const result = run(root)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /outbound adapter may not import inbound adapter/)
})

test('共享的 host-types 允许两侧引用', () => {
  const root = fixture({
    ...BASE,
    'src/adapters/in/http.ts':
      "import type { Fs } from '../host-types.js'\nexport const fs: Fs | null = null\n",
    'src/adapters/out/store.ts':
      "import type { Fs } from '../host-types.js'\nexport const fs: Fs | null = null\n",
  })
  assert.equal(run(root).status, 0)
})
