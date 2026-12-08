import type { CardEvent } from './events.js'
import type { Card, Project, Template } from './types.js'

/** Storage ports. The application layer depends on these only (R-13). */
export interface CardRepository {
  listAll(): Promise<readonly Card[]>
  listByProject(projectId: string): Promise<readonly Card[]>
  get(id: string): Promise<Card | null>
  /** Create or overwrite one card file; the caller owns ordering. */
  save(card: Card): Promise<void>
}

export interface ProjectRepository {
  list(): Promise<readonly Project[]>
  get(id: string): Promise<Project | null>
  save(project: Project): Promise<void>
}

/** Templates come from data files; invalid files are skipped by the adapter. */
export interface TemplateRepository {
  list(): Promise<readonly Template[]>
}

export interface EventStore {
  /** Append-only: an existing event file is never overwritten. */
  append(event: CardEvent): Promise<void>
  /** Oldest first. Backs `GET /events?cardId=`. */
  listForCard(cardId: string): Promise<readonly CardEvent[]>
}
