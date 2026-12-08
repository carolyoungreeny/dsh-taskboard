import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import type {
  Fs,
  FsDirEntry,
  FsTarget,
  FsWriteIntent,
  FsWriteOutcome,
  SandboxExecutionPolicy,
} from '../../src/adapters/host-types.js'

/**
 * A real-filesystem `Fs` double for adapter tests. It writes into a temporary
 * directory, records every policy it was handed, and enforces the same
 * narrow-escalation rule the Host does: a write outside `workspaceRoot` and
 * `additionalWritableRoots` fails.
 */
export interface FakeFs extends Fs {
  readonly root: string
  readonly written: string[]
  readonly policies: SandboxExecutionPolicy[]
}

function within(parent: string, child: string): boolean {
  const base = parent.endsWith('/') ? parent : `${parent}/`
  return child === parent || child.startsWith(base)
}

export function createFakeFs(workspaceRoot: string): FakeFs {
  const written: string[] = []
  const policies: SandboxExecutionPolicy[] = []

  function policyAllows(policy: SandboxExecutionPolicy, path: string): boolean {
    const allowed = [policy.workspaceRoot, ...policy.additionalWritableRoots]
    return allowed.some((root) => within(resolvePath(root), resolvePath(path)))
  }

  const fs: FakeFs = {
    root: workspaceRoot,
    written,
    policies,
    async resolve(path: string): Promise<FsTarget> {
      return { targetKey: path, displayPath: path }
    },
    async readText(target: FsTarget): Promise<string> {
      return readFile(target.targetKey, 'utf8')
    },
    async listDir(target: FsTarget): Promise<readonly FsDirEntry[]> {
      const entries = await readdir(target.targetKey, { withFileTypes: true })
      return entries.map((entry) => ({
        name: entry.name,
        type: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other',
        target: { targetKey: join(target.targetKey, entry.name), displayPath: entry.name },
      }))
    },
    async writeText(
      target: FsTarget,
      content: string,
      expected?: FsWriteIntent,
      _signal?: AbortSignal,
      sandboxPolicy?: SandboxExecutionPolicy,
    ): Promise<FsWriteOutcome> {
      if (sandboxPolicy === undefined) throw new Error('fake-fs: write without sandboxPolicy')
      policies.push(sandboxPolicy)
      if (!policyAllows(sandboxPolicy, target.targetKey)) {
        throw new Error(`fake-fs: denied ${target.targetKey}`)
      }
      let existed = true
      try {
        await stat(target.targetKey)
      } catch {
        existed = false
      }
      if (existed && expected?.kind === 'createIfAbsent') {
        throw new Error('fake-fs: exists (createIfAbsent)')
      }
      await mkdir(dirname(target.targetKey), { recursive: true })
      await writeFile(target.targetKey, content, 'utf8')
      written.push(target.targetKey)
      return { operation: existed ? 'update' : 'create', after: content }
    },
  }
  return fs
}

export interface TempBoard {
  readonly root: string
  readonly fs: FakeFs
}

/** Fresh temp workspace, cleaned by the OS; tests never touch `~/Taskboard`. */
export function createTempBoard(): TempBoard {
  const root = mkdtempSync(join(tmpdir(), 'taskboard-test-'))
  return { root, fs: createFakeFs(root) }
}

export { tmpdir }
