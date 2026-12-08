import { stageCounts, visualOrder } from '../domain/board.js'
import { subtaskProgress } from '../domain/card.js'
import { projectMembers, sortProjectSummaries, summarizeProject, summaryOf } from '../domain/project.js'
import { stagesOf } from '../domain/stage.js'
import { templateSummaryOf } from '../domain/template.js'
import type { Card, Project, Template } from '../domain/types.js'
import type {
  BoardView,
  CardView,
  ColumnView,
  HomeView,
  ProjectSummaryView,
  ProjectView,
} from './dto.js'

export function toCardView(card: Card): CardView {
  const progress = subtaskProgress(card)
  return Object.freeze({
    id: card.id,
    projectId: card.projectId,
    column: card.column,
    rank: card.rank,
    title: card.title,
    description: card.description,
    start: card.start,
    due: card.due,
    estimateMinutes: card.estimateMinutes,
    labels: card.labels,
    subtasks: card.subtasks,
    done: card.done,
    completedAt: card.completedAt,
    priority: card.priority,
    assignee: card.assignee,
    type: card.type,
    source: card.source,
    comments: card.comments,
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
    subtaskDone: progress.done,
    subtaskTotal: progress.total,
  })
}

export function toProjectView(project: Project): ProjectView {
  return Object.freeze({
    id: project.id,
    name: project.name,
    color: project.color,
    description: project.description,
    starred: project.starred,
    order: project.order,
    archivedAt: project.archivedAt,
    stages: stagesOf(project),
    schemaVersion: project.schemaVersion,
  })
}

export function activeProjects(projects: readonly Project[]): readonly Project[] {
  return Object.freeze(
    projects
      .filter((project) => project.archivedAt === null)
      .sort((left, right) => {
        if (left.order !== right.order) return left.order - right.order
        return left.createdAt < right.createdAt ? -1 : left.createdAt > right.createdAt ? 1 : 0
      }),
  )
}

/** Home list: server-derived summaries, data templates and board-wide counts. */
export function buildHomeView(input: {
  readonly projects: readonly Project[]
  readonly cards: readonly Card[]
  readonly templates: readonly Template[]
  readonly today: string
}): HomeView {
  const active = activeProjects(input.projects)
  const activeIds = new Set(active.map((project) => project.id))
  const cards = input.cards.filter((card) => activeIds.has(card.projectId))
  const rows: readonly ProjectSummaryView[] = Object.freeze(
    sortProjectSummaries(active.map((project) => summaryOf(project, cards))).map((summary) =>
      Object.freeze({
        id: summary.id,
        name: summary.name,
        color: summary.color,
        description: summary.description,
        starred: summary.starred,
        groups: summary.groups,
        total: summary.total,
        done: summary.done,
        members: summary.members,
        updatedAt: summary.updatedAt,
        rate: summary.rate,
      }),
    ),
  )
  return Object.freeze({
    today: input.today,
    projects: rows,
    templates: Object.freeze(input.templates.map(templateSummaryOf)),
    counts: Object.freeze({ projects: active.length, tasks: cards.length }),
  })
}

/**
 * A board is always scoped to one project: stages, cards and counts all come
 * from that project's own configuration (R-03).
 */
export function buildBoardView(input: {
  readonly projects: readonly Project[]
  readonly cards: readonly Card[]
  readonly today: string
  readonly projectId?: string | null
}): BoardView {
  const projects = activeProjects(input.projects)
  const selected =
    input.projectId === undefined || input.projectId === null
      ? projects[0] ?? null
      : projects.find((project) => project.id === input.projectId) ?? projects[0] ?? null
  const stages = selected === null ? [] : stagesOf(selected)
  const cards =
    selected === null ? [] : input.cards.filter((card) => card.projectId === selected.id)
  const known = new Set(stages.map((stage) => stage.key))
  const orphanCards = cards.filter((card) => !known.has(card.column)).length
  const counts = stageCounts(cards, stages)
  const columns: readonly ColumnView[] = Object.freeze(
    stages.map((stage) =>
      Object.freeze({ key: stage.key, name: stage.name, count: counts[stage.key] ?? 0 }),
    ),
  )
  const stats = selected === null ? null : summarizeProject(selected, cards)
  return Object.freeze({
    today: input.today,
    projectId: selected?.id ?? null,
    project:
      selected === null
        ? null
        : Object.freeze({
            id: selected.id,
            name: selected.name,
            color: selected.color,
            description: selected.description,
            starred: selected.starred,
            members: projectMembers(cards),
          }),
    progress: Object.freeze({
      done: stats?.done ?? 0,
      total: stats?.total ?? 0,
      rate: stats?.rate ?? 0,
    }),
    cards: Object.freeze(visualOrder(cards, stages).map(toCardView)),
    columns,
    counts,
    orphanCards,
  })
}
