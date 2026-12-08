import type { TemplateRepository } from '../../domain/ports.js'
import { normalizeTemplate } from '../../domain/template.js'
import type { Template } from '../../domain/types.js'
import type { Fs, FsDirEntry } from '../host-types.js'
import type { TaskboardConfig } from './config.js'

export interface TemplateRepositoryOptions {
  /** Non-fatal diagnostics: one skipped file is not a broken board. */
  readonly onSkip?: (message: string) => void
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Templates are data files under `<boardRoot>/templates/*.json`. A missing
 * directory is simply an empty list; a single unreadable or invalid file is
 * skipped with a warning and never blocks the home page.
 */
export function createTemplateRepository(
  fs: Fs,
  config: TaskboardConfig,
  options: TemplateRepositoryOptions = {},
): TemplateRepository {
  return Object.freeze({
    async list(): Promise<readonly Template[]> {
      let entries: readonly FsDirEntry[] = []
      try {
        entries = await fs.listDir(await fs.resolve(config.templatesDir))
      } catch {
        return Object.freeze([])
      }
      const files = entries
        .filter((entry) => entry.type === 'file' && entry.name.endsWith('.json'))
        .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0))
      const templates: Template[] = []
      for (const entry of files) {
        const id = entry.name.slice(0, -'.json'.length)
        try {
          const text = await fs.readText(entry.target)
          const raw: unknown = JSON.parse(text)
          templates.push(normalizeTemplate(raw, id))
        } catch (error) {
          options.onSkip?.(`taskboard: skipped template ${entry.name}: ${reasonOf(error)}`)
        }
      }
      return Object.freeze(templates)
    },
  })
}
