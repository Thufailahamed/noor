-- Phase 2.1: personal theme. palette is personal and never shared. role is only ever set by the person themself
-- (never inferred); the spouse sees it so each person's answers carry their colour. palette 'auto' follows the role.
ALTER TABLE user_preferences ADD COLUMN role TEXT CHECK (role IN ('husband','wife'));
ALTER TABLE user_preferences ADD COLUMN palette TEXT NOT NULL DEFAULT 'auto' CHECK (palette IN ('auto','ocean','rose'));
