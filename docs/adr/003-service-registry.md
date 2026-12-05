# ADR-003: Services register themselves

- **Status:** accepted
- **Date:** 2026-12-01 (taken over from Tonwerk, 2026-11-21)

## Context

Plugins need things beyond the shell's extension points: write access to their part of the workspace, the file
format registry, the Home page's widgets, tours, the user's local AI model, the simple/pro mode. If the plugin API
(`src/plugin-api.ts`, `PluginContext`) got one group per service, every new service – and every service a plugin
offers to other plugins – would change the API module again, and the API would know every feature.

## Decision

1. `PluginContext` has one generic group: `ctx.services.get(id)` and `ctx.services.provide(id, service)`
   (`src/plugin-host/serviceRegistry.ts`). The API module knows no service.
2. The types come from an open interface `ServiceMap`. Whoever offers a service adds its entry by declaration
   merging next to its own code:
   ```ts
   declare module '@/plugin-api' {
     interface ServiceMap {
       formats: FormatsService;
     }
   }
   ```
3. Core features register themselves at start (`provideWorkspaceService`, `startFormats`, `startSettings`,
   `startTours`, wired by `src/app/startApp.ts`). Plugins provide through `ctx.services.provide` (`home`, `ai`); the
   host withdraws the service when the plugin is switched off.
4. One provider per id. `get` throws `service.missing` when nobody provides it; a plugin that needs a service from
   another plugin lists that plugin in `dependsOn`.
5. A service may give each plugin its own view: `forPlugin(manifest, track)`. With `track` a service's registrations
   (formats, tours, Home widgets) are withdrawn with the plugin, like those through `ctx` itself.
6. Adding a service is additive and does not raise `API_VERSION`. Changing a service's shape is that service's
   breaking change, not the API's.

## Consequences

- `src/plugin-api.ts` and `PluginContext` change rarely: only for new kinds of shell extension points (nav items,
  project views, task sections …), not for new services.
- Plugins name a service by a string id; a typo is a type error, because the id must be a key of `ServiceMap`.
- Types of a service are reached through the map (`ServiceMap['formats']`) or re-exported from `@/plugin-api`, so
  plugins still import only `@/plugin-api` and `@/shared/ui`.
- The `workspace` service's `mutate` refuses to run outside an undoable command, so a service cannot become a way
  around undo (ADR-004).
