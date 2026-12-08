import type { ConfigInput } from './src/adapters/out/config.js'
import type { Host } from './src/adapters/host-types.js'
import { createRuntime } from './src/composition/runtime.js'

/**
 * Host entry. Its only jobs: declare `inject`, assemble the composition root,
 * and register the HTTP routes it returns. `webServer`, `fs` and
 * `workingDirectory` must be injected — reading them without `inject` throws.
 */
export const inject = ['webServer', 'fs', 'workingDirectory'] as const

export function apply(ctx: Host, config: ConfigInput): void {
  const runtime = createRuntime(ctx, config)
  const disposers = runtime.routes.map((route) => ctx.webServer.register(route))
  ctx.effect(() => () => {
    for (const dispose of [...disposers].reverse()) dispose()
  })
}
