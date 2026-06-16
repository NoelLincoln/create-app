#!/usr/bin/env node
/**
 * Usage: npx tsx create-app.ts <project-name>
 *
 * Scaffolds a NestJS + Next.js monorepo with:
 *   backend/                — NestJS + Prisma + PostgreSQL + Docker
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

log("Creating directories...");

for (const d of [
  ".github/workflows",
  "backend/prisma",
  "backend/src/app",
  "backend/src/app/common",
  "backend/src/app/health",
  "backend/test",
  "frontend/src/app",
  "frontend/src/lib",
  "frontend/src/components",
  "frontend/src/test",
  "docs/blogs",
]) {
  dir(d);
}

file(
  ".gitignore",
  `# Node
node_modules/
backend/node_modules/
frontend/node_modules/
frontend/.next/
frontend/coverage/
backend/dist/

# Environment
.env
backend/.env
frontend/.env.local

# Docs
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
      workspaces: ["backend", "frontend"],
      scripts: {
        dev: 'concurrently "npm run dev --workspace=backend" "npm run dev --workspace=frontend"',
        "dev:backend": "npm --workspace=backend run dev",
        "dev:frontend": "npm --workspace=frontend run dev",
        lint: 'concurrently "npm run lint --workspace=backend" "npm run lint --workspace=frontend"',
        "lint:backend": "npm --workspace=backend run lint",
        "lint:frontend": "npm --workspace=frontend run lint",
        test: 'concurrently "npm run test --workspace=backend" "npm run test --workspace=frontend"',
        "test:backend": "npm --workspace=backend run test",
        "test:frontend": "npm --workspace=frontend run test",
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
      DATABASE_URL: postgresql://${slug}_user:\${DB_PASSWORD}@db:5432/${slug}_db
      PORT: 3000
      CORS_ORIGINS: \${CORS_ORIGINS:-http://localhost:3000}
    ports:
      - "3000:3000"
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
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/${slug}_db
CORS_ORIGINS=http://localhost:3000
`
);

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

      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: npm
          cache-dependency-path: backend/package-lock.json

      - name: Install dependencies
        run: npm ci

      - name: Generate Prisma client
        run: npm run prisma:generate
        env:
          DATABASE_URL: postgresql://test_user:testpass@localhost:5432/test_db

      - name: Lint (eslint)
        run: npm run lint

      - name: Test (vitest)
        run: npm run test
        env:
          DATABASE_URL: postgresql://test_user:testpass@localhost:5432/test_db
          CORS_ORIGINS: http://localhost:3000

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

file(
  "backend/package.json",
  JSON.stringify(
    {
      name: "backend",
      version: "0.1.0",
      private: true,
      scripts: {
        dev: "nest start --watch",
        build: "tsc -p tsconfig.build.json",
        lint: "eslint \"src/**/*.ts\" --fix",
        test: "vitest run",
        "prisma:generate": "prisma generate",
      },
      dependencies: {
        "@nestjs/common": "^10.3.0",
        "@nestjs/core": "^10.3.0",
        "@nestjs/platform-express": "^10.3.0",
        "@nestjs/config": "^3.2.0",
        "@prisma/client": "^5.0.0",
        reflect-metadata: "^0.1.13",
        rxjs: "^7.8.0",
      },
      devDependencies: {
        "@nestjs/cli": "^10.3.0",
        "@nestjs/schematics": "^10.3.0",
        "@nestjs/testing": "^10.3.0",
        "@prisma/cli": "^5.0.0",
        "@types/express": "^4.17.17",
        "@types/node": "^20.14.0",
        eslint: "^9.0.0",
        "@typescript-eslint/eslint-plugin": "^7.0.0",
        "@typescript-eslint/parser": "^7.0.0",
        ts-node: "^11.0.0",
        typescript: "^5.8.0",
        vitest: "^4.0.0",
        supertest: "^6.4.0",
      },
    },
    null,
    2
  ) + "\n"
);

file(
  "backend/tsconfig.json",
  JSON.stringify(
    {
      compilerOptions: {
        module: "CommonJS",
        target: "ES2020",
        lib: ["ES2020"],
        moduleResolution: "node",
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        sourceMap: true,
        outDir: "dist",
        rootDir: "src",
        strict: true,
        skipLibCheck: true,
        types: ["node"],
      },
      include: ["src/**/*"],
      exclude: ["node_modules", "dist"],
    },
    null,
    2
  ) + "\n"
);

file(
  "backend/tsconfig.build.json",
  JSON.stringify(
    {
      extends: "./tsconfig.json",
      compilerOptions: {
        declaration: true,
        sourceMap: false,
      },
      exclude: ["node_modules", "test", "**/*.spec.ts"],
    },
    null,
    2
  ) + "\n"
);

file(
  "backend/tsconfig.eslint.json",
  JSON.stringify(
    {
      extends: ["plugin:@typescript-eslint/recommended"],
      parserOptions: {
        project: "./tsconfig.json",
        sourceType: "module",
      },
      rules: {},
    },
    null,
    2
  ) + "\n"
);

file(
  "backend/.eslintrc.json",
  JSON.stringify(
    {
      root: true,
      parser: "@typescript-eslint/parser",
      parserOptions: {
        project: ["./tsconfig.json"],
        sourceType: "module",
      },
      plugins: ["@typescript-eslint"],
      extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
      env: {
        node: true,
        jest: true,
        es2021: true,
      },
    },
    null,
    2
  ) + "\n"
);

file(
  "backend/tsconfig.build.json",
  JSON.stringify(
    {
      extends: "./tsconfig.json",
      compilerOptions: {
        declaration: true,
      },
      exclude: ["node_modules", "test", "**/*.spec.ts"],
    },
    null,
    2
  ) + "\n"
);

file(
  "backend/vitest.config.ts",
  `import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["test/**/*.ts"],
  },
});
`
);

file(
  "backend/prisma/schema.prisma",
  `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id        String   @id @default(uuid())
  email     String   @unique
  createdAt DateTime @default(now())
}
`
);

file(
  "backend/.env.example",
  `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/${slug}_db
CORS_ORIGINS=http://localhost:3000
`
);

file(
  "backend/Dockerfile",
  `FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm install

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["node", "dist/main"]
`
);

file(
  "backend/.dockerignore",
  `node_modules/
.env
dist/
`
);

file("backend/src/main.ts", `import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: process.env.CORS_ORIGINS?.split(",") ?? ["http://localhost:3000"] });
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}

bootstrap();
`);

file(
  "backend/src/app.module.ts",
  `import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
`
);

file(
  "backend/src/app.controller.ts",
  `import { Controller, Get } from "@nestjs/common";
import { AppService } from "./app.service";

@Controller("api/v1")
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get("/health")
  health() {
    return this.appService.getHealth();
  }
}
`
);

file(
  "backend/src/app.service.ts",
  `import { Injectable } from "@nestjs/common";

@Injectable()
export class AppService {
  getHealth() {
    return { status: "ok" };
  }
}
`
);

file(
  "backend/test/app.e2e-spec.ts",
  `import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";

describe("AppController (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /api/v1/health returns ok", () => {
    return request(app.getHttpServer()).get("/api/v1/health").expect(200).expect({ status: "ok" });
  });
});
`
);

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
      exclude: ["node_modules", "vitest.config.ts", "src/**/*.test.ts", "src/**/*.test.tsx", "src/test"],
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
  `const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api/v1";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, options);
  if (res.status === 401) throw new Error("Unauthorized");
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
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
  `NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
`
);

file(
  "docs/build-log.md",
  `# Build Log — ${name}

A running record of decisions, lessons, and progress. Not committed to git — local only.

---

## Stack

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Backend:** NestJS + Prisma + PostgreSQL
- **CI:** GitHub Actions (lint + test on push/PR to main, develop, uat)
- **Deployment:** Docker Compose

---

## Session 1 — Project Setup

**Branch:** \\`chore/project-setup\\`

**What was built:**
- Scaffolded monorepo with NestJS backend and Next.js frontend
- Docker Compose with Postgres and backend service
- Health check endpoint at \\`GET /api/v1/health\\`
- GitHub Actions CI: eslint + vitest

---

## Up Next

- [ ] Define and build core feature

---

## Blog Posts to Write

`
);

writeFileSync(join(root, "docs/blogs/.gitkeep"), "");

log("Installing Node dependencies...");
run("npm install", root);

log("Generating Prisma client...");
run("npm run prisma:generate", join(root, "backend"));

log("Initialising git repository...");
run("git init");
run("git add .");
run(`git commit -m "chore: scaffold ${name}"`);
run("git branch -M main");
run("git checkout -b develop");

console.log(`
\x1b[32m✓ ${name} is ready!\x1b[0m

  cd ${name}
  cp backend/.env.example backend/.env        # fill in DATABASE_URL
  cp frontend/.env.local.example frontend/.env.local

  npm run dev                                  # start backend + frontend
  npm run lint                                 # lint both
  npm run test                                 # test both

  API docs: http://localhost:3000/api
  CI runs automatically on push/PR to main, develop, uat
`);
