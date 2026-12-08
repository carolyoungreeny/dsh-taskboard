/**
 * Named aliases over the minimal ambient DSH Host types in `globals.d.ts`, so
 * the DSH-facing surface stays explicit and narrow. Only `adapters/` and
 * `composition/` may import this module.
 */
export type Fs = HostFs
export type FsTarget = globalThis.FsTarget
export type FsDirEntry = globalThis.FsDirEntry
export type FsWriteIntent = globalThis.FsWriteIntent
export type FsWriteOutcome = globalThis.FsWriteOutcome
export type SandboxExecutionPolicy = globalThis.SandboxExecutionPolicy
export type WebRoute = HostWebRoute
export type WebHandler = HostHandler
export type Host = HostContext
