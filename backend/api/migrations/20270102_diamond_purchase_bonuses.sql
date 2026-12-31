BEGIN;

CREATE TABLE IF NOT EXISTS diamond_purchase_bonuses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    tier_cents INTEGER NOT NULL,
    bonus_year INTEGER NOT NULL,
    base_amount INTEGER NOT NULL,
    bonus_amount INTEGER NOT NULL,
    stripe_session_id VARCHAR(255) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL,
    UNIQUE (user_id, tier_cents, bonus_year)
);

COMMIT;
