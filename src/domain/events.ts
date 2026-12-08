import type { Card } from './types.js'

/** R-09: append-only history. Every card state change leaves at least one event. */
export type CardEventType =
  | 'create'
  | 'move'
  | 'edit'
  | 'schedule'
  | 'complete'
  | 'reopen'
  | 'comment'
  | 'archive'
  | 'restore'

export const CARD_EVENT_TYPES: readonly CardEventType[] = Object.freeze([
  'create',
  'move',
  'edit',
  'schedule',
  'complete',
  'reopen',
  'comment',
  'archive',
  'restore',
])

export function isCardEventType(value: unknown): value is CardEventType {
  return typeof value === 'string' && (CARD_EVENT_TYPES as readonly string[]).includes(value)
}

export interface ColumnTransition {
  readonly from: string
  readonly to: string
}

export interface CardEvent {
  readonly cardId: string
  readonly projectId: string
  readonly title: string
  readonly type: CardEventType
  readonly at: string
  readonly from: string | null
  readonly to: string | null
}

export function toEvent(
  card: Card,
  type: CardEventType,
  at: string,
  transition?: ColumnTransition,
): CardEvent {
  return Object.freeze({
    cardId: card.id,
    projectId: card.projectId,
    title: card.title,
    type,
    at,
    from: transition?.from ?? null,
    to: transition?.to ?? null,
  })
}
