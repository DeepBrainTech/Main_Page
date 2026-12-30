# Portal architecture

The browser uses a localized Next.js application. FastAPI owns the portal's business rules and database access. PostgreSQL holds durable state. Redis supports verification codes and real-time notifications. The portal integrates with independent game servers, Stripe, and object storage.

## Request flow

1. Routes under `frontend/main_page/app/[locale]` compose screens and read navigation parameters. The account and landing views share the membership plan components.
2. Hooks manage form state, loading, redirects and retries. For example, `useRegistration` checks availability and focuses invalid fields. `useMembership` loads billing status before the profile because billing synchronization may update it.
3. Frontend services own request formats. Session requests include the HttpOnly cookie. Browser code probes the API to verify a session. Keep the unauthenticated reset flow and multipart uploads compatible with their existing endpoints.
4. `backend/api/main.py` mounts the routers. Endpoints validate request data and inject the authenticated user and database session. Services enforce ownership, prices, idempotency and transaction boundaries.
5. The portal stores rewards and commerce operations in PostgreSQL. A game stores its own match state against the verified portal user ID. Retry a purchase with the same request ID to avoid double charges.

## Where to make changes

| Change | Start here | Verification |
| --- | --- | --- |
| Registration | `components/auth/RegistrationForm.tsx`, `hooks/useRegistration.ts`, `services/registrationApi.ts` | Registration rules, auth E2E |
| Pricing display | `components/features/membership`, `lib/membershipPlans.ts` | Monthly and annual plan tests, both locales |
| Payments | `services/billingApi.ts` on the frontend and `routes/billing.py` on the backend | Mocked billing tests, checkout recovery |
| User progress or inventory | Backend `routes/user.py` and domain services | API and concurrent transaction tests |
| Database changes | Backend models and SQL scripts | [Migration checks](database-migrations.md) |
| Deployment | Compose files, frontend Next config and CI | Standalone and Pages builds |

## Backend modules

- `routes/user.py` keeps the public prefix and includes assessment, reward, home, Quest and shop routers. Course endpoints remain in place.
- `models.py` and `schemas.py` preserve existing imports. Their domain definitions live under `db_models/` and `api_schemas/`. Import the models entry point before enumerating ORM metadata.
- `services/subscriptions.py` coordinates billing status and checkout. Its sibling modules handle customer resolution and state, scheduling, payment methods, and change previews and confirmations. Stripe events share the same state and schedule operations.
- `db_migrations.py` handles versioned SQL. `schema_check.py` performs a read-only inspection. Read [database changes](database-migrations.md) before upgrading an existing deployment.

## Runtime boundaries

Development Compose runs the browser app, API, PostgreSQL and Redis. The standalone frontend and Cloudflare Pages adapter use different build outputs. Browser API origins must be set at build time. The Pages job only checks the build. Provider credentials, payment callbacks and external game environments need separate deployment verification.

The API initializes the database during startup. Initialization errors prevent serving traffic. The readiness endpoint runs a database probe and returns 503 when the connection fails. A successful probe covers database connectivity only. See [CI testing](ci-testing.md) for end-to-end verification.
