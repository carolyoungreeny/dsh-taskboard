# AGENTS.md — dsh-taskboard 仓库约定

DSH 的项目看板（项目列表 → 分组看板 → 任务抽屉）。下面几条是硬约定，人、agent 都按它执行。

## 1. 架构

- 四层：`domain` / `application` / `adapters(in,out)` / `composition`，依赖单向内指。
- `domain`、`application` 不出现 DSH、`node:`、浏览器全局；宿主类型只在 `src/adapters/host-types.ts`。
- 只有 `src/composition/runtime.ts` 同时认识 DSH 与具体实现。
- `client.ts` 是单文件经典脚本（无顶层 import/export），React 由 loader 的 `require` 注入。
- 页面固定浅色令牌，不读宿主主题；侧栏图标仍用宿主主题变量。
- 层依赖由 `scripts/check-layers.mjs` 扫描（相对路径会解析后再判 in/out），`npm test` 会跑；
  负例测试在 `test/adapters/layers.test.ts`。

## 2. 命令

```sh
npm run typecheck   # tsc --noEmit
npm test            # 清 dist + tsc + 单测 + 层校验，提交门禁用的就是它
npm run build       # 清 dist + tsc，产出 dist/，不入库
```

## 3. 数据与验证纪律

- 数据根 `~/Taskboard`；测试与 `scripts/visual/` 只用临时目录或内存数据，不污染用户看板。
- `assignee` / `comments` / `column` / `subtasks` / `priority` 是看板的主字段，改 frontmatter 先补往返测试。
- 保留字段 `start` / `estimateMinutes` / `labels` / `type` / `source` 仍在文件与模型里，界面不展示；
  不做删除式迁移。旧项目没有 `stages` 时按四列（待办 / 进行中 / 待验收 / 完成）渲染。
- 结论只写真实跑过的；没验证的标「未验证」，不构造假值。
- 界面行为以运行中的 DSH 为准：改前端后 `npm run build` 并重新组合插件，再读无障碍树确认节点。
- 视觉对照用 `scripts/visual/` 渲染真实 `dist/client.js`（`?view=home|board|drawer`，`?smoke=1|2|3`），
  截图存 `../openspec/changes/archive/2026-12-06-add-project-board/mock/`，逐项对照写进同目录 `compare.md`，
  差异记进 `CHANGELOG.md` 的「已知差异」。
