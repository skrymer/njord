# Architecture of njord

The [C4 model](https://c4model.com) of njord, drawn in Mermaid so it renders where the code is read. The System Context and Container diagrams are always kept. Add a Component diagram under its own heading only where a container's insides need explaining, and never a Code diagram: the code draws itself.

Update a diagram in the change that adds or removes a container or an external system, or changes how two of them talk. Keep each diagram to about 10–12 elements, and split one that grows past that. Label every container with its technology and every relationship between systems or containers with its protocol; a person's relationship needs none, as in [C4's notation](https://c4model.com/diagrams/notation). The diagrams draw the architecture the ADR records, and an element not built yet says `(planned)`. Where `C4Container`'s fixed layout fights the diagram, draw it as a `flowchart` with the same elements and labels.

## System Context

```mermaid
C4Context
  title System Context of njord
  Person(user, "User", "Tracks money in and out, spending and investments")
  Person(agent, "Script or AI agent", "Queries njord on the user's machine")
  System(njord, "njord", "Desktop personal finance app")
  System_Ext(banks, "CommBank and RaboDirect", "Online banking; the user downloads CSV exports (CommBank's import; RaboDirect's planned)")
  System_Ext(moomoo, "moomoo WebAPI", "Brokerage: funds, positions, orders and fills (planned)")
  System_Ext(keyring, "OS keyring", "Holds the key secrets are encrypted with (planned)")
  Rel(user, njord, "Imports CSVs; budgets and reviews reports (planned)")
  Rel(user, banks, "Exports transactions", "CSV")
  Rel(agent, njord, "Calls", "REST or MCP over loopback HTTP")
  Rel(njord, moomoo, "Pulls read-only (planned)", "REST, OAuth 2.1, HTTPS")
  Rel(njord, keyring, "Encrypts the moomoo refresh token with (planned)", "safeStorage")
```

## Containers

```mermaid
C4Container
  title Containers of njord
  Person(user, "User", "Tracks money in and out, spending and investments")
  Person(agent, "Script or AI agent", "Queries njord on the user's machine")
  System_Boundary(boundary, "njord") {
    Container(shell, "Desktop shell", "Electron, TypeScript", "Windows, menus, backup and restore, spawns the backend, forwards /api")
    Container(spa, "SPA", "React, TypeScript", "The finance screens: Imports; budgeting and reports (planned). Served over app://")
    Container(backend, "Backend", "Kotlin, Spring Boot", "Domain modules, the CommBank importer (RaboDirect's planned); REST and MCP")
    ContainerDb(db, "Database", "Embedded PostgreSQL", "The app's data: Accounts, Imports and their transactions")
  }
  System_Ext(moomoo, "moomoo WebAPI", "Brokerage (planned)")
  System_Ext(keyring, "OS keyring", "Holds the key secrets are encrypted with (planned)")
  Rel(user, shell, "Uses")
  Rel(spa, shell, "Calls /api", "app:// protocol")
  Rel(shell, backend, "Forwards /api, backs up and restores, lends the moomoo access token (planned)", "JSON/HTTP, loopback, bearer token")
  Rel(agent, backend, "Calls", "REST or MCP, loopback, API key")
  Rel(backend, db, "Reads and writes", "SQL, jOOQ")
  Rel(backend, moomoo, "Pulls read-only (planned)", "REST, OAuth 2.1, HTTPS")
  Rel(shell, keyring, "Encrypts the moomoo refresh token with (planned)", "safeStorage")
```
