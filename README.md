# create-app

Opinionated scaffold scripts for full-stack monorepo projects. Pick a template, run one command, get a production-ready project structure with CI wired up from day one.

---

## Templates

| Folder | Stack | Branch |
|---|---|---|
| [django-nextjs/](django-nextjs/) | Django + DRF + Next.js | `django-nextjs` |
| [fastapi-nextjs/](fastapi-nextjs/) | FastAPI + Next.js | `fastapi-nextjs` |
| [nestjs-nextjs/](nestjs-nextjs/) | NestJS + Prisma + Next.js | `nestjs-nextjs` |

Each template lives in its own folder on `main`. Template-specific branches contain only that template — useful if you want a clean clone with just what you need.

---

## Usage

**Option A — clone main, pick a template:**
```bash
git clone https://github.com/NoelLincoln/create-app.git
cd create-app/django-nextjs        # or fastapi-nextjs
npx tsx create-app.ts <project-name>
```

**Option B — clone a specific template branch directly:**
```bash
git clone -b django-nextjs https://github.com/NoelLincoln/create-app.git
cd create-app
npx tsx create-app.ts <project-name>
```

---

## What every template includes

- Monorepo structure (`backend/` + `frontend/`) with npm workspaces
- Docker Compose with PostgreSQL and healthcheck
- GitHub Actions CI — lint + test on push/PR to `main`, `develop`, `uat`
- ESLint v9 flat config for the frontend
- ruff for the backend
- `docs/` folder (gitignored) — local build log + blogs directory
- Git repo initialised with `main` → `develop` branch flow

---

## Prerequisites

- Node.js 20+
- Python 3.12+
- npm

---

## Templates in detail

### django-nextjs

Django 6 + DRF + JWT auth + Gunicorn + Next.js 16

Good for: full products with user accounts, admin panel, content management.

→ [See django-nextjs/README.md](django-nextjs/README.md)

### fastapi-nextjs

FastAPI + Pydantic + Uvicorn + Next.js 16

Good for: APIs, AI/agent backends, async-heavy services.

→ [See fastapi-nextjs/README.md](fastapi-nextjs/README.md)

---

## License

MIT
