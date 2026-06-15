# create-app

An opinionated scaffold script for Django + Next.js monorepo projects.

Generates a production-ready project structure in one command — Django backend with DRF, JWT auth, Docker, and a Next.js frontend with TypeScript, Tailwind v4, and Vitest. No prompts, no options.

---

## Prerequisites

- Node.js 18+
- Python 3.12+
- npm

---

## Usage

```bash
# Clone and install
git clone https://github.com/noellincoln/create-django-react-app-script.git
cd create-django-react-app-script
npm install

# Scaffold a new project
npx tsx create-app.ts <project-name>
```

Example:

```bash
npx tsx create-app.ts research-agent
```

This creates a `research-agent/` directory in your current working directory, installs all dependencies, and initialises a git repository with `main` and `develop` branches.

---

## What gets generated

```text
<project-name>/
├── backend/
│   ├── core/
│   │   ├── __init__.py
│   │   ├── settings.py       # environ-based config (SECRET_KEY, DATABASE_URL, CORS, JWT)
│   │   ├── urls.py           # JWT token endpoints pre-wired
│   │   ├── wsgi.py
│   │   └── asgi.py
│   ├── manage.py
│   ├── requirements.txt      # Django, DRF, simplejwt, cors, environ, gunicorn, ruff, pytest
│   ├── pyproject.toml        # ruff + pytest config
│   ├── Dockerfile            # python:3.12-slim, layer-cached deps
│   ├── entrypoint.sh         # migrate → collectstatic → gunicorn
│   ├── .dockerignore
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   └── globals.css   # Tailwind v4 import
│   │   ├── lib/
│   │   │   └── api.ts        # apiFetch helper stub
│   │   ├── components/
│   │   └── test/
│   │       └── setup.ts      # jest-dom setup
│   ├── package.json
│   ├── tsconfig.json
│   ├── next.config.ts
│   ├── vitest.config.ts      # jsdom, @/ alias, v8 coverage
│   └── .env.local.example
├── docs/
│   ├── build-log.md          # session log template
│   └── blogs/
├── docker-compose.yml        # postgres + backend, pg_isready healthcheck
├── .env.example
├── .gitignore
└── package.json              # npm workspaces, concurrently dev script
```

---

## After scaffolding

```bash
cd <project-name>

# Copy and fill in env files
cp backend/.env.example backend/.env
cp frontend/.env.local.example frontend/.env.local

# Start both servers
npm run dev
```

The `npm run dev` command starts the Django dev server on `http://localhost:8000` and the Next.js dev server on `http://localhost:3000` concurrently.

---

## Backend stack

| Package | Purpose |
| --- | --- |
| Django 6 | Web framework |
| Django REST Framework | API layer |
| djangorestframework-simplejwt | JWT authentication |
| django-cors-headers | CORS handling |
| django-environ | Environment variable config |
| psycopg2-binary | PostgreSQL adapter |
| gunicorn | Production WSGI server |
| ruff | Linting and formatting |
| pytest + pytest-django | Testing |

JWT endpoints are pre-wired at:

- `POST /api/auth/token/` — obtain token pair
- `POST /api/auth/token/refresh/` — refresh access token

---

## Frontend stack

| Package | Purpose |
| --- | --- |
| Next.js 16 | React framework (App Router) |
| TypeScript | Type safety |
| Tailwind CSS v4 | Styling |
| next-auth v5 | Authentication |
| next-themes | Dark/light mode |
| framer-motion | Animations |
| lucide-react | Icons |
| sonner | Toast notifications |
| Vitest + RTL | Testing |

---

## Docker

The backend is containerised and ready to deploy. The `docker-compose.yml` at the root runs Postgres and the Django backend with a healthcheck so the backend waits until the database is ready.

```bash
cp .env.example .env  # fill in DB_PASSWORD and SECRET_KEY
docker compose up --build
```

---

## Extending the script

The script is intentionally basic. Common additions:

- **Husky git hooks** — add pre-commit linting and pre-push tests
- **GitHub Actions CI** — add `.github/workflows/linters.yml`
- **Auth pages** — `/login`, `/register` with NextAuth
- **shadcn/ui** — run `npx shadcn@latest init` in `frontend/`
- **New Django app** — `./venv/bin/python manage.py startapp <name>` in `backend/`

---

## License

MIT
