import type { BoardView } from '../dto.js'
import type { BoardDeps } from '../ports.js'
import { buildBoardView } from '../view.js'

export interface ListBoardQuery {
  readonly projectId?: string | null
}

export type ListBoard = (query?: ListBoardQuery) => Promise<BoardView>

/** Reads projects and cards, filters archived projects, assembles the selected project's stages. */
export function createListBoard(deps: BoardDeps): ListBoard {
  return async (query = {}) => {
    const [projects, cards] = await Promise.all([deps.projects.list(), deps.cards.listAll()])
    const view = buildBoardView({
      projects,
      cards,
      today: deps.clock.today(),
      projectId: query.projectId ?? null,
    })
    if (view.orphanCards > 0) {
      deps.warn(
        `taskboard: ${String(view.orphanCards)} card(s) reference a stage missing from their project`,
      )
    }
    return view
  }
}
