# 项目看板（dsh-taskboard）

左侧栏一个入口，点开是项目列表；进项目是分组看板；点任务是右侧抽屉。
数据全部在本机 Markdown 文件，不联网。

## 能做什么

### 项目列表（默认页）

- 标题「任务看板」+ 灰字「N 个项目 · M 个任务」（只算未归档项目与它们下面的任务）。
- 项目搜索按名称与说明过滤；`全部项目（N）` / `星标` 两个 tab。
- 项目卡：项目色图标、名称、说明（空则不占行）、`N 个分组`、任务完成率（进度条 + `done/total`）、
  `更新于 X 天前 · N 人`（人数是卡片执行人去重；0 人不显示）。悬停出现星标与「⋯」菜单
  （改名 / 改说明 / 改颜色 / 归档）。
- 排序：星标优先 → 更新时间倒序 → 项目顺序。更新时间取项目创建时间与卡片 `updatedAt` 的较大值。
- 「从模板创建」：数据目录里的模板 + 内置「空白项目」，点一下建项目并进入该项目看板。

### 项目看板

- 顶行：`← 全部项目 / 项目名`、搜索任务或执行人、`+ 新建分组`、项目「⋯」菜单。
- 完成度块：`完成率%` + `done/total 已完成` + 进度条。
- 左栏：分组清单（名称 + 数量，点击滚动到对应列并高亮，底部「+ 新建分组」）、
  成员（`只看我的` 开关；成员行按执行人筛选）、项目说明（点击行内编辑，`Ctrl+Enter` 保存 / `Esc` 取消）。
- 右栏：按分组排列的列；列头是分组名 + 数量；列底「+ 添加任务」（回车建卡并保留输入框，`Esc` 收起）。
- 卡片：完成勾选、标题、执行人头像与名字、子任务进度、右侧优先级标。
  已完成卡片留在原列、置灰加删除线、沉到底部，不单独折叠成「已完成」列。
- 拖拽：拖卡片在列内排序或跨列移动（放下时一次请求同时写 `column` 与顺序）；
  拖列头或左栏分组行重排分组；拖动过程中禁止点击与勾选。
- 搜索与筛选叠加：标题 / 执行人搜索 + 成员筛选 + 只看我的；无命中显示「没有匹配」。

### 任务抽屉

- 头部 `任务 #id`、关闭按钮；标题点击可改（`Enter` 或失焦保存）。
- 字段：分组（下拉）、执行人（从项目已有执行人里选或自由输入，≤24 字）、
  优先级四段（重要 / 高 / 中等 / 无）、截止日期。
- 任务详情：多行输入，`Ctrl+Enter` 保存或点「保存详情」；**失焦不保存**（按钮旁写着）。
- 子任务：`x/y 完成`，勾选、改标题、删除、新增（`Enter` 确认）。
- 备注与留言：按时间正序列出（作者 + 时间 + 正文）；`Enter` 发送、`Shift+Enter` 换行；作者固定「我」。
- 底部：创建时间与更新时间。

保存策略：字段与子任务 600ms 合并（失败保留待重试并提示）；详情、留言、标题单独提交，失败回滚该处显示。

## 数据位置与格式

```
Taskboard/
├── projects/<projectId>.md
├── cards/<projectId>/<cardId>.md
├── templates/<name>.json
├── events/<YYYY-MM-DD>/<HHmmss>-<cardId>-<type>.md
└── index.json
```

项目文件：

```markdown
---
schemaVersion: 2
id: "p_1a2b3c4d"
name: "产品迭代计划"
color: "#3D7BF7"
description: "围绕季度目标拆分的完整协作流程。"   # ≤500，可空
starred: true                                     # 默认 false
order: 0
createdAt: "2026-12-06T10:00:00+08:00"
archivedAt: null
stages:
  - key: "g1"
    name: "需求梳理"
---
```

- `stages` 就是看板的分组（列），最多 12 个；卡片用 `column` 指向 `key`。
- 旧项目没有 `stages` 时按四列渲染：待办 / 进行中 / 待验收 / 完成。
- 第一次成功保存项目时补 `stages` 与 `schemaVersion: 2`；读旧文件不改写。

任务文件：

```markdown
---
id: "c_7f3a2b1c"
projectId: "p_1a2b3c4d"
column: "g1"
rank: "V"
title: "写 Q1 路线图"
start: "2026-12-08"         # 保留字段，界面不展示
due: "2026-12-12"           # 截止，可空
estimateMinutes: 90         # 保留字段，界面不展示
labels: ["plan"]            # 保留字段，界面不展示
done: false
completedAt: null
priority: "medium"          # urgent / high / medium / null
assignee: "周晴"            # 可空
type: {"name":"任务","icon":"check"}   # 保留字段，界面不展示
source: null                # 保留字段，界面不展示
createdAt: "2026-12-06T10:00:00+08:00"
updatedAt: "2026-12-06T10:00:00+08:00"
subtasks:
  - id: "s1"
    title: "列目录"
    done: true
comments:
  - id: "cm1"
    author: "我"
    at: "2026-12-02T10:00:00+08:00"
    text: "先按三条主线拆。"
---
```

任务正文（`---` 之后）就是「任务详情」的纯文本内容。

事件：`create` / `edit` / `schedule`（只改日期）/ `complete` / `reopen`。
`move` 是 0.2 的历史事件；看板不展示事件，抽屉底部只用创建与更新时间。

## 模板

一个文件一个模板，文件名去掉 `.json` 就是 `templateId`：

```json
{
  "name": "通用流程模板",
  "description": "3 组 · 6 个任务 · 可自由修改",
  "groups": [
    {
      "name": "需求梳理",
      "tasks": [
        {
          "title": "列清干系人与目标",
          "description": "写清标准与验收。",
          "assignee": "周晴",
          "priority": "high",
          "subtasks": ["收集目标", "确认指标"]
        }
      ]
    }
  ]
}
```

校验：名称 1–40、说明 ≤200、分组 1–8、任务标题 1–200、执行人 ≤24、优先级枚举、
每组子任务 ≤20、单模板任务 ≤200。不合法的文件会被跳过并写一条警告日志，不阻断项目列表。

从模板建项目：分组 key 依次生成 `g1`…`g8`，卡片在组内 rank 递增；先全量校验再写文件，
写失败会回报已建项目与未写成的卡片数。内置「空白项目」（3 个默认分组、0 个任务）不是文件，
由代码生成，永远排在模板列表最后。

## 旧数据兼容

- 0.1.0 / 0.2.0 的项目没有 `stages` → 按四列渲染；卡片 `column` 原样归位。
- 旧卡片缺 `priority` / `assignee` / `subtasks` / `comments` → 读成空值。
- 任何读取都不改写文件。
- `start` / `estimateMinutes` / `labels` / `type` / `source` 保留在文件与模型中，只是没有界面入口。
- 0.3 的个人视图（我的任务 / 规划 / 记录 / 统计 / 甘特 / 项目分组页）与
  `/api/taskboard/overview`、`/api/taskboard/activity` 已删除；历史行为见
  `../openspec/changes/add-personal-task-views/` 与归档目录。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/taskboard/home` | 项目摘要列表 + 模板 + 计数 |
| GET | `/api/taskboard/board?projectId=` | 看板：项目、完成度、列、卡片、孤儿卡计数 |
| POST | `/api/taskboard/cards` | 新建卡片 |
| PATCH | `/api/taskboard/cards` | 改卡片字段；带 `column` + `beforeId` 即移动 |
| POST | `/api/taskboard/comments` | 追加留言 |
| POST | `/api/taskboard/projects` | 新建项目 |
| PATCH | `/api/taskboard/projects` | 改名 / 改色 / 改说明 / 星标 / 分组重排 / 归档 |
| POST | `/api/taskboard/templates/create` | 从模板建项目 |
| GET | `/api/taskboard/events?cardId=` | 单卡事件 |
| GET | `/api/taskboard/badge` | 侧栏角标（今日到期 + 逾期） |
| GET | `/api/taskboard/config` | 调色板与「只看我的」用的名字 |

错误映射：校验失败 400、找不到 404、删除仍含卡片的分组 409、写盘失败 500（`write-failed`）。
写接口 64KB 上限。

## 配置

- `boardRoot`：数据根，默认 `~/Taskboard`。
- `me`：`只看我的` 用来比对的执行人名，默认「我」。

## 键盘

`Ctrl+Enter` 保存任务详情；`Esc` 关闭抽屉 / 取消行内编辑 / 收起新任务输入框；
`Enter` 创建任务、添加子任务、发送留言（`Shift+Enter` 换行）。
