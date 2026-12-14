# Architecture

The structure the code keeps and the direction its dependencies point, one section per stack.
It is the project's to change: edit it here, and setup never rewrites it. Agents build to it, the
sign-off judges a change against it, and architecture tests, where the project runs them,
enforce what they can express.

## App profile

Not recorded. Setup wrote each stack pack's default variant without asking what the app does.
Run `/core:architecture` to choose the architecture from the app's profile and its quality
attributes; it amends this ADR.

## Quality attributes

Not recorded. No non-functional requirement has a target, so the sign-off has none to judge a
change against. `/core:architecture` records each with a target, or as not a concern.

## Chosen variants

- kotlin-spring: `domain-modules`, the pack's default, not chosen from a profile.
- react: `feature-folders`, the pack's default, not chosen from a profile.

## Kotlin / Spring backend: domain modules, each with a pure core

Roots: `backend`.

The backend is a modular monolith. Each domain (a bounded context, or a part of one the
glossary names) is one top-level package, and the dependencies inside it point inward, toward a
domain that knows nothing of Spring, the database or HTTP.

```
<base package>/
  <domain>/
    domain/        types, invariants and rules; plain Kotlin
    service/       services orchestrating the domain, one use case each, transactions
    api/           controllers and DTOs: HTTP in, domain calls, HTTP out
    persistence/   repositories mapping rows to domain types
  shared/          the few types every domain uses (money, ids, the current-owner bean)
```

- **The domain is pure.** `domain` imports no Spring, JPA, jOOQ, Jackson or servlet type, and
  nothing from `service`, `api` or `persistence`. Invariants live in the domain types, in an
  `init` block or a factory.
- **Dependencies point inward.** `api` and `persistence` depend on `service` and `domain`;
  `service` depends on `domain`; nothing depends on `api`. A repository's interface sits
  where the service that calls it can see it, and its implementation in `persistence`.
- **Domains talk through their services.** One domain calls another's `service` layer or reads
  its published domain types, never its `persistence` or `api`, and never
  writes another domain's tables.
- **Controllers and repositories hold no rules.** A controller translates HTTP to a service call
  and back. A repository maps records to domain objects at the boundary. A rule found in either
  moves into the domain.
- **`shared` stays small.** A type moves there only when a second domain needs it, and it holds no
  rule that belongs to one domain.

## React frontend: feature folders, each behind a public index

Roots: `frontend`.

The frontend is split by feature, the way the glossary splits the domain. Each feature owns its
components, hooks and tests, and shows the rest of the app only what its index exports. Pages
compose features; shared code sits below them all.

```
src/
  pages/           one per route: composes features, holds no domain logic (in a framework
                   with file routing, its route files instead: Next.js app/, Remix routes/)
  features/
    <feature>/
      index.ts     the feature's public interface: what other code may import
      ...          its components, hooks, schemas and tests
  components/      shared presentational components (the design system's, shadcn's)
  hooks/           hooks a second feature needs
  utils/           pure presentation helpers
  api/             the client generated from the backend's spec, and the query setup
```

- **A feature's internals are its own.** Code outside `features/<feature>/` imports only from its
  `index.ts`. A deep import into another feature is the coupling this layout exists to prevent.
- **Features don't import each other's internals, and rarely each other.** When two features
  need the same thing, it moves down into `components/`, `hooks/` or `utils/`, or one feature's
  index exports it deliberately.
- **Dependencies point down.** `pages` may import `features` and shared code; `features` may
  import shared code; shared code imports no feature and no page.
- **The API is reached through the data layer.** Components call the feature's query and mutation
  hooks, which call the generated client in `api/`. No component fetches directly.
- **A page holds no rule.** It lays features out and wires the route's parameters into them.
  Domain verdicts come from the backend, and presentation logic lives in the feature.

## Rejected variants

- kotlin-spring: `layered`: not weighed.
- kotlin-spring: `event-driven`: not weighed.

## Considered options

- **Leaving the architecture to be inferred from the code.** An agent copies whatever patterns are
  already there, uneven ones included, and a reviewer has no rule to cite.
