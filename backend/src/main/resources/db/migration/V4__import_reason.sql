-- Why a Refused import's file was refused, as its Importer gave it; null for an imported one.
ALTER TABLE import ADD COLUMN reason TEXT;
