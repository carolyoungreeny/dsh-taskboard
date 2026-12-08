#!/usr/bin/env node
/**
 * Layer-direction guard. Scans `src/**\/*.ts` SOURCE (not `dist/`).
 * Run with `node scripts/check-layers.mjs [fixtureRoot]`.
 *
 * Rules (applied to every import/export specifier, INCLUDING `import type`):
 *   - src/domain/**      must not reference DSH, node: builtins, adapters,
 *                        application or composition; only same-folder `./x.js`.
 *   - src/application/** must not reference DSH, node: builtins, adapters or
 *                        composition; only relative imports inside the layer
 *                        tree or `../../domain/x.js`.
 *   - src/adapters/in/**  must not import src/adapters/out/** or composition.
 *   - src/adapters/out/** must not import src/adapters/in/** or composition.
 *   - src/adapters/host-types.ts is shared by both adapter sides.
 *   - src/composition/** is the single assembly root and may import anything.
 *
 * Relative specifiers are resolved before the in/out check: the old check
 * looked for a literal "adapters/out" and missed `../out/x.js` (P1 review).
 * `test/adapters/layers.test.ts` builds a tiny violating tree to keep this
 * guard honest.
 *
 * This guard checks import direction, not function bodies. `new` outside the
 * composition root is a convention reviewed by people.
 *
 * Any violation prints a diagnostic and exits 1.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_ROOT = fileURLToPath(new URL('..', import.meta.url))
const ROOT = process.argv[2] === undefined ? DEFAULT_ROOT : resolve(process.argv[2])
const SRC = join(ROOT, 'src')

/** Recursively collect .ts files under a directory (skipping .d.ts). */
function collect(dir) {
  const out = []
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    const full = join(dir, name)
    let st
    try {
      st = statSync(full)
    } catch {
      continue
    }
    if (st.isDirectory()) out.push(...collect(full))
    else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) out.push(full)
  }
  return out
}

/** Extract module specifiers from import/export statements, incl. `import type`. */
const SPECIFIER_RE =
  /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g

function specifiersOf(text) {
  const result = []
  for (const match of text.matchAll(SPECIFIER_RE)) {
    const spec = match[1]
    if (spec !== undefined) result.push(spec)
  }
  return result
}

const FORBIDDEN = {
  domain: [
    { re: /(^|\/)dsh(-|\/|$)|@deepseek-ai|\bdsh\b/i, why: 'DSH / framework reference' },
    { re: /^node:/, why: 'node: builtin' },
    { re: /(^|\/)adapters(\/|$)/, why: 'adapters layer' },
    { re: /(^|\/)application(\/|$)/, why: 'application layer' },
    { re: /(^|\/)composition(\/|$)/, why: 'composition layer' },
    { re: /\b(fetch|React|window|document)\b/, why: 'browser/HTTP global' },
  ],
  application: [
    { re: /(^|\/)dsh(-|\/|$)|@deepseek-ai|\bdsh\b/i, why: 'DSH / framework reference' },
    { re: /^node:/, why: 'node: builtin' },
    { re: /(^|\/)adapters(\/|$)/, why: 'adapters layer' },
    { re: /(^|\/)composition(\/|$)/, why: 'composition layer' },
  ],
  'adapters-in': [{ re: /(^|\/)composition(\/|$)/, why: 'composition layer' }],
  'adapters-out': [{ re: /(^|\/)composition(\/|$)/, why: 'composition layer' }],
}

function relOf(file) {
  return posix.normalize(relative(SRC, file).split('\\').join('/'))
}

function layerOfRel(rel) {
  if (rel.startsWith('domain/')) return 'domain'
  if (rel.startsWith('application/')) return 'application'
  if (rel.startsWith('adapters/in/')) return 'adapters-in'
  if (rel.startsWith('adapters/out/')) return 'adapters-out'
  return null
}

/** Resolve a relative specifier against the importing file, inside src/. */
function resolvedOf(file, spec) {
  if (!spec.startsWith('.')) return null
  return posix.normalize(posix.join(posix.dirname(relOf(file)), spec))
}

function pathRule(file, layer, spec) {
  const target = resolvedOf(file, spec)
  if (target === null) {
    if (layer === 'adapters-in' || layer === 'adapters-out') return null
    return `non-relative specifier "${spec}" (bare/absolute imports are forbidden)`
  }
  if (target.startsWith('../') || target.startsWith('/')) {
    return `import escapes src/: "${spec}"`
  }
  if (layer === 'domain') {
    if (!/^\.\/[^/.]+(\.js|\.ts)$/.test(spec)) {
      return `domain may only import same-folder "./x.js", got "${spec}"`
    }
    return null
  }
  if (layer === 'application') {
    if (!target.startsWith('application/') && !target.startsWith('domain/')) {
      return `application may only import its own modules or domain/, got "${spec}"`
    }
    return null
  }
  if (layer === 'adapters-in' && target.startsWith('adapters/out/')) {
    return `inbound adapter may not import outbound adapter: "${spec}"`
  }
  if (layer === 'adapters-out' && target.startsWith('adapters/in/')) {
    return `outbound adapter may not import inbound adapter: "${spec}"`
  }
  if (target.startsWith('composition/')) {
    return `adapter may not import composition: "${spec}"`
  }
  return null
}

const files = collect(SRC)
let violations = 0
for (const file of files) {
  const rel = relOf(file)
  const layer = layerOfRel(rel)
  if (layer === null) continue
  const text = readFileSync(file, 'utf8')
  for (const [lineNo, line] of text.split('\n').entries()) {
    for (const rule of FORBIDDEN[layer]) {
      if (/\b(import|export)\b/.test(line) && rule.re.test(line)) {
        console.error(
          `[check-layers] ${relative(ROOT, file)}:${lineNo + 1}\n` +
            `    ${rule.why} in ${layer}/: ${line.trim()}`,
        )
        violations += 1
      }
    }
  }
  for (const spec of specifiersOf(text)) {
    const problem = pathRule(file, layer, spec)
    if (problem !== null) {
      console.error(`[check-layers] ${relative(ROOT, file)}: ${problem}`)
      violations += 1
    }
  }
}

if (violations > 0) {
  console.error(`\n[check-layers] FAILED: ${violations} violation(s) across ${files.length} .ts files`)
  process.exit(1)
}
console.log(`[check-layers] OK: ${files.length} .ts files scanned, import direction clean`)
