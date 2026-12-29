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
not at all. The user can undo a whole **Import**, never a single row: it removes the **Imported
transactions** it added (not those an earlier **Import** brought in) and unpairs their **Transfers**.
An undone **Import** stays in the history, with the counts it had, and can't be undone again.
A file refused before any **Importer** reads it, such as one over njord's size limit, is no
**Import**: it is refused at once and kept nowhere.
_Avoid_: Upload, sync job

**Importer**:
The adapter that reads one **Institution**'s format and yields **Imported transactions**. It
refuses a whole file whose header isn't its format's or that has any row it can't read, naming
the row, and imports none of it. A row that isn't in its format's text encoding is one it can't
read: it is never stored with characters replaced. A file with its format's header and no rows is no refusal: the
**Import** adds nothing, as an export of a period with no transactions does.
_Avoid_: Parser, connector

**Imported transaction**:
A movement of money on an **Account**, as an **Import** brought it in; its imported facts never
change.
_Avoid_: Entry, record, line

**Fingerprint**:
The identity of an **Imported transaction** across **Imports**: its **Account**, date, description
and amount, plus its occurrence among identical rows in the same file or sync window. A running
balance is never part of it, since it changes with the order the **Institution** lists a day's rows
in.
_Avoid_: Hash, dedup key

**Transfer**:
A pair of **Imported transactions** moving money between two of the user's own **Accounts**, at any
**Institution**. Two pair on their own when they have the same amount, opposite signs and dates
within 5 days, and each is the other's only candidate; otherwise the user pairs them, and can unpair
any. Only unpaired transactions are candidates, so a later match never breaks a pair, and an amount of
zero has none. The user can pair only two that fit the same amount, signs and days, though a rejected
match no longer stops them. njord looks for pairs after every **Import** that isn't refused, every
undo, and every time the user pairs, unpairs or rejects a match.
The user rejects a match by unpairing it, or by saying a suggested one is "Not a transfer". njord
remembers it: those two are no longer each other's candidates, so they never pair on their own again,
but each can still pair with another. The user takes a rejection back by pairing the two, and undoing
an **Import** that added either forgets it.
One with no partner yet counts as money in or out until its partner is imported.
_Avoid_: Internal payment

**Opening balance**:
What an **Account** held just before its oldest **Imported transaction**: that transaction's
reported balance less its amount. It moves back when an older file is imported.

**Refused import**:
An **Import** whose file its **Importer** refused. It keeps the file and the **Importer**'s reason,
which names the row and the field and quotes the value it couldn't read, shortened. It adds no
**Imported transactions**, and has nothing to undo.
_Avoid_: Failed import, rejected upload

**Flagged import**:
An **Import** whose reconciliation against the **Institution**'s reported balance or holdings did
not match: for a bank file, the **Account**'s **Opening balance** plus every amount up to the
file's newest transaction isn't the balance the **Institution** reported there, or, when the
**Account** holds later days than the file's, isn't what the first of those days started with. A file
imported to the wrong **Account**, or a gap in the history before or after the file, shows up this
way. Its **Imported transactions** are added all the same, and it stays flagged when a later file
fills the gap.

### Budgeting

**Category**:
What an **Imported transaction** was for, such as groceries or rent; each has exactly one, a
changeable assignment Budgeting owns. A **Categorisation rule** gives it on import, or it gets
Uncategorised, which it keeps until a rule or the user gives it another; pairing into a **Transfer**
neither gives nor takes one.
_Avoid_: Tag, label

**Categorisation rule**:
A user-defined match that gives an **Imported transaction** its **Category**.
_Avoid_: Filter, auto-tag

**Money in** / **Money out**:
A **Period**'s cash flow across all the user's **Accounts**: the sum of its positive, and of its
negative, **Imported transactions** by transaction date, leaving out paired **Transfers**. A refund
is money in. A **Category**'s total is net instead, so a refund reduces it.
_Avoid_: Income, spending (for the totals)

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
- A file **Import** adds to the one **Account** the user picks for it, since a bank's file doesn't say which **Account** it is
- An **Imported transaction** has exactly one **Category**, which the user can change; a **Transfer** counts as neither income nor spending: while paired, its transactions keep their **Category** but count in no in/out or **Category** total, and count again under it if unpaired
- A **Holding**'s quantity and **Cost basis** derive from its **Trades**

## Example dialogue

> **Dev:** "When I move $500 from CommBank to moomoo, does that show as spending?"
> **Domain expert:** "No. The two **Imported transactions** form a **Transfer**, so neither counts in
> in/out. Only the **Trade** that spends it in moomoo changes a **Holding**."

## Flagged ambiguities

- "position" is moomoo's word for a **Holding**: resolved, njord says **Holding** except when naming moomoo's API resources.
- "order" and "deal" are moomoo's words: resolved, a filled one is a **Trade**, unfilled orders aren't modelled, and the words name only moomoo's API resources.
