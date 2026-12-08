import type { BadgeView } from '../dto.js'
import type { BoardDeps } from '../ports.js'

export type GetBadge = () => Promise<BadgeView>

/**
 * Sidebar badge (R-11): cards that are due today or overdue and not done.
 * Archived projects are excluded, matching what the board shows.
 */
export function createGetBadge(deps: BoardDeps): GetBadge {
  return async () => {
    const today = deps.clock.today()
    const [projects, cards] = await Promise.all([deps.projects.list(), deps.cards.listAll()])
    const active = new Set(
      projects.filter((project) => project.archivedAt === null).map((project) => project.id),
    )
    const count = cards.filter(
      (card) =>
        active.has(card.projectId) &&
        !card.done &&
        card.due !== null &&
        card.due <= today,
    ).length
    return Object.freeze({ count, today })
  }
}
