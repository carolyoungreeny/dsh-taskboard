import { sortByRank } from '../../domain/board.js'
import { createCard, DEFAULT_CARD_TYPE } from '../../domain/card.js'
import { DomainError } from '../../domain/errors.js'
import { findStage, stagesOf } from '../../domain/stage.js'
import { rankAtEnd } from '../../domain/rank.js'
import type { CardView, CreateCardCommand, MutationView } from '../dto.js'
import type { BoardDeps } from '../ports.js'
import { toCardView } from '../view.js'
import { emitEvent } from '../emit.js'

export type CreateCard = (command: CreateCardCommand) => Promise<MutationView<CardView>>

export function createCreateCard(deps: BoardDeps): CreateCard {
  return async (command) => {
    const project = await deps.projects.get(command.projectId)
    if (project === null || project.archivedAt !== null) {
      throw new DomainError('not-found', '项目不存在或已归档')
    }
    const stages = stagesOf(project)
    if (findStage(stages, command.column) === null) {
      throw new DomainError('invalid-stage', '该项目没有这个阶段')
    }
    const now = deps.clock.now()
    const projectCards = await deps.cards.listByProject(command.projectId)
    const siblings = sortByRank(projectCards.filter((card) => card.column === command.column))
    const last = siblings[siblings.length - 1] ?? null
    const card = createCard(
      {
        id: deps.ids.cardId(),
        projectId: command.projectId,
        column: command.column,
        rank: rankAtEnd(last === null ? null : last.rank),
        title: command.title,
        ...(command.description === undefined ? {} : { description: command.description }),
        ...(command.start === undefined ? {} : { start: command.start }),
        ...(command.due === undefined ? {} : { due: command.due }),
        ...(command.estimateMinutes === undefined ? {} : { estimateMinutes: command.estimateMinutes }),
        ...(command.labels === undefined ? {} : { labels: command.labels }),
        ...(command.subtasks === undefined ? {} : { subtasks: command.subtasks }),
        ...(command.priority === undefined ? {} : { priority: command.priority }),
        ...(command.assignee === undefined ? {} : { assignee: command.assignee }),
        type: command.type === undefined ? DEFAULT_CARD_TYPE : command.type,
        ...(command.source === undefined ? {} : { source: command.source }),
      },
      now,
    )
    await deps.cards.save(card)
    const warning = await emitEvent(deps, card, 'create', now)
    return warning === undefined
      ? Object.freeze({ value: toCardView(card) })
      : Object.freeze({ value: toCardView(card), warning })
  }
}
