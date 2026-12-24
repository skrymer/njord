-- How many of the file's rows the Import skipped, as the Account already held their Fingerprints.
ALTER TABLE import ADD COLUMN skipped INTEGER NOT NULL DEFAULT 0;

-- A row's occurrence among the identical rows of its file, from 1: the part of its Fingerprint that keeps two
-- identical purchases on one day apart.
ALTER TABLE imported_transaction ADD COLUMN occurrence INTEGER NOT NULL DEFAULT 1;

-- Rows stored before there were Fingerprints get the occurrence they had in their own file, counted from its end,
-- as a new Import counts them: a file lists its newest row first, and its rows were stored in its order.
UPDATE imported_transaction
SET occurrence = numbered.occurrence
FROM (
    SELECT id, row_number() OVER (PARTITION BY import_id, date, description, amount ORDER BY id DESC) AS occurrence
    FROM imported_transaction
) AS numbered
WHERE numbered.id = imported_transaction.id AND numbered.occurrence > 1;

-- A row whose Fingerprint an earlier Import had already brought in was stored twice: the earliest stays, and
-- the later Import counts its copy as skipped, as it would have. Its file stays stored.
WITH copy AS (
    DELETE FROM imported_transaction AS later
    USING imported_transaction AS earlier
    WHERE earlier.account_id = later.account_id
      AND earlier.date = later.date
      AND earlier.description = later.description
      AND earlier.amount = later.amount
      AND earlier.occurrence = later.occurrence
      AND earlier.import_id < later.import_id
    RETURNING later.import_id
)
UPDATE import
SET added = import.added - copies.count, skipped = copies.count
FROM (SELECT import_id, count(*) AS count FROM copy GROUP BY import_id) AS copies
WHERE copies.import_id = import.id;

-- An Account holds each Fingerprint once. Led by the Account, it also serves what the Account's own index did.
-- The description goes in as its hash, since an index entry can't hold a long one.
CREATE UNIQUE INDEX imported_transaction_fingerprint
    ON imported_transaction (account_id, date, amount, occurrence, md5(description));
DROP INDEX imported_transaction_account_id;
