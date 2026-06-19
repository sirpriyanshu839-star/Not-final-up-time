---
name: Orval query-param collision
description: Adding query params to endpoints that also have path params causes TS2308 in the api-zod barrel export.
---

## Rule
Do NOT add query parameters to OpenAPI endpoints that also have path parameters, if those query params would cause Orval to generate a `<OperationIdPascal>Params` type that collides between `generated/api.ts` and `generated/types/`.

## Why
Orval emits `<OperationIdPascal>Params` for the combined path+query params schema into `generated/api.ts`. It also emits the same name into `generated/types/`. The `lib/api-zod` barrel re-exports both with `export *`, causing:

```
error TS2308: Module "./generated/api" has already exported a member named 'GetMonitorLogsParams'.
```

The build fails after codegen during `pnpm -w run typecheck:libs`.

## How to apply
- If an endpoint needs filtering/pagination, handle it server-side (e.g., always return last 100 rows) rather than via query params.
- If you must add query params, use a separate endpoint without path params, or restructure so the combined Params name doesn't collide.
- The collision happens specifically when both path params AND query params exist on the same operation, and the Orval-generated name matches a type in `generated/types/`.
