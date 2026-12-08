import type { Card, Stage } from './types.js'

/** Stable ascending rank order; ties fall back to id so the order never flickers. */
export function sortByRank(cards: readonly Card[]): readonly Card[] {
  return [...cards].sort((left, right) => {
    if (left.rank !== right.rank) return left.rank < right.rank ? -1 : 1
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
  })
}

/**
 * Cards of one stage in visual order: unfinished first, then finished, each by
 * rank. Completion sinks a card without moving it out of its stage (R-08).
 */
export function stageOrder(cards: readonly Card[]): readonly Card[] {
  return [...cards].sort((left, right) => {
    if (left.done !== right.done) return left.done ? 1 : -1
    if (left.rank !== right.rank) return left.rank < right.rank ? -1 : 1
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
  })
}

export function cardsInStage(cards: readonly Card[], key: string): readonly Card[] {
  return stageOrder(cards.filter((card) => card.column === key))
}

/** Cards sorted by stage order, then by the stage's own order. */
export function visualOrder(cards: readonly Card[], stages: readonly Stage[]): readonly Card[] {
  return Object.freeze(
    stages.flatMap((stage) => cardsInStage(cards, stage.key)),
  )
}

export function stageCounts(
  cards: readonly Card[],
  stages: readonly Stage[],
): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {}
  for (const stage of stages) counts[stage.key] = 0
  for (const card of cards) {
    if (counts[card.column] === undefined) continue
    counts[card.column] = (counts[card.column] ?? 0) + 1
  }
  return Object.freeze(counts)
}
