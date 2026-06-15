# create-app — django-nextjs

Scaffolds a **Django + Next.js** monorepo in one command.

## What you get

```
<project-name>/
├── backend/              Django + DRF + JWT + Postgres + Gunicorn
├── frontend/             Next.js 16 + TypeScript + Tailwind v4 + Vitest
├── .github/workflows/    CI: lint + test on push/PR to main, develop, uat
├── docker-compose.yml
└── .env.example
```

## Usage

```bash
npx tsx create-app.ts <project-name>
```

## What it installs

| Layer | Tech |
|---|---|
| Backend framework | Django 6 + DRF |
| Auth | djangorestframework-simplejwt |
| Database | PostgreSQL (psycopg2) |
| Backend linter | ruff |
| Backend tests | pytest + pytest-django |
| Frontend framework | Next.js 16 (App Router) |
| Styling | Tailwind v4 |
| Frontend linter | ESLint v9 (flat config) |
| Frontend tests | Vitest + Testing Library |
| CI | GitHub Actions |
| Infra | Docker Compose |

## After scaffolding

```bash
cd <project-name>
cp backend/.env.example backend/.env        # fill in SECRET_KEY, DATABASE_URL
cp frontend/.env.local.example frontend/.env.local

npm run dev       # start backend + frontend
npm run lint      # lint both
npm run test      # test both
```
