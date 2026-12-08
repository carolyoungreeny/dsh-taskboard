/**
 * Minimal, local ambient declarations for the DSH surfaces this plugin touches.
 * Nothing here is `any`: every member is one we actually call, typed to the
 * contract verified against the running installation (cordis_inspect).
 *
 * `src/domain` and `src/application` never reference these globals; the
 * `scripts/check-layers.mjs` guard keeps that true.
 *
 * `client.ts` is a classic script (no top-level import/export) because DSH
 * loads browser bundles through `window.__ModuleLoader__.load(...)`.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

declare global {
  /* ------------------------------------------------------------------ *
   * Client half
   * ------------------------------------------------------------------ */

  interface ReactElementLike {}

  type ReactChild =
    | ReactElementLike
    | string
    | number
    | boolean
    | null
    | undefined
    | readonly ReactChild[]

  type ClientComponent = (props: Record<string, unknown>) => ReactElementLike | null

  interface ReactLike {
    createElement(
      type: string,
      props?: Record<string, unknown> | null,
      ...children: ReactChild[]
    ): ReactElementLike
    createElement<P>(
      type: (props: P) => ReactElementLike | null,
      props: P,
      ...children: ReactChild[]
    ): ReactElementLike
    useState<S>(initial: S | (() => S)): readonly [S, (next: S | ((prev: S) => S)) => void]
    useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void
    useLayoutEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void
    useMemo<T>(factory: () => T, deps: readonly unknown[]): T
    useRef<T>(initial: T): { current: T }
    useCallback<T>(callback: T, deps: readonly unknown[]): T
  }

  interface ClientRequire {
    (specifier: 'react'): ReactLike
    (specifier: string): unknown
  }

  interface MainSlotOptions {
    readonly name: 'main'
    readonly key: string
  }

  interface SidebarSlotOptions {
    readonly name: 'sidebar.panellist'
    readonly id: string
    readonly order?: number
    readonly label?: string | (() => string)
  }

  type SlotOptions = MainSlotOptions | SidebarSlotOptions

  interface ClientSlots {
    inject(key: string, callback: () => (() => void) | void): () => void
    register(options: SlotOptions, component: ClientComponent): () => void
  }

  interface ClientThemeDefinition {
    readonly id: string
    readonly colorScheme: 'light' | 'dark'
  }

  interface ClientThemeSnapshot {
    readonly preference: string
    readonly active: ClientThemeDefinition
    readonly revision: number
  }

  interface ClientThemeService {
    getTheme(): ClientThemeSnapshot
  }

  interface ClientCtx {
    readonly slots: ClientSlots
    readonly theme: ClientThemeService
    on(event: 'theme/change', listener: () => void): () => void
  }

  interface ClientModuleFace {
    readonly inject?: readonly string[]
    apply(ctx: ClientCtx): void | (() => void)
  }

  interface ClientModuleRegistration {
    readonly id: string
    factory(require: ClientRequire): ClientModuleFace
  }

  interface Window {
    __ModuleLoader__: {
      load(registration: ClientModuleRegistration): void
    }
  }

  /* ------------------------------------------------------------------ *
   * Host half — only the services this plugin injects and calls
   * ------------------------------------------------------------------ */

  interface FsTarget {
    readonly targetKey: string
    readonly displayPath: string
  }

  interface FsDirEntry {
    readonly name: string
    readonly type: 'file' | 'directory' | 'other'
    readonly target: FsTarget
  }

  interface FsWriteIntent {
    readonly kind: 'createIfAbsent'
  }

  interface SandboxExecutionPolicy {
    readonly mode: 'workspace-write'
    readonly workspaceRoot: string
    readonly additionalWritableRoots: readonly string[]
  }

  interface FsWriteOutcome {
    readonly operation: 'create' | 'update'
    readonly after: string
  }

  interface HostFs {
    resolve(path: string, opts?: { cwd?: string }): Promise<FsTarget>
    readText(target: FsTarget): Promise<string>
    listDir(target: FsTarget): Promise<readonly FsDirEntry[]>
    writeText(
      target: FsTarget,
      content: string,
      expected?: FsWriteIntent,
      signal?: AbortSignal,
      sandboxPolicy?: SandboxExecutionPolicy,
    ): Promise<FsWriteOutcome>
  }

  interface HostWorkingDirectory {
    readonly defaultDirectory: string
  }

  type HostHandler = (
    req: IncomingMessage,
    res: ServerResponse,
    peer?: unknown,
  ) => void | Promise<void>

  type HostResource = (request: Request, peer?: unknown) => Promise<Response>

  interface WebRouteBase {
    readonly kind: 'exact' | 'prefix'
    readonly path: string
    readonly auth: 'anonymous' | 'required' | 'deny'
  }

  type HostWebRoute =
    | (WebRouteBase & { readonly handler: HostHandler })
    | (WebRouteBase & { readonly resource: HostResource })

  interface HostWebServer {
    register(route: HostWebRoute): () => void
  }

  interface HostLogger {
    warn(message: string): void
    error(message: string): void
  }

  interface HostContext {
    readonly webServer: HostWebServer
    readonly fs: HostFs
    readonly workingDirectory: HostWorkingDirectory
    readonly logger?: HostLogger
    effect(callback: () => () => void): () => void
  }
}

export {}
