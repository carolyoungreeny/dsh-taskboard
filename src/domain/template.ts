import { DomainError } from './errors.js'
import { DEFAULT_STAGES } from './stage.js'
import type { Priority, Template, TemplateGroup, TemplateTask } from './types.js'
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_STAGE_NAME,
  MAX_TEMPLATE_ASSIGNEE,
  MAX_TEMPLATE_DESCRIPTION,
  MAX_TEMPLATE_GROUPS,
  MAX_TEMPLATE_NAME,
  MAX_TEMPLATE_SUBTASKS,
  MAX_TEMPLATE_TASKS,
  MAX_TITLE_LENGTH,
  PRIORITIES,
} from './types.js'

function rowOf(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new DomainError('invalid-input', `${field}格式不正确`)
  }
  return value as Record<string, unknown>
}

function shortText(value: unknown, field: string, max: number, optional: boolean): string {
  if (value === undefined || value === null) {
    if (!optional) throw new DomainError('invalid-input', `${field}不能为空`)
    return ''
  }
  if (typeof value !== 'string') throw new DomainError('invalid-input', `${field}格式不正确`)
  const text = value.trim()
  if (text.length === 0 && !optional) throw new DomainError('invalid-input', `${field}不能为空`)
  if (text.length > max) throw new DomainError('invalid-input', `${field}不能超过 ${String(max)} 字`)
  return text
}

function priorityOf(value: unknown): Priority | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !(PRIORITIES as readonly string[]).includes(value)) {
    throw new DomainError('invalid-input', '模板优先级不合法')
  }
  return value as Priority
}

function subtasksOf(value: unknown): readonly string[] {
  if (value === undefined || value === null) return Object.freeze([])
  if (!Array.isArray(value)) throw new DomainError('invalid-input', '模板子任务格式不正确')
  if (value.length > MAX_TEMPLATE_SUBTASKS) {
    throw new DomainError('invalid-input', `模板子任务最多 ${String(MAX_TEMPLATE_SUBTASKS)} 条`)
  }
  return Object.freeze(
    value.map((item, index) => shortText(item, `第 ${String(index + 1)} 个子任务`, MAX_TITLE_LENGTH, false)),
  )
}

function taskOf(value: unknown, field: string): TemplateTask {
  const row = rowOf(value, field)
  const assignee =
    row['assignee'] === undefined || row['assignee'] === null || row['assignee'] === ''
      ? null
      : shortText(row['assignee'], `${field}执行人`, MAX_TEMPLATE_ASSIGNEE, false)
  return Object.freeze({
    title: shortText(row['title'], `${field}标题`, MAX_TITLE_LENGTH, false),
    description: shortText(row['description'], `${field}说明`, MAX_DESCRIPTION_LENGTH, true),
    assignee,
    priority: priorityOf(row['priority']),
    subtasks: subtasksOf(row['subtasks']),
  })
}

function groupOf(value: unknown, index: number): TemplateGroup {
  const field = `第 ${String(index + 1)} 个分组`
  const row = rowOf(value, field)
  if (!Array.isArray(row['tasks'])) {
    throw new DomainError('invalid-input', `${field}缺少任务列表`)
  }
  return Object.freeze({
    name: shortText(row['name'], `${field}名称`, MAX_STAGE_NAME, false),
    tasks: Object.freeze(
      row['tasks'].map((task, position) =>
        taskOf(task, `${field}第 ${String(position + 1)} 个任务`),
      ),
    ),
  })
}

/** Validates every field before any file is written; unknown keys are ignored. */
export function normalizeTemplate(raw: unknown, id: string): Template {
  const row = rowOf(raw, '模板')
  if (!Array.isArray(row['groups'])) {
    throw new DomainError('invalid-input', '模板缺少分组')
  }
  if (row['groups'].length < 1 || row['groups'].length > MAX_TEMPLATE_GROUPS) {
    throw new DomainError('invalid-input', `模板分组应为 1–${String(MAX_TEMPLATE_GROUPS)} 个`)
  }
  const groups = Object.freeze(row['groups'].map((group, index) => groupOf(group, index)))
  const taskCount = groups.reduce((sum, group) => sum + group.tasks.length, 0)
  if (taskCount > MAX_TEMPLATE_TASKS) {
    throw new DomainError('invalid-input', `模板任务最多 ${String(MAX_TEMPLATE_TASKS)} 个`)
  }
  return Object.freeze({
    id,
    name: shortText(row['name'], '模板名称', MAX_TEMPLATE_NAME, false),
    description: shortText(row['description'], '模板说明', MAX_TEMPLATE_DESCRIPTION, true),
    groups,
  })
}

/** The built-in empty project; its description is derived from DEFAULT_STAGES. */
export function blankTemplate(): Template {
  return Object.freeze({
    id: 'blank',
    name: '空白项目',
    description: `${String(DEFAULT_STAGES.length)} 组 · 0 个任务 · ${DEFAULT_STAGES.map((stage) => stage.name).join(' / ')}`,
    groups: Object.freeze(
      DEFAULT_STAGES.map((stage) => Object.freeze({ name: stage.name, tasks: Object.freeze([]) })),
    ),
  })
}

export function templateSummaryOf(template: Template): {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly groups: number
  readonly tasks: number
} {
  return Object.freeze({
    id: template.id,
    name: template.name,
    description: template.description,
    groups: template.groups.length,
    tasks: template.groups.reduce((sum, group) => sum + group.tasks.length, 0),
  })
}
