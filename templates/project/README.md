# {{PROJECT_NAME}}

> One sentence on what this application does and for whom. Written in phase 1 from the confirmed intent; keep it current.

## Documentation

| I want to | Read |
|---|---|
| Use the application | [User guide](docs/user-guide/README.md) |
| Call the API | [API guide](docs/api/README.md) and the [API reference](docs/api/reference.md) |
| Understand how it is built | [Technical guide](docs/technical/README.md) and [Architecture](docs/architecture/README.md) |
| Watch how it works | [Tutorials](docs/tutorials/README.md) |
| See why a choice was made | [Decisions](docs/memory/index.md) |

## Getting started

Requirements: Docker Desktop, Node.js, pnpm and uv.

```bash
cp .env.example .env
docker compose --profile dev up
```

The web app runs on the port set in `.env` (`WEB_PORT`). The API is under `/api`; the interactive API docs are served at `/docs` outside production.

## Development

This project follows the claude-sdlc-kit flow: start a change with `/sdlc:feature <name>`. The rules are in [CLAUDE.md](CLAUDE.md).

```bash
cd backend && uv run pytest        # backend tests
pnpm --filter web test             # web tests
node scripts/docs.mjs check        # documentation is complete and current
node scripts/status.mjs            # what is being built now: docs/STATUS.md
```

## Contributing

Never commit on `main`. Every change goes through a pull request with a review record in `docs/reviews/`.
