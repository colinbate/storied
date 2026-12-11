ALTER TABLE user_subjects
ADD COLUMN is_not_recommended INTEGER NOT NULL DEFAULT 0
CONSTRAINT chk_user_subjects_recommendation
CHECK (is_not_recommended IN (0, 1) AND (is_not_recommended = 0 OR is_recommended = 0));
