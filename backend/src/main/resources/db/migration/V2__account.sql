-- The user's Accounts, each at one Institution, whose Importer reads its files.
CREATE TABLE account (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        TEXT NOT NULL,
    institution TEXT NOT NULL
);
