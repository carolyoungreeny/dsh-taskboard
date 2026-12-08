import { DomainError } from './errors.js'
import { MAX_STAGE_NAME, MAX_STAGES } from './types.js'
import type { Project, Stage } from './types.js'

/**
 * Stages are project data (R-03/R-16). New projects start with a generic
 * three-stage flow; completion is a card field, so there is no done column.
 */
export const DEFAULT_STAGES: readonly Stage[] = Object.freeze([
  Object.freeze({ key: 'todo', name: '待办' }),
  Object.freeze({ key: 'doing', name: '进行中' }),
  Object.freeze({ key: 'review', name: '待验收' }),
] as const)

/**
 * Files written by 0.1.0 had a fixed four-column board. Their cards still
 * carry the `done` key, so legacy projects must render that column too.
 */
export const LEGACY_STAGES: readonly Stage[] = Object.freeze([
  ...DEFAULT_STAGES,
  Object.freeze({ key: 'done', name: '完成' }),
])

const STAGE_KEY_RE = /^[a-z][a-z0-9_]{0,39}$/

export function isValidStageKey(value: unknown): value is string {
  return typeof value === 'string' && STAGE_KEY_RE.test(value)
}

/** Order-preserving validation. Throws on anything a card could not address. */
export function normalizeStages(value: unknown): readonly Stage[] {
  if (!Array.isArray(value)) throw new DomainError('invalid-input', '阶段格式不正确')
  if (value.length === 0) throw new DomainError('invalid-input', '至少要有一个阶段')
  if (value.length > MAX_STAGES) {
    throw new DomainError('invalid-input', `阶段最多 ${String(MAX_STAGES)} 个`)
  }
  const seen = new Set<string>()
  const stages: Stage[] = []
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new DomainError('invalid-input', '阶段格式不正确')
    }
    const row = raw as Record<string, unknown>
    const key = typeof row['key'] === 'string' ? row['key'].trim() : ''
    const name = typeof row['name'] === 'string' ? row['name'].trim() : ''
    if (!isValidStageKey(key)) throw new DomainError('invalid-input', `阶段 key 不合法：${key}`)
    if (seen.has(key)) throw new DomainError('invalid-input', `阶段 key 重复：${key}`)
    if (name.length === 0) throw new DomainError('invalid-input', '阶段名不能为空')
    if (name.length > MAX_STAGE_NAME) {
      throw new DomainError('invalid-input', `阶段名不能超过 ${String(MAX_STAGE_NAME)} 字`)
    }
    seen.add(key)
    stages.push(Object.freeze({ key, name }))
  }
  return Object.freeze(stages)
}

/** Legacy files carry no stages; they render with the old four columns. */
export function stagesOf(project: Project): readonly Stage[] {
  return project.stages.length === 0 ? LEGACY_STAGES : project.stages
}

export function findStage(stages: readonly Stage[], key: string): Stage | null {
  return stages.find((stage) => stage.key === key) ?? null
}
