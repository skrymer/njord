# njord

A desktop personal finance app for one user: it imports bank and brokerage data to show money in
and out for budgeting, where the money goes, and how the investments perform.

## Language

### Accounts and transactions

**Institution**:
A bank or broker the user holds accounts with, such as CommBank, RaboDirect or moomoo.
_Avoid_: Provider, source

**Account**:
One account the user holds at an **Institution**, open or closed.
_Avoid_: Wallet

**Import**:
One run that brings a file or a sync window from an **Institution** into njord, committed whole or
not at all.
_Avoid_: Upload, sync job

**Importer**:
The adapter that reads one **Institution**'s format and yields **Imported transactions**.
_Avoid_: Parser, connector

**Imported transaction**:
A movement of money on an **Account**, as an **Import** brought it in; its imported facts never
change.
_Avoid_: Entry, record, line

**Fingerprint**:
The identity of an **Imported transaction** across **Imports**: its fields plus its occurrence
among identical rows in the same file or sync window.
_Avoid_: Hash, dedup key

**Transfer**:
A pair of **Imported transactions** moving money between two of the user's own **Accounts**.
_Avoid_: Internal payment

**Flagged import**:
An **Import** whose reconciliation against the **Institution**'s reported balance or holdings did
not match.

### Budgeting

**Category**:
What an **Imported transaction** was for, such as groceries or rent; each outside a **Transfer**
has exactly one, a changeable assignment Budgeting owns.
_Avoid_: Tag, label

**Categorisation rule**:
A user-defined match that gives an **Imported transaction** its **Category**.
_Avoid_: Filter, auto-tag

**Budget**:
The amount the user plans to spend in a **Category** over a **Period**.

**Period**:
The span in/out and **Budgets** are measured over, such as a month.

### Investments

**Holding**:
The quantity of one security the user owns in a broker **Account**.
_Avoid_: Position (moomoo's word, used only to name its API's resources)

**Trade**:
One fill that bought or sold a security in a broker **Account**.
_Avoid_: Order, deal

**Cost basis**:
What the user paid for a **Holding**, derived from its **Trades**.

## Relationships

- An **Institution** has one or more **Accounts**; an **Account** has many **Imported transactions**
- An **Import** comes from one **Importer** and adds **Imported transactions** to one or more **Accounts**
- An **Imported transaction** outside a **Transfer** has exactly one **Category**, which the user can change; one inside a **Transfer** has none, since a **Transfer** counts as neither income nor spending
- A **Holding**'s quantity and **Cost basis** derive from its **Trades**

## Example dialogue

> **Dev:** "When I move $500 from CommBank to moomoo, does that show as spending?"
> **Domain expert:** "No. The two **Imported transactions** form a **Transfer**, so neither counts in
> in/out. Only the **Trade** that spends it in moomoo changes a **Holding**."

## Flagged ambiguities

- "position" is moomoo's word for a **Holding**: resolved, njord says **Holding** except when naming moomoo's API resources.
- "order" and "deal" are moomoo's words: resolved, a filled one is a **Trade**, unfilled orders aren't modelled, and the words name only moomoo's API resources.
