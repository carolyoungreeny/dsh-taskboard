import { DomainError } from '../../domain/errors.js'
import { LEGACY_STAGES, normalizeStages } from '../../domain/stage.js'
import { MAX_PROJECT_DESCRIPTION, SCHEMA_VERSION } from '../../domain/types.js'
import type { UpdateProjectCommand } from '../dto.js'
import type { BoardDeps } from '../ports.js'

export type UpdateProject = (command: UpdateProjectCommand) => Promise<void>

export function createUpdateProject(deps: BoardDeps): UpdateProject {
  return async (command) => {
    const project = await deps.projects.get(command.id)
    if (project === null) throw new DomainError('not-found', '项目不存在')
    const now = deps.clock.now()
    let next = project
    if (command.name !== undefined) {
      const name = command.name.trim()
      if (name.length === 0) throw new DomainError('invalid-input', '项目名不能为空')
      if (name.length > 40) throw new DomainError('invalid-input', '项目名不能超过 40 字')
      next = Object.freeze({ ...next, name })
    }
    if (command.color !== undefined) {
      if (!/^#[0-9a-fA-F]{6}$/.test(command.color)) {
        throw new DomainError('invalid-input', '颜色格式应为 #RRGGBB')
      }
      next = Object.freeze({ ...next, color: command.color })
    }
    if (command.description !== undefined) {
      if (command.description.length > MAX_PROJECT_DESCRIPTION) {
        throw new DomainError(
          'invalid-input',
          `项目说明不能超过 ${String(MAX_PROJECT_DESCRIPTION)} 字`,
        )
      }
      next = Object.freeze({ ...next, description: command.description })
    }
    if (command.starred !== undefined) {
      if (typeof command.starred !== 'boolean') {
        throw new DomainError('invalid-input', '星标必须是布尔值')
      }
      next = Object.freeze({ ...next, starred: command.starred })
    }
    if (command.order !== undefined) {
      if (!Number.isFinite(command.order)) throw new DomainError('invalid-input', '排序号不合法')
      next = Object.freeze({ ...next, order: command.order })
    }
    if (command.archived !== undefined) {
      next = Object.freeze({
        ...next,
        archivedAt: command.archived ? next.archivedAt ?? now : null,
      })
    }
    if (command.stages !== undefined) {
      const stages = normalizeStages(command.stages)
      const cards = await deps.cards.listByProject(project.id)
      const keys = new Set(stages.map((stage) => stage.key))
      const stranded = cards.filter((card) => !keys.has(card.column))
      if (stranded.length > 0) {
        throw new DomainError(
          'conflict',
          `还有 ${String(stranded.length)} 张卡在要删除的阶段里，先把它们移到别的阶段`,
        )
      }
      next = Object.freeze({ ...next, stages })
    }
    if (next !== project) {
      // Any successful write upgrades the file; legacy files get the columns
      // they were already rendering, so a v2 file never has an empty list.
      const stages = next.stages.length === 0 ? LEGACY_STAGES : next.stages
      await deps.projects.save(Object.freeze({ ...next, stages, schemaVersion: SCHEMA_VERSION }))
    }
  }
}
