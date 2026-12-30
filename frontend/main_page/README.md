# Main_Page frontend

Use Node 22.23.4 to match CI. Run these commands from `frontend/main_page`.

```sh
npm ci --legacy-peer-deps
npm run dev
```

Set `NEXT_PUBLIC_API_BASE_URL` to the local API origin. It defaults to `http://localhost:8000`. See [.env.example](.env.example) for integrations. Only public values belong in browser configuration.

## Development

- Route entries live in `app/[locale]`. Use `components/auth`, `components/features` and shared controls in `components/ui` for page content.
- Put asynchronous UI state in hooks, HTTP operations in services, and pure business rules in lib. Keep English and Chinese keys synchronized in language.
- Run `npm run lint`, `npm run typecheck` and `npm run test:unit`. Run `npm run test:business` for focused registration and billing checks.

## Build targets

- `npm run build` produces a standalone Next.js server for Docker and browser tests. Prepare its static assets with `npm run test:e2e:prepare`.
- For Cloudflare Pages use `CF_PAGES=1` and `npm run pages:build` in Linux with Bash and Git. Verify `.vercel/output/static/_worker.js/index.js`. The CI job builds this target independently without publishing it.
- The Pages adapter uses legacy peer resolution. Keep the lockfile in sync and check both builds when changing framework dependencies.

See [CI testing](../../docs/ci-testing.md) and [architecture](../../docs/architecture.md).
