# Inglenook

A personal EPUB reader built with React, a Next.js static export, Dexie, custom sandboxed EPUB rendering, and optional Supabase sync.

```sh
npm ci
npm run dev
npm run test
npm run build
```

Production files are exported to `out/`. Serve that directory over HTTPS (or localhost); service workers require a secure context. Use `npm run test:e2e` for browser flows and `npm run test:performance` for the throttled-device benchmark after building.

See [the architecture](docs/ARCHITECTURE.md), [binding decisions](docs/DECISIONS.md), and [older-device performance notes](docs/PERFORMANCE.md) for implementation and verification details. Settings → Visual quality offers Automatic, Full, and Light effects without removing reading tools.
