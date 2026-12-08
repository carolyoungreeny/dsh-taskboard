import type { Card, Project } from '../../domain/types.js'
import type { TaskboardConfig } from './config.js'
import type { Fs } from '../host-types.js'

/**
 * `index.json` is a derived snapshot for inspection and external tooling. It is
 * never read for current state: the card files are authoritative, so deleting
 * the index loses nothing and the next write rebuilds it (D-03 / task 4.5).
 */
export interface IndexSnapshot {
  readonly version: 1
  readonly builtAt: string
  readonly projects: readonly Project[]
  readonly cards: readonly Card[]
}

export interface IndexWriter {
  write(cards: readonly Card[], projects: readonly Project[]): Promise<void>
}

export function createIndexWriter(
  fs: Fs,
  config: TaskboardConfig,
  options: { readonly onError?: (message: string) => void } = {},
): IndexWriter {
  let chain: Promise<void> = Promise.resolve()

  async function writeOnce(cards: readonly Card[], projects: readonly Project[]): Promise<void> {
    const snapshot: IndexSnapshot = {
      version: 1,
      builtAt: new Date().toISOString(),
      projects,
      cards,
    }
    const target = await fs.resolve(config.indexPath)
    await fs.writeText(
      target,
      `${JSON.stringify(snapshot, null, 2)}\n`,
      undefined,
      undefined,
      config.sandboxPolicy,
    )
  }

  return Object.freeze({
    write(cards: readonly Card[], projects: readonly Project[]): Promise<void> {
      chain = chain
        .then(() => writeOnce(cards, projects))
        .catch((error: unknown) => {
          options.onError?.(
            `taskboard: index write failed: ${error instanceof Error ? error.message : String(error)}`,
          )
        })
      return chain
    },
  })
}
