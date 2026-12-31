BEGIN;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS last_game_completed_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_learning_activity_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_quest_completed_at TIMESTAMP;

COMMIT;
