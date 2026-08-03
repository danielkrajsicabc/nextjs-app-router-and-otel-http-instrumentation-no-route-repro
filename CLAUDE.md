# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Purpose

Reproduction repo for a Next.js App Router bug: for streaming/dynamic routes, the `instrumentation-http` HTTP root span ends on `response.close` before Next.js's `BaseServer.handleRequest` span ends. Next.js's attempt to promote `http.route` onto the root HTTP span then fails with "Cannot execute the operation on ended Span". Static (buffered) routes work correctly and serve as the baseline.

## Commands

All commands run from `reproduction-app/`, or via pnpm workspaces from the root.

```bash
pnpm install               # install deps

# Production mode — the repro target
pnpm build                 # next build
pnpm start                 # next start (port 3000)

# Dev mode — for reference only; uses --webpack flag
pnpm dev
```

Do not switch to Turbopack; the repro is webpack-specific.

## Reproducing the Bug

```bash
# Static route — http.route IS set on root HTTP span (correct baseline)
curl http://localhost:3000/

# Streaming route — http.route is NOT set on root HTTP span (the bug)
curl http://localhost:3000/dynamic
```

Watch server stdout for `ConsoleSpanExporter` output. The root `GET` span (from `@opentelemetry/instrumentation-http`) will have `http.route: "/"` for the static route and no `http.route` for the dynamic route. The "Cannot execute the operation on ended Span" log confirms the race condition.

The `[probe]` line should read `[probe] http.Server.prototype.emit wrapped: true`. If `false`, the RITM retro-patch failed — see `otel/setUpOTel.ts` comments.

## Architecture

```
pnpm-workspace.yaml             # publicHoistPattern for RITM/IITM singletons
reproduction-app/
  instrumentation.ts            # Next.js instrumentation hook; calls setUpOTel() on nodejs runtime
  otel/setUpOTel.ts             # NodeSDK init + process.getBuiltinModule retro-patch
  app/
    page.tsx                    # Static route — correct baseline (http.route works)
    dynamic/page.tsx            # Streaming route — bug repro (http.route missing)
  next.config.ts                # serverExternalPackages keeps OTel out of webpack bundle
```

## Key Technical Notes

**`serverExternalPackages`**: RITM patches `Module.prototype.require`. Inside webpack-compiled server code, `require()` becomes `__webpack_require__()` which bypasses RITM. Externalising the OTel packages makes webpack emit native `require()` calls so RITM's hook fires. `@opentelemetry/exporter-trace-otlp-http` is NOT in this list (it's not used in the repro).

**`process.getBuiltinModule` retro-patch**: Even with externalised packages, `http` is already in `require.cache` when `register()` runs (Next.js bootstraps its HTTP server before calling instrumentation). `process.getBuiltinModule` (Node ≥22.3.0) is also hooked by RITM and is not transformed by webpack. Calling it after `sdk.start()` forces RITM's `onrequire` hook to run on the already-loaded `http` module, wrapping `http.Server.prototype.emit` retroactively. In real apps this fires naturally via some later `require('http')` call from a logger, profiler, etc.

**The race condition**: `instrumentation-http` v0.219.0 ends the HTTP server span on `response.close` (TCP connection closed by client), not `response.finish` (last byte written). For streaming responses, the client closes the connection as soon as the last chunk arrives — before Next.js's post-response cleanup completes. Buffered responses flush everything at once, so `close` fires after cleanup and the timing is correct.

**`next@canary`** is pinned — always update to canary before testing. Dev mode uses `--webpack` explicitly.
