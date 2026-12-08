/**
 * Domain model. Pure data only: no filesystem, no HTTP, no clock.
 * Times are ISO-8601 strings with offset, produced by the caller.
 * Dates (`due`) are local `YYYY-MM-DD` strings.
 */

/** A project-defined stage. `key` is stable; `name` is what people read. */
export interface Stage {
  readonly key: string
  readonly name: string
}

/** Urgency. Rendered as the card's left colour bar; null means none. */
export type Priority = 'urgent' | 'high' | 'medium'

export const PRIORITIES: readonly Priority[] = Object.freeze(['urgent', 'high', 'medium'])

/** Small labelled icon (task type / source). Icons are client-rendered tokens. */
export interface Badge {
  readonly name: string
  readonly icon: string
}

export interface Comment {
  readonly id: string
  readonly author: string
  readonly at: string
  readonly text: string
}

export interface Subtask {
  readonly id: string
  readonly title: string
  readonly done: boolean
}

export interface Card {
  readonly id: string
  readonly projectId: string
  /** Stage key from the owning project. Never a label or an index. */
  readonly column: string
  readonly rank: string
  readonly title: string
  readonly description: string
  /** Planned start day; null means not scheduled. */
  readonly start: string | null
  readonly due: string | null
  /** Estimated effort in minutes; null means unknown. */
  readonly estimateMinutes: number | null
  readonly labels: readonly string[]
  readonly subtasks: readonly Subtask[]
  readonly done: boolean
  readonly completedAt: string | null
  readonly priority: Priority | null
  readonly assignee: string | null
  readonly type: Badge | null
  readonly source: Badge | null
  readonly comments: readonly Comment[]
  readonly createdAt: string
  readonly updatedAt: string
}

export interface Project {
  readonly id: string
  readonly name: string
  readonly color: string
  /** Optional project brief; empty string means no description. */
  readonly description: string
  readonly starred: boolean
  readonly order: number
  readonly createdAt: string
  readonly archivedAt: string | null
  /** Empty means "legacy file": readers fall back to DEFAULT_STAGES. */
  readonly stages: readonly Stage[]
  readonly schemaVersion: number
}

/** A template is data only: one file per template, never compiled into code. */
export interface TemplateTask {
  readonly title: string
  readonly description: string
  readonly assignee: string | null
  readonly priority: Priority | null
  readonly subtasks: readonly string[]
}

export interface TemplateGroup {
  readonly name: string
  readonly tasks: readonly TemplateTask[]
}

export interface Template {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly groups: readonly TemplateGroup[]
}

/** Editable card fields. Absent means "leave unchanged" (not "set null"). */
export interface CardPatch {
  readonly title?: string
  readonly description?: string
  readonly start?: string | null
  readonly due?: string | null
  readonly estimateMinutes?: number | null
  readonly labels?: readonly string[]
  readonly subtasks?: readonly Subtask[]
  readonly column?: string
  readonly rank?: string
  readonly done?: boolean
  readonly priority?: Priority | null
  readonly assignee?: string | null
  readonly type?: Badge | null
  readonly source?: Badge | null
}

export const MAX_LABELS = 5
export const MAX_SUBTASKS = 20
export const MAX_TITLE_LENGTH = 200
export const MAX_DESCRIPTION_LENGTH = 20_000
export const MAX_STAGES = 12
export const MAX_PROJECT_DESCRIPTION = 500
export const MAX_TEMPLATE_NAME = 40
export const MAX_TEMPLATE_DESCRIPTION = 200
export const MAX_TEMPLATE_GROUPS = 8
export const MAX_TEMPLATE_TASKS = 200
export const MAX_TEMPLATE_SUBTASKS = 20
export const MAX_TEMPLATE_ASSIGNEE = 24
export const MAX_STAGE_NAME = 20
export const MAX_ASSIGNEE = 24
export const MAX_BADGE_NAME = 24
export const MAX_ESTIMATE_MINUTES = 1_440
export const MAX_COMMENTS = 200
export const MAX_COMMENT_LENGTH = 2_000
export const SCHEMA_VERSION = 2
