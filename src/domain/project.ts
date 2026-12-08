import { stagesOf } from './stage.js'
import type { Card, Project } from './types.js'

/** Derived numbers for one project. Pure: no clock, no storage. */
export interface ProjectStats {
  readonly groups: number
  readonly total: number
  readonly done: number
  readonly members: number
  readonly updatedAt: string
  readonly rate: number
}

/** One sortable home-list row: the project's identity plus its derived stats. */
export interface ProjectSummary extends ProjectStats {
  readonly id: string
  readonly name: string
  readonly color: string
  readonly description: string
  readonly starred: boolean
  readonly order: number
}

/** Aggregate of non-empty assignees, count descending then name ascending. */
export function projectMembers(
  cards: readonly Card[],
): readonly { readonly name: string; readonly count: number }[] {
  const counts = new Map<string, number>()
  for (const card of cards) {
    const name = card.assignee
    if (name === null || name.trim().length === 0) continue
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return Object.freeze(
    [...counts.entries()]
      .map(([name, count]) => Object.freeze({ name, count }))
      .sort((left, right) => {
        if (left.count !== right.count) return right.count - left.count
        return left.name < right.name ? -1 : left.name > right.name ? 1 : 0
      }),
  )
}

export function summarizeProject(project: Project, cards: readonly Card[]): ProjectStats {
  const own = cards.filter((card) => card.projectId === project.id)
  const assignees = new Set<string>()
  let updatedAt = project.createdAt
  let done = 0
  for (const card of own) {
    if (card.done) done += 1
    if (card.assignee !== null && card.assignee.trim().length > 0) assignees.add(card.assignee)
    if (card.updatedAt > updatedAt) updatedAt = card.updatedAt
  }
  const total = own.length
  return Object.freeze({
    groups: stagesOf(project).length,
    total,
    done,
    members: assignees.size,
    updatedAt,
    rate: total === 0 ? 0 : done / total,
  })
}

/** Builds a complete sortable row from a project and the board's card list. */
export function summaryOf(project: Project, cards: readonly Card[]): ProjectSummary {
  return Object.freeze({
    id: project.id,
    name: project.name,
    color: project.color,
    description: project.description,
    starred: project.starred,
    order: project.order,
    ...summarizeProject(project, cards),
  })
}

/** Starred first, then most recently updated, then the stored order. */
export function sortProjectSummaries(
  list: readonly ProjectSummary[],
): readonly ProjectSummary[] {
  return Object.freeze(
    [...list].sort((left, right) => {
      if (left.starred !== right.starred) return left.starred ? -1 : 1
      if (left.updatedAt !== right.updatedAt) {
        return left.updatedAt > right.updatedAt ? -1 : 1
      }
      if (left.order !== right.order) return left.order - right.order
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
    }),
  )
}
