# 视觉/交互 harness

用**真实** `dist/client.js` 渲染三屏（项目列表 / 项目看板 / 任务抽屉），后端是内存演示数据；
不会读写 `~/Taskboard`。演示数据经真实 HTTP 层与真实用例（`get-home` / `list-board` /
`create-from-template` / `cards` / `comments` / `projects`）算视图，写操作也真的落到内存仓库。

## 运行

```sh
npm run build
# 首次：把 React 18 UMD 放到本目录（不随仓库提交）
curl -L -o react.js https://unpkg.com/react@18.3.1/umd/react.production.min.js
curl -L -o react-dom.js https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js
node scripts/visual/server.mjs
```

打开 http://127.0.0.1:7420/ 。截图参数：

- `?view=home|board|drawer`：三屏；`?view=board&projectId=p_beta` 可指定项目（演示数据里
  `p_beta` 是 12 个分组的项目）；`?view=drawer&cardId=c_1` 可指定卡片。
- `?smoke=1`：结构冒烟（项目卡/模板/列/抽屉字段/优先级段/详情框/抽屉不出现禁用字段），结果写进 `document.title`。
- `?smoke=2`：交互冒烟（建卡、完成、改优先级、勾子任务、发留言、详情失焦不存 + Ctrl+Enter 存、
  新建分组、跨列拖卡），结果同样写进 `document.title`。
- `?smoke=3`：拖进**空列**（空列列体高度为 0，专门覆盖「落到空列/列体下方」这条路径），
  并顺带打印落点的命中元素，便于排查拖拽目标。

无头截图（macOS，输出路径放在工作区内）：

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --no-sandbox --disable-crash-reporter --disable-breakpad --hide-scrollbars --no-first-run \
  --user-data-dir="$PWD/.shot-profile" --window-size=1512,960 \
  --screenshot="$PWD/../openspec/changes/archive/2026-12-06-add-project-board/mock/home.png" \
  --virtual-time-budget=5000 "http://127.0.0.1:7420/?view=home"
```

`--no-sandbox --disable-crash-reporter --disable-breakpad` 是必须的：少了它们 Chrome 在
受限沙箱下只报 crashpad 错误、不产出截图。

## 数据

`demo-data.mjs` 导出**原始领域数据**：`demoProjects()`（3 个项目，其中一个 12 分组）、
`demoCards()`（67 张，带执行人 / 优先级 / 子任务 / 留言 / 已完成）、`demoEvents()`、
`demoTemplates()`（1 个数据目录模板；内置「空白项目」由 `blankTemplate()` 追加）。
每次打开页面 `resetDemo()` 把内存状态重置回这份数据，截图才稳定。

`server.mjs` 通过 `createHttpApi` 挂真实 HTTP 层，`index.html` 负责装 React、注册槽位并按
参数驱动三屏与冒烟。
