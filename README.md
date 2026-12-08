# dsh-taskboard

DSH 的项目看板：左侧栏一个入口，点开是**项目列表**；进项目是**分组看板**，点任务是**右侧抽屉**。
数据全部落在本机 `~/Taskboard/` 的 Markdown 文件，不联网、不引 UI 框架。

- 用户说明：`docs/DETAIL.md`
- 方案与任务：`../openspec/changes/archive/2026-12-06-add-project-board/`
- 视觉证据与差异：`../openspec/changes/archive/2026-12-06-add-project-board/mock/`
- 可视化 harness：`scripts/visual/README.md`

## 三屏

1. **项目列表**（默认）：标题 +「N 个项目 · M 个任务」、项目搜索、全部项目 / 星标两个 tab；
   项目卡显示图标、名称、说明、分组数、完成率、更新时间与人数；底部「从模板创建」
   （数据目录模板 + 内置「空白项目」）。
2. **项目看板**：面包屑返回列表；完成度块；左栏是分组清单（点击滚到列）、成员（`只看我的` 与
   按执行人筛选）与可编辑的项目说明；右栏按分组排列列，列底可加任务，卡片可拖到别的列或列内排序，
   分组可拖着重排。已完成卡片留在原列、置灰沉底。
3. **任务抽屉**：任务号、可编辑标题、分组 / 执行人 / 优先级（重要·高·中等·无）/ 截止；
   任务详情（`Ctrl+Enter` 保存，失焦不保存）、子任务（勾选、新增、改名、删除）、
   备注与留言（`Enter` 发送、`Shift+Enter` 换行）、创建与更新时间。

字段与子任务改动 600ms 合并保存；详情、留言、标题单独提交；失败提示并回滚该处显示。

## 结构

```
index.ts                  Host 入口：声明 inject、装配 runtime、注册路由
client.ts                 客户端单文件经典脚本（无顶层 import/export）
src/domain/               卡片 / 项目 / 阶段 / 摘要 / 模板 / 排序 / 完成 / 事件，纯函数
src/application/          get-home、list-board、create-from-template、卡片与项目用例、DTO 与投影
src/adapters/in/          HTTP 路由（home / board / cards / comments / projects / templates / events / badge / config）
src/adapters/out/         Markdown 仓库、模板仓库、事件读写、index 快照、配置与时钟
src/composition/          唯一装配点（具体实现只在 composition 装配）
scripts/check-layers.mjs  层依赖守卫（含负例测试）
scripts/visual/           真实客户端的可视化 harness（内存演示数据）
test/                     node:test 单测
```

依赖方向单向内指：`index → composition → adapters → application → domain`；`domain`、`application`
不出现 DSH、`node:` 与浏览器全局。

## 命令

```sh
npm install        # 首次
npm run typecheck  # tsc --noEmit
npm test           # 清 dist + tsc + 单测 + 层校验（提交门禁用这个）
npm run build      # 清 dist + tsc，产出 dist/
```

改 `client.ts` 或任何 `src/` 后必须 `npm run build` 并让 profile 重新组合
（插件管理器里重新启用该行，或重启 DSH），页面才会加载新的 `dist/`。

## 数据

`~/Taskboard/`（可用插件配置 `boardRoot` 覆盖）：

```
Taskboard/
├── projects/<projectId>.md     项目：名称、颜色、说明、星标、分组（stages）
├── cards/<projectId>/<cardId>.md  任务：分组 key、标题、执行人、优先级、子任务、留言
├── templates/*.json            模板：一个文件一个模板（不存在就没有）
├── events/<date>/*.md          追加事件
└── index.json                  可删除的派生快照
```

- 分组就是项目的 `stages`；卡片用 `column` 指向分组的 `key`。
- 旧项目没有 `stages` 时按四列（待办 / 进行中 / 待验收 / 完成）渲染。
- `description` / `starred` 是 0.4 新增的项目字段，旧文件缺字段读空串 / false。
- 优先级新增 `medium`（中等）；旧值 `urgent` / `high` 不变。
- `start` / `estimateMinutes` / `labels` / `type` / `source` 仍保留在文件里，但界面不再展示。

详见 `docs/DETAIL.md`。

## 安装

插件管理器 → 添加插件 → 选择本目录；或 `plugin_manager` 的 `install_bundle` 指向本目录绝对路径。
