#!/usr/bin/env node
/**
 * Usage: npx tsx create-app.ts <project-name>
 *
 * Scaffolds a Django + Next.js monorepo with:
 *   backend/                — Django + DRF + JWT + Postgres + Gunicorn + Docker
 *   frontend/               — Next.js 16 + TypeScript + Tailwind v4 + Vitest
 *   .github/workflows/      — CI: lint + test on push/PR to main, develop, uat
 *   docs/                   — build-log template + blogs folder (gitignored)
 */

import { chmodSync, existsSync, mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { execSync } from "child_process";

const name = process.argv[2];

if (!name) {
  console.error("Usage: npx tsx create-app.ts <project-name>");
  process.exit(1);
}

// project-name → project_name (used for db names, docker service names)
const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "_");
const root = join(process.cwd(), name);

if (existsSync(root)) {
  console.error(`Error: directory "${name}" already exists.`);
  process.exit(1);
}

function dir(...parts: string[]) {
  mkdirSync(join(root, ...parts), { recursive: true });
}

function file(p: string, content: string) {
  writeFileSync(join(root, p), content);
}

function run(cmd: string, cwd = root) {
  execSync(cmd, { cwd, stdio: "inherit" });
}

function log(msg: string) {
  console.log(`\n\x1b[36m→ ${msg}\x1b[0m`);
}

// ─── Directories ──────────────────────────────────────────────────────────────

log("Creating directories...");

for (const d of [
  ".github/workflows",
  "backend/core",
  "frontend/src/app",
  "frontend/src/lib",
  "frontend/src/components",
  "frontend/src/test",
  "docs/blogs",
]) {
  dir(d);
}

// ─── Root ─────────────────────────────────────────────────────────────────────

file(
  ".gitignore",
  `# Python
backend/venv/
backend/__pycache__/
backend/**/__pycache__/
backend/*.pyc
backend/.pytest_cache/
backend/staticfiles/
backend/db.sqlite3

# Environment
.env
backend/.env
frontend/.env.local

# Node
node_modules/
frontend/node_modules/
frontend/.next/
frontend/coverage/

# Docs (local only — not committed)
docs/

# Misc
.DS_Store
`
);

file(
  "package.json",
  JSON.stringify(
    {
      name,
      private: true,
      workspaces: ["frontend"],
      scripts: {
        dev: 'concurrently "npm run dev:backend" "npm run dev:frontend"',
        "dev:backend": "cd backend && ./venv/bin/python manage.py runserver",
        "dev:frontend": "npm run dev --workspace=frontend",
        lint: 'concurrently "npm run lint:backend" "npm run lint:frontend"',
        "lint:backend": "cd backend && ./venv/bin/ruff check .",
        "lint:frontend": "npm run lint --workspace=frontend",
        test: 'concurrently "npm run test:backend" "npm run test:frontend"',
        "test:backend": "cd backend && ./venv/bin/pytest",
        "test:frontend": "npm run test --workspace=frontend",
      },
      devDependencies: {
        concurrently: "^9",
      },
    },
    null,
    2
  ) + "\n"
);

file(
  "docker-compose.yml",
  `services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ${slug}_db
      POSTGRES_USER: ${slug}_user
      POSTGRES_PASSWORD: \${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${slug}_user -d ${slug}_db"]
      interval: 10s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    environment:
      SECRET_KEY: \${SECRET_KEY}
      DEBUG: "False"
      ALLOWED_HOSTS: \${ALLOWED_HOSTS:-localhost,127.0.0.1}
      DATABASE_URL: postgres://${slug}_user:\${DB_PASSWORD}@db:5432/${slug}_db
      CORS_ALLOWED_ORIGINS: \${CORS_ALLOWED_ORIGINS:-http://localhost:3000}
    ports:
      - "8000:8000"
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped

volumes:
  postgres_data:
`
);

file(
  ".env.example",
  `DB_PASSWORD=changeme
SECRET_KEY=changeme
ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:3000
`
);

// ─── GitHub Actions ───────────────────────────────────────────────────────────

file(
  ".github/workflows/ci.yml",
  `name: CI

on:
  push:
    branches: [main, develop, uat]
  pull_request:
    branches: [main, develop, uat]

jobs:
  backend:
    name: Backend (lint + test)
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_DB: test_db
          POSTGRES_USER: test_user
          POSTGRES_PASSWORD: testpass
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432

    defaults:
      run:
        working-directory: backend

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
          cache-dependency-path: backend/requirements.txt

      - name: Install dependencies
        run: pip install -r requirements.txt

      - name: Lint (ruff)
        run: ruff check .

      - name: Test (pytest)
        run: pytest
        env:
          SECRET_KEY: ci-test-secret-key
          DEBUG: "True"
          ALLOWED_HOSTS: localhost,127.0.0.1
          DATABASE_URL: postgres://test_user:testpass@localhost:5432/test_db
          CORS_ALLOWED_ORIGINS: http://localhost:3000

  frontend:
    name: Frontend (lint + type-check + test)
    runs-on: ubuntu-latest

    defaults:
      run:
        working-directory: frontend

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: npm
          cache-dependency-path: frontend/package-lock.json

      - name: Install dependencies
        run: npm ci

      - name: Lint (eslint)
        run: npm run lint

      - name: Type check (tsc)
        run: npx tsc --noEmit

      - name: Test (vitest)
        run: npm test
`
);

// ─── Backend ──────────────────────────────────────────────────────────────────

file(
  "backend/requirements.txt",
  `Django==6.0.5
djangorestframework==3.17.1
djangorestframework-simplejwt==5.5.1
django-cors-headers==4.9.0
django-environ==0.13.0
psycopg2-binary==2.9.12
gunicorn==26.0.0
ruff==0.15.13
pytest==9.0.3
pytest-django==4.12.0
`
);

file(
  "backend/pyproject.toml",
  `[tool.ruff]
line-length = 88

[tool.ruff.lint]
select = ["E", "F", "I"]

[tool.pytest.ini_options]
DJANGO_SETTINGS_MODULE = "core.settings"
python_files = ["tests.py", "test_*.py"]
`
);

file(
  "backend/.env.example",
  `SECRET_KEY=your-secret-key-here
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
DATABASE_URL=postgres://postgres:postgres@localhost:5432/${slug}_db
CORS_ALLOWED_ORIGINS=http://localhost:3000
`
);

file(
  "backend/manage.py",
  `#!/usr/bin/env python
import os
import sys


def main():
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Ensure it's installed and "
            "your virtual environment is activated."
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
`
);
chmodSync(join(root, "backend/manage.py"), 0o755);

file("backend/core/__init__.py", "");

file(
  "backend/core/settings.py",
  `from datetime import timedelta
from pathlib import Path

import environ

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(DEBUG=(bool, False))
environ.Env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("SECRET_KEY")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=[])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt",
]

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(hours=1),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticatedOrReadOnly",
    ),
}

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "core.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "core.wsgi.application"

DATABASES = {"default": env.db("DATABASE_URL")}

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

CORS_ALLOWED_ORIGINS = env.list(
    "CORS_ALLOWED_ORIGINS",
    default=["http://localhost:3000"],
)
`
);

file(
  "backend/core/urls.py",
  `from django.contrib import admin
from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
]
`
);

file(
  "backend/core/wsgi.py",
  `import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")
application = get_wsgi_application()
`
);

file(
  "backend/core/asgi.py",
  `import os
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")
application = get_asgi_application()
`
);

file(
  "backend/Dockerfile",
  `FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN chmod +x entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["./entrypoint.sh"]
`
);

file(
  "backend/entrypoint.sh",
  `#!/bin/sh
set -e

echo "Running migrations..."
python manage.py migrate --noinput

echo "Collecting static files..."
python manage.py collectstatic --noinput

echo "Starting gunicorn..."
exec gunicorn core.wsgi:application \\
    --bind 0.0.0.0:8000 \\
    --workers 2 \\
    --timeout 120 \\
    --access-logfile - \\
    --error-logfile -
`
);
chmodSync(join(root, "backend/entrypoint.sh"), 0o755);

file(
  "backend/.dockerignore",
  `venv/
.env
*.pyc
__pycache__/
.pytest_cache/
db.sqlite3
staticfiles/
`
);

// ─── Frontend ─────────────────────────────────────────────────────────────────

file(
  "frontend/package.json",
  JSON.stringify(
    {
      name: "frontend",
      version: "0.1.0",
      private: true,
      scripts: {
        dev: "next dev",
        build: "next build",
        start: "next start",
        lint: "next lint",
        test: "vitest run --coverage",
        "test:watch": "vitest",
      },
      dependencies: {
        next: "16.2.4",
        react: "19.2.4",
        "react-dom": "19.2.4",
        "next-auth": "^5.0.0-beta.31",
        "next-themes": "^0.4.6",
        "framer-motion": "^12",
        "lucide-react": "^1",
        "tailwind-merge": "^3",
        clsx: "^2",
        sonner: "^2",
      },
      devDependencies: {
        "@eslint/eslintrc": "^3",
        "@tailwindcss/postcss": "^4",
        "@testing-library/jest-dom": "^6",
        "@testing-library/react": "^16",
        "@testing-library/user-event": "^14",
        "@types/node": "^20",
        "@types/react": "^19",
        "@types/react-dom": "^19",
        "@vitejs/plugin-react": "^6",
        "@vitest/coverage-v8": "^4",
        eslint: "^9",
        "eslint-config-next": "16.2.4",
        jsdom: "^29",
        tailwindcss: "^4",
        typescript: "^5",
        vitest: "^4",
      },
    },
    null,
    2
  ) + "\n"
);

file(
  "frontend/eslint.config.mjs",
  `import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default eslintConfig;
`
);

file(
  "frontend/tsconfig.json",
  JSON.stringify(
    {
      compilerOptions: {
        target: "ES2017",
        lib: ["dom", "dom.iterable", "esnext"],
        allowJs: true,
        skipLibCheck: true,
        strict: true,
        noEmit: true,
        esModuleInterop: true,
        module: "esnext",
        moduleResolution: "bundler",
        resolveJsonModule: true,
        isolatedModules: true,
        jsx: "preserve",
        incremental: true,
        plugins: [{ name: "next" }],
        paths: { "@/*": ["./src/*"] },
      },
      include: [
        "next-env.d.ts",
        "**/*.ts",
        "**/*.tsx",
        ".next/types/**/*.ts",
        ".next/dev/types/**/*.ts",
        "**/*.mts",
      ],
      exclude: [
        "node_modules",
        "vitest.config.ts",
        "src/**/*.test.ts",
        "src/**/*.test.tsx",
        "src/test",
      ],
    },
    null,
    2
  ) + "\n"
);

file(
  "frontend/next.config.ts",
  `import type { NextConfig } from "next";

const nextConfig: NextConfig = {};

export default nextConfig;
`
);

file("frontend/src/app/globals.css", `@import "tailwindcss";\n`);

file(
  "frontend/src/app/layout.tsx",
  `import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "${name}",
  description: "",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
`
);

file(
  "frontend/src/app/page.tsx",
  `export default function Home() {
  return <main></main>;
}
`
);

file(
  "frontend/src/lib/api.ts",
  `const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(\`\${API_URL}\${path}\`, options);
  if (res.status === 401) throw new Error("Unauthorized");
  if (!res.ok) throw new Error(\`Request failed: \${res.status}\`);
  return res.json() as Promise<T>;
}

export { apiFetch };
`
);

file(
  "frontend/vitest.config.ts",
  `import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    coverage: {
      provider: "v8",
      include: [],
      thresholds: {
        lines: 100,
        branches: 100,
        functions: 100,
        statements: 100,
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
`
);

file("frontend/src/test/setup.ts", `import "@testing-library/jest-dom";\n`);

file(
  "frontend/.env.local.example",
  `NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXTAUTH_SECRET=changeme
NEXTAUTH_URL=http://localhost:3000
`
);

// ─── Docs ─────────────────────────────────────────────────────────────────────

file(
  "docs/build-log.md",
  `# Build Log — ${name}

A running record of decisions, lessons, and progress. Not committed to git — local only.

---

## Stack

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Backend:** Django + Django REST Framework + PostgreSQL
- **CI:** GitHub Actions (lint + test on push/PR to main, develop, uat)
- **Deployment:** Docker + VPS (planned)

---

## Session 1 — Project Setup

**Branch:** \`chore/project-setup\`

**What was built:**
- Scaffolded monorepo with Django backend and Next.js frontend
- Docker Compose with Postgres and backend services
- JWT auth endpoints pre-configured in \`core/urls.py\`
- GitHub Actions CI: ruff + pytest (backend), eslint + tsc + vitest (frontend)

---

## Up Next

- [ ] Define and build core feature

---

## Blog Posts to Write

`
);

writeFileSync(join(root, "docs/blogs/.gitkeep"), "");

// ─── Install ──────────────────────────────────────────────────────────────────

log("Creating Python virtual environment...");
run("python3 -m venv venv", join(root, "backend"));

log("Installing Python dependencies...");
run("./venv/bin/pip install --quiet -r requirements.txt", join(root, "backend"));

log("Installing Node dependencies...");
run("npm install", root);
run("npm install", join(root, "frontend"));

// ─── Git ──────────────────────────────────────────────────────────────────────

log("Initialising git repository...");
run("git init");
run("git add .");
run(`git commit -m "chore: scaffold ${name}"`);
run("git branch -M main");
run("git checkout -b develop");

console.log(`
\x1b[32m✓ ${name} is ready!\x1b[0m

  cd ${name}
  cp backend/.env.example backend/.env        # fill in values
  cp frontend/.env.local.example frontend/.env.local

  npm run dev                                  # starts both backend + frontend
  npm run lint                                 # lint backend + frontend
  npm run test                                 # test backend + frontend

  CI runs automatically on push/PR to main, develop, uat
`);
