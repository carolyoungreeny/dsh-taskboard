import { blankTemplate } from '../../domain/template.js'
import type { HomeView } from '../dto.js'
import type { BoardDeps } from '../ports.js'
import { buildHomeView } from '../view.js'

export type GetHome = () => Promise<HomeView>

/** One read for the project list; the built-in blank project comes last. */
export function createGetHome(deps: BoardDeps): GetHome {
  return async () => {
    const [projects, cards, stored, today] = await Promise.all([
      deps.projects.list(),
      deps.cards.listAll(),
      deps.templates.list(),
      Promise.resolve(deps.clock.today()),
    ])
    return buildHomeView({
      projects,
      cards,
      templates: [...stored, blankTemplate()],
      today,
    })
  }
}
