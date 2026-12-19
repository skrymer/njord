# The project's dev commands: `just` lists them (skrymer-ai ADR 0026).
# /core:setup writes this file when it is absent, and never rewrites it: it is the project's to edit.

# List the recipes
default:
    @just --list

# Run the whole app from source: every root's dev command at once
[parallel]
up: desktop backend frontend

# Run desktop, the Electron shell, attached to the backend and the dev server
desktop:
    cd desktop && pnpm dev

# Run backend from source
backend:
    cd backend && SPRING_PROFILES_ACTIVE=dev ./gradlew bootRun

# Run frontend's dev server
frontend:
    cd frontend && pnpm dev

# Build and package every part, then run the app as it ships, on its bundled runtime
desktop-built:
    cd desktop && pnpm built

# Run every root's check, as CI does
check:
    cd desktop && pnpm typecheck
    cd desktop && pnpm lint
    cd desktop && pnpm test
    cd desktop && pnpm test:e2e
    cd backend && ./gradlew generateJooqClasses
    cd backend && sh -c 'git diff --exit-code -- "$0" && test -z "$(git status --porcelain -- "$0")"' src/generated/jooq
    cd backend && ./gradlew build
    cd frontend && pnpm generate:api
    cd frontend && sh -c 'git diff --exit-code -- "$0" && test -z "$(git status --porcelain -- "$0")"' src/api/generated
    cd frontend && pnpm lint
    cd frontend && pnpm build
    cd frontend && pnpm test
    cd frontend && pnpm dlx --package dependency-cruiser@18.9.0 --package typescript@6.0.3 depcruise --output-type err-long .
    cd frontend && pnpm exec playwright test
