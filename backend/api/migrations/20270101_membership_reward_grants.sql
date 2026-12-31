BEGIN;

CREATE TABLE IF NOT EXISTS membership_reward_grants (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    subscription_id VARCHAR(255),
    origin VARCHAR(255) NOT NULL,
    installment INTEGER NOT NULL,
    plan VARCHAR(32) NOT NULL,
    due_at TIMESTAMP NOT NULL,
    ends_at TIMESTAMP NOT NULL,
    granted_at TIMESTAMP,
    canceled_at TIMESTAMP,
    UNIQUE (user_id, origin, installment)
);
CREATE INDEX IF NOT EXISTS ix_membership_reward_grants_user_id ON membership_reward_grants (user_id);
CREATE INDEX IF NOT EXISTS ix_membership_reward_grants_due_at ON membership_reward_grants (due_at)
    WHERE granted_at IS NULL AND canceled_at IS NULL;

COMMIT;
