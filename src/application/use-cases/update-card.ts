import { sortByRank } from '../../domain/board.js'
import { applyPatch, hasCardChanges } from '../../domain/card.js'
import { DomainError } from '../../domain/errors.js'
import { needsRebalance, rankBetween, rebalanceRanks } from '../../domain/rank.js'
import { findStage, stagesOf } from '../../domain/stage.js'
import type { Badge, Card, Priority, Subtask } from '../../domain/types.js'
import type { CardView, MutationView, UpdateCardCommand } from '../dto.js'
import type { BoardDeps } from '../ports.js'
import { emitEvent } from '../emit.js'
import { toCardView } from '../view.js'

export type UpdateCard = (command: UpdateCardCommand) => Promise<MutationView<CardView>>

interface MutableCardPatch {
  title?: string
  description?: string
  start?: string | null
  due?: string | null
  estimateMinutes?: number | null
  labels?: readonly string[]
  subtasks?: readonly Subtask[]
  column?: string
  rank?: string
  done?: boolean
  priority?: Priority | null
  assignee?: string | null
  type?: Badge | null
  source?: Badge | null
}

function buildPatch(command: UpdateCardCommand): MutableCardPatch {
  const patch: MutableCardPatch = {}
  if (command.title !== undefined) patch.title = command.title
  if (command.description !== undefined) patch.description = command.description
  if (command.start !== undefined) patch.start = command.start
  if (command.due !== undefined) patch.due = command.due
  if (command.estimateMinutes !== undefined) patch.estimateMinutes = command.estimateMinutes
  if (command.labels !== undefined) patch.labels = command.labels
  if (command.subtasks !== undefined) patch.subtasks = command.subtasks
  if (command.column !== undefined) patch.column = command.column
  if (command.rank !== undefined) patch.rank = command.rank
  if (command.done !== undefined) patch.done = command.done
  if (command.priority !== undefined) patch.priority = command.priority
  if (command.assignee !== undefined) patch.assignee = command.assignee
  if (command.type !== undefined) patch.type = command.type
  if (command.source !== undefined) patch.source = command.source
  return patch
}

/**
 * One use case owns every card mutation: field edits, stage moves, completion
 * toggling and comment-free patches. Comments use their own use case so the
 * history gets a `comment` event.
 */
export function createUpdateCard(deps: BoardDeps): UpdateCard {
  return async (command) => {
    const current = await deps.cards.get(command.id)
    if (current === null) throw new DomainError('not-found', '卡片不存在')
    const project = await deps.projects.get(current.projectId)
    if (project === null) throw new DomainError('not-found', '卡片所属项目不存在')
    const stages = stagesOf(project)
    if (command.column !== undefined && findStage(stages, command.column) === null) {
      throw new DomainError('invalid-stage', '该项目没有这个阶段')
    }

    const targetColumn = command.column ?? current.column
    const columnChanged = targetColumn !== current.column
    const positionRequested = command.beforeId !== undefined || command.column !== undefined
    const patch = buildPatch(command)
    const now = deps.clock.now()

    let rank: string | null = command.rank ?? null
    let rebalance: readonly Card[] = []

    if (positionRequested) {
      const projectCards = await deps.cards.listByProject(current.projectId)
      const targetCards = sortByRank(
        projectCards.filter((card) => card.column === targetColumn && card.id !== current.id),
      )
      const beforeId = command.beforeId
      let index = targetCards.length
      if (beforeId !== undefined && beforeId !== null) {
        const found = targetCards.findIndex((card) => card.id === beforeId)
        if (found >= 0) index = found
      }
      if (command.beforeId !== undefined || columnChanged) {
        const previous = (index > 0 ? targetCards[index - 1]?.rank : null) ?? null
        const next = targetCards[index]?.rank ?? null
        if (rank === null) {
          if (needsRebalance(previous, next)) {
            const distributed = rebalanceRanks(targetCards.length + 1)
            const rewritten: Card[] = []
            targetCards.forEach((card, position) => {
              const assigned = position < index ? distributed[position] : distributed[position + 1]
              if (assigned !== undefined && assigned !== card.rank) {
                rewritten.push(Object.freeze({ ...card, rank: assigned }))
              }
            })
            rank = distributed[index] ?? rankBetween(previous, null)
            rebalance = rewritten
          } else {
            rank = rankBetween(previous, next)
          }
        }
      }
    }

    if (rank !== null) patch.rank = rank

    if (!hasCardChanges(current, patch)) {
      return Object.freeze({ value: toCardView(current) })
    }

    const next = applyPatch(current, patch, now)

    for (const rewritten of rebalance) {
      await deps.cards.save(rewritten)
    }
    await deps.cards.save(next)

    const scheduleOnly =
      (command.start !== undefined || command.due !== undefined) &&
      command.title === undefined &&
      command.description === undefined &&
      command.labels === undefined &&
      command.subtasks === undefined &&
      command.priority === undefined &&
      command.assignee === undefined &&
      command.type === undefined &&
      command.source === undefined &&
      command.done === undefined &&
      command.column === undefined &&
      command.rank === undefined &&
      command.beforeId === undefined

    let warning: string | undefined
    if (command.done !== undefined && command.done !== current.done) {
      warning = await emitEvent(deps, next, next.done ? 'complete' : 'reopen', now)
    } else if (scheduleOnly) {
      warning = await emitEvent(deps, next, 'schedule', now)
    } else if (columnChanged || next.rank !== current.rank) {
      warning = await emitEvent(deps, next, 'move', now, {
        from: current.column,
        to: targetColumn,
      })
    } else {
      warning = await emitEvent(deps, next, 'edit', now)
    }
    return warning === undefined
      ? Object.freeze({ value: toCardView(next) })
      : Object.freeze({ value: toCardView(next), warning })
  }
}
