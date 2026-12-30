# DeepBrain Game Guide

The Main_Page portal brings educational games, courses, assessments, rewards and membership into a single account. The [Next.js frontend](frontend/main_page/README.md) and [FastAPI backend](backend/api/main.py) live in this repository. Individual game servers can be developed and deployed separately.

## Run locally

Install Docker with Compose. From the repository root, start the development services.

```sh
docker compose -f docker-compose.dev.yml up --build -d
docker compose -f docker-compose.dev.yml ps
docker compose -f docker-compose.dev.yml logs -f backend frontend
```

Open [the portal](http://localhost:3000) after the frontend installs its dependencies. Check [API readiness](http://localhost:8000/api/health) and [interactive API docs](http://localhost:8000/docs). The default development stack uses ports 3000, 8000, 5432 and 6379. Optional local overrides live in `frontend/main_page/.env` and `backend/api/.env`. Keep credentials out of source control.

The development backend runs pending [database migrations](docs/database-migrations.md#local-development) before starting the API. If you pull new migrations while the backend is running, restart it with `docker compose -f docker-compose.dev.yml restart backend`. Use `up -d backend` instead of `restart backend` when the Compose configuration itself changes.

Stop the development stack with `docker compose -f docker-compose.dev.yml down`. The PostgreSQL named volume persists across restarts.

## Project guide

- [Architecture](docs/architecture.md) covers module boundaries, authentication and data ownership.
- [Development and CI testing](docs/ci-testing.md) includes standalone builds, browser checks and isolated database tests.
- [Database changes](docs/database-migrations.md) explains upgrades and release checks.
- [Game integration](docs/dbt-game-integration.md) and [skill installation](docs/dbt-game-integration-install.md) cover adding a game. See [QuantumGo](https://github.com/DeepBrainTech/QuantumGo) for a project example.

## Authentication & Data Persistence

To maintain educational progress, user authentication is required to access the hub.

Every game integrated into this hub must support data persistence. Users authenticate with the portal; games verify portal-issued credentials and associate game data with the verified portal user ID. Games do not require a separate player password. Game Developers are responsible to store:

- User Profiles: Maintaining a unique mapping to the portal user ID, with scores and levels stored in the game's own database.

- Match Data: Storing match history and game states (especially for multiplayer titles like FogChess).

- Caching: Utilizing Redis or similar caching mechanisms for real-time game performance where necessary to speed up performance.


## Development Guidelines

For new game integration, see the [DBT integration guide](docs/dbt-game-integration.md) and [skill installation guide](docs/dbt-game-integration-install.md). The repository-local integration skill is invoked explicitly as `$dbt-game-integration`; routine development does not require loading it.

We welcome contributions from students across different backgrounds. To keep the integration process seamless:

- Language Agnostic: You are free to choose the language for your specific game.

- Recommended Stack: TypeScript (Next.js/React), JavaScript (Node.js), Java

- API Standards: Ensure your game communicates with the main hub via the standardized REST/WebSocket protocols.

## Contributing

Develop a new game in its own repository. Use a feature branch here for the portal integration, run the relevant checks, and open a pull request against `main`. Include the game repository, supported locales, configuration changes and test results. Coordinate changes to portal identity and account registration with the maintainers.
