/**
 * Client half. Compiled by tsc to dist/client.js and loaded as a classic
 * script: no top-level import/export, React arrives through the loader's
 * factory(require) argument.
 *
 * Project board: project list -> project kanban -> card drawer. All projections
 * come from /api/taskboard/home, /board and /config; the client only renders
 * and sends edits.
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-taskboard',
  factory(require: ClientRequire): ClientModuleFace {
    const React = require('react')
    const h = React.createElement

    /* ------------------------------- types ------------------------------- */

    type Priority = 'urgent' | 'high' | 'medium'
    type View = 'home' | 'board'
    type HomeTab = 'all' | 'starred'

    interface Badge {
      readonly name: string
      readonly icon: string
    }

    interface Comment {
      readonly id: string
      readonly author: string
      readonly at: string
      readonly text: string
    }

    interface Subtask {
      readonly id: string
      readonly title: string
      readonly done: boolean
    }

    interface Stage {
      readonly key: string
      readonly name: string
    }

    interface Card {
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
      readonly subtaskDone: number
      readonly subtaskTotal: number
    }

    interface ProjectSummary {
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
      readonly rate: number
    }

    interface TemplateSummary {
      readonly id: string
      readonly name: string
      readonly description: string
      readonly groups: number
      readonly tasks: number
    }

    interface HomeView {
      readonly today: string
      readonly projects: readonly ProjectSummary[]
      readonly templates: readonly TemplateSummary[]
      readonly counts: { readonly projects: number; readonly tasks: number }
    }

    interface MemberView {
      readonly name: string
      readonly count: number
    }

    interface BoardProject {
      readonly id: string
      readonly name: string
      readonly color: string
      readonly description: string
      readonly starred: boolean
      readonly members: readonly MemberView[]
    }

    interface ColumnView {
      readonly key: string
      readonly name: string
      readonly count: number
    }

    interface BoardView {
      readonly today: string
      readonly projectId: string | null
      readonly project: BoardProject | null
      readonly progress: { readonly done: number; readonly total: number; readonly rate: number }
      readonly columns: readonly ColumnView[]
      readonly cards: readonly Card[]
      readonly counts: Readonly<Record<string, number>>
      readonly orphanCards: number
    }

    interface ColorOption {
      readonly name: string
      readonly color: string
    }

    interface ConfigView {
      readonly projectColors: readonly ColorOption[]
      readonly me: string
    }

    interface ProjectView {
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

    interface CardPatch {
      title?: string
      description?: string
      column?: string
      beforeId?: string | null
      done?: boolean
      priority?: Priority | null
      assignee?: string | null
      due?: string | null
      subtasks?: readonly Subtask[]
    }

    interface ProjectPatch {
      name?: string
      description?: string
      color?: string
      starred?: boolean
      stages?: readonly Stage[]
      archived?: boolean
    }

    interface ApiError extends Error {
      code?: string
    }

    interface DragState {
      readonly kind: 'card' | 'stage'
      readonly id: string
      readonly x: number
      readonly y: number
      readonly nx: number
      readonly ny: number
      readonly ox: number
      readonly oy: number
      readonly width: number
      readonly active: boolean
      readonly label: string
    }

    interface DropTarget {
      readonly column: string
      readonly beforeId: string | null
    }

    interface PointerLike {
      readonly button: number
      readonly clientX: number
      readonly clientY: number
      readonly currentTarget: HTMLElement
    }

    interface EditTarget {
      readonly id: string
      readonly field: 'name' | 'description'
    }

    /* ------------------------------ tokens ------------------------------ */

    const PRIORITY_OPTIONS: readonly { readonly key: Priority | null; readonly label: string }[] = [
      { key: 'urgent', label: '重要' },
      { key: 'high', label: '高' },
      { key: 'medium', label: '中等' },
      { key: null, label: '无' },
    ]

    const AVATAR_COLORS: readonly string[] = [
      '#3370FF', '#22B8A6', '#E08B3C', '#8B6BE8', '#4CAF7D', '#EB5B5B', '#5A9BD5',
    ]

    const FALLBACK_COLORS: readonly ColorOption[] = [
      { name: 'blue', color: '#3D7BF7' },
      { name: 'teal', color: '#22B8A6' },
      { name: 'amber', color: '#F2A33C' },
      { name: 'red', color: '#EB5B5B' },
      { name: 'violet', color: '#8B6BE8' },
      { name: 'green', color: '#4CAF7D' },
    ]

    /* ----------------------------- helpers ----------------------------- */

    function errorOf(failure: unknown): ApiError {
      if (failure instanceof Error) return failure as ApiError
      return new Error(String(failure)) as ApiError
    }

    async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
      const requestInit: RequestInit = { method: init?.method ?? 'GET' }
      if (init?.body !== undefined) {
        requestInit.headers = { 'content-type': 'application/json' }
        requestInit.body = JSON.stringify(init.body)
      }
      const response = await fetch(path, requestInit)
      const text = await response.text()
      let payload: unknown = null
      try {
        payload = text.length === 0 ? null : JSON.parse(text)
      } catch {
        payload = null
      }
      if (!response.ok) {
        const record = (payload ?? {}) as Record<string, unknown>
        const error = new Error(
          typeof record['message'] === 'string'
            ? record['message']
            : '请求失败（HTTP ' + String(response.status) + '）',
        ) as ApiError
        if (typeof record['code'] === 'string') error.code = record['code']
        throw error
      }
      return payload as T
    }

    function hashOf(text: string): number {
      let hash = 0
      for (let index = 0; index < text.length; index += 1) {
        hash = (hash * 31 + text.charCodeAt(index)) % 9973
      }
      return hash
    }

    function avatarColor(name: string): string {
      return AVATAR_COLORS[hashOf(name) % AVATAR_COLORS.length] ?? '#3370FF'
    }

    function firstChar(name: string): string {
      return name.trim().slice(0, 1)
    }

    function priorityLabel(priority: Priority | null): string {
      if (priority === 'urgent') return '重要'
      if (priority === 'high') return '高'
      if (priority === 'medium') return '中等'
      return '无'
    }

    function priorityColor(priority: Priority | null): string {
      if (priority === 'urgent') return '#D84A45'
      if (priority === 'high') return '#E08B3C'
      return '#8F959E'
    }

    function pct(rate: number): string {
      return String(Math.round(rate * 100)) + '%'
    }

    function parseDay(day: string): number {
      const parts = day.split('-').map(function (part: string): number { return Number(part) })
      return Date.UTC(parts[0] ?? 1970, (parts[1] ?? 1) - 1, parts[2] ?? 1)
    }

    function daysAgo(iso: string, today: string): string {
      if (iso.length < 10) return '今天'
      const diff = Math.round((parseDay(today) - parseDay(iso.slice(0, 10))) / 86_400_000)
      if (diff <= 0) return '今天'
      return String(diff) + ' 天前'
    }

    function dateTime(iso: string): string {
      if (iso.length < 16) return ''
      return String(Number(iso.slice(5, 7))) + '月' + String(Number(iso.slice(8, 10))) + '日 ' + iso.slice(11, 16)
    }

    function shade(color: string): string {
      // Simple darkening for the project icon gradient; keeps the token palette.
      const hex = color.replace('#', '')
      if (hex.length !== 6) return '#3370FF'
      const parts: number[] = []
      for (let index = 0; index < 3; index += 1) {
        const raw = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
        parts.push(Number.isNaN(raw) ? 0 : Math.round(raw * 0.78))
      }
      return '#' + parts.map(function (value: number): string {
        return value.toString(16).padStart(2, '0')
      }).join('')
    }

    function stageKey(): string {
      return 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)
    }

    /* ------------------------------- icons ------------------------------ */

    function glyphPaths(name: string): readonly ReactElementLike[] {
      switch (name) {
        case 'search':
          return [
            h('circle', { key: 'c', cx: 10.5, cy: 10.5, r: 6.6 }),
            h('path', { key: 'p', d: 'm15.6 15.6 4.2 4.2' }),
          ]
        case 'plus':
          return [h('path', { key: 'p', d: 'M12 4.5v15M4.5 12h15' })]
        case 'close':
          return [h('path', { key: 'p', d: 'M5.5 5.5l13 13M18.5 5.5l-13 13' })]
        case 'chevronDown':
          return [h('path', { key: 'p', d: 'm6 9.5 6 6 6-6' })]
        case 'chevronLeft':
          return [h('path', { key: 'p', d: 'm14.5 5.5-6.5 6.5 6.5 6.5' })]
        case 'check':
          return [h('path', { key: 'p', d: 'm4.5 12.5 5 5L20 6.5' })]
        case 'calendar':
          return [
            h('rect', { key: 'a', x: 4, y: 6, width: 16, height: 14, rx: 3 }),
            h('path', { key: 'b', d: 'M8.5 3.5v4M15.5 3.5v4M4 10.5h16' }),
          ]
        case 'more':
          return [
            h('circle', { key: 'a', cx: 5, cy: 12, r: 1.7, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'b', cx: 12, cy: 12, r: 1.7, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'c', cx: 19, cy: 12, r: 1.7, fill: 'currentColor', stroke: 'none' }),
          ]
        case 'folder':
          return [h('path', { key: 'a', d: 'M3.5 6.5h6l2 2h9v9a2 2 0 0 1-2 2h-15v-13Z' })]
        case 'grip':
          return [
            h('circle', { key: 'a', cx: 9, cy: 6, r: 1.3, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'b', cx: 15, cy: 6, r: 1.3, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'c', cx: 9, cy: 12, r: 1.3, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'd', cx: 15, cy: 12, r: 1.3, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'e', cx: 9, cy: 18, r: 1.3, fill: 'currentColor', stroke: 'none' }),
            h('circle', { key: 'f', cx: 15, cy: 18, r: 1.3, fill: 'currentColor', stroke: 'none' }),
          ]
        case 'star':
          return [h('path', { key: 'a', d: 'm12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.2-4.1 5.8-.8Z' })]
        case 'clip':
          return [h('path', { key: 'a', d: 'M5 6.5h14M5 12h14M5 17.5h9' })]
        default:
          return [h('circle', { key: 'a', cx: 12, cy: 12, r: 9 })]
      }
    }

    function Glyph(props: { readonly name: string; readonly size: number }): ReactElementLike {
      return h(
        'svg',
        {
          width: props.size,
          height: props.size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          style: { display: 'block', flex: 'none' },
        },
        ...glyphPaths(props.name),
      )
    }

    function Avatar(props: { readonly name: string; readonly size: number }): ReactElementLike {
      return h(
        'span',
        {
          className: 'tb-avatar',
          style: {
            width: props.size,
            height: props.size,
            background: avatarColor(props.name),
            fontSize: Math.max(10, Math.round(props.size * 0.55)),
          },
        },
        firstChar(props.name),
      )
    }

    function Check(props: { readonly done: boolean; readonly onClick: () => void }): ReactElementLike {
      return h('button', {
        type: 'button',
        className: 'tb-check' + (props.done ? ' done' : ''),
        'aria-label': props.done ? '标记未完成' : '标记完成',
        'aria-pressed': props.done,
        onClick: function (event: unknown) {
          (event as { stopPropagation: () => void }).stopPropagation()
          props.onClick()
        },
      })
    }

    function Progress(props: { readonly rate: number; readonly height: number }): ReactElementLike {
      return h(
        'span',
        { className: 'tb-progress', style: { height: props.height } },
        h('i', { style: { width: pct(props.rate) } }),
      )
    }

    function PriorityTag(props: { readonly priority: Priority }): ReactElementLike {
      return h(
        'span',
        {
          className: 'tb-prio',
          title: '优先级：' + priorityLabel(props.priority),
          style: { color: priorityColor(props.priority), borderColor: priorityColor(props.priority) },
        },
        priorityLabel(props.priority),
      )
    }

    /* ------------------------------ styles ------------------------------ */

    const STYLE_LINES: readonly string[] = [
      '.tb-page{--ink:#1F2329;--t2:#646A73;--t3:#8F959E;--t4:#A3A8AE;--line:#EFF0F1;--border:#E5E6EB;--col:#F7F8FA;--pri:#3370FF;--danger:#D84A45;--high:#E08B3C;position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background:#fff;color:var(--ink);font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,"Segoe UI",sans-serif;font-size:14px;line-height:1.45;-webkit-font-smoothing:antialiased}',
      '.tb-page *{box-sizing:border-box}',
      '.tb-page button,.tb-page input,.tb-page select,.tb-page textarea{font-family:inherit}',
      '.tb-page button{cursor:pointer}',
      '.tb-spacer{flex:1 1 auto}',
      '.tb-muted{color:var(--t3)}',
      '.tb-load{padding:60px 32px;color:var(--t3);font-size:13px}',
      '.tb-error{padding:24px 32px;color:var(--danger);font-size:13px}',
      '.tb-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:80;padding:10px 16px;border-radius:8px;background:#1F2329;color:#fff;font-size:13px;box-shadow:0 6px 18px rgba(31,35,41,.18)}',
      '.tb-avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;color:#fff;font-weight:600;line-height:1;user-select:none}',
      '.tb-check{width:16px;height:16px;flex:none;margin:2px 0 0;padding:0;border:1.5px solid #C9CDD4;border-radius:4px;background:#fff;position:relative}',
      '.tb-check:hover{border-color:var(--pri)}',
      '.tb-check.done{background:var(--pri);border-color:var(--pri)}',
      '.tb-check.done::after{content:"";position:absolute;left:3px;top:3px;width:7px;height:4px;border-left:2px solid #fff;border-bottom:2px solid #fff;transform:rotate(-45deg)}',
      '.tb-progress{display:block;flex:1 1 auto;border-radius:999px;background:#EFF0F1;overflow:hidden;min-width:24px}',
      '.tb-progress > i{display:block;height:100%;border-radius:999px;background:var(--pri)}',
      '.tb-prio{display:inline-flex;align-items:center;justify-content:center;flex:none;height:18px;padding:0 5px;border:1px solid;border-radius:4px;font-size:11px;line-height:1;white-space:nowrap}',

      /* home */
      '.tb-home{flex:1 1 auto;min-height:0;overflow-y:auto;padding:28px 32px 56px}',
      '.tb-home-head{display:flex;align-items:center;gap:12px}',
      '.tb-home-head h1{margin:0;font-size:20px;font-weight:600;letter-spacing:.2px}',
      '.tb-home-count{font-size:12.5px;color:var(--t3)}',
      '.tb-search{display:flex;align-items:center;gap:7px;width:220px;height:32px;padding:0 11px;border:1px solid var(--border);border-radius:8px;background:#fff;color:var(--t4)}',
      '.tb-search:focus-within{border-color:var(--pri)}',
      '.tb-search input{flex:1 1 auto;min-width:0;height:100%;border:0;background:transparent;color:var(--ink);font-size:13px;outline:none}',
      '.tb-search input::placeholder{color:var(--t4)}',
      '.tb-tabs{display:flex;align-items:center;gap:28px;height:44px;margin-top:14px;border-bottom:1px solid var(--line)}',
      '.tb-tab{position:relative;height:44px;padding:0;border:0;background:transparent;color:var(--t2);font-size:14px}',
      '.tb-tab.active{color:var(--ink);font-weight:600}',
      '.tb-tab.active::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;border-radius:2px;background:var(--pri)}',
      '.tb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-top:20px}',
      '.tb-proj{position:relative;display:flex;flex-direction:column;min-height:164px;padding:16px;border:1px solid var(--border);border-radius:12px;background:#fff;box-shadow:0 1px 2px rgba(31,35,41,.04);cursor:pointer}',
      '.tb-proj:hover{border-color:#D0D5DE;box-shadow:0 3px 12px rgba(31,35,41,.07)}',
      '.tb-proj-head{display:flex;align-items:flex-start;gap:12px;min-width:0}',
      '.tb-proj-icon{display:flex;align-items:center;justify-content:center;width:48px;height:48px;flex:none;border-radius:12px;color:#fff}',
      '.tb-proj-text{flex:1 1 auto;min-width:0;padding-top:2px}',
      '.tb-proj-name{font-size:15px;font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tb-proj-desc{margin-top:3px;font-size:12.5px;color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tb-proj-groups{margin-top:10px;font-size:12px;color:var(--t2)}',
      '.tb-rate{display:flex;align-items:center;gap:10px;margin-top:8px;font-size:12px;color:var(--t3)}',
      '.tb-rate-label{white-space:nowrap}',
      '.tb-rate-num{font-size:12px;color:var(--t2);white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.tb-proj-foot{margin-top:auto;padding-top:10px;border-top:1px solid var(--line);font-size:12px;color:var(--t4)}',
      '.tb-proj-actions{position:absolute;right:10px;top:10px;display:none;align-items:center;gap:2px;padding:2px;border-radius:8px;background:rgba(255,255,255,.94)}',
      '.tb-proj:hover .tb-proj-actions,.tb-proj-actions.open{display:flex}',
      '.tb-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--t3)}',
      '.tb-icon-btn:hover{background:#F2F3F5;color:var(--ink)}',
      '.tb-icon-btn.star{color:var(--high)}',
      '.tb-grip{display:inline-flex;align-items:center;justify-content:center;width:18px;height:20px;border:0;padding:0;background:transparent;color:#C4C8CE;cursor:grab;touch-action:none}',
      '.tb-menu{position:absolute;z-index:30;min-width:132px;padding:5px;border:1px solid var(--border);border-radius:9px;background:#fff;box-shadow:0 8px 24px rgba(31,35,41,.12)}',
      '.tb-menu-item{display:block;width:100%;height:30px;padding:0 9px;border:0;border-radius:5px;background:transparent;color:var(--t2);font-size:13px;text-align:left;white-space:nowrap}',
      '.tb-menu-item:hover{background:#F5F7FA;color:var(--ink)}',
      '.tb-menu-item.danger{color:var(--danger)}',
      '.tb-swatches{display:flex;align-items:center;gap:6px;padding:6px 9px}',
      '.tb-swatch{width:18px;height:18px;padding:0;border:2px solid transparent;border-radius:50%}',
      '.tb-swatch.on{border-color:var(--ink)}',
      '.tb-inline-edit{display:flex;align-items:center;gap:6px;margin-top:6px}',
      '.tb-inline-edit input{width:100%;height:28px;padding:0 8px;border:1px solid var(--pri);border-radius:6px;font-size:13px;outline:none}',
      '.tb-mini-btn{height:26px;padding:0 8px;border:1px solid var(--border);border-radius:6px;background:#fff;color:var(--t2);font-size:12px;white-space:nowrap}',
      '.tb-mini-btn.primary{border-color:var(--pri);background:var(--pri);color:#fff}',
      '.tb-empty-box{padding:48px 24px;border:1px dashed var(--border);border-radius:12px;text-align:center;color:var(--t3)}',
      '.tb-empty-box h2{margin:0 0 6px;font-size:16px;font-weight:600;color:var(--ink)}',
      '.tb-empty-box p{margin:0 0 14px;font-size:13px}',
      '.tb-btn{height:32px;padding:0 13px;border:1px solid var(--border);border-radius:8px;background:#fff;color:var(--t2);font-size:13px}',
      '.tb-btn:hover{border-color:#C9CED6;background:#FAFBFC}',
      '.tb-btn.primary{border-color:var(--pri);background:var(--pri);color:#fff}',
      '.tb-btn.primary:hover{background:#2B62E0}',
      '.tb-sec{margin-top:32px}',
      '.tb-sec-head{display:flex;align-items:baseline;gap:10px}',
      '.tb-sec-head b{font-size:14px;font-weight:600}',
      '.tb-sec-head span{font-size:12px;color:var(--t3)}',
      '.tb-tpl-row{display:flex;flex-wrap:wrap;gap:12px;margin-top:12px}',
      '.tb-tpl{display:flex;align-items:flex-start;gap:10px;width:280px;padding:12px;border:1px solid var(--border);border-radius:12px;background:#fff;box-shadow:0 1px 2px rgba(31,35,41,.04);text-align:left}',
      '.tb-tpl:hover{border-color:var(--pri);box-shadow:0 3px 12px rgba(51,112,255,.12)}',
      '.tb-tpl-icon{display:flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:9px;background:#EAF1FF;color:var(--pri)}',
      '.tb-tpl-body{min-width:0}',
      '.tb-tpl-name{font-size:13.5px;font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tb-tpl-desc{margin-top:3px;font-size:12px;color:var(--t3);line-height:18px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',

      /* board */
      '.tb-board{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}',
      '.tb-board-head{display:flex;align-items:center;gap:12px;flex:0 0 auto;padding:18px 32px 12px}',
      '.tb-crumb{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--t3);min-width:0}',
      '.tb-crumb button{border:0;background:transparent;color:var(--t3);font-size:13px;padding:0}',
      '.tb-crumb button:hover{color:var(--pri)}',
      '.tb-crumb strong{font-size:14px;font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tb-board-body{display:flex;flex:1 1 auto;min-height:0}',
      '.tb-side{width:232px;flex:none;overflow-y:auto;padding:0 16px 28px 28px;border-right:1px solid var(--line)}',
      '.tb-progress-block{padding:14px 0 18px}',
      '.tb-big-rate{font-size:28px;font-weight:600;line-height:34px}',
      '.tb-done-text{margin-left:8px;font-size:12px;color:var(--t3)}',
      '.tb-side-progress{margin-top:10px}',
      '.tb-side-sec{margin-top:18px}',
      '.tb-side-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-size:12px;color:var(--t3)}',
      '.tb-side-row{display:flex;align-items:center;gap:6px;height:30px;padding:0 6px;border-radius:6px;color:var(--t2);font-size:13.5px;cursor:pointer;user-select:none}',
      '.tb-side-row:hover{background:#F7F8FA}',
      '.tb-side-row.active{background:#EAF1FF;color:var(--pri)}',
      '.tb-side-row .tb-grip{opacity:0;margin-left:auto}',
      '.tb-side-row:hover .tb-grip{opacity:1}',
      '.tb-stage-del{width:20px;height:20px;flex:none;padding:0;border:0;border-radius:5px;background:transparent;color:var(--t4);font-size:14px;line-height:1;opacity:0}',
      '.tb-side-row:hover .tb-stage-del{opacity:1}',
      '.tb-stage-del:hover{color:var(--danger);background:#FDEDEA}',
      '.tb-side-row-name{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tb-side-num{font-size:12px;color:var(--t3);flex:none;font-variant-numeric:tabular-nums}',
      '.tb-side-add{display:flex;align-items:center;gap:6px;height:30px;padding:0 6px;border:0;background:transparent;color:var(--t3);font-size:13px}',
      '.tb-side-add:hover{color:var(--pri)}',
      '.tb-side-input{width:100%;height:28px;padding:0 8px;border:1px solid var(--pri);border-radius:6px;font-size:13px;outline:none}',
      '.tb-switch-row{display:flex;align-items:center;gap:8px;height:32px;color:var(--t2);font-size:13px}',
      '.tb-switch{width:30px;height:17px;padding:0;border:0;border-radius:999px;background:#D8DBE0;position:relative;flex:none}',
      '.tb-switch::after{content:"";position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#fff;transition:transform .15s}',
      '.tb-switch.on{background:var(--pri)}',
      '.tb-switch.on::after{transform:translateX(13px)}',
      '.tb-switch-state{margin-left:auto;font-size:12px;color:var(--t3)}',
      '.tb-member{display:flex;align-items:center;gap:8px;height:30px;padding:0 6px;border-radius:6px;font-size:13px;color:var(--t2);cursor:pointer}',
      '.tb-member:hover{background:#F7F8FA}',
      '.tb-member.active{background:#EAF1FF;color:var(--pri)}',
      '.tb-desc{font-size:12.5px;line-height:20px;color:var(--t2);white-space:pre-wrap;word-break:break-word;cursor:text;border-radius:6px;padding:2px 4px;margin-left:-4px;min-height:24px}',
      '.tb-desc:hover{background:#F7F8FA}',
      '.tb-desc.empty{color:var(--t4)}',
      '.tb-desc-input{width:100%;min-height:80px;padding:8px;border:1px solid var(--pri);border-radius:8px;font-size:12.5px;line-height:20px;outline:none;resize:vertical}',
      '.tb-desc-foot{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12px;color:var(--t3)}',
      '.tb-cols{display:flex;align-items:flex-start;gap:16px;flex:1 1 auto;min-width:0;overflow-x:auto;overflow-y:hidden;padding:14px 32px 28px 16px}',
      '.tb-col{display:flex;flex-direction:column;width:300px;min-width:300px;max-height:100%;padding:8px 10px 10px;border-radius:12px;background:var(--col)}',
      '.tb-col.highlight{box-shadow:inset 0 0 0 2px var(--pri)}',
      '.tb-col-head{display:flex;align-items:center;gap:8px;flex:none;padding:2px 4px 10px}',
      '.tb-col-name{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tb-col-count{font-size:12px;color:var(--t3);background:#fff;border-radius:999px;padding:0 7px;line-height:18px}',
      '.tb-col-head .tb-grip{margin-left:auto;opacity:0}',
      '.tb-col-head:hover .tb-grip{opacity:1}',
      '.tb-col-body{display:flex;flex-direction:column;gap:8px;flex:0 1 auto;min-height:0;overflow-y:auto;padding-right:2px}',
      '.tb-card{flex:none;padding:10px;border:1px solid var(--border);border-radius:8px;background:#fff;box-shadow:0 1px 2px rgba(31,35,41,.04);cursor:pointer;user-select:none;touch-action:none}',
      '.tb-card:hover{border-color:#D0D5DE;box-shadow:0 3px 10px rgba(31,35,41,.08)}',
      '.tb-card.dragging{opacity:.35}',
      '.tb-card.done{background:#FCFCFD}',
      '.tb-card-top{display:flex;align-items:flex-start;gap:8px}',
      '.tb-card-title{flex:1 1 auto;min-width:0;font-size:13.5px;line-height:19px;color:var(--ink);word-break:break-word}',
      '.tb-card.done .tb-card-title{color:var(--t4);text-decoration:line-through}',
      '.tb-card-meta{display:flex;align-items:center;gap:8px;margin-top:8px;padding-left:24px;font-size:12px;color:var(--t3);min-height:18px}',
      '.tb-card-assignee{display:inline-flex;align-items:center;gap:5px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tb-sub-count{display:inline-flex;align-items:center;gap:3px;white-space:nowrap;color:var(--t3)}',
      '.tb-drop-line{height:3px;flex:none;border-radius:3px;background:var(--pri);margin:2px 0}',
      '.tb-nomatch{padding:14px 4px;text-align:center;font-size:12px;color:var(--t4)}',
      '.tb-col-add{display:flex;align-items:center;gap:6px;flex:none;height:32px;margin-top:8px;padding:0 6px;border:0;border-radius:6px;background:transparent;color:var(--t3);font-size:13px}',
      '.tb-col-add:hover{background:#EFF1F5;color:var(--pri)}',
      '.tb-col-add-input{width:100%;height:30px;padding:0 8px;border:1px solid var(--pri);border-radius:6px;background:#fff;font-size:13px;outline:none}',
      '.tb-drag{position:fixed;z-index:70;padding:10px;border:1px solid var(--border);border-radius:8px;background:#fff;box-shadow:0 12px 32px rgba(31,35,41,.18);transform:rotate(8deg);pointer-events:none;font-size:13.5px;line-height:19px}',

      /* drawer */
      '.tb-scrim{position:fixed;inset:0;z-index:40;background:rgba(31,35,41,.22)}',
      '.tb-drawer{position:fixed;right:0;top:0;bottom:0;z-index:41;display:flex;flex-direction:column;width:560px;max-width:100vw;background:#fff;box-shadow:-8px 0 24px rgba(31,35,41,.08);outline:none}',
      '.tb-drawer-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:22px 28px 24px}',
      '.tb-d-head{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--t3)}',
      '.tb-d-title{margin-top:12px;font-size:18px;font-weight:600;line-height:26px;word-break:break-word;cursor:text}',
      '.tb-d-title-input{width:100%;margin-top:12px;padding:4px 8px;border:1px solid var(--pri);border-radius:6px;font-size:18px;font-weight:600;line-height:26px;outline:none}',
      '.tb-fields{margin-top:14px;border-top:1px solid var(--line);padding-top:10px}',
      '.tb-field{display:flex;align-items:center;min-height:40px;gap:8px;font-size:13.5px}',
      '.tb-field-label{width:72px;flex:none;color:var(--t3);font-size:13px}',
      '.tb-field-value{flex:1 1 auto;min-width:0;position:relative;color:var(--ink)}',
      '.tb-select{height:30px;max-width:100%;padding:0 8px;border:1px solid transparent;border-radius:6px;background:#F7F8FA;color:var(--ink);font-size:13.5px;outline:none}',
      '.tb-select:focus{border-color:var(--pri)}',
      '.tb-assignee-wrap{display:flex;align-items:center;gap:7px}',
      '.tb-assignee-input{height:30px;min-width:0;flex:1 1 auto;padding:0 8px;border:1px solid transparent;border-radius:6px;background:#F7F8FA;color:var(--ink);font-size:13.5px;outline:none}',
      '.tb-assignee-input:focus{border-color:var(--pri)}',
      '.tb-assignee-menu{position:absolute;left:29px;top:32px;z-index:20;min-width:170px;max-height:180px;overflow-y:auto;padding:4px;border:1px solid var(--border);border-radius:8px;background:#fff;box-shadow:0 8px 20px rgba(31,35,41,.12)}',
      '.tb-assignee-opt{display:block;width:100%;height:28px;padding:0 8px;border:0;border-radius:5px;background:transparent;text-align:left;font-size:13px;color:var(--t2)}',
      '.tb-assignee-opt:hover{background:#F5F7FA;color:var(--ink)}',
      '.tb-segs{display:inline-flex;align-items:center;padding:2px;border-radius:999px;background:#F5F6F8}',
      '.tb-seg{min-width:44px;height:24px;padding:0 9px;border:1px solid transparent;border-radius:999px;background:transparent;color:var(--t2);font-size:12.5px}',
      '.tb-seg.on{background:#fff;border-color:var(--pri);color:var(--pri);font-weight:600}',
      '.tb-date{display:flex;align-items:center;gap:6px;color:var(--t3)}',
      '.tb-date input{height:30px;padding:0 8px;border:1px solid transparent;border-radius:6px;background:#F7F8FA;color:var(--ink);font-size:13.5px;outline:none}',
      '.tb-date input:focus{border-color:var(--pri)}',
      '.tb-d-sec{margin-top:16px;padding-top:12px;border-top:1px solid var(--line)}',
      '.tb-d-sec-head{display:flex;align-items:baseline;gap:10px}',
      '.tb-d-sec-head b{font-size:14px;font-weight:600}',
      '.tb-d-sec-head span{font-size:12px;color:var(--t3)}',
      '.tb-detail{margin-top:10px;width:100%;min-height:120px;padding:10px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;line-height:21px;color:var(--ink);outline:none;resize:vertical}',
      '.tb-detail:focus{border-color:var(--pri)}',
      '.tb-detail-foot{display:flex;align-items:center;gap:8px;margin-top:8px}',
      '.tb-detail-hint{font-size:12px;color:var(--t3)}',
      '.tb-text-btn{height:28px;padding:0 6px;border:0;background:transparent;color:var(--pri);font-size:13px}',
      '.tb-text-btn.muted{color:var(--t3)}',
      '.tb-sub-row{display:flex;align-items:center;gap:8px;height:32px;padding:0 4px;border-radius:6px}',
      '.tb-sub-row:hover{background:#F7F8FA}',
      '.tb-sub-title{flex:1 1 auto;min-width:0;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:text}',
      '.tb-sub-row.done .tb-sub-title{color:var(--t4);text-decoration:line-through}',
      '.tb-sub-input{flex:1 1 auto;min-width:0;height:26px;padding:0 6px;border:1px solid var(--pri);border-radius:5px;font-size:13px;outline:none}',
      '.tb-sub-del{width:22px;height:22px;border:0;border-radius:5px;background:transparent;color:var(--t4);font-size:14px;opacity:0}',
      '.tb-sub-row:hover .tb-sub-del{opacity:1}',
      '.tb-sub-add{display:flex;align-items:center;width:100%;height:32px;margin-top:6px;padding:0 4px;border:1px dashed var(--border);border-radius:6px;background:#fff;color:var(--t3);font-size:13px}',
      '.tb-sub-add:hover{border-color:var(--pri);color:var(--pri)}',
      '.tb-comment{padding:10px 0;border-bottom:1px solid var(--line)}',
      '.tb-comment:first-of-type{padding-top:0}',
      '.tb-comment-head{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--t3)}',
      '.tb-comment-head b{font-size:12.5px;font-weight:600;color:var(--t2)}',
      '.tb-comment-body{margin-top:5px;font-size:13.5px;line-height:21px;white-space:pre-wrap;word-break:break-word;color:var(--ink)}',
      '.tb-comment-input{width:100%;min-height:64px;margin-top:12px;padding:10px;border:1px solid var(--border);border-radius:8px;font-size:13.5px;line-height:21px;outline:none;resize:vertical}',
      '.tb-comment-input:focus{border-color:var(--pri)}',
      '.tb-comment-foot{display:flex;align-items:center;gap:8px;margin-top:8px}',
      '.tb-d-foot{flex:0 0 auto;padding:12px 28px;border-top:1px solid var(--line);font-size:12px;color:var(--t4)}',
    ]
    const STYLES = STYLE_LINES.join('\n')

    /* ---------------------------- small widgets -------------------------- */

    interface AddCardRowProps {
      readonly column: string
      readonly onCreate: (column: string, title: string) => void
    }

    function AddCardRow(props: AddCardRowProps): ReactElementLike {
      const [open, setOpen] = React.useState(false)
      const [text, setText] = React.useState('')
      if (!open) {
        return h(
          'button',
          {
            className: 'tb-col-add',
            type: 'button',
            'data-add-card': props.column,
            onClick: function () { setOpen(true) },
          },
          h(Glyph, { name: 'plus', size: 14 }),
          '添加任务',
        )
      }
      return h('input', {
        className: 'tb-col-add-input',
        autoFocus: true,
        value: text,
        placeholder: '任务标题，回车创建',
        'aria-label': '新任务标题',
        onChange: function (event: unknown) {
          setText((event as { target: { value: string } }).target.value)
        },
        onKeyDown: function (event: unknown) {
          const keyEvent = event as { key: string; target: { value: string }; preventDefault: () => void }
          if (keyEvent.key === 'Enter') {
            keyEvent.preventDefault()
            const title = keyEvent.target.value.trim()
            if (title.length > 0) props.onCreate(props.column, title)
            setText('')
          } else if (keyEvent.key === 'Escape') {
            setOpen(false)
            setText('')
          }
        },
        onBlur: function () {
          if (text.length === 0) setOpen(false)
        },
      })
    }

    interface DrawerProps {
      readonly card: Card
      readonly stages: readonly Stage[]
      readonly members: readonly string[]
      readonly me: string
      readonly saving: boolean
      readonly rollback: number
      readonly onPatch: (id: string, patch: CardPatch) => void
      readonly onSubmit: (id: string, patch: CardPatch) => Promise<boolean>
      readonly onComment: (id: string, text: string) => Promise<boolean>
      readonly onClose: () => void
    }

    function Drawer(props: DrawerProps): ReactElementLike {
      const card = props.card
      const [title, setTitle] = React.useState(card.title)
      const [titleEdit, setTitleEdit] = React.useState(false)
      const [detail, setDetail] = React.useState(card.description)
      const [saved, setSaved] = React.useState(false)
      const [subs, setSubs] = React.useState<readonly Subtask[]>(card.subtasks)
      const [subText, setSubText] = React.useState('')
      const [subEditId, setSubEditId] = React.useState<string | null>(null)
      const [subEditValue, setSubEditValue] = React.useState('')
      const [comment, setComment] = React.useState('')
      const [priority, setPriority] = React.useState<Priority | null>(card.priority)
      const [column, setColumn] = React.useState(card.column)
      const [assignee, setAssignee] = React.useState(card.assignee ?? '')
      const [due, setDue] = React.useState(card.due ?? '')
      const [assigneeOpen, setAssigneeOpen] = React.useState(false)

      React.useEffect(function () {
        const el = document.querySelector('.tb-drawer')
        if (el instanceof HTMLElement) el.focus()
      }, [])

      // Server state wins after every refresh and after a failed write.
      React.useEffect(function () {
        setTitle(card.title)
        setDetail(card.description)
        setSubs(card.subtasks)
        setPriority(card.priority)
        setColumn(card.column)
        setAssignee(card.assignee ?? '')
        setDue(card.due ?? '')
      }, [card.updatedAt, props.rollback])

      function patchSubs(next: readonly Subtask[]): void {
        setSubs(next)
        props.onPatch(card.id, { subtasks: next })
      }

      async function saveTitle(): Promise<void> {
        setTitleEdit(false)
        const value = title.trim()
        if (value.length === 0 || value === card.title) {
          setTitle(card.title)
          return
        }
        const ok = await props.onSubmit(card.id, { title: value })
        if (!ok) setTitle(card.title)
      }

      async function saveDetail(): Promise<void> {
        const ok = await props.onSubmit(card.id, { description: detail })
        if (!ok) {
          setDetail(card.description)
          return
        }
        setSaved(true)
        window.setTimeout(function () { setSaved(false) }, 1600)
      }

      async function sendComment(): Promise<void> {
        const text = comment.trim()
        if (text.length === 0) return
        setComment('')
        const ok = await props.onComment(card.id, text)
        if (!ok) setComment(text)
      }

      function commitAssignee(value: string): void {
        const next = value.trim().slice(0, 24)
        setAssignee(next)
        setAssigneeOpen(false)
        props.onPatch(card.id, { assignee: next.length === 0 ? null : next })
      }

      const doneSubs = subs.filter(function (sub: Subtask): boolean { return sub.done }).length
      const comments = [...card.comments].sort(function (left: Comment, right: Comment): number {
        if (left.at < right.at) return -1
        if (left.at > right.at) return 1
        return 0
      })

      return h(
        'div',
        { className: 'tb-drawer', tabIndex: -1, role: 'dialog', 'aria-label': '任务详情' },
        h(
          'div',
          { className: 'tb-drawer-scroll' },
          h(
            'div',
            { className: 'tb-d-head' },
            h('span', null, '任务 #' + card.id),
            h('span', { className: 'tb-spacer' }),
            h(
              'button',
              {
                className: 'tb-icon-btn',
                type: 'button',
                'aria-label': '关闭抽屉',
                onClick: props.onClose,
              },
              h(Glyph, { name: 'close', size: 16 }),
            ),
          ),
          titleEdit
            ? h('input', {
                className: 'tb-d-title-input',
                autoFocus: true,
                value: title,
                'aria-label': '任务标题',
                onChange: function (event: unknown) {
                  setTitle((event as { target: { value: string } }).target.value)
                },
                onKeyDown: function (event: unknown) {
                  const keyEvent = event as { key: string }
                  if (keyEvent.key === 'Enter') void saveTitle()
                  if (keyEvent.key === 'Escape') { setTitle(card.title); setTitleEdit(false) }
                },
                onBlur: function () { void saveTitle() },
              })
            : h(
                'div',
                { className: 'tb-d-title', title: '点击修改标题', onClick: function () { setTitleEdit(true) } },
                title,
              ),
          h(
            'div',
            { className: 'tb-fields' },
            h(
              'div',
              { className: 'tb-field' },
              h('span', { className: 'tb-field-label' }, '分组'),
              h(
                'span',
                { className: 'tb-field-value' },
                h(
                  'select',
                  {
                    className: 'tb-select',
                    value: column,
                    'aria-label': '分组',
                    onChange: function (event: unknown) {
                      const value = (event as { target: { value: string } }).target.value
                      setColumn(value)
                      props.onPatch(card.id, { column: value })
                    },
                  },
                  ...props.stages.map(function (stage: Stage) {
                    return h('option', { key: stage.key, value: stage.key }, stage.name)
                  }),
                ),
              ),
            ),
            h(
              'div',
              { className: 'tb-field' },
              h('span', { className: 'tb-field-label' }, '执行人'),
              h(
                'span',
                { className: 'tb-field-value' },
                h(
                  'div',
                  { className: 'tb-assignee-wrap' },
                  assignee.length > 0 ? h(Avatar, { name: assignee, size: 22 }) : null,
                  h('input', {
                    className: 'tb-assignee-input',
                    value: assignee,
                    maxLength: 24,
                    placeholder: '输入名字，可选已有成员',
                    'aria-label': '执行人',
                    onFocus: function () { setAssigneeOpen(true) },
                    onChange: function (event: unknown) {
                      setAssignee((event as { target: { value: string } }).target.value)
                      setAssigneeOpen(true)
                    },
                    onKeyDown: function (event: unknown) {
                      const keyEvent = event as { key: string; preventDefault: () => void }
                      if (keyEvent.key === 'Enter') { keyEvent.preventDefault(); commitAssignee(assignee) }
                      if (keyEvent.key === 'Escape') { setAssignee(card.assignee ?? ''); setAssigneeOpen(false) }
                    },
                    onBlur: function () { commitAssignee(assignee) },
                  }),
                ),
                assigneeOpen && props.members.length > 0
                  ? h(
                      'div',
                      { className: 'tb-assignee-menu' },
                      ...props.members.map(function (name: string) {
                        return h(
                          'button',
                          {
                            key: name,
                            className: 'tb-assignee-opt',
                            type: 'button',
                            onMouseDown: function (event: unknown) {
                              (event as { preventDefault: () => void }).preventDefault()
                              commitAssignee(name)
                            },
                          },
                          name,
                        )
                      }),
                    )
                  : null,
              ),
            ),
            h(
              'div',
              { className: 'tb-field' },
              h('span', { className: 'tb-field-label' }, '优先级'),
              h(
                'span',
                { className: 'tb-field-value' },
                h(
                  'div',
                  { className: 'tb-segs' },
                  ...PRIORITY_OPTIONS.map(function (option: { readonly key: Priority | null; readonly label: string }) {
                    return h(
                      'button',
                      {
                        key: option.label,
                        className: 'tb-seg' + (priority === option.key ? ' on' : ''),
                        type: 'button',
                        'aria-pressed': priority === option.key,
                        onClick: function () {
                          setPriority(option.key)
                          props.onPatch(card.id, { priority: option.key })
                        },
                      },
                      option.label,
                    )
                  }),
                ),
              ),
            ),
            h(
              'div',
              { className: 'tb-field' },
              h('span', { className: 'tb-field-label' }, '截止'),
              h(
                'span',
                { className: 'tb-field-value tb-date' },
                h('input', {
                  type: 'date',
                  value: due,
                  placeholder: '年/月/日',
                  'aria-label': '截止日期',
                  onChange: function (event: unknown) {
                    const value = (event as { target: { value: string } }).target.value
                    setDue(value)
                    props.onPatch(card.id, { due: value.length === 0 ? null : value })
                  },
                }),
              ),
            ),
          ),
          h(
            'div',
            { className: 'tb-d-sec' },
            h(
              'div',
              { className: 'tb-d-sec-head' },
              h('b', null, '任务详情'),
              h('span', null, '写清标准、参数、验收要求'),
            ),
            h('textarea', {
              className: 'tb-detail',
              value: detail,
              placeholder: '写清标准、参数、验收要求',
              'aria-label': '任务详情',
              onChange: function (event: unknown) {
                setDetail((event as { target: { value: string } }).target.value)
              },
              onKeyDown: function (event: unknown) {
                const keyEvent = event as { key: string; ctrlKey: boolean; metaKey: boolean; preventDefault: () => void }
                if (keyEvent.key === 'Enter' && (keyEvent.ctrlKey || keyEvent.metaKey)) {
                  keyEvent.preventDefault()
                  void saveDetail()
                }
              },
            }),
            h(
              'div',
              { className: 'tb-detail-foot' },
              h('span', { className: 'tb-detail-hint' },
                props.saving ? '正在保存… · Ctrl+Enter 保存 · 失焦不自动保存' : 'Ctrl+Enter 保存 · 失焦不自动保存'),
              h('span', { className: 'tb-spacer' }),
              h(
                'button',
                { className: 'tb-text-btn', type: 'button', onClick: function () { void saveDetail() } },
                saved ? '已保存' : '保存详情',
              ),
            ),
          ),
          h(
            'div',
            { className: 'tb-d-sec' },
            h(
              'div',
              { className: 'tb-d-sec-head' },
              h('b', null, '子任务'),
              h('span', null, String(doneSubs) + '/' + String(subs.length) + ' 完成'),
            ),
            h(
              'div',
              { style: { marginTop: '8px' } },
              ...subs.map(function (sub: Subtask) {
                if (subEditId === sub.id) {
                  return h(
                    'div',
                    { key: sub.id, className: 'tb-sub-row' },
                    h('input', {
                      className: 'tb-sub-input',
                      autoFocus: true,
                      value: subEditValue,
                      'aria-label': '子任务标题',
                      onChange: function (event: unknown) {
                        setSubEditValue((event as { target: { value: string } }).target.value)
                      },
                      onKeyDown: function (event: unknown) {
                        const keyEvent = event as { key: string }
                        if (keyEvent.key === 'Enter') {
                          const value = subEditValue.trim()
                          if (value.length > 0) {
                            patchSubs(subs.map(function (row: Subtask): Subtask {
                              return row.id === sub.id ? { id: row.id, title: value, done: row.done } : row
                            }))
                          }
                          setSubEditId(null)
                        }
                        if (keyEvent.key === 'Escape') setSubEditId(null)
                      },
                      onBlur: function () { setSubEditId(null) },
                    }),
                  )
                }
                return h(
                  'div',
                  { key: sub.id, className: 'tb-sub-row' + (sub.done ? ' done' : '') },
                  h(Check, {
                    done: sub.done,
                    onClick: function () {
                      patchSubs(subs.map(function (row: Subtask): Subtask {
                        return row.id === sub.id ? { id: row.id, title: row.title, done: !row.done } : row
                      }))
                    },
                  }),
                  h(
                    'span',
                    {
                      className: 'tb-sub-title',
                      title: '点击修改',
                      onClick: function () { setSubEditId(sub.id); setSubEditValue(sub.title) },
                    },
                    sub.title,
                  ),
                  h(
                    'button',
                    {
                      className: 'tb-sub-del',
                      type: 'button',
                      'aria-label': '删除子任务',
                      onClick: function () {
                        patchSubs(subs.filter(function (row: Subtask): boolean { return row.id !== sub.id }))
                      },
                    },
                    '×',
                  ),
                )
              }),
            ),
            h('input', {
              className: 'tb-sub-add',
              value: subText,
              placeholder: '+ 加一个子任务，Enter 确认',
              'aria-label': '添加子任务',
              onChange: function (event: unknown) {
                setSubText((event as { target: { value: string } }).target.value)
              },
              onKeyDown: function (event: unknown) {
                const keyEvent = event as { key: string; preventDefault: () => void }
                if (keyEvent.key !== 'Enter') return
                keyEvent.preventDefault()
                const value = subText.trim()
                if (value.length === 0) return
                patchSubs([...subs, { id: 's' + Date.now().toString(36) + String(subs.length), title: value, done: false }])
                setSubText('')
              },
            }),
          ),
          h(
            'div',
            { className: 'tb-d-sec' },
            h(
              'div',
              { className: 'tb-d-sec-head' },
              h('b', null, '备注与留言'),
              h('span', null, '写下进展、卡点、交接说明'),
            ),
            h(
              'div',
              { style: { marginTop: '10px' } },
              ...comments.map(function (entry: Comment) {
                return h(
                  'div',
                  { key: entry.id, className: 'tb-comment' },
                  h(
                    'div',
                    { className: 'tb-comment-head' },
                    h(Avatar, { name: entry.author || props.me, size: 18 }),
                    h('b', null, entry.author),
                    h('span', null, dateTime(entry.at)),
                  ),
                  h('div', { className: 'tb-comment-body' }, entry.text),
                )
              }),
            ),
            h('textarea', {
              className: 'tb-comment-input',
              value: comment,
              placeholder: '写一条备注或留言…',
              'aria-label': '写一条备注或留言',
              onChange: function (event: unknown) {
                setComment((event as { target: { value: string } }).target.value)
              },
              onKeyDown: function (event: unknown) {
                const keyEvent = event as { key: string; shiftKey: boolean; preventDefault: () => void }
                if (keyEvent.key === 'Enter' && !keyEvent.shiftKey) {
                  keyEvent.preventDefault()
                  void sendComment()
                }
              },
            }),
            h(
              'div',
              { className: 'tb-comment-foot' },
              h('span', { className: 'tb-detail-hint' }, 'Enter 发送 · Shift+Enter 换行'),
              h('span', { className: 'tb-spacer' }),
              h(
                'button',
                { className: 'tb-btn', type: 'button', onClick: function () { void sendComment() } },
                '发送',
              ),
            ),
          ),
        ),
        h('div', { className: 'tb-d-foot' }, '创建于 ' + dateTime(card.createdAt) + ' · 更新于 ' + dateTime(card.updatedAt)),
      )
    }

    /* ------------------------------- page -------------------------------- */

    function TaskboardPage(): ReactElementLike {
      const [view, setView] = React.useState<View>('home')
      const [projectId, setProjectId] = React.useState<string | null>(null)
      const [drawerId, setDrawerId] = React.useState<string | null>(null)
      const [home, setHome] = React.useState<HomeView | null>(null)
      const [board, setBoard] = React.useState<BoardView | null>(null)
      const [config, setConfig] = React.useState<ConfigView | null>(null)
      const [error, setError] = React.useState<string | null>(null)
      const [revision, setRevision] = React.useState(0)
      const [toast, setToast] = React.useState<string | null>(null)
      const [homeQuery, setHomeQuery] = React.useState('')
      const [homeTab, setHomeTab] = React.useState<HomeTab>('all')
      const [boardQuery, setBoardQuery] = React.useState('')
      const [memberFilter, setMemberFilter] = React.useState<string | null>(null)
      const [onlyMine, setOnlyMine] = React.useState(false)
      const [activeStage, setActiveStage] = React.useState<string | null>(null)
      const [menu, setMenu] = React.useState<string | null>(null)
      const [colorPicker, setColorPicker] = React.useState<string | null>(null)
      const [projectEdit, setProjectEdit] = React.useState<EditTarget | null>(null)
      const [editValue, setEditValue] = React.useState('')
      const [newStage, setNewStage] = React.useState(false)
      const [newStageValue, setNewStageValue] = React.useState('')
      const [descEdit, setDescEdit] = React.useState(false)
      const [descValue, setDescValue] = React.useState('')
      const [drag, setDrag] = React.useState<DragState | null>(null)
      const [drop, setDrop] = React.useState<DropTarget | null>(null)
      const [dropStage, setDropStage] = React.useState<string | null>(null)
      const [rollback, setRollback] = React.useState(0)
      const [saving, setSaving] = React.useState(false)

      const queue = React.useRef(new Map<string, CardPatch>())
      const flushTimer = React.useRef<number | null>(null)
      const toastTimer = React.useRef<number | null>(null)
      const dragRef = React.useRef<DragState | null>(null)
      const suppressClick = React.useRef(false)

      function showToast(text: string): void {
        setToast(text)
        if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
        toastTimer.current = window.setTimeout(function () {
          setToast(null)
          toastTimer.current = null
        }, 3200)
      }

      function refresh(): void {
        setRevision(function (value: number): number { return value + 1 })
      }

      React.useEffect(function () {
        let alive = true
        async function load(): Promise<void> {
          try {
            const homeView = await request<HomeView>('/api/taskboard/home')
            if (!alive) return
            setHome(homeView)
            setError(null)
            if (view === 'board') {
              const suffix = projectId === null ? '' : '?projectId=' + encodeURIComponent(projectId)
              const boardView = await request<BoardView>('/api/taskboard/board' + suffix)
              if (!alive) return
              setBoard(boardView)
              if (boardView.projectId !== null && boardView.projectId !== projectId) {
                setProjectId(boardView.projectId)
              }
            } else {
              setBoard(null)
            }
          } catch (failure) {
            if (alive) setError(errorOf(failure).message)
          }
        }
        void load()
        return function () { alive = false }
      }, [view, projectId, revision])

      React.useEffect(function () {
        let alive = true
        void request<ConfigView>('/api/taskboard/config').then(function (value: ConfigView): void {
          if (alive) setConfig(value)
        }).catch(function (): void { /* presentation config has static fallbacks */ })
        return function () { alive = false }
      }, [])

      React.useEffect(function () {
        return function () {
          if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
          if (flushTimer.current !== null) window.clearTimeout(flushTimer.current)
          window.removeEventListener('pointermove', onPointerMove)
          window.removeEventListener('pointerup', onPointerUp)
          window.removeEventListener('pointercancel', onPointerUp)
          void flushQueue()
        }
      }, [])

      React.useEffect(function () {
        function onKeyDown(event: KeyboardEvent): void {
          if (event.key !== 'Escape') return
          if (drawerId !== null) { setDrawerId(null); return }
          if (menu !== null) { setMenu(null); return }
          if (colorPicker !== null) { setColorPicker(null); return }
          if (projectEdit !== null) { setProjectEdit(null); return }
          if (descEdit) { setDescEdit(false); return }
          if (newStage) { setNewStage(false); return }
        }
        window.addEventListener('keydown', onKeyDown)
        return function () { window.removeEventListener('keydown', onKeyDown) }
      }, [drawerId, menu, colorPicker, projectEdit, descEdit, newStage])

      /* ---------------------------- mutations ---------------------------- */

      async function flushQueue(): Promise<void> {
        if (queue.current.size === 0) return
        const batch = [...queue.current.entries()]
        queue.current.clear()
        setSaving(true)
        let failed = 0
        let lastMessage = ''
        for (const [id, patch] of batch) {
          try {
            await request('/api/taskboard/cards', { method: 'PATCH', body: { id: id, ...patch } })
          } catch (failure) {
            failed += 1
            lastMessage = errorOf(failure).message
            // Keep the failed patch; the next edit retries it instead of losing it.
            queue.current.set(id, patch)
          }
        }
        setSaving(false)
        refresh()
        if (failed > 0) {
          showToast(String(failed) + ' 项没保存上：' + lastMessage)
          setRollback(function (value: number): number { return value + 1 })
          // Keep retrying in the background; a failed edit must not wait for another edit.
          if (flushTimer.current === null) {
            flushTimer.current = window.setTimeout(function () {
              flushTimer.current = null
              void flushQueue()
            }, 5000)
          }
        }
      }

      function queuePatch(id: string, patch: CardPatch): void {
        const existing = queue.current.get(id) ?? {}
        queue.current.set(id, { ...existing, ...patch })
        if (flushTimer.current !== null) window.clearTimeout(flushTimer.current)
        flushTimer.current = window.setTimeout(function () {
          flushTimer.current = null
          void flushQueue()
        }, 600)
      }

      async function submitDirect(id: string, patch: CardPatch): Promise<boolean> {
        try {
          await request('/api/taskboard/cards', { method: 'PATCH', body: { id: id, ...patch } })
          refresh()
          return true
        } catch (failure) {
          showToast('没保存上：' + errorOf(failure).message)
          return false
        }
      }

      async function sendComment(id: string, text: string): Promise<boolean> {
        try {
          await request('/api/taskboard/comments', { method: 'POST', body: { id: id, text: text } })
          refresh()
          return true
        } catch (failure) {
          showToast('留言没发上：' + errorOf(failure).message)
          return false
        }
      }

      async function patchProject(id: string, patch: ProjectPatch): Promise<boolean> {
        try {
          await request('/api/taskboard/projects', { method: 'PATCH', body: { id: id, ...patch } })
          refresh()
          return true
        } catch (failure) {
          showToast('项目没保存上：' + errorOf(failure).message)
          return false
        }
      }

      async function createCard(column: string, title: string): Promise<void> {
        const id = board?.project?.id ?? projectId
        if (id === null || id === undefined) return
        try {
          await request('/api/taskboard/cards', {
            method: 'POST',
            body: { projectId: id, column: column, title: title },
          })
          refresh()
        } catch (failure) {
          showToast('没建成任务：' + errorOf(failure).message)
        }
      }

      async function toggleDone(card: Card): Promise<void> {
        const ok = await submitDirect(card.id, { done: !card.done })
        if (!ok) setRollback(function (value: number): number { return value + 1 })
      }

      async function createFromTemplate(templateId: string): Promise<void> {
        try {
          const result = await request<{ ok: boolean; project: ProjectView }>(
            '/api/taskboard/templates/create',
            { method: 'POST', body: { templateId: templateId } },
          )
          setHomeTab('all')
          setHomeQuery('')
          setDrawerId(null)
          setProjectId(result.project.id)
          setView('board')
        } catch (failure) {
          showToast('没建成项目：' + errorOf(failure).message)
        }
      }

      async function addStage(name: string): Promise<void> {
        const id = board?.project?.id ?? null
        if (id === null) return
        const trimmed = name.trim().slice(0, 20)
        if (trimmed.length === 0) return
        const stages = [...currentStages(), { key: stageKey(), name: trimmed }]
        setNewStage(false)
        setNewStageValue('')
        await patchProject(id, { stages: stages })
      }

      function currentStages(): readonly Stage[] {
        return (board?.columns ?? []).map(function (column: ColumnView): Stage {
          return { key: column.key, name: column.name }
        })
      }

      async function saveDescription(): Promise<void> {
        const id = board?.project?.id ?? null
        if (id === null) return
        const ok = await patchProject(id, { description: descValue })
        if (ok) setDescEdit(false)
      }

      function openProject(id: string): void {
        setProjectId(id)
        setView('board')
        setDrawerId(null)
        setBoardQuery('')
        setMemberFilter(null)
        setOnlyMine(false)
        setActiveStage(null)
        setMenu(null)
      }

      function goHome(): void {
        setView('home')
        setDrawerId(null)
        setBoard(null)
        setMenu(null)
        setColorPicker(null)
        setDescEdit(false)
        setNewStage(false)
      }

      /* ------------------------------ derived ---------------------------- */

      const colors = config?.projectColors.length ? config.projectColors : FALLBACK_COLORS
      const me = config?.me ?? '我'
      const stages = currentStages()
      const query = boardQuery.trim().toLowerCase()
      const filterActive = query.length > 0 || memberFilter !== null || onlyMine

      function cardVisible(card: Card): boolean {
        if (query.length > 0) {
          const inTitle = card.title.toLowerCase().includes(query)
          const inAssignee = (card.assignee ?? '').toLowerCase().includes(query)
          if (!inTitle && !inAssignee) return false
        }
        if (memberFilter !== null && card.assignee !== memberFilter) return false
        if (onlyMine && card.assignee !== me) return false
        return true
      }

      function columnCards(key: string): readonly Card[] {
        const list = (board?.cards ?? []).filter(function (card: Card): boolean {
          return card.column === key && cardVisible(card)
        })
        // Completed cards stay in their original column, but sink to the bottom.
        return [...list.filter(function (card: Card): boolean { return !card.done }),
          ...list.filter(function (card: Card): boolean { return card.done })]
      }

      const selected = drawerId === null
        ? null
        : (board?.cards ?? []).find(function (card: Card): boolean { return card.id === drawerId }) ?? null

      /* ------------------------------ pointer ---------------------------- */

      function beginDrag(event: PointerLike, kind: 'card' | 'stage', id: string, label: string): void {
        if (event.button !== 0) return
        const rect = event.currentTarget.getBoundingClientRect()
        suppressClick.current = false
        dragRef.current = {
          kind: kind,
          id: id,
          x: event.clientX,
          y: event.clientY,
          nx: event.clientX,
          ny: event.clientY,
          ox: event.clientX - rect.left,
          oy: event.clientY - rect.top,
          width: kind === 'card' ? rect.width : 200,
          active: false,
          label: label,
        }
        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerUp)
        window.addEventListener('pointercancel', onPointerUp)
      }

      function closestAttr(element: Element | null, attr: string): string | null {
        const found = element?.closest('[' + attr + ']') as HTMLElement | null
        return found?.getAttribute(attr) ?? null
      }

      function columnBodyOf(key: string): HTMLElement | null {
        return document.querySelector('[data-column-body="' + key + '"]') as HTMLElement | null
      }

      /**
       * An empty column's body has no height, so a drop below its cards still
       * belongs to it. Bounded by the columns scroll area, otherwise a drop on
       * the board header would silently move a card.
       */
      function columnKeyAt(x: number, y: number): string | null {
        const area = document.querySelector('.tb-cols') as HTMLElement | null
        if (area === null) return null
        const bounds = area.getBoundingClientRect()
        if (y < bounds.top || y > bounds.bottom) return null
        const columns = Array.from(document.querySelectorAll('.tb-cols [data-column]')) as HTMLElement[]
        for (const column of columns) {
          const rect = column.getBoundingClientRect()
          if (x >= rect.left && x <= rect.right) return column.getAttribute('data-column')
        }
        return null
      }

      function resolveDrop(x: number, y: number, cardId: string): DropTarget | null {
        const element = document.elementFromPoint(x, y)
        const cardElement = element?.closest('[data-card-id]') as HTMLElement | null
        const hitBody = (cardElement ?? element)?.closest('[data-column-body]') as HTMLElement | null
        const column =
          hitBody?.getAttribute('data-column-body') ?? closestAttr(element, 'data-column') ?? columnKeyAt(x, y)
        if (column === null) return null
        const body = hitBody?.getAttribute('data-column-body') === column ? hitBody : columnBodyOf(column)
        const nodes = Array.from(body?.querySelectorAll('[data-card-id]') ?? []).filter(function (node: Element): boolean {
          return node.getAttribute('data-card-id') !== cardId
        }) as HTMLElement[]
        let beforeId: string | null = null
        if (cardElement !== null) {
          const rect = cardElement.getBoundingClientRect()
          const after = y > rect.top + rect.height / 2
          const index = nodes.indexOf(cardElement)
          const target = after ? nodes[index + 1] ?? null : nodes[index] ?? null
          beforeId = target?.getAttribute('data-card-id') ?? null
        } else {
          let index = 0
          while (index < nodes.length) {
            const node = nodes[index]
            if (node !== undefined && node.getBoundingClientRect().top > y) break
            index += 1
          }
          beforeId = nodes[index]?.getAttribute('data-card-id') ?? null
        }
        return { column: column, beforeId: beforeId }
      }

      function resolveStage(x: number, y: number, fromKey: string): string | null {
        const key = closestAttr(document.elementFromPoint(x, y), 'data-stage-key')
        return key === null || key === fromKey ? null : key
      }

      function onPointerMove(event: PointerEvent): void {
        const current = dragRef.current
        if (current === null) return
        const distance = Math.hypot(event.clientX - current.x, event.clientY - current.y)
        const active = current.active || distance > 4
        if (active) suppressClick.current = true
        const next: DragState = { ...current, nx: event.clientX, ny: event.clientY, active: active }
        dragRef.current = next
        setDrag(active ? next : null)
        if (!active) return
        event.preventDefault()
        if (next.kind === 'card') setDrop(resolveDrop(event.clientX, event.clientY, next.id))
        else setDropStage(resolveStage(event.clientX, event.clientY, next.id))
      }

      async function finishCardDrop(dragState: DragState, x: number, y: number): Promise<void> {
        const target = resolveDrop(x, y, dragState.id)
        if (target === null) return
        try {
          await request('/api/taskboard/cards', {
            method: 'PATCH',
            body: { id: dragState.id, column: target.column, beforeId: target.beforeId },
          })
          refresh()
        } catch (failure) {
          showToast('没移动成功：' + errorOf(failure).message)
        }
      }

      async function finishStageDrop(dragState: DragState, x: number, y: number): Promise<void> {
        const toKey = resolveStage(x, y, dragState.id)
        const id = board?.project?.id ?? null
        if (toKey === null || id === null) return
        const ordered = [...stages]
        const from = ordered.findIndex(function (stage: Stage): boolean { return stage.key === dragState.id })
        const to = ordered.findIndex(function (stage: Stage): boolean { return stage.key === toKey })
        if (from < 0 || to < 0 || from === to) return
        const moved = ordered[from]
        if (moved === undefined) return
        ordered.splice(from, 1)
        ordered.splice(to, 0, moved)
        await patchProject(id, { stages: ordered })
      }

      function onPointerUp(event: PointerEvent): void {
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
        window.removeEventListener('pointercancel', onPointerUp)
        const current = dragRef.current
        dragRef.current = null
        setDrag(null)
        setDrop(null)
        setDropStage(null)
        if (current === null || !current.active) return
        // Suppress only the click generated by this gesture, not the next one.
        suppressClick.current = true
        window.setTimeout(function () { suppressClick.current = false }, 0)
        if (current.kind === 'card') void finishCardDrop(current, event.clientX, event.clientY)
        else void finishStageDrop(current, event.clientX, event.clientY)
      }

      function guardedClick(action: () => void): void {
        if (suppressClick.current) {
          suppressClick.current = false
          return
        }
        action()
      }

      /* ---------------------------- render home -------------------------- */

      function renderProjectCard(project: ProjectSummary): ReactElementLike {
        const editing = projectEdit !== null && projectEdit.id === project.id
        const field = editing ? projectEdit.field : null
        const menuKey = 'p:' + project.id
        const rate = project.rate
        return h(
          'div',
          {
            key: project.id,
            className: 'tb-proj',
            'data-project-id': project.id,
            onClick: function () {
              if (menu !== null || colorPicker !== null || projectEdit !== null) return
              guardedClick(function () { openProject(project.id) })
            },
          },
          h(
            'div',
            { className: 'tb-proj-head' },
            h(
              'span',
              {
                className: 'tb-proj-icon',
                style: { background: 'linear-gradient(135deg,' + project.color + ',' + shade(project.color) + ')' },
              },
              h(Glyph, { name: 'folder', size: 22 }),
            ),
            h(
              'div',
              { className: 'tb-proj-text' },
              field === 'name'
                ? h(
                    'div',
                    { className: 'tb-inline-edit' },
                    h('input', {
                      autoFocus: true,
                      value: editValue,
                      'aria-label': '项目名',
                      onChange: function (event: unknown) {
                        setEditValue((event as { target: { value: string } }).target.value)
                      },
                      onKeyDown: function (event: unknown) {
                        const keyEvent = event as { key: string }
                        if (keyEvent.key === 'Enter') void patchProject(project.id, { name: editValue.trim() }).then(function (ok: boolean): void { if (ok) setProjectEdit(null) })
                        if (keyEvent.key === 'Escape') setProjectEdit(null)
                      },
                    }),
                    h('button', {
                      className: 'tb-mini-btn primary',
                      type: 'button',
                      onClick: function () { void patchProject(project.id, { name: editValue.trim() }).then(function (ok: boolean): void { if (ok) setProjectEdit(null) }) },
                    }, '保存'),
                  )
                : h('div', { className: 'tb-proj-name', title: project.name }, project.name),
              field === 'description'
                ? h(
                    'div',
                    { className: 'tb-inline-edit' },
                    h('input', {
                      autoFocus: true,
                      value: editValue,
                      'aria-label': '项目说明',
                      onChange: function (event: unknown) {
                        setEditValue((event as { target: { value: string } }).target.value)
                      },
                      onKeyDown: function (event: unknown) {
                        const keyEvent = event as { key: string }
                        if (keyEvent.key === 'Enter') void patchProject(project.id, { description: editValue }).then(function (ok: boolean): void { if (ok) setProjectEdit(null) })
                        if (keyEvent.key === 'Escape') setProjectEdit(null)
                      },
                    }),
                    h('button', {
                      className: 'tb-mini-btn primary',
                      type: 'button',
                      onClick: function () { void patchProject(project.id, { description: editValue }).then(function (ok: boolean): void { if (ok) setProjectEdit(null) }) },
                    }, '保存'),
                  )
                : project.description.length > 0
                  ? h('div', { className: 'tb-proj-desc', title: project.description }, project.description)
                  : null,
            ),
          ),
          h(
            'div',
            { className: 'tb-proj-actions' + (menu === menuKey || colorPicker === menuKey ? ' open' : '') },
            h(
              'button',
              {
                className: 'tb-icon-btn' + (project.starred ? ' star' : ''),
                type: 'button',
                title: project.starred ? '取消星标' : '加星标',
                'aria-label': project.starred ? '取消星标' : '加星标',
                onClick: function (event: unknown) {
                  (event as { stopPropagation: () => void }).stopPropagation()
                  void patchProject(project.id, { starred: !project.starred })
                },
              },
              h(Glyph, { name: 'star', size: 16 }),
            ),
            h(
              'button',
              {
                className: 'tb-icon-btn',
                type: 'button',
                'aria-label': '项目菜单',
                onClick: function (event: unknown) {
                  (event as { stopPropagation: () => void }).stopPropagation()
                  setMenu(menu === menuKey ? null : menuKey)
                  setColorPicker(null)
                },
              },
              h(Glyph, { name: 'more', size: 16 }),
            ),
          ),
          menu === menuKey
            ? h(
                'div',
                { className: 'tb-menu', style: { right: '10px', top: '40px' } },
                h('button', {
                  className: 'tb-menu-item',
                  type: 'button',
                  onClick: function (event: unknown) {
                    (event as { stopPropagation: () => void }).stopPropagation()
                    setProjectEdit({ id: project.id, field: 'name' })
                    setEditValue(project.name)
                    setMenu(null)
                  },
                }, '改名'),
                h('button', {
                  className: 'tb-menu-item',
                  type: 'button',
                  onClick: function (event: unknown) {
                    (event as { stopPropagation: () => void }).stopPropagation()
                    setProjectEdit({ id: project.id, field: 'description' })
                    setEditValue(project.description)
                    setMenu(null)
                  },
                }, '改说明'),
                h('button', {
                  className: 'tb-menu-item',
                  type: 'button',
                  onClick: function (event: unknown) {
                    (event as { stopPropagation: () => void }).stopPropagation()
                    setColorPicker(menuKey)
                    setMenu(null)
                  },
                }, '改颜色'),
                h('button', {
                  className: 'tb-menu-item danger',
                  type: 'button',
                  onClick: function (event: unknown) {
                    (event as { stopPropagation: () => void }).stopPropagation()
                    setMenu(null)
                    void patchProject(project.id, { archived: true })
                  },
                }, '归档'),
              )
            : null,
          colorPicker === menuKey
            ? h(
                'div',
                { className: 'tb-menu', style: { right: '10px', top: '40px' } },
                h(
                  'div',
                  { className: 'tb-swatches' },
                  ...colors.map(function (option: ColorOption) {
                    return h('button', {
                      key: option.name,
                      className: 'tb-swatch' + (project.color.toUpperCase() === option.color.toUpperCase() ? ' on' : ''),
                      type: 'button',
                      title: option.name,
                      style: { background: option.color },
                      onClick: function (event: unknown) {
                        (event as { stopPropagation: () => void }).stopPropagation()
                        setColorPicker(null)
                        void patchProject(project.id, { color: option.color })
                      },
                    })
                  }),
                ),
              )
            : null,
          h('div', { className: 'tb-proj-groups' }, String(project.groups) + ' 个分组'),
          h(
            'div',
            { className: 'tb-rate' },
            h('span', { className: 'tb-rate-label' }, '任务完成率'),
            h(Progress, { rate: rate, height: 4 }),
            h('span', { className: 'tb-rate-num' }, String(project.done) + '/' + String(project.total)),
          ),
          h(
            'div',
            { className: 'tb-proj-foot' },
            '更新于 ' + daysAgo(project.updatedAt, home?.today ?? '') +
              (project.members > 0 ? ' · ' + String(project.members) + ' 人' : ''),
          ),
        )
      }

      function renderHome(): ReactElementLike {
        const projects = home?.projects ?? []
        const q = homeQuery.trim().toLowerCase()
        const list = projects.filter(function (project: ProjectSummary): boolean {
          if (homeTab === 'starred' && !project.starred) return false
          if (q.length === 0) return true
          return project.name.toLowerCase().includes(q) || project.description.toLowerCase().includes(q)
        })
        const totalProjects = home?.counts.projects ?? projects.length
        const totalTasks = home?.counts.tasks ?? 0
        const templates = home?.templates ?? []
        return h(
          'div',
          { className: 'tb-home' },
          h(
            'div',
            { className: 'tb-home-head' },
            h('h1', null, '任务看板'),
            h('span', { className: 'tb-home-count' }, String(totalProjects) + ' 个项目 · ' + String(totalTasks) + ' 个任务'),
            h('span', { className: 'tb-spacer' }),
            h(
              'div',
              { className: 'tb-search' },
              h(Glyph, { name: 'search', size: 14 }),
              h('input', {
                value: homeQuery,
                placeholder: '搜索项目…',
                'aria-label': '搜索项目',
                onChange: function (event: unknown) {
                  setHomeQuery((event as { target: { value: string } }).target.value)
                },
              }),
            ),
          ),
          h(
            'div',
            { className: 'tb-tabs' },
            h(
              'button',
              {
                className: 'tb-tab' + (homeTab === 'all' ? ' active' : ''),
                type: 'button',
                onClick: function () { setHomeTab('all') },
              },
              '全部项目（' + String(totalProjects) + '）',
            ),
            h(
              'button',
              {
                className: 'tb-tab' + (homeTab === 'starred' ? ' active' : ''),
                type: 'button',
                onClick: function () { setHomeTab('starred') },
              },
              '星标',
            ),
          ),
          list.length > 0
            ? h('div', { className: 'tb-grid' }, ...list.map(renderProjectCard))
            : projects.length === 0
              ? h(
                  'div',
                  { className: 'tb-empty-box', style: { marginTop: '20px' } },
                  h('h2', null, '还没有项目'),
                  h('p', null, '从下面的模板一键创建，或者建一个空白项目'),
                  h('button', {
                    className: 'tb-btn primary',
                    type: 'button',
                    onClick: function () { void createFromTemplate('blank') },
                  }, '新建项目'),
                )
              : h('div', { className: 'tb-empty-box', style: { marginTop: '20px' } }, '没有匹配的项目'),
          h(
            'div',
            { className: 'tb-sec' },
            h(
              'div',
              { className: 'tb-sec-head' },
              h('b', null, '从模板创建'),
              h('span', null, '一键生成分组和任务，之后随便改'),
            ),
            h(
              'div',
              { className: 'tb-tpl-row' },
              ...templates.map(function (template: TemplateSummary) {
                return h(
                  'button',
                  {
                    key: template.id,
                    className: 'tb-tpl',
                    type: 'button',
                    'data-template-id': template.id,
                    onClick: function () { void createFromTemplate(template.id) },
                  },
                  h('span', { className: 'tb-tpl-icon' }, h(Glyph, { name: 'clip', size: 17 })),
                  h(
                    'span',
                    { className: 'tb-tpl-body' },
                    h('span', { className: 'tb-tpl-name' }, template.name),
                    h('span', { className: 'tb-tpl-desc' },
                      template.description.length > 0
                        ? template.description
                        : String(template.groups) + ' 组 · ' + String(template.tasks) + ' 个任务'),
                  ),
                )
              }),
            ),
          ),
        )
      }

      /* ---------------------------- render board ------------------------- */

      function renderSidebar(): ReactElementLike {
        const project = board?.project ?? null
        const progress = board?.progress ?? { done: 0, total: 0, rate: 0 }
        const members = project?.members ?? []
        return h(
          'aside',
          { className: 'tb-side' },
          h(
            'div',
            { className: 'tb-progress-block' },
            h(
              'div',
              null,
              h('span', { className: 'tb-big-rate' }, pct(progress.rate)),
              h('span', { className: 'tb-done-text' }, String(progress.done) + '/' + String(progress.total) + ' 已完成'),
            ),
            h('div', { className: 'tb-side-progress' }, h(Progress, { rate: progress.rate, height: 4 })),
          ),
          h(
            'div',
            { className: 'tb-side-sec' },
            h('div', { className: 'tb-side-title' }, h('span', null, '分组'), h('span', null, String(stages.length))),
            ...stages.map(function (stage: Stage) {
              const key = stage.key
              const count = board?.counts[key] ?? 0
              return h(
                'div',
                {
                  key: key,
                  className: 'tb-side-row' + (activeStage === key ? ' active' : '') + (dropStage === key ? ' active' : ''),
                  'data-stage-key': key,
                  onPointerDown: function (event: unknown) {
                    beginDrag(event as PointerLike, 'stage', key, stage.name)
                  },
                  onClick: function () {
                    guardedClick(function () {
                      setActiveStage(key)
                      const column = document.querySelector('[data-column="' + key + '"]')
                      if (column !== null) column.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' })
                    })
                  },
                },
                h('span', { className: 'tb-side-row-name', title: stage.name }, stage.name),
                h('span', { className: 'tb-side-num' }, String(count)),
                h('button', {
                  className: 'tb-stage-del',
                  type: 'button',
                  title: '删除分组',
                  'aria-label': '删除分组 ' + stage.name,
                  onClick: function (event: unknown) {
                    const click = event as { stopPropagation: () => void }
                    click.stopPropagation()
                    const id = board?.project?.id ?? null
                    if (id !== null) void patchProject(id, { stages: stages.filter(function (row: Stage): boolean { return row.key !== key }) })
                  },
                }, '×'),
                h('button', {
                  className: 'tb-grip',
                  type: 'button',
                  'aria-label': '拖动分组 ' + stage.name,
                  onPointerDown: function (event: unknown) {
                    const pointer = event as PointerLike & { stopPropagation: () => void }
                    pointer.stopPropagation()
                    beginDrag(pointer, 'stage', key, stage.name)
                  },
                }, h(Glyph, { name: 'grip', size: 14 })),
              )
            }),
            newStage
              ? h('input', {
                  className: 'tb-side-input',
                  autoFocus: true,
                  value: newStageValue,
                  placeholder: '分组名，回车创建',
                  'aria-label': '新分组名',
                  onChange: function (event: unknown) {
                    setNewStageValue((event as { target: { value: string } }).target.value)
                  },
                  onKeyDown: function (event: unknown) {
                    const keyEvent = event as { key: string }
                    if (keyEvent.key === 'Enter') void addStage(newStageValue)
                    if (keyEvent.key === 'Escape') { setNewStage(false); setNewStageValue('') }
                  },
                })
              : h(
                  'button',
                  { className: 'tb-side-add', type: 'button', onClick: function () { setNewStage(true) } },
                  h(Glyph, { name: 'plus', size: 13 }),
                  '新建分组',
                ),
          ),
          h(
            'div',
            { className: 'tb-side-sec' },
            h('div', { className: 'tb-side-title' }, h('span', null, '成员'), h('span', null, String(members.length))),
            h(
              'div',
              { className: 'tb-switch-row' },
              h('span', null, '只看我的'),
              h('button', {
                className: 'tb-switch' + (onlyMine ? ' on' : ''),
                type: 'button',
                'aria-label': '只看我的',
                'aria-pressed': onlyMine,
                style: { marginLeft: 'auto' },
                onClick: function () { setOnlyMine(!onlyMine) },
              }),
              h('span', { className: 'tb-switch-state' }, onlyMine ? '开' : '关'),
            ),
            ...members.map(function (member: MemberView) {
              return h(
                'div',
                {
                  key: member.name,
                  className: 'tb-member' + (memberFilter === member.name ? ' active' : ''),
                  onClick: function () {
                    setMemberFilter(memberFilter === member.name ? null : member.name)
                  },
                },
                h(Avatar, { name: member.name, size: 18 }),
                h('span', { className: 'tb-side-row-name' }, member.name),
              )
            }),
          ),
          h(
            'div',
            { className: 'tb-side-sec' },
            h('div', { className: 'tb-side-title' }, h('span', null, '项目说明')),
            descEdit
              ? h(
                  'div',
                  null,
                  h('textarea', {
                    className: 'tb-desc-input',
                    autoFocus: true,
                    value: descValue,
                    'aria-label': '项目说明',
                    onChange: function (event: unknown) {
                      setDescValue((event as { target: { value: string } }).target.value)
                    },
                    onKeyDown: function (event: unknown) {
                      const keyEvent = event as { key: string; ctrlKey: boolean; metaKey: boolean; preventDefault: () => void }
                      if (keyEvent.key === 'Enter' && (keyEvent.ctrlKey || keyEvent.metaKey)) {
                        keyEvent.preventDefault()
                        void saveDescription()
                      }
                    },
                  }),
                  h(
                    'div',
                    { className: 'tb-desc-foot' },
                    h('span', null, 'Ctrl+Enter 保存 · Esc 取消'),
                    h('span', { className: 'tb-spacer' }),
                    h('button', {
                      className: 'tb-mini-btn primary',
                      type: 'button',
                      onClick: function () { void saveDescription() },
                    }, '保存'),
                  ),
                )
              : h(
                  'div',
                  {
                    className: 'tb-desc' + ((project?.description ?? '').length === 0 ? ' empty' : ''),
                    title: '点击编辑',
                    onClick: function () {
                      setDescValue(project?.description ?? '')
                      setDescEdit(true)
                    },
                  },
                  (project?.description ?? '').length > 0 ? project?.description : '点击写点项目说明',
                ),
          ),
        )
      }

      function renderCard(card: Card): ReactElementLike {
        return h(
          'div',
          {
            key: card.id,
            className: 'tb-card' + (card.done ? ' done' : '') + (drag !== null && drag.kind === 'card' && drag.id === card.id ? ' dragging' : ''),
            'data-card-id': card.id,
            onPointerDown: function (event: unknown) {
              beginDrag(event as PointerLike, 'card', card.id, card.title)
            },
            onClick: function () {
              guardedClick(function () { setDrawerId(card.id) })
            },
          },
          h(
            'div',
            { className: 'tb-card-top' },
            h(Check, { done: card.done, onClick: function () { void toggleDone(card) } }),
            h('div', { className: 'tb-card-title' }, card.title),
            card.priority !== null ? h(PriorityTag, { priority: card.priority }) : null,
          ),
          h(
            'div',
            { className: 'tb-card-meta' },
            card.assignee !== null
              ? h(
                  'span',
                  { className: 'tb-card-assignee' },
                  h(Avatar, { name: card.assignee, size: 18 }),
                  card.assignee,
                )
              : null,
            card.subtaskTotal > 0
              ? h('span', { className: 'tb-sub-count' },
                  h(Glyph, { name: 'check', size: 12 }),
                  String(card.subtaskDone) + '/' + String(card.subtaskTotal))
              : null,
          ),
        )
      }

      function renderColumn(column: ColumnView): ReactElementLike {
        const list = columnCards(column.key)
        const children: ReactChild[] = []
        for (const card of list) {
          if (drop !== null && drop.column === column.key && drop.beforeId === card.id) {
            children.push(h('div', { key: 'drop-before-' + card.id, className: 'tb-drop-line' }))
          }
          children.push(renderCard(card))
        }
        if (drop !== null && drop.column === column.key && drop.beforeId === null) {
          children.push(h('div', { key: 'drop-end', className: 'tb-drop-line' }))
        }
        if (filterActive && list.length === 0) {
          children.push(h('div', { key: 'none', className: 'tb-nomatch' }, '没有匹配'))
        }
        return h(
          'section',
          {
            key: column.key,
            className: 'tb-col' + (activeStage === column.key ? ' highlight' : ''),
            'data-column': column.key,
            'data-stage-key': column.key,
          },
          h(
            'div',
            {
              className: 'tb-col-head',
              onPointerDown: function (event: unknown) {
                beginDrag(event as PointerLike, 'stage', column.key, column.name)
              },
            },
            h('span', { className: 'tb-col-name' }, column.name),
            h('span', { className: 'tb-col-count' }, String(column.count)),
            h('button', {
              className: 'tb-grip',
              type: 'button',
              'aria-label': '拖动列 ' + column.name,
              onPointerDown: function (event: unknown) {
                const pointer = event as PointerLike & { stopPropagation: () => void }
                pointer.stopPropagation()
                beginDrag(pointer, 'stage', column.key, column.name)
              },
            }, h(Glyph, { name: 'grip', size: 14 })),
          ),
          h('div', { className: 'tb-col-body', 'data-column-body': column.key }, ...children),
          h(AddCardRow, {
            column: column.key,
            onCreate: function (key: string, title: string): void { void createCard(key, title) },
          }),
        )
      }

      function renderBoard(): ReactElementLike {
        const project = board?.project ?? null
        if (project === null) {
          return h(
            'div',
            { className: 'tb-board' },
            h(
              'div',
              { className: 'tb-board-head' },
              h('div', { className: 'tb-crumb' }, h('button', { type: 'button', onClick: goHome }, '← 全部项目')),
            ),
            h(
              'div',
              { className: 'tb-empty-box', style: { margin: '40px 32px' } },
              h('h2', null, '还没有项目'),
              h('button', { className: 'tb-btn primary', type: 'button', onClick: goHome }, '返回项目列表'),
            ),
          )
        }
        const menuKey = 'board'
        return h(
          'div',
          { className: 'tb-board' },
          h(
            'div',
            { className: 'tb-board-head' },
            h(
              'div',
              { className: 'tb-crumb' },
              h('button', { type: 'button', onClick: goHome }, '← 全部项目'),
              h('span', null, '/'),
              h('strong', null, project.name),
            ),
            h('span', { className: 'tb-spacer' }),
            h(
              'div',
              { className: 'tb-search' },
              h(Glyph, { name: 'search', size: 14 }),
              h('input', {
                value: boardQuery,
                placeholder: '搜索任务 / 执行人',
                'aria-label': '搜索任务或执行人',
                onChange: function (event: unknown) {
                  setBoardQuery((event as { target: { value: string } }).target.value)
                },
              }),
            ),
            h('button', {
              className: 'tb-btn',
              type: 'button',
              onClick: function () { setNewStage(true); setMenu(null) },
            }, '+ 新建分组'),
            h(
              'div',
              { style: { position: 'relative' } },
              h(
                'button',
                {
                  className: 'tb-icon-btn',
                  type: 'button',
                  'aria-label': '项目菜单',
                  onClick: function () { setMenu(menu === menuKey ? null : menuKey); setColorPicker(null) },
                },
                h(Glyph, { name: 'more', size: 18 }),
              ),
              menu === menuKey
                ? h(
                    'div',
                    { className: 'tb-menu', style: { right: 0, top: 30 } },
                    h('button', {
                      className: 'tb-menu-item',
                      type: 'button',
                      onClick: function () {
                        setMenu(null)
                        setDescValue(project.description)
                        setDescEdit(true)
                      },
                    }, '编辑说明'),
                    h('button', {
                      className: 'tb-menu-item',
                      type: 'button',
                      onClick: function () { setColorPicker(menuKey); setMenu(null) },
                    }, '改颜色'),
                    h('button', {
                      className: 'tb-menu-item danger',
                      type: 'button',
                      onClick: function () {
                        setMenu(null)
                        void patchProject(project.id, { archived: true }).then(function (ok: boolean): void {
                          if (ok) goHome()
                        })
                      },
                    }, '归档'),
                  )
                : null,
              colorPicker === menuKey
                ? h(
                    'div',
                    { className: 'tb-menu', style: { right: 0, top: 30 } },
                    h(
                      'div',
                      { className: 'tb-swatches' },
                      ...colors.map(function (option: ColorOption) {
                        return h('button', {
                          key: option.name,
                          className: 'tb-swatch' + (project.color.toUpperCase() === option.color.toUpperCase() ? ' on' : ''),
                          type: 'button',
                          title: option.name,
                          style: { background: option.color },
                          onClick: function () {
                            setColorPicker(null)
                            void patchProject(project.id, { color: option.color })
                          },
                        })
                      }),
                    ),
                  )
                : null,
            ),
          ),
          h(
            'div',
            { className: 'tb-board-body' },
            renderSidebar(),
            h('div', { className: 'tb-cols' }, ...(board?.columns ?? []).map(renderColumn)),
          ),
        )
      }

      /* ------------------------------- root ------------------------------ */

      const body: ReactElementLike = error !== null && home === null
        ? h('div', { className: 'tb-error' }, '加载失败：' + error)
        : home === null
          ? h('div', { className: 'tb-load' }, '加载中…')
          : view === 'home'
            ? renderHome()
            : renderBoard()

      return h(
        'div',
        { className: 'tb-page' },
        h('style', null, STYLES),
        body,
        selected !== null
          ? h('div', { className: 'tb-scrim', onClick: function () { setDrawerId(null) } })
          : null,
        selected !== null
          ? h(Drawer, {
              key: selected.id,
              card: selected,
              stages: stages,
              members: (board?.project?.members ?? []).map(function (member: MemberView): string { return member.name }),
              me: me,
              saving: saving,
              rollback: rollback,
              onPatch: queuePatch,
              onSubmit: submitDirect,
              onComment: sendComment,
              onClose: function () { setDrawerId(null) },
            })
          : null,
        drag !== null && drag.active
          ? h('div', {
              className: 'tb-drag',
              style: { left: drag.nx - drag.ox, top: drag.ny - drag.oy, width: drag.width },
            }, drag.label)
          : null,
        toast !== null ? h('div', { className: 'tb-toast' }, toast) : null,
      )
    }

    /* ------------------------------ sidebar ------------------------------ */

    function PanelIcon(props: { size: number; active: boolean }): ReactElementLike {
      const [count, setCount] = React.useState(0)
      React.useEffect(function () {
        let alive = true
        async function loadBadge(): Promise<void> {
          try {
            const view = await request<{ count: number }>('/api/taskboard/badge')
            if (alive) setCount(view.count)
          } catch {
            // Decoration only.
          }
        }
        void loadBadge()
        const timer = window.setInterval(function () { void loadBadge() }, 60_000)
        return function () {
          alive = false
          window.clearInterval(timer)
        }
      }, [])
      const stroke = props.active
        ? 'var(--dsw-alias-label-primary,#E8E8EA)'
        : 'var(--dsw-alias-label-secondary,#9A9AA2)'
      return h(
        'span',
        { style: { position: 'relative', display: 'inline-flex', width: props.size, height: props.size } },
        h(
          'svg',
          {
            width: props.size,
            height: props.size,
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: stroke,
            strokeWidth: 1.6,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            'aria-hidden': true,
            style: { display: 'block' },
          },
          h('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 3 }),
          h('path', { d: 'M7.5 9h9M7.5 12.5h9M7.5 16h5' }),
        ),
        count > 0
          ? h('span', { className: 'tb-badge', title: String(count) + ' 张今日到期或逾期' }, count > 99 ? '99+' : String(count))
          : null,
      )
    }

    /* ---------------------------- registration --------------------------- */

    return {
      inject: ['slots'],
      apply(ctx: ClientCtx): () => void {
        const disposers: Array<() => void> = [
          ctx.slots.inject('main', function () {
            const stopMain = ctx.slots.register({ name: 'main', key: 'taskboard' }, TaskboardPage)
            const stopSidebar = ctx.slots.inject('sidebar.panellist', function () {
              return ctx.slots.register(
                { name: 'sidebar.panellist', id: 'taskboard', order: 27, label: '任务看板' },
                PanelIcon as ClientComponent,
              )
            })
            return function () {
              stopSidebar()
              stopMain()
            }
          }),
        ]
        return function () {
          for (const dispose of [...disposers].reverse()) dispose()
        }
      },
    }
  },
})
