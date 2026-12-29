-- Install Quest before switching the application to the new tables.
BEGIN;
CREATE TABLE IF NOT EXISTS user_quest_progress (
    user_id INTEGER NOT NULL REFERENCES users(id),
    level INTEGER NOT NULL CONSTRAINT ck_quest_level CHECK (level BETWEEN 1 AND 84),
    stars INTEGER NOT NULL CONSTRAINT ck_quest_stars CHECK (stars BETWEEN 0 AND 3),
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, level)
);
CREATE TABLE IF NOT EXISTS user_quest_ranks (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    previous_total_rank INTEGER NOT NULL
);
COMMIT;
