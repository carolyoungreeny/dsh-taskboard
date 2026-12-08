import type { CardRepository, EventStore, ProjectRepository, TemplateRepository } from '../domain/ports.js'

/** Injected capabilities. Nothing here knows DSH or the filesystem. */
export interface Clock {
  /** ISO-8601 timestamp with the host's local offset, e.g. 2026-12-06T15:40:00+08:00. */
  now(): string
  /** Local calendar day, `YYYY-MM-DD`. */
  today(): string
}

export interface IdSource {
  cardId(): string
  projectId(): string
  subtaskId(): string
  commentId(): string
}

export interface BoardDeps {
  readonly cards: CardRepository
  readonly projects: ProjectRepository
  readonly events: EventStore
  readonly templates: TemplateRepository
  readonly clock: Clock
  readonly ids: IdSource
  /** Non-fatal diagnostics (an event append failed, a file was skipped). */
  readonly warn: (message: string) => void
}
