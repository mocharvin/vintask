-- 002_create_courses.sql
-- Courses table storing preset and future academic courses.

CREATE TABLE IF NOT EXISTS courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    code VARCHAR(30) NOT NULL UNIQUE,
    color VARCHAR(100) NOT NULL,
    badge VARCHAR(150) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_courses_slug_not_blank CHECK (BTRIM(slug) <> ''),
    CONSTRAINT chk_courses_name_not_blank CHECK (BTRIM(name) <> '')
);
