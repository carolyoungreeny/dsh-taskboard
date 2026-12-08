import { toEvent } from '../domain/events.js'
import type { CardEventType, ColumnTransition } from '../domain/events.js'
import type { Card } from '../domain/types.js'
import type { BoardDeps } from './ports.js'

/**
 * Writes one history entry after a successful card write. A failure here is a
 * warning, never a rollback (D-03 / R-09): the card file is the current state,
 * and losing one audit line must not lose the user's edit.
 */
export async function emitEvent(
  deps: BoardDeps,
  card: Card,
  type: CardEventType,
  at: string,
  transition?: ColumnTransition,
): Promise<string | undefined> {
  try {
    await deps.events.append(
      transition === undefined ? toEvent(card, type, at) : toEvent(card, type, at, transition),
    )
    return undefined
  } catch (error) {
    deps.warn(
      `taskboard: event append failed for ${card.id} (${type}): ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
    return 'event-append-failed'
  }
}
