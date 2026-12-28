-- The paired Transfers: the Imported transaction out of one Account, and the one into another. Each is in one Transfer
-- at most. Removing either, as an undo does, unpairs the other.
CREATE TABLE transfer (
    out_id  BIGINT PRIMARY KEY REFERENCES imported_transaction (id) ON DELETE CASCADE,
    into_id BIGINT NOT NULL UNIQUE REFERENCES imported_transaction (id) ON DELETE CASCADE
);
