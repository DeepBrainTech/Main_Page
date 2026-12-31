BEGIN;

-- Existing shop purchases remain immediately available.
ALTER TABLE game_purchases
    ADD COLUMN IF NOT EXISTS available_at TIMESTAMP WITHOUT TIME ZONE;

COMMIT;
