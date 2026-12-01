ALTER TABLE users ADD COLUMN uploads_enabled boolean NOT NULL DEFAULT false;

UPDATE users SET uploads_enabled = true WHERE role = 'admin';
