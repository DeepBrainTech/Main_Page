BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS pro_course_key VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS pro_course_subscription_id VARCHAR(255);
ALTER TABLE game_purchases ADD COLUMN IF NOT EXISTS membership_invoice_id VARCHAR(255);
ALTER TABLE game_purchases ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS ix_game_purchases_membership_invoice
    ON game_purchases (user_id, membership_invoice_id) WHERE membership_invoice_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS membership_terminations (
    user_id INTEGER NOT NULL REFERENCES users(id),
    subscription_id VARCHAR(255) NOT NULL,
    ended_at TIMESTAMP NOT NULL,
    PRIMARY KEY (user_id, subscription_id)
);

COMMIT;
