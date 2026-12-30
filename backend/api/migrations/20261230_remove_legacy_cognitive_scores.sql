-- Supersedes the optional legacy cleanup after the rank table was retired.
BEGIN;
SELECT 1 FROM user_quest_progress LIMIT 1;
DROP TABLE IF EXISTS user_cognitive_scores RESTRICT;
COMMIT;
