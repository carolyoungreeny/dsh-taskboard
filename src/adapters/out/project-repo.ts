import { join } from 'node:path'
import type { ProjectRepository } from '../../domain/ports.js'
import type { Project } from '../../domain/types.js'
import type { TaskboardConfig } from './config.js'
import { parseProject, serializeProject } from './frontmatter.js'
import type { Fs } from '../host-types.js'

export interface ProjectRepositoryOptions {
  readonly onChanged?: () => void
  readonly onSkip?: (message: string) => void
}

export function createProjectRepository(
  fs: Fs,
  config: TaskboardConfig,
  options: ProjectRepositoryOptions = {},
): ProjectRepository {
  async function list(): Promise<readonly Project[]> {
    const projects: Project[] = []
    let entries: readonly { name: string; type: string; target: FsTargetLike }[] = []
    try {
      entries = await fs.listDir(await fs.resolve(config.projectsDir))
    } catch {
      return []
    }
    for (const entry of entries) {
      if (entry.type !== 'file' || !entry.name.endsWith('.md')) continue
      try {
        const project = parseProject(await fs.readText(entry.target))
        if (project === null) {
          options.onSkip?.(`taskboard: skipped malformed project ${entry.name}`)
          continue
        }
        projects.push(project)
      } catch {
        options.onSkip?.(`taskboard: unreadable project ${entry.name}`)
      }
    }
    projects.sort((left, right) => {
      if (left.order !== right.order) return left.order - right.order
      return left.createdAt < right.createdAt ? -1 : left.createdAt > right.createdAt ? 1 : 0
    })
    return Object.freeze(projects)
  }

  return Object.freeze({
    list,
    async get(id: string): Promise<Project | null> {
      const path = join(config.projectsDir, `${id}.md`)
      try {
        return parseProject(await fs.readText(await fs.resolve(path)))
      } catch {
        return null
      }
    },
    async save(project: Project): Promise<void> {
      const path = join(config.projectsDir, `${project.id}.md`)
      const target = await fs.resolve(path)
      await fs.writeText(
        target,
        serializeProject(project),
        undefined,
        undefined,
        config.sandboxPolicy,
      )
      options.onChanged?.()
    },
  })
}

/** Local structural alias so this module does not need the ambient type name. */
interface FsTargetLike {
  readonly targetKey: string
  readonly displayPath: string
}
