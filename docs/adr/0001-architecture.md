# Architecture

The structure the code keeps and the direction its dependencies point, one section per stack.
It is the project's to change: edit it here, and setup never rewrites it. Agents build to it, the
sign-off judges a change against it, and architecture tests, where the project runs them,
enforce what they can express. The variants were chosen from the app profile and quality
attributes below on 2026-12-14.

## App profile

- **Workload:** data pipelines and reporting. A personal finance app for one user: transactions
  and holdings are imported from the bank and the broker, normalised, deduplicated, categorised
  and matched, then aggregated into in/out per period for budgeting (the main feature), where the
  money goes, and how the investments perform.
- **Domain complexity:** moderate, and growing. Three bounded contexts today, more expected:
  accounts and transactions (imported, deduplicated), budgeting (categories, rules, budgets, in/out
  per period), investments (holdings, trades, cost basis, performance). Invariants mostly sit
  within one entity (an imported transaction's imported facts never change, and it has exactly one category, a
  changeable assignment the budgeting context owns); two span
  entities: a transfer between the user's own accounts counts as neither income nor spending, and
  a holding's quantity and cost basis derive from its trades. Categorisation rules and budgets
  change weekly; cost-basis and performance rules rarely.
- **Integrations:**
  - CommBank and RaboDirect: CSV import of the export from online banking (neither offers an
    individual an API: see Considered options). CommBank's personal CSV export is reliable for
    about 12 months back, so each imported file's bytes are stored in the database, where the
    backup carries them.
  - moomoo: read-only pull through its hosted REST WebAPI (`trade:read`: funds, positions,
    historical orders and fills, walked in 90-day windows), authorised with OAuth 2.1 and PKCE,
    no OpenD gateway; Moomoo AU accounts are on it
    ([moomoo OpenAPI, getting started](https://open.moomoo.com/api/overview/getting-started),
    [trading capabilities](https://open.moomoo.com/api/overview/#trading-capabilities)).
  - Each institution's format has one importer that maps it to one normalised imported transaction,
    deduplicated by a fingerprint of its account, date, description and amount (never a running balance) plus its occurrence among identical rows in the
    same file or sync window, so two identical purchases on one day both count and a re-import adds neither. Nothing downstream of import knows which bank a
    transaction came from: the institution is data on the account, and changing bank means a new
    importer and a new account, with the old account closed and its history kept.
  - Imports, a CSV file or a moomoo sync, run synchronously, on demand. No messaging, no broker. A scheduled sync
    needs an amendment to this ADR saying how it serialises with imports and restores.
- **Read/write ratio and volume:** reads far outnumber writes. Writes are batched imports every few
  days plus the user's edits; reads are dashboards and reports aggregated by period, category and
  holding. About 2,000–5,000 bank transactions and a few hundred trades a year: roughly 50,000 rows
  over ten years, for one user, aggregated on the fly in PostgreSQL.

## Quality attributes

- **Security and compliance:** confidential personal financial data. The app itself sends it off
  the machine only in calls to moomoo's API: no cloud sync, no telemetry. Two exits are the user's
  to consent to: a backup they place in a synced folder, which must be encrypted, and an agent they
  gave an API key, which may pass what it reads to its model provider. The OS login is the user's auth; the local
  REST and MCP API keeps its guards, as `desktop/README.md` § Who may call the API sets them out.
  The shell runs moomoo's OAuth login and refreshes, and keeps the refresh token encrypted with
  Electron `safeStorage`, never in plain files, environment variables or the database; it refuses
  to save a secret when the selected backend is `basic_text` (no keyring). Before a sync it lends
  the backend the 2-hour access token through a shell-token-only endpoint, and the backend holds it
  in memory only. The embedded database is unencrypted at rest, protected by full-disk encryption;
  backups are as sensitive as the database. No regulation applies: the app is not a CDR data
  recipient, and the Privacy Act doesn't cover an individual's personal use.
- **Latency:** at the backend, over ten years of data, on the user's machine: dashboard and report
  requests p95 under 200 ms and p99 under 500 ms; an edit (recategorise, change a budget) p95 under
  100 ms; a year's CSV (about 5,000 rows) imports in under 5 s; a moomoo sync finishes in under
  30 s; launch to a usable dashboard in under 5 s.
- **Throughput and growth:** not a concern (one user); growth is the volume and the new contexts
  the app profile names.
- **Availability:** no uptime target. A failed import leaves the data viewable, with an
  error saying what to fix. Imports are idempotent: re-importing a file or sync
  window adds no duplicates. Backups are manual (File ▸ Back up…, `desktop/README.md` § Backing up
  and restoring), so the most that can be lost is the user's edits since the last backup. The app
  must also back up automatically before a schema migration, which it doesn't yet.
- **Consistency:** strong everywhere. An import commits whole or not at all; every read comes from
  the one PostgreSQL, with no projections or caches. After each import, an account's computed
  balance must match the closing balance the institution reports, and each holding's quantity
  the holdings moomoo reports; a mismatch flags the import, it doesn't reject it.
- **Observability:** the backend and shell log where `desktop/README.md` says (`DESKTOP_LOG_DIR`):
  each import with its institution, row counts and duration, each error with
  its cause, never a transaction description, an amount or a token. An import history, visible in
  the app, records each import's time, institution, file, rows added and skipped, whether it was flagged, reconciliation
  result and errors. A request slower than 500 ms is logged with its endpoint.
- **Cost:** $0 a month to run. No hosted service, paid aggregator or market-data feed; holdings are
  valued from the holdings moomoo reports. A paid dependency needs an amendment to this ADR saying what it
  buys.
- **Team size:** one developer working with AI agents. Module boundaries an architecture test can
  enforce keep an agent in one context from reaching into another.

## Chosen variants

- kotlin-spring: `domain-modules`, forced by the domain complexity: several bounded contexts with
  more to come, invariants spanning entities, and rules that change weekly. The pipeline's rules
  are tested in a pure domain, and each importer is an adapter behind a port, placed like a repository: its
  interface beside the service that calls it, its implementations outside the domain.
  ([Spring Modulith fundamentals](https://docs.spring.io/spring-modulith/reference/fundamentals.html))
- react: `feature-folders`, forced by a single client on one backend; its features follow the
  bounded contexts.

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

- **The domain is pure.** `domain` imports no Spring, JPA, jOOQ, Jackson, JDBC or servlet type, and
  nothing from `service`, `api`, `persistence` or the app-wide code outside every domain.
  Invariants live in the domain types, in an `init` block or a factory.
- **Dependencies point inward.** `api` and `persistence` depend on `service` and `domain`;
  `service` depends on `domain`; nothing depends on `api`. A repository's interface sits where the
  service that calls it can see it, and its implementation in `persistence`.
- **Domains talk through their services.** One domain calls another's `service` layer or reads its
  published domain types, never its `persistence` or `api`, and never writes another domain's
  tables. The domains depend on each other in one direction only: two that need each other share a
  type in `shared`, or one reacts to the other's event.
- **Outside the domains is framework code only.** A package outside every domain and `shared`, such
  as configuration or security, is app-wide wiring. Plain Kotlin, such as a pure engine, goes in a
  domain's `domain`, where its purity is checked, or in `shared` when several domains use it.
- **A domain's code sits in its layers.** Every package inside a domain is under `domain`,
  `service`, `api` or `persistence`, so each rule reaches it; a domain's configuration goes in the
  layer whose rules fit it. Layer names are the domains' own: app-wide code names no package after
  a layer (`config.jooq`, not `config.persistence`), or its parent is taken for a domain. The test
  takes each package holding a `@SpringBootApplication` or `@SpringBootConfiguration` class as a
  base package, so a module with neither adds its base package to the test's `bases`.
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
  lib/             shadcn's helpers, where its CLI puts them: the cn class merger, configured
                   with the theme's type-scale steps and its strong weight
  api/             the client generated from the backend's spec, and the query setup
  *.ts, *.tsx      files directly in src/: the app's start alone, such as main.tsx, App.tsx and
                   what main.tsx runs before the first render
```

- **A feature's internals are its own.** Code outside `features/<feature>/` imports only from its
  `index.ts`. A deep import into another feature is the coupling this layout exists to prevent.
- **Features don't import each other's internals, and rarely each other.** When two features
  need the same thing, it moves down into `components/`, `hooks/` or `utils/`, or one feature's
  index exports it deliberately.
- **Dependencies point down.** `pages` may import `features` and shared code; `features` may
  import shared code; shared code imports no feature and no page.
- **The API is reached through the data layer.** Components call TanStack Query with the query and
  mutation options generated into `api/` (`useQuery(thingOptions(…))`), which are the feature's
  query and mutation hooks. No component fetches directly.
- **A page holds no rule.** It lays features out and wires the route's parameters into them.
  Domain verdicts come from the backend, and presentation logic lives in the feature.

## Rejected variants

- kotlin-spring: `layered`: the rules span entities and change often, and would end up spread
  across services; layered fits only rules too few to earn a domain model
  ([Fowler, PresentationDomainDataLayering](https://martinfowler.com/bliki/PresentationDomainDataLayering.html)).
- kotlin-spring: `event-driven`: the volume above, for one user, needs no separate read and write
  paths, consistency must be strong everywhere, no integration is async, and a solo developer
  shouldn't carry an outbox, projections and a broker; CQRS's complexity pays only under load or
  events that need it ([Fowler, CQRS](https://martinfowler.com/bliki/CQRS.html)).

## Considered options

- **Leaving the architecture to be inferred from the code.** An agent copies whatever patterns are
  already there, uneven ones included, and a reviewer has no rule to cite.
- **Switching to a bank with an API.** CommBank and RaboDirect share account data only with
  accredited recipients under the Consumer Data Right
  ([CommBank, sharing with third parties](https://www.commbank.com.au/banking/open-banking/data-sharing-third-party-cdr.html)),
  while a few banks give their customers a personal API token, such as Up
  ([Up API](https://developer.up.com.au)). Which bank to use is the user's choice, outside the
  app's scope; the importer port keeps it open, since such a bank is one more importer.
