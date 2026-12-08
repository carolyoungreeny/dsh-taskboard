import { createCard } from '../../domain/card.js'
import { DomainError } from '../../domain/errors.js'
import { rankAtEnd } from '../../domain/rank.js'
import { blankTemplate } from '../../domain/template.js'
import { MAX_TEMPLATE_NAME, SCHEMA_VERSION } from '../../domain/types.js'
import type { Card, Project } from '../../domain/types.js'
import type { CreateFromTemplateCommand, MutationView, ProjectView } from '../dto.js'
import type { BoardDeps } from '../ports.js'
import { toProjectView } from '../view.js'
import { PROJECT_COLORS } from './create-project.js'

export type CreateFromTemplate = (
  command: CreateFromTemplateCommand,
) => Promise<MutationView<ProjectView>>

function nameOf(raw: string | undefined, fallback: string): string {
  const name = (raw ?? fallback).trim()
  if (name.length === 0) throw new DomainError('invalid-input', '项目名不能为空')
  if (name.length > MAX_TEMPLATE_NAME) {
    throw new DomainError('invalid-input', `项目名不能超过 ${String(MAX_TEMPLATE_NAME)} 字`)
  }
  return name
}

/**
 * Validates the whole template in memory, writes the project first and then
 * its cards. A failed write reports the project and how many cards are missing
 * so the user can see the partial state instead of a silent half-finished board.
 */
export function createCreateFromTemplate(deps: BoardDeps): CreateFromTemplate {
  return async (command) => {
    const [stored, projects] = await Promise.all([deps.templates.list(), deps.projects.list()])
    const template =
      [...stored, blankTemplate()].find((item) => item.id === command.templateId) ?? null
    if (template === null) {
      throw new DomainError('not-found', `模板不存在：${command.templateId}`)
    }
    const name = nameOf(command.name, template.name)
    const now = deps.clock.now()
    const stages = Object.freeze(
      template.groups.map((group, index) =>
        Object.freeze({ key: `g${String(index + 1)}`, name: group.name }),
      ),
    )
    const project: Project = Object.freeze({
      id: deps.ids.projectId(),
      name,
      color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length] ?? '#3D7BF7',
      description: template.description,
      starred: false,
      order: projects.reduce((max, item) => Math.max(max, item.order), -1) + 1,
      createdAt: now,
      archivedAt: null,
      stages,
      schemaVersion: SCHEMA_VERSION,
    })

    // Full validation happens before any file is written.
    const cards: Card[] = []
    template.groups.forEach((group, groupIndex) => {
      const column = stages[groupIndex]?.key ?? ''
      let last: string | null = null
      for (const task of group.tasks) {
        const rank = rankAtEnd(last)
        last = rank
        cards.push(
          createCard(
            {
              id: deps.ids.cardId(),
              projectId: project.id,
              column,
              rank,
              title: task.title,
              description: task.description,
              priority: task.priority,
              assignee: task.assignee,
              subtasks: task.subtasks.map((title) =>
                Object.freeze({ id: deps.ids.subtaskId(), title, done: false }),
              ),
            },
            now,
          ),
        )
      }
    })
    const planned = Object.freeze(cards)

    const failure = (remaining: number, reason: string): DomainError =>
      new DomainError(
        'write-failed',
        `从模板创建项目「${project.name}」(${project.id}) 未完成：还有 ${String(remaining)} 张卡片未写成（${reason}）`,
      )

    try {
      await deps.projects.save(project)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      const problem = failure(planned.length, reason)
      deps.warn(problem.message)
      throw problem
    }

    let written = 0
    for (const card of planned) {
      try {
        await deps.cards.save(card)
        written += 1
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        const problem = failure(planned.length - written, reason)
        deps.warn(problem.message)
        throw problem
      }
    }
    return Object.freeze({ value: toProjectView(project) })
  }
}
