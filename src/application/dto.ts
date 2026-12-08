import type { Badge, Priority, Stage, Subtask } from '../domain/types.js'

/** Wire shapes. Only what the board needs; storage details stay behind ports. */

export interface SubtaskView {
  readonly id: string
  readonly title: string
  readonly done: boolean
}

export interface CommentView {
  readonly id: string
  readonly author: string
  readonly at: string
  readonly text: string
}

export interface CardView {
  readonly id: string
  readonly projectId: string
  readonly column: string
  readonly rank: string
  readonly title: string
  readonly description: string
  readonly start: string | null
  readonly due: string | null
  readonly estimateMinutes: number | null
  readonly labels: readonly string[]
  readonly subtasks: readonly SubtaskView[]
  readonly done: boolean
  readonly completedAt: string | null
  readonly priority: Priority | null
  readonly assignee: string | null
  readonly type: Badge | null
  readonly source: Badge | null
  readonly comments: readonly CommentView[]
  readonly createdAt: string
  readonly updatedAt: string
  readonly subtaskDone: number
  readonly subtaskTotal: number
}

export interface ProjectView {
  readonly id: string
  readonly name: string
  readonly color: string
  readonly description: string
  readonly starred: boolean
  readonly order: number
  readonly archivedAt: string | null
  readonly stages: readonly Stage[]
  readonly schemaVersion: number
}

export interface ColumnView {
  readonly key: string
  readonly name: string
  readonly count: number
}

export interface MemberView {
  readonly name: string
  readonly count: number
}

/** Project context shown in the board's left rail; null when no active project. */
export interface ProjectBoardView {
  readonly id: string
  readonly name: string
  readonly color: string
  readonly description: string
  readonly starred: boolean
  readonly members: readonly MemberView[]
}

export interface ProgressView {
  readonly done: number
  readonly total: number
  readonly rate: number
}

export interface BoardView {
  readonly today: string
  /** Selected project; null only when there is no active project. */
  readonly projectId: string | null
  readonly project: ProjectBoardView | null
  readonly progress: ProgressView
  readonly cards: readonly CardView[]
  readonly columns: readonly ColumnView[]
  readonly counts: Readonly<Record<string, number>>
  /** Cards whose stage key is not in the project; surfaced, never silently lost. */
  readonly orphanCards: number
}

export interface ProjectSummaryView {
  readonly id: string
  readonly name: string
  readonly color: string
  readonly description: string
  readonly starred: boolean
  readonly groups: number
  readonly total: number
  readonly done: number
  readonly members: number
  readonly updatedAt: string
  /** done / total, 0 when the project has no cards. */
  readonly rate: number
}

export interface TemplateSummaryView {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly groups: number
  readonly tasks: number
}

export interface HomeView {
  readonly today: string
  readonly projects: readonly ProjectSummaryView[]
  readonly templates: readonly TemplateSummaryView[]
  readonly counts: { readonly projects: number; readonly tasks: number }
}

export interface BadgeView {
  readonly count: number
  readonly today: string
}

export interface EventView {
  readonly cardId: string
  readonly title: string
  readonly type: string
  readonly at: string
  readonly from: string | null
  readonly to: string | null
}

/** Every mutation answers with the fresh card/project plus an optional warning. */
export interface MutationView<T> {
  readonly value: T
  readonly warning?: string
}

export interface CreateCardCommand {
  readonly projectId: string
  readonly column: string
  readonly title: string
  readonly description?: string
  readonly start?: string | null
  readonly due?: string | null
  readonly estimateMinutes?: number | null
  readonly labels?: readonly string[]
  readonly subtasks?: readonly Subtask[]
  readonly priority?: Priority | null
  readonly assignee?: string | null
  readonly type?: Badge | null
  readonly source?: Badge | null
}

export interface UpdateCardCommand {
  readonly id: string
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
  /** Insert position for a move: the card this one should precede. */
  readonly beforeId?: string | null
}

export interface CreateProjectCommand {
  readonly name: string
  readonly color?: string
}

export interface CreateFromTemplateCommand {
  readonly templateId: string
  readonly name?: string
}

export interface UpdateProjectCommand {
  readonly id: string
  readonly name?: string
  readonly color?: string
  readonly description?: string
  readonly starred?: boolean
  readonly order?: number
  readonly archived?: boolean
  readonly stages?: readonly Stage[]
}

export interface AddCommentCommand {
  readonly id: string
  readonly text: string
}
