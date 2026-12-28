-- The matches the user rejected, as by unpairing a Transfer: its two sides never pair with each other on their own again.
-- Removing either transaction, as an undo does, forgets it.
CREATE TABLE rejected_match (
    out_id  BIGINT NOT NULL REFERENCES imported_transaction (id) ON DELETE CASCADE,
    into_id BIGINT NOT NULL REFERENCES imported_transaction (id) ON DELETE CASCADE,
    PRIMARY KEY (out_id, into_id)
);

-- So removing a transaction finds the matches it was the money into.
CREATE INDEX rejected_match_into_id ON rejected_match (into_id);
