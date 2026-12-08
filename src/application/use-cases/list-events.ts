import type { EventView } from '../dto.js'
import type { BoardDeps } from '../ports.js'

export type ListEvents = (cardId: string) => Promise<readonly EventView[]>

export function createListEvents(deps: BoardDeps): ListEvents {
  return async (cardId) => {
    const events = await deps.events.listForCard(cardId)
    return Object.freeze(
      events.map((event) =>
        Object.freeze({
          cardId: event.cardId,
          title: event.title,
          type: event.type,
          at: event.at,
          from: event.from,
          to: event.to,
        }),
      ),
    )
  }
}
