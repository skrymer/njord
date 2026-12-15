-- Each Import: the file's bytes, kept so a backup carries them (ADR 0001), the Account it went
-- into, and its outcome.
CREATE TABLE import (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id  BIGINT NOT NULL REFERENCES account (id),
    file_name   TEXT NOT NULL,
    file        BYTEA NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL,
    added       INTEGER NOT NULL,
    status      TEXT NOT NULL
);

-- The Imported transactions each Import added, amounts and reported balances in integer cents.
CREATE TABLE imported_transaction (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id  BIGINT NOT NULL REFERENCES account (id),
    import_id   BIGINT NOT NULL REFERENCES import (id),
    date        DATE NOT NULL,
    description TEXT NOT NULL,
    amount      BIGINT NOT NULL,
    balance     BIGINT NOT NULL
);

CREATE INDEX import_account_id ON import (account_id);
CREATE INDEX imported_transaction_account_id ON imported_transaction (account_id);
CREATE INDEX imported_transaction_import_id ON imported_transaction (import_id);
