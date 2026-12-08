/**
 * Demo data for the visual harness. It mirrors the shape of ~/Taskboard files
 * but lives only in memory: no user task is read or written. The harness feeds
 * these raw domain objects through the real use cases to build the views.
 */

export const TODAY = '2026-12-06'
export const NOW = '2026-12-06T18:00:00+08:00'

function item(overrides) {
  return {
    column: 'todo',
    rank: 'A',
    description: '',
    start: null,
    due: null,
    estimateMinutes: null,
    labels: [],
    subtasks: [],
    done: false,
    completedAt: null,
    priority: null,
    assignee: null,
    type: { name: '任务', icon: 'check' },
    source: null,
    comments: [],
    createdAt: '2026-11-20T09:00:00+08:00',
    updatedAt: NOW,
    ...overrides,
  }
}

function stage(key, name) {
  return { key, name }
}

const DEFAULT_STAGES = [stage('todo', '待办'), stage('doing', '进行中'), stage('review', '待验收')]

const TWELVE_STAGES = [
  stage('g1', '需求梳理'), stage('g2', '方案设计'), stage('g3', '资源准备'),
  stage('g4', '开发实现'), stage('g5', '联调验证'), stage('g6', '质量检查'),
  stage('g7', '文档编写'), stage('g8', '发布准备'), stage('g9', '上线执行'),
  stage('g10', '运行观察'), stage('g11', '复盘总结'), stage('g12', '归档交付'),
]

export function demoProjects() {
  return [
    {
      id: 'p_alpha',
      name: '产品迭代计划',
      color: '#3D7BF7',
      description: '围绕季度目标拆分的完整协作流程，先定范围再排期。',
      starred: true,
      order: 0,
      createdAt: '2026-11-20T09:00:00+08:00',
      archivedAt: null,
      stages: DEFAULT_STAGES,
      schemaVersion: 2,
    },
    {
      id: 'p_beta',
      name: '门店筹建手册',
      color: '#22B8A6',
      description: '十二个分组的筹建清单，按阶段推进，每项都有验收口径。',
      starred: false,
      order: 1,
      createdAt: '2026-11-21T09:00:00+08:00',
      archivedAt: null,
      stages: TWELVE_STAGES,
      schemaVersion: 2,
    },
    {
      id: 'p_gamma',
      name: '测试项目',
      color: '#F2A33C',
      description: '',
      starred: false,
      order: 2,
      createdAt: '2026-11-22T09:00:00+08:00',
      archivedAt: null,
      stages: DEFAULT_STAGES,
      schemaVersion: 2,
    },
  ]
}

function subtasks(titles, doneCount) {
  return titles.map((title, index) => ({ id: 's' + String(index + 1), title, done: index < doneCount }))
}

/** Cards for the three projects; ranks are per-column and increasing. */
export function demoCards() {
  const alpha = [
    item({ id: 'c_1', projectId: 'p_alpha', column: 'todo', rank: 'A', title: '确认本季度目标与范围',
      assignee: '李默', priority: 'urgent', subtasks: subtasks(['收集目标', '确认指标', '同步干系人'], 1),
      description: '把季度目标写成可验收的条目。\n【验收】条目能对应到具体交付物。',
      comments: [{ id: 'cm_1', author: '我', at: '2026-12-02T10:00:00+08:00', text: '先按三条主线拆，细节后面补。' }] }),
    item({ id: 'c_2', projectId: 'p_alpha', column: 'todo', rank: 'B', title: '整理待确认问题清单',
      assignee: '周晴', priority: 'high', subtasks: subtasks(['列出问题', '指定责任人'], 0) }),
    item({ id: 'c_3', projectId: 'p_alpha', column: 'todo', rank: 'C', title: '汇总历史反馈',
      assignee: '陈舟', priority: 'medium', subtasks: subtasks(['归档记录', '标注高频项'], 0) }),
    item({ id: 'c_4', projectId: 'p_alpha', column: 'todo', rank: 'D', title: '确定验收口径', assignee: '李默' }),
    item({ id: 'c_5', projectId: 'p_alpha', column: 'todo', rank: 'E', title: '评审排期草案', assignee: '周晴', priority: 'high' }),
    item({ id: 'c_6', projectId: 'p_alpha', column: 'todo', rank: 'F', title: '旧资料归档',
      assignee: '陈舟', done: true, completedAt: '2026-12-05T16:00:00+08:00', subtasks: subtasks(['打包'], 1) }),
    item({ id: 'c_7', projectId: 'p_alpha', column: 'doing', rank: 'A', title: '输出信息架构草图',
      assignee: '李默', priority: 'urgent', subtasks: subtasks(['画结构', '过评审', '定稿'], 0) }),
    item({ id: 'c_8', projectId: 'p_alpha', column: 'doing', rank: 'B', title: '梳理关键交互',
      assignee: '周晴', priority: 'medium', subtasks: subtasks(['列流程'], 0) }),
    item({ id: 'c_9', projectId: 'p_alpha', column: 'doing', rank: 'C', title: '整理字段与权限',
      assignee: '陈舟', priority: 'high', subtasks: subtasks(['列字段', '列角色'], 1) }),
    item({ id: 'c_10', projectId: 'p_alpha', column: 'doing', rank: 'D', title: '编写说明文案', assignee: '李默' }),
    item({ id: 'c_11', projectId: 'p_alpha', column: 'doing', rank: 'E', title: '检查异常分支', assignee: '周晴', priority: 'medium' }),
    item({ id: 'c_12', projectId: 'p_alpha', column: 'doing', rank: 'F', title: '评审记录归档', assignee: '陈舟' }),
    item({ id: 'c_13', projectId: 'p_alpha', column: 'review', rank: 'A', title: '跑一轮回归',
      assignee: '李默', priority: 'urgent', subtasks: subtasks(['准备用例', '执行', '记录结果'], 0) }),
    item({ id: 'c_14', projectId: 'p_alpha', column: 'review', rank: 'B', title: '整理发布清单', assignee: '周晴', priority: 'high' }),
    item({ id: 'c_15', projectId: 'p_alpha', column: 'review', rank: 'C', title: '准备演示脚本', assignee: '陈舟', priority: 'medium' }),
    item({ id: 'c_16', projectId: 'p_alpha', column: 'review', rank: 'D', title: '写交接说明', assignee: '李默' }),
    item({ id: 'c_17', projectId: 'p_alpha', column: 'review', rank: 'E', title: '历史数据校验', assignee: '周晴' }),
  ]
  const beta = TWELVE_STAGES.flatMap(function (stageRow, index) {
    return [0, 1, 2, 3].map(function (offset) {
      const number = index * 4 + offset + 1
      return item({
        id: 'b_' + String(number), projectId: 'p_beta', column: stageRow.key,
        rank: String.fromCharCode(65 + offset),
        title: stageRow.name + ' · 第 ' + String(offset + 1) + ' 项',
        assignee: ['李默', '周晴', '陈舟'][(index + offset) % 3],
        priority: ['urgent', 'high', 'medium', null][(index + offset) % 4],
        subtasks: subtasks(['准备', '执行', '验收'], offset === 3 ? 3 : offset),
        done: offset === 3 && index < 3,
        completedAt: offset === 3 && index < 3 ? '2026-12-04T10:00:00+08:00' : null,
      })
    })
  })
  const gamma = [
    item({ id: 'd_1', projectId: 'p_gamma', column: 'todo', rank: 'A', title: '试一张新卡', due: TODAY }),
    item({ id: 'd_2', projectId: 'p_gamma', column: 'doing', rank: 'A', title: '试一个已完成', done: true, completedAt: NOW }),
  ]
  return [...alpha, ...beta, ...gamma]
}

export function demoEvents() {
  return [
    { cardId: 'c_1', projectId: 'p_alpha', title: '确认本季度目标与范围', type: 'create', at: '2026-12-01T09:10:00+08:00', from: null, to: null },
    { cardId: 'c_7', projectId: 'p_alpha', title: '输出信息架构草图', type: 'edit', at: '2026-12-02T15:20:00+08:00', from: null, to: null },
    { cardId: 'c_6', projectId: 'p_alpha', title: '旧资料归档', type: 'complete', at: '2026-12-05T16:00:00+08:00', from: null, to: null },
    { cardId: 'd_2', projectId: 'p_gamma', title: '试一个已完成', type: 'complete', at: NOW, from: null, to: null },
  ]
}

/** Templates as they appear on disk (blankTemplate() is appended by the use case). */
export function demoTemplates() {
  return [
    {
      id: 'generic-flow',
      name: '通用流程模板',
      description: '3 组 · 6 个任务 · 可自由修改',
      groups: [
        { name: '准备', tasks: [
          { title: '明确范围', description: '写清边界与验收标准', assignee: '李默', priority: 'high', subtasks: ['列出条目', '确认负责人'] },
          { title: '收集材料', description: '', assignee: '周晴', priority: null, subtasks: [] },
        ] },
        { name: '执行', tasks: [
          { title: '按阶段推进', description: '每项都留记录', assignee: '陈舟', priority: 'urgent', subtasks: ['开工', '自检'] },
          { title: '中途检查', description: '', assignee: null, priority: 'medium', subtasks: [] },
        ] },
        { name: '收尾', tasks: [
          { title: '整理交付物', description: '', assignee: '李默', priority: null, subtasks: ['核对清单'] },
          { title: '复盘记录', description: '写下进展与卡点', assignee: '周晴', priority: 'high', subtasks: [] },
        ] },
      ],
    },
  ]
}
