import { appendComment } from '../../domain/card.js'
import { DomainError } from '../../domain/errors.js'
import type { AddCommentCommand, CardView, MutationView } from '../dto.js'
import type { BoardDeps } from '../ports.js'
import { emitEvent } from '../emit.js'
import { toCardView } from '../view.js'

export type AddComment = (command: AddCommentCommand) => Promise<MutationView<CardView>>

/** Comments are always "me": this board has no accounts (D-03). */
export function createAddComment(deps: BoardDeps): AddComment {
  return async (command) => {
    const card = await deps.cards.get(command.id)
    if (card === null) throw new DomainError('not-found', '卡片不存在')
    const now = deps.clock.now()
    const next = appendComment(
      card,
      Object.freeze({
        id: deps.ids.commentId(),
        author: '我',
        at: now,
        text: command.text,
      }),
      now,
    )
    await deps.cards.save(next)
    const warning = await emitEvent(deps, next, 'comment', now)
    return warning === undefined
      ? Object.freeze({ value: toCardView(next) })
      : Object.freeze({ value: toCardView(next), warning })
  }
}
