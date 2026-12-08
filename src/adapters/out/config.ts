import { homedir } from 'node:os'
import { join } from 'node:path'
import type { SandboxExecutionPolicy } from '../host-types.js'

/** Raw config as declared by the bundle patch. */
export interface ConfigInput {
  /** Absolute data root; defaults to `~/Taskboard`. */
  readonly boardRoot?: string
  /** Name used by the client's "only mine" filter; defaults to `我`. */
  readonly me?: string
}

export interface ConfigEnv {
  /** The DSH workspace root; only this and the data root are writable. */
  readonly workspaceRoot: string
}

export interface TaskboardConfig {
  readonly boardRoot: string
  readonly projectsDir: string
  readonly cardsDir: string
  readonly eventsDir: string
  readonly templatesDir: string
  readonly me: string
  readonly indexPath: string
  /** R-12: the narrow escalation every write carries. No full-access switch. */
  readonly sandboxPolicy: SandboxExecutionPolicy
}

/**
 * One place owns the data root and the sandbox policy (R-01/R-12). Reads go
 * through `fs.resolve`, which needs no policy; every write passes
 * `sandboxPolicy` explicitly.
 */
export function createConfig(input: ConfigInput, env: ConfigEnv): TaskboardConfig {
  const override = input.boardRoot?.trim()
  const configuredMe = input.me?.trim()
  const boardRoot =
    override !== undefined && override.length > 0 ? override : join(homedir(), 'Taskboard')
  const sandboxPolicy: SandboxExecutionPolicy = Object.freeze({
    mode: 'workspace-write',
    workspaceRoot: env.workspaceRoot,
    additionalWritableRoots: Object.freeze([boardRoot]),
  })
  return Object.freeze({
    boardRoot,
    projectsDir: join(boardRoot, 'projects'),
    cardsDir: join(boardRoot, 'cards'),
    eventsDir: join(boardRoot, 'events'),
    templatesDir: join(boardRoot, 'templates'),
    me: configuredMe !== undefined && configuredMe.length > 0 ? configuredMe : '我',
    indexPath: join(boardRoot, 'index.json'),
    sandboxPolicy,
  })
}
