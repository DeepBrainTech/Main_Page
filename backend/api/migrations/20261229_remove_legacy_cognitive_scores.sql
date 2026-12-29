-- Run separately after the Quest tables and application are in place.
BEGIN;
SELECT 1 FROM user_quest_progress LIMIT 1;
SELECT 1 FROM user_quest_ranks LIMIT 1;
DROP TABLE IF EXISTS user_cognitive_scores;
COMMIT;
