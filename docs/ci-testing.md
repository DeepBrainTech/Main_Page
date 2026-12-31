# CI testing

The `CI` workflow runs on pull requests, pushes to `main`, `master`, or `develop`,
manual dispatch, and daily at 08:00 UTC. New runs cancel older runs for the same
event and branch or PR. It runs tests only; it does not deploy or need production secrets.

## Required checks

- **Frontend checks and build**: ESLint, TypeScript, existing navigation and
  achievement tests, registration and subscription rules, English/Chinese key and ICU argument checks, and a production build.
- **Cloudflare Pages build** runs the Pages adapter with `CF_PAGES=1` on Linux and checks that `.vercel/output/static/_worker.js/index.js` exists and is nonempty. It uses no deployment credentials.
- **Backend business tests** run the SQLite and FastAPI suites and report statement
  and branch coverage for services, routes and auth. Standalone Learning and English
  Reading modules are excluded from this metric. Shared route modules are included.
- **Browser navigation smoke tests**: Playwright against the production standalone
  app built by the frontend job. PRs use desktop and mobile Chromium; nightly runs also
  use Firefox and WebKit. Failures retain screenshots, video, and traces in the
  `browser-test-results` artifact for seven days.
  The same job then runs the isolated PostgreSQL, Redis and Chromium checks below.
  Scheduled and manual runs also report production npm advisories without blocking CI.

Configure these four job names as required status checks in GitHub branch rules
after the first workflow run. Branch rules are not changed by adding the workflow file.

## Run locally

Use Node 22.23.4 (matching the frontend Docker image) and Python 3.11.

```sh
cd frontend/main_page
npm ci --legacy-peer-deps
npm run lint
npm run typecheck
npm run test:unit
```

`npm run typecheck` first runs `next typegen` to generate `next-env.d.ts`
and route declarations before running TypeScript. These generated files are
not checked in, so a clean checkout needs this step to resolve static image
imports without first running a development server or production build.

Browser fixtures intercept API requests, block external browser requests, and fail
on unexpected API endpoints or uncaught page errors. They verify frontend behavior,
not the correctness of the mocked backend. Build with local API addresses so no
production endpoint is embedded in the standalone app:

```sh
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000 NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 NEXT_PUBLIC_GOOGLE_CLIENT_ID= npm run build
npm run test:e2e:prepare
npx playwright install --with-deps chromium
npm run test:e2e
```

Those environment assignments use POSIX shell syntax. In PowerShell, set the same
variables with `$env:NAME = 'value'` before building. If an installed Chromium browser
is preferred locally, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable.
To inspect failures locally, run `npx playwright show-report` or
`npx playwright show-trace <trace.zip>`.

```sh
cd backend/api
python -m venv .venv
# Activate .venv for your shell before installing dependencies.
python -m pip install -r requirements-test.txt
PYTHON_DOTENV_DISABLED=1 PYTHONDONTWRITEBYTECODE=1 DATABASE_URL=sqlite:///ci-bootstrap-unused.db python -m coverage run --branch --source=services,routes,auth --omit='*learning*,*english_reading*' -m unittest discover -s tests -p 'test_*.py' -v
python -m coverage report --sort=cover
```

## Integration checks before release

With Docker running and the Python test dependencies installed, run the following
from `backend/api`. The browser option requires the prepared production build and
Chromium from the steps above. Leave ports 8000 and 3100 free.

```sh
python tests/portal_stack.py --browser
```

Omit `--browser` to run just the migration and API checks. For an alternative API
port, use `--port 18149` and set both public API URLs to http://127.0.0.1:18149
before building Next.js. Run one Playwright suite at a time on port 3100.

#### Optional cross-repository game checks

From `backend/api`, run `python tests/game_rewards_stack.py` with Docker and
Node 22 available. The runner expects sibling checkouts `../ChessMater`, `../number-blast` and
`../Chess-Tourmaster/chess-tourmaster` relative to the Main_Page repository
root, including their portal-rewards integration scripts, installed dependencies
and generated Prisma clients for Knightours and Number Blast. The single-repository CI job does
not have these checkouts. For Chromium, prepare the frontend as above and run
`python tests/game_rewards_stack.py --browser` with the matching API port.

The game runner uses separate disposable databases and local JWT keys.
Freefall sends synthetic move counts via its client tracker to Express.
Knightours submits catalog solutions to its Next.js route handlers and runs
post-response callbacks in the test process. Number Blast runs its migrations,
checks all three inventories, submits progress through its handlers and retries
a failed coin delivery. The runner checks first-clear balances, notifications
and deduplication across modes. It requeues one confirmed receipt in each
disposable game database, leaves the game idle and checks that the background
worker removes the row without a second credit or notification.
The chess games push achievements before sync.
Number Blast pulls achievements on sync. Chromium checks badges on initial
load and reload. The tests do not play the boards via UI.

#### Portal stack coverage

The runner creates disposable PostgreSQL 17 and Redis 7 containers on random
loopback ports, disables dotenv, and stops its containers on exit. It initializes
a fresh database, checks repeat upgrades, verifies checksum mismatch detection
and explicit cleanup, and runs the SQL migrations twice in a separate legacy schema.
It verifies historical purchase preservation, concurrent sign-in rewards, task
claims, Quest first clears, purchase retries, insufficient funds, checkout
deduplication, dashboard requests, live notifications and cross-account ranking updates. The browser logs in
using a real cookie, completes a Quest level, reloads to check the unlock and
balance, checks that another player's first clear updates the open leaderboard,
visits Shop and Membership, and verifies logout. The isolated runner provisions
the test accounts and seeds verification codes directly in Redis.

The standard Playwright suite also exercises game interactions, checkout failures,
login retries and responsive layouts with controlled API responses. Existing
Learning tests are unchanged. External Google, Stripe, storage, chat and email
services are simulated in the regular tests. Real provider configuration, Stripe
test-mode delivery, production-scale load and deployment-specific builds still
need separate validation. The email smoke workflow is separate.

### Manually testing English Reading lesson completion

Use a disposable student account. Finishing a lesson saves progress and unlocks
the next lesson for that student. The switch applies to all students using the API,
including in production, regardless of database or environment.

Set `LEARNING_SKIP=true` in `backend/api/.env` for direct API runs or development
Compose. For production Compose, set it in the project root `.env` or the shell
running Compose. Restart the API or recreate its container to apply the change.
The switch defaults to off.

Reopen the lesson, select the last question in the footer and click Finish lesson.
The lesson progress response includes `learningSkip` when starting or resuming a path.
The frontend no longer reads `learning_skip` at build time. Disable the switch and
restart or recreate the API when done. Saved completions remain in the database.

Legacy unused-variable, explicit-any, hook-dependency, unescaped-text, and prefer-const
lint findings remain warnings. Syntax, hook-order, unreachable-code and applicable
Next.js errors block CI. CommonJS is allowed in JavaScript config and test scripts.
