import { mkdirSync } from 'node:fs'
import type { TaskboardConfig } from './config.js'

/**
 * The Host's `sandboxPolicy.additionalWritableRoots` must point at an existing
 * directory (it resolves realpath), so the very first run needs the data root
 * on disk before any policy-carrying write can succeed.
 *
 * This function only creates the four directories; every card, project, event
 * and index *write* goes through `fs.writeText` with the narrow policy. A
 * failure here is reported and does not stop the plugin from starting: the
 * first request then fails with a readable error instead of a silent no-op.
 */
export function prepareDataRoot(
  config: TaskboardConfig,
  warn: (message: string) => void,
): void {
  for (const dir of [config.boardRoot, config.projectsDir, config.cardsDir, config.eventsDir]) {
    try {
      mkdirSync(dir, { recursive: true })
    } catch (error) {
      warn(
        `taskboard: cannot prepare ${dir}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
}
