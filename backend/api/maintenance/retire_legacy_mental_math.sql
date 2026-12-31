-- Optional one-time cleanup before reusing the retired course identifiers.
-- Keep financial ledgers, reward claims and all other subjects intact.
BEGIN;

DELETE FROM user_assessment_answers
WHERE session_id IN (
    SELECT id FROM user_assessment_sessions WHERE subject IN ('mental-math', 'mental_math')
);
DELETE FROM user_assessment_topic_stats
WHERE session_id IN (
    SELECT id FROM user_assessment_sessions WHERE subject IN ('mental-math', 'mental_math')
);
DELETE FROM user_assessment_sessions WHERE subject IN ('mental-math', 'mental_math');

DELETE FROM user_learning_practice_report_answers
WHERE report_id IN (
    SELECT id FROM user_learning_practice_reports WHERE subject_key IN ('mental_math', 'mental-math')
);
DELETE FROM user_learning_practice_reports WHERE subject_key IN ('mental_math', 'mental-math');
DELETE FROM user_learning_question_progresses WHERE subject_key IN ('mental_math', 'mental-math');
DELETE FROM user_learning_topic_progresses WHERE subject_key IN ('mental_math', 'mental-math');
DELETE FROM user_learning_study_times WHERE subject_key IN ('mental_math', 'mental-math');

DELETE FROM user_item_inventories WHERE item_id IN (
    'learning_mental_math_making_whole', 'learning_mental_math_break_into_parts',
    'learning_mental_math_rearrange', 'learning_mental_math_round_and_adjust',
    'learning_mental_math_left_to_right_flow'
);
DELETE FROM user_notifications
WHERE notification_metadata->>'course_key' = 'mental_math'
  AND type IN ('course_unlocked', 'course_renewed', 'course_expired', 'course_expiring');
DELETE FROM user_course_entitlements WHERE course_key = 'mental_math';
UPDATE users SET pro_course_key = NULL, pro_course_subscription_id = NULL
WHERE pro_course_key = 'mental_math';

COMMIT;
