-- Run on existing installations only after the snapshot job and old API have stopped.
BEGIN;
SELECT 1 FROM user_quest_progress LIMIT 1;
DROP TABLE IF EXISTS user_quest_ranks RESTRICT;
COMMIT;
