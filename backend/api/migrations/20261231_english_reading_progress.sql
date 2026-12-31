BEGIN;
CREATE TABLE IF NOT EXISTS english_reading_progress (
    user_id INTEGER NOT NULL REFERENCES users(id),
    lesson VARCHAR(16) NOT NULL,
    active VARCHAR(1) CHECK (active IN ('A', 'B')),
    preferred VARCHAR(1) NOT NULL CHECK (preferred IN ('A', 'B')),
    completed JSON NOT NULL,
    sessions JSON NOT NULL,
    grades JSON NOT NULL,
    revision INTEGER NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (user_id, lesson)
);
COMMIT;
