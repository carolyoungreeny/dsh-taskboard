import type { CardRepository, ProjectRepository } from '../domain/ports.js'
import type { BoardDeps, Clock, IdSource } from '../application/ports.js'
import { createAddComment } from '../application/use-cases/add-comment.js'
import { createCreateCard } from '../application/use-cases/create-card.js'
import { createCreateProject } from '../application/use-cases/create-project.js'
import { createCreateFromTemplate } from '../application/use-cases/create-from-template.js'
import { createGetBadge } from '../application/use-cases/get-badge.js'
import { createGetHome } from '../application/use-cases/get-home.js'
import { createListBoard } from '../application/use-cases/list-board.js'
import { createListEvents } from '../application/use-cases/list-events.js'
import { createUpdateCard } from '../application/use-cases/update-card.js'
import { createUpdateProject } from '../application/use-cases/update-project.js'
import { createHttpApi } from '../adapters/in/http-api.js'
import { createCardRepository } from '../adapters/out/card-repo.js'
import { createConfig, type ConfigInput } from '../adapters/out/config.js'
import { createIdSource, systemClock } from '../adapters/out/clock-id.js'
import { createEventStore } from '../adapters/out/event-store.js'
import type { Host, WebRoute } from '../adapters/host-types.js'
import { createIndexWriter, type IndexWriter } from '../adapters/out/index-cache.js'
import { prepareDataRoot } from '../adapters/out/prepare-root.js'
import { createProjectRepository } from '../adapters/out/project-repo.js'
import { createTemplateRepository } from '../adapters/out/template-repo.js'

export interface Runtime {
  readonly routes: readonly WebRoute[]
}

/**
 * The single assembly point: the only place that knows both DSH and the
 * concrete implementations. Pure layers above receive their dependencies as
 * ports.
 */
export function createRuntime(host: Host, input: ConfigInput): Runtime {
  const warn = (message: string): void => {
    host.logger?.warn(message)
  }
  const config = createConfig(input, {
    workspaceRoot: host.workingDirectory.defaultDirectory,
  })

  prepareDataRoot(config, warn)

  const clock: Clock = systemClock()
  const ids: IdSource = createIdSource()
  const index: IndexWriter = createIndexWriter(host.fs, config, { onError: warn })

  let cards: CardRepository
  let projects: ProjectRepository
  let timer: ReturnType<typeof setTimeout> | null = null
  let rebuilding = false
  let pending = false

  /** Derived `index.json`: written after changes, never read for current state. */
  async function rebuildIndex(): Promise<void> {
    if (rebuilding) {
      pending = true
      return
    }
    rebuilding = true
    try {
      const [cardRows, projectRows] = await Promise.all([cards.listAll(), projects.list()])
      await index.write(cardRows, projectRows)
    } catch (error) {
      warn(`taskboard: index rebuild failed: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      rebuilding = false
      if (pending) {
        pending = false
        scheduleIndex()
      }
    }
  }

  function scheduleIndex(): void {
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      void rebuildIndex()
    }, 150)
    timer.unref?.()
  }

  cards = createCardRepository(host.fs, config, { onChanged: scheduleIndex, onSkip: warn })
  projects = createProjectRepository(host.fs, config, { onChanged: scheduleIndex, onSkip: warn })
  const events = createEventStore(host.fs, config)
  const templates = createTemplateRepository(host.fs, config, { onSkip: warn })
  const deps: BoardDeps = { cards, projects, events, templates, clock, ids, warn }

  // Startup scan: deletable index, rebuildable from the card files at any time.
  scheduleIndex()

  const api = createHttpApi(
    {
      listBoard: createListBoard(deps),
      createCard: createCreateCard(deps),
      updateCard: createUpdateCard(deps),
      createProject: createCreateProject(deps),
      updateProject: createUpdateProject(deps),
      addComment: createAddComment(deps),
      listEvents: createListEvents(deps),
      getHome: createGetHome(deps),
      createFromTemplate: createCreateFromTemplate(deps),
      getBadge: createGetBadge(deps),
      me: config.me,
    },
    {
      onInternalError: (error) => {
        const message = error instanceof Error ? error.message : String(error)
        host.logger?.error(`taskboard: request failed: ${message}`)
      },
    },
  )

  return Object.freeze({ routes: api.routes })
}
