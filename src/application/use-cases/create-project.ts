import { DomainError } from '../../domain/errors.js'
import { DEFAULT_STAGES } from '../../domain/stage.js'
import { SCHEMA_VERSION } from '../../domain/types.js'
import type { Project } from '../../domain/types.js'
import type { CreateProjectCommand, MutationView, ProjectView } from '../dto.js'
import type { BoardDeps } from '../ports.js'
import { toProjectView } from '../view.js'

export type CreateProject = (command: CreateProjectCommand) => Promise<MutationView<ProjectView>>

/** Palette for projects; mirrors the label colours the board renders. */
export const PROJECT_COLORS: readonly string[] = Object.freeze([
  '#3D7BF7',
  '#22B8A6',
  '#F2A33C',
  '#EB5B5B',
  '#8B6BE8',
  '#4CAF7D',
])

function nameOf(raw: string): string {
  const name = raw.trim()
  if (name.length === 0) throw new DomainError('invalid-input', '项目名不能为空')
  if (name.length > 40) throw new DomainError('invalid-input', '项目名不能超过 40 字')
  return name
}

function colorOf(raw: string | undefined, fallbackIndex: number): string {
  if (raw === undefined) {
    return PROJECT_COLORS[fallbackIndex % PROJECT_COLORS.length] ?? '#3D7BF7'
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(raw)) throw new DomainError('invalid-input', '颜色格式应为 #RRGGBB')
  return raw
}

export function createCreateProject(deps: BoardDeps): CreateProject {
  return async (command) => {
    const projects = await deps.projects.list()
    const now = deps.clock.now()
    const project: Project = Object.freeze({
      id: deps.ids.projectId(),
      name: nameOf(command.name),
      color: colorOf(command.color, projects.length),
      description: '',
      starred: false,
      order: projects.reduce((max, item) => Math.max(max, item.order), -1) + 1,
      createdAt: now,
      archivedAt: null,
      stages: DEFAULT_STAGES,
      schemaVersion: SCHEMA_VERSION,
    })
    await deps.projects.save(project)
    return Object.freeze({ value: toProjectView(project) })
  }
}
