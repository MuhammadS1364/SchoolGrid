import crypto from 'node:crypto';
import type { Client } from '@libsql/client';
import { enforceForeignKeys } from './client';

export interface MigrationSpec {
  version: string;
  name: string;
  statements: string[];
}

export const MIGRATIONS: MigrationSpec[] = [
  {
    version: '001',
    name: 'platform_identity_and_schools',
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        supabase_auth_id TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        phone TEXT,
        avatar_file_id TEXT,
        account_status TEXT NOT NULL DEFAULT 'active'
          CHECK (account_status IN ('active', 'suspended', 'disabled')),
        last_login_at TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_users_status ON users(account_status)`,
      `CREATE TABLE IF NOT EXISTS schools (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        short_name TEXT,
        slug TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'active', 'suspended', 'archived')),
        school_code TEXT UNIQUE,
        email TEXT,
        phone TEXT,
        website_url TEXT,
        address_line1 TEXT,
        address_line2 TEXT,
        city TEXT,
        state TEXT,
        country TEXT,
        postal_code TEXT,
        timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
        primary_color TEXT,
        secondary_color TEXT,
        logo_file_id TEXT,
        banner_file_id TEXT,
        about_summary TEXT,
        established_year INTEGER,
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        approved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        approved_at TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status)`,
      `CREATE TABLE IF NOT EXISTS platform_roles (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE TABLE IF NOT EXISTS platform_permissions (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        module TEXT NOT NULL,
        description TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS platform_role_permissions (
        platform_role_id TEXT NOT NULL REFERENCES platform_roles(id) ON DELETE CASCADE,
        platform_permission_id TEXT NOT NULL REFERENCES platform_permissions(id) ON DELETE CASCADE,
        PRIMARY KEY (platform_role_id, platform_permission_id)
      )`,
      `CREATE TABLE IF NOT EXISTS platform_user_roles (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform_role_id TEXT NOT NULL REFERENCES platform_roles(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'revoked')),
        granted_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        revoked_at TEXT,
        UNIQUE(user_id, platform_role_id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_platform_user_roles_user ON platform_user_roles(user_id, status)`,
    ],
  },
  {
    version: '002',
    name: 'tenant_rbac_onboarding_and_invitations',
    statements: [
      `CREATE TABLE IF NOT EXISTS school_memberships (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        membership_status TEXT NOT NULL DEFAULT 'active'
          CHECK (membership_status IN ('invited', 'active', 'suspended', 'revoked')),
        is_primary_school INTEGER NOT NULL DEFAULT 0 CHECK (is_primary_school IN (0, 1)),
        joined_at TEXT,
        invited_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, user_id),
        UNIQUE(school_id, id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_school_memberships_user ON school_memberships(user_id, membership_status)`,
      `CREATE INDEX IF NOT EXISTS idx_school_memberships_school ON school_memberships(school_id, membership_status)`,
      `CREATE TABLE IF NOT EXISTS school_roles (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, code),
        UNIQUE(school_id, id)
      )`,
      `CREATE TABLE IF NOT EXISTS permissions (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        module TEXT NOT NULL,
        description TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS role_permissions (
        school_role_id TEXT NOT NULL REFERENCES school_roles(id) ON DELETE CASCADE,
        permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
        PRIMARY KEY (school_role_id, permission_id)
      )`,
      `CREATE TABLE IF NOT EXISTS membership_roles (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL,
        membership_id TEXT NOT NULL,
        school_role_id TEXT NOT NULL,
        assigned_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(membership_id, school_role_id),
        FOREIGN KEY (school_id, membership_id) REFERENCES school_memberships(school_id, id) ON DELETE CASCADE,
        FOREIGN KEY (school_id, school_role_id) REFERENCES school_roles(school_id, id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_membership_roles_school ON membership_roles(school_id, membership_id)`,
      `CREATE TABLE IF NOT EXISTS school_invitations (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        school_role_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
        expires_at TEXT NOT NULL,
        invited_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        accepted_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        accepted_at TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (school_id, school_role_id) REFERENCES school_roles(school_id, id) ON DELETE RESTRICT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_school_invitations_school_email ON school_invitations(school_id, email, status)`,
      `CREATE TABLE IF NOT EXISTS school_onboarding_requests (
        id TEXT PRIMARY KEY,
        school_name TEXT NOT NULL,
        requested_slug TEXT NOT NULL,
        contact_name TEXT NOT NULL,
        contact_email TEXT NOT NULL,
        contact_phone TEXT,
        city TEXT,
        state TEXT,
        country TEXT,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
        reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at TEXT,
        rejection_reason TEXT,
        provisioned_school_id TEXT REFERENCES schools(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_onboarding_status ON school_onboarding_requests(status, created_at)`,
      `CREATE TABLE IF NOT EXISTS school_settings (
        school_id TEXT PRIMARY KEY REFERENCES schools(id) ON DELETE CASCADE,
        public_site_enabled INTEGER NOT NULL DEFAULT 1 CHECK (public_site_enabled IN (0, 1)),
        public_news_enabled INTEGER NOT NULL DEFAULT 1 CHECK (public_news_enabled IN (0, 1)),
        public_gallery_enabled INTEGER NOT NULL DEFAULT 1 CHECK (public_gallery_enabled IN (0, 1)),
        public_achievements_enabled INTEGER NOT NULL DEFAULT 1 CHECK (public_achievements_enabled IN (0, 1)),
        public_programmes_enabled INTEGER NOT NULL DEFAULT 1 CHECK (public_programmes_enabled IN (0, 1)),
        student_self_registration_enabled INTEGER NOT NULL DEFAULT 1 CHECK (student_self_registration_enabled IN (0, 1)),
        updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
    ],
  },
  {
    version: '003',
    name: 'school_structure_wings_students_and_staff',
    statements: [
      `CREATE TABLE IF NOT EXISTS school_years (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        is_current INTEGER NOT NULL DEFAULT 0 CHECK (is_current IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, name),
        UNIQUE(school_id, id)
      )`,
      `CREATE TABLE IF NOT EXISTS school_classes (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        grade_level INTEGER,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, name),
        UNIQUE(school_id, id)
      )`,
      `CREATE TABLE IF NOT EXISTS school_sections (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        class_id TEXT NOT NULL,
        name TEXT NOT NULL,
        capacity INTEGER,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, class_id, name),
        UNIQUE(school_id, id),
        FOREIGN KEY (school_id, class_id) REFERENCES school_classes(school_id, id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS wings (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        slug TEXT NOT NULL,
        wing_type TEXT NOT NULL DEFAULT 'general'
          CHECK (wing_type IN ('academic', 'cultural', 'sports', 'club', 'administrative', 'general')),
        description TEXT,
        lead_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'inactive', 'archived')),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT,
        UNIQUE(school_id, slug),
        UNIQUE(school_id, id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_wings_school_status ON wings(school_id, status)`,
      `CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        wing_id TEXT,
        name TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'inactive', 'archived')),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, name),
        UNIQUE(school_id, id),
        FOREIGN KEY (school_id, wing_id) REFERENCES wings(school_id, id) ON DELETE SET NULL
      )`,
      `CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        admission_no TEXT NOT NULL,
        roll_no TEXT,
        first_name TEXT NOT NULL,
        last_name TEXT,
        date_of_birth TEXT,
        gender TEXT,
        class_id TEXT,
        section_id TEXT,
        guardian_name TEXT,
        guardian_phone TEXT,
        guardian_email TEXT,
        photo_file_id TEXT,
        status TEXT NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'inactive', 'graduated', 'transferred')),
        joined_date TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT,
        UNIQUE(school_id, admission_no),
        UNIQUE(school_id, id),
        FOREIGN KEY (school_id, class_id) REFERENCES school_classes(school_id, id) ON DELETE SET NULL,
        FOREIGN KEY (school_id, section_id) REFERENCES school_sections(school_id, id) ON DELETE SET NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_students_school_status ON students(school_id, status)`,
      `CREATE TABLE IF NOT EXISTS staff_profiles (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        employee_code TEXT NOT NULL,
        full_name TEXT NOT NULL,
        email TEXT,
        phone TEXT,
        designation TEXT NOT NULL,
        department TEXT,
        bio TEXT,
        is_public_visible INTEGER NOT NULL DEFAULT 0 CHECK (is_public_visible IN (0, 1)),
        status TEXT NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'inactive')),
        joined_date TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, employee_code),
        UNIQUE(school_id, id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_staff_school_status ON staff_profiles(school_id, status)`,
    ],
  },
  {
    version: '004',
    name: 'programmes_achievements_news_notices_and_gallery',
    statements: [
      `CREATE TABLE IF NOT EXISTS programme_categories (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        slug TEXT NOT NULL,
        UNIQUE(school_id, slug),
        UNIQUE(school_id, id)
      )`,
      `CREATE TABLE IF NOT EXISTS programmes (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        wing_id TEXT,
        category_id TEXT,
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        summary TEXT,
        description TEXT,
        programme_type TEXT NOT NULL DEFAULT 'event'
          CHECK (programme_type IN ('event', 'competition', 'workshop', 'seminar', 'sports', 'cultural', 'other')),
        visibility TEXT NOT NULL DEFAULT 'school_only'
          CHECK (visibility IN ('public', 'school_only', 'wing_only')),
        status TEXT NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft', 'published', 'completed', 'cancelled', 'archived')),
        registration_required INTEGER NOT NULL DEFAULT 0 CHECK (registration_required IN (0, 1)),
        registration_open_at TEXT,
        registration_close_at TEXT,
        start_at TEXT,
        end_at TEXT,
        venue TEXT,
        max_participants INTEGER,
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        published_at TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT,
        UNIQUE(school_id, slug),
        UNIQUE(school_id, id),
        FOREIGN KEY (school_id, wing_id) REFERENCES wings(school_id, id) ON DELETE SET NULL,
        FOREIGN KEY (school_id, category_id) REFERENCES programme_categories(school_id, id) ON DELETE SET NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_programmes_school_status ON programmes(school_id, status, visibility, start_at)`,
      `CREATE TABLE IF NOT EXISTS programme_registrations (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        programme_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        registered_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'waitlisted')),
        notes TEXT,
        registered_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, programme_id, student_id),
        FOREIGN KEY (school_id, programme_id) REFERENCES programmes(school_id, id) ON DELETE CASCADE,
        FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS achievements (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        programme_id TEXT,
        wing_id TEXT,
        title TEXT NOT NULL,
        description TEXT,
        achievement_level TEXT NOT NULL DEFAULT 'school'
          CHECK (achievement_level IN ('school', 'district', 'state', 'national', 'international')),
        achieved_on TEXT,
        recipient_type TEXT NOT NULL DEFAULT 'student'
          CHECK (recipient_type IN ('student', 'team', 'staff', 'school')),
        student_id TEXT,
        team_id TEXT,
        recipient_name TEXT,
        visibility TEXT NOT NULL DEFAULT 'school_only'
          CHECK (visibility IN ('public', 'school_only')),
        status TEXT NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft', 'published', 'archived')),
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT,
        UNIQUE(school_id, id),
        FOREIGN KEY (school_id, programme_id) REFERENCES programmes(school_id, id) ON DELETE SET NULL,
        FOREIGN KEY (school_id, wing_id) REFERENCES wings(school_id, id) ON DELETE SET NULL,
        FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON DELETE SET NULL,
        FOREIGN KEY (school_id, team_id) REFERENCES teams(school_id, id) ON DELETE SET NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_achievements_school_pub ON achievements(school_id, status, visibility, achieved_on)`,
      `CREATE TABLE IF NOT EXISTS content_pages (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        slug TEXT NOT NULL,
        title TEXT NOT NULL,
        body_markdown TEXT NOT NULL,
        visibility TEXT NOT NULL DEFAULT 'public'
          CHECK (visibility IN ('public', 'school_only')),
        status TEXT NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft', 'published', 'archived')),
        published_at TEXT,
        updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, slug)
      )`,
      `CREATE TABLE IF NOT EXISTS news_posts (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        excerpt TEXT,
        body_markdown TEXT NOT NULL,
        visibility TEXT NOT NULL DEFAULT 'public'
          CHECK (visibility IN ('public', 'school_only')),
        status TEXT NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft', 'published', 'archived')),
        published_at TEXT,
        author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT,
        UNIQUE(school_id, slug)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_news_school_pub ON news_posts(school_id, status, visibility, published_at)`,
      `CREATE TABLE IF NOT EXISTS notices (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'normal'
          CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
        audience TEXT NOT NULL DEFAULT 'school_all'
          CHECK (audience IN ('public', 'school_all', 'students', 'staff', 'wing')),
        wing_id TEXT,
        status TEXT NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft', 'published', 'expired', 'archived')),
        is_pinned INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1)),
        publish_at TEXT,
        expires_at TEXT,
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (school_id, wing_id) REFERENCES wings(school_id, id) ON DELETE SET NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_notices_school_pub ON notices(school_id, status, audience, is_pinned)`,
      `CREATE TABLE IF NOT EXISTS gallery_albums (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        description TEXT,
        visibility TEXT NOT NULL DEFAULT 'public'
          CHECK (visibility IN ('public', 'school_only')),
        status TEXT NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft', 'published', 'archived')),
        created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(school_id, slug),
        UNIQUE(school_id, id)
      )`,
    ],
  },
  {
    version: '005',
    name: 'storage_audit_outbox_and_idempotency',
    statements: [
      `CREATE TABLE IF NOT EXISTS storage_connections (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
        provider TEXT NOT NULL DEFAULT 'google_drive'
          CHECK (provider IN ('google_drive')),
        provider_account_email TEXT NOT NULL,
        root_folder_id TEXT NOT NULL,
        encrypted_refresh_token TEXT,
        token_expires_at TEXT,
        status TEXT NOT NULL DEFAULT 'connected'
          CHECK (status IN ('connected', 'expired', 'revoked', 'error')),
        connected_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        connected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE TABLE IF NOT EXISTS files (
        id TEXT PRIMARY KEY,
        school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        storage_provider TEXT NOT NULL DEFAULT 'google_drive'
          CHECK (storage_provider IN ('google_drive')),
        provider_file_id TEXT NOT NULL,
        folder_key TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        visibility TEXT NOT NULL DEFAULT 'private'
          CHECK (visibility IN ('public', 'school_only', 'private')),
        uploaded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        deleted_at TEXT,
        UNIQUE(school_id, id)
      )`,
      `CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL CHECK (scope IN ('platform', 'school')),
        school_id TEXT REFERENCES schools(id) ON DELETE SET NULL,
        actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        metadata_json TEXT,
        ip_address TEXT,
        user_agent TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_audit_logs_school_time ON audit_logs(school_id, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_audit_logs_scope_time ON audit_logs(scope, created_at)`,
      `CREATE TABLE IF NOT EXISTS outbox_events (
        id TEXT PRIMARY KEY,
        school_id TEXT REFERENCES schools(id) ON DELETE SET NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'processing', 'processed', 'failed', 'dead_letter')),
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 5,
        available_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        processed_at TEXT,
        last_error TEXT,
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_outbox_status ON outbox_events(status, available_at)`,
      `CREATE TABLE IF NOT EXISTS idempotency_keys (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        response_status INTEGER,
        response_json TEXT,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
      `CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`,
    ],
  },
  {
    version: '006',
    name: 'turso_school_info_and_classes',
    statements: [
      `CREATE TABLE IF NOT EXISTS \`SchoolInfo\` (
        \`school_info_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')) NOT NULL,
        \`school_id\` text,
        \`total_class\` integer DEFAULT 5,
        \`primery_class_fee\` integer DEFAULT 550,
        \`seconday_class_fee\` integer DEFAULT 750,
        \`insta_id_link\` text,
        \`facebook_link\` text,
        \`youtube_link\` text,
        \`is_computer_lab\` integer DEFAULT 0,
        \`is_library\` integer DEFAULT 0,
        \`about_school\` text,
        \`school_vission\` text,
        \`school_mission\` text,
        CONSTRAINT "SchoolInfo_check_1" CHECK(is_computer_lab IN (0, 1)),
        CONSTRAINT "SchoolInfo_check_2" CHECK(is_library IN (0, 1))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_turso_schoolinfo_school_id ON \`SchoolInfo\`(\`school_id\`)`,
      `CREATE TABLE IF NOT EXISTS \`SchoolClasses\` (
        \`class_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')) NOT NULL,
        \`school_id\` text,
        \`class_title\` text DEFAULT 'Seconday First Year',
        \`class_teacher_id\` text,
        \`total_students\` integer DEFAULT 0,
        \`sub_title\` text DEFAULT 'U1',
        \`is_active\` integer DEFAULT 1,
        CONSTRAINT "SchoolClasses_check_3" CHECK(is_active IN (0, 1))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_turso_schoolclasses_school_id ON \`SchoolClasses\`(\`school_id\`)`,
      `CREATE INDEX IF NOT EXISTS idx_turso_schoolclasses_teacher_id ON \`SchoolClasses\`(\`class_teacher_id\`)`,
    ],
  },
  {
    version: '007',
    name: 'full_turso_schoolgrid_tables',
    statements: [
      `CREATE TABLE IF NOT EXISTS \`school_user_info\` (
        \`profile_uuid\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`user_uuid\` text NULL UNIQUE,
        \`full_name\` text NULL,
        \`user_password\` text NULL,
        \`user_role\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1))
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS \`idx_school_user_info_user_uuid\` ON \`school_user_info\` (\`user_uuid\`)`,
      `CREATE TABLE IF NOT EXISTS \`OurSchools\` (
        \`school_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_title\` text NULL DEFAULT '',
        \`school_manager\` text NULL,
        \`is_private\` integer NULL DEFAULT 1 CHECK (\`is_private\` IN (0, 1)),
        \`loc_state\` text NULL,
        \`loc_district\` text NULL,
        \`loc_city_village\` text NULL,
        \`local_address\` text NULL,
        \`user_uuid\` text NULL UNIQUE,
        \`schoole_gmail\` text NULL,
        \`school_type\` text NULL,
        \`is_approved\` integer NULL DEFAULT 0 CHECK (\`is_approved\` IN (0, 1)),
        \`logo_url\` text NULL,
        \`school_base_url\` text NULL,
        CONSTRAINT \`OurSchools_user_uuid_fkey\` FOREIGN KEY (\`user_uuid\`) REFERENCES \`school_user_info\`(\`user_uuid\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS \`idx_OurSchools_base_url\` ON \`OurSchools\` (\`school_base_url\`)`,
      `CREATE INDEX IF NOT EXISTS \`idx_OurSchools_gmail\` ON \`OurSchools\` (\`schoole_gmail\`)`,
      `CREATE TABLE IF NOT EXISTS \`SchoolTeachers\` (
        \`teacher_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`teacher_full_name\` text NULL,
        \`teacher_contact\` text NULL,
        \`teacher_email\` text NULL,
        \`school_id\` text NULL,
        \`user_id\` text NULL,
        \`class_id\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        \`monthly_wage\` integer NULL DEFAULT 5500,
        \`joined_at\` text NULL DEFAULT (strftime('%d %m %Y', 'now', '+5 hours', '+30 minutes')),
        \`left_at\` text NULL,
        \`teacher_img\` text NULL,
        CONSTRAINT \`SchoolTeachers_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`SchoolTeachers_user_id_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`school_user_info\`(\`user_uuid\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE INDEX IF NOT EXISTS \`idx_SchoolTeachers_school\` ON \`SchoolTeachers\` (\`school_id\`)`,
      `CREATE INDEX IF NOT EXISTS \`idx_SchoolTeachers_user\` ON \`SchoolTeachers\` (\`user_id\`)`,
      `CREATE TABLE IF NOT EXISTS \`StudentsBox\` (
        \`AddNo\` text PRIMARY KEY NOT NULL,
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`StudentName\` text NULL,
        \`StudentEmail\` text NULL,
        \`FatherName\` text NULL,
        \`school_id\` text NULL,
        \`stn_user_id\` text NULL,
        \`Registration_Count\` integer NULL DEFAULT 0,
        \`Resluted_Count\` integer NULL DEFAULT 0,
        \`Total_Point\` integer NULL DEFAULT 0,
        \`OutReach_Count\` integer NULL DEFAULT 0,
        \`OutReach_Points\` integer NULL DEFAULT 0,
        \`Achievements_Counts\` integer NULL DEFAULT 0,
        \`Achievements_Points\` integer NULL DEFAULT 0,
        \`Grand_Total_Points\` integer NULL DEFAULT 0,
        \`IsActive\` integer NULL DEFAULT 1 CHECK (\`IsActive\` IN (0, 1)),
        \`Student_Photo_Urls\` text NULL,
        \`StnState\` text NULL DEFAULT '',
        \`StnDistrict\` text NULL DEFAULT '',
        \`Stn_Class\` text NULL,
        \`Stn_Dob\` text NULL,
        CONSTRAINT \`StudentsBox_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`StudentsBox_stn_user_id_fkey\` FOREIGN KEY (\`stn_user_id\`) REFERENCES \`school_user_info\`(\`user_uuid\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE INDEX IF NOT EXISTS \`idx_StudentsBox_school\` ON \`StudentsBox\` (\`school_id\`)`,
      `CREATE INDEX IF NOT EXISTS \`idx_StudentsBox_user\` ON \`StudentsBox\` (\`stn_user_id\`)`,
      `CREATE INDEX IF NOT EXISTS \`idx_StudentsBox_class\` ON \`StudentsBox\` (\`Stn_Class\`)`,
      `CREATE TABLE IF NOT EXISTS \`SchoolWings\` (
        \`wing_code\` text PRIMARY KEY NOT NULL,
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`wing_title\` text NULL,
        \`wing_email\` text NULL,
        \`wing_manager\` text NULL,
        \`wing_convener\` text NULL,
        \`wing_assistant\` text NULL,
        \`total_registrations\` integer NULL DEFAULT 0,
        \`total_resulted\` integer NULL DEFAULT 0,
        \`total_points\` integer NULL DEFAULT 0,
        \`bonus_points\` integer NULL DEFAULT 0,
        \`description\` text NULL,
        \`wing_user_id\` text NULL,
        \`wing_school_id\` text NULL,
        \`isactive\` integer NULL DEFAULT 1 CHECK (\`isactive\` IN (0, 1)),
        \`wing_logo\` text NULL DEFAULT '',
        CONSTRAINT \`SchoolWings_wing_user_id_fkey\` FOREIGN KEY (\`wing_user_id\`) REFERENCES \`school_user_info\`(\`user_uuid\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`SchoolWings_wing_school_id_fkey\` FOREIGN KEY (\`wing_school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS \`idx_SchoolWings_school\` ON \`SchoolWings\` (\`wing_school_id\`)`,
      `CREATE INDEX IF NOT EXISTS \`idx_SchoolWings_user\` ON \`SchoolWings\` (\`wing_user_id\`)`,
      `CREATE TABLE IF NOT EXISTS \`AuditLogs\` (
        \`log_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`school_id\` text NULL,
        \`wing_id\` text NULL,
        \`teacher_id\` text NULL,
        \`user_id\` text NULL,
        \`action\` text NOT NULL,
        \`entity_type\` text NULL,
        \`entity_id\` text NULL,
        \`details\` text NULL,
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        CONSTRAINT \`AuditLogs_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE SET NULL,
        CONSTRAINT \`AuditLogs_wing_id_fkey\` FOREIGN KEY (\`wing_id\`) REFERENCES \`SchoolWings\`(\`wing_code\`) ON UPDATE CASCADE ON DELETE SET NULL,
        CONSTRAINT \`AuditLogs_teacher_id_fkey\` FOREIGN KEY (\`teacher_id\`) REFERENCES \`SchoolTeachers\`(\`teacher_id\`) ON UPDATE CASCADE ON DELETE SET NULL,
        CONSTRAINT \`AuditLogs_user_id_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`school_user_info\`(\`user_uuid\`) ON UPDATE CASCADE ON DELETE SET NULL
      )`,
      `CREATE INDEX IF NOT EXISTS \`idx_AuditLogs_school_created\` ON \`AuditLogs\` (\`school_id\`, \`created_at\`)`,
      `CREATE TABLE IF NOT EXISTS \`Accademic_Info\` (
        \`accademic_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NULL,
        \`accademic_president\` text NULL DEFAULT 'accademic_president',
        \`accademic_secratery\` text NULL DEFAULT 'accademic_secratery',
        \`accademic_treasurer\` text NULL DEFAULT 'accademic_treasurer',
        \`accademic_pro\` text NULL DEFAULT 'accademic_pro',
        \`accademic_voice_president\` text NULL DEFAULT 'accademic_voice_president',
        \`accademic_joint_secratery\` text NULL DEFAULT 'accademic_joint_secratery',
        \`accademic_year\` text NULL DEFAULT '2026-27',
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        \`accademic_title\` text NULL DEFAULT 'accademic_title',
        \`total_count_program\` integer NULL DEFAULT 0,
        \`total_resulted\` integer NULL DEFAULT 0,
        \`total_prize_distributed\` integer NULL DEFAULT 0,
        CONSTRAINT \`fk_Accademic_Info_school_id_OurSchools_school_id_fk\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`SchoolCategory\` (
        \`category_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`category_title\` text NOT NULL UNIQUE DEFAULT 'category_title',
        \`school_id\` text NULL,
        \`class_id\` text NULL,
        \`class_1\` text NULL,
        \`class_2\` text NULL,
        \`class_3\` text NULL,
        \`class_4\` text NULL,
        \`class_5\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        CONSTRAINT \`SchoolCategory_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`SchoolCategory_class_id_fkey\` FOREIGN KEY (\`class_id\`) REFERENCES \`SchoolClasses\`(\`class_id\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`SchoolCategory_class_1_fkey\` FOREIGN KEY (\`class_1\`) REFERENCES \`SchoolClasses\`(\`class_id\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`SchoolCategory_class_2_fkey\` FOREIGN KEY (\`class_2\`) REFERENCES \`SchoolClasses\`(\`class_id\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`SchoolCategory_class_3_fkey\` FOREIGN KEY (\`class_3\`) REFERENCES \`SchoolClasses\`(\`class_id\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`SchoolCategory_class_4_fkey\` FOREIGN KEY (\`class_4\`) REFERENCES \`SchoolClasses\`(\`class_id\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`SchoolCategory_class_5_fkey\` FOREIGN KEY (\`class_5\`) REFERENCES \`SchoolClasses\`(\`class_id\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE TABLE IF NOT EXISTS \`School_Venues\` (
        \`venue_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NULL,
        \`venue_title\` text NOT NULL UNIQUE DEFAULT 'Venue Title',
        \`venue_capacity\` integer NULL DEFAULT 27,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        CONSTRAINT \`School_Venues_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`Expected_Times\` (
        \`excution_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NULL,
        \`excution_title\` text NULL DEFAULT 'excution_title',
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        CONSTRAINT \`Expected_Times_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`Group_Candidate\` (
        \`group_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NULL,
        \`group_title\` text NOT NULL UNIQUE DEFAULT 'Group Unique Name',
        \`member1_uuid\` text NULL,
        \`member2_uuid\` text NULL,
        \`member3_uuid\` text NULL,
        \`member4_uuid\` text NULL,
        \`member5_uuid\` text NULL,
        \`member6_uuid\` text NULL,
        \`member7_uuid\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        \`total_particiations\` integer NULL DEFAULT 0,
        \`is_suspented\` integer NULL DEFAULT 0 CHECK (\`is_suspented\` IN (0, 1)),
        \`total_points\` integer NULL DEFAULT 0,
        \`winning_rate\` real NULL DEFAULT 0,
        CONSTRAINT \`Group_Candidate_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Group_Candidate_member1_fkey\` FOREIGN KEY (\`member1_uuid\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`Group_Candidate_member2_fkey\` FOREIGN KEY (\`member2_uuid\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Group_Candidate_member3_fkey\` FOREIGN KEY (\`member3_uuid\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Group_Candidate_member4_fkey\` FOREIGN KEY (\`member4_uuid\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Group_Candidate_member5_fkey\` FOREIGN KEY (\`member5_uuid\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Group_Candidate_member6_fkey\` FOREIGN KEY (\`member6_uuid\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Group_Candidate_member7_fkey\` FOREIGN KEY (\`member7_uuid\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE TABLE IF NOT EXISTS \`ProgrammesBox\` (
        \`program_title\` text NULL,
        \`program_code\` text PRIMARY KEY NOT NULL,
        \`school_id\` text NULL,
        \`wing_id\` text NULL,
        \`wing_code\` text NULL,
        \`description\` text NULL,
        \`out_comes\` text NULL,
        \`date\` text NULL,
        \`is_approved\` integer NULL DEFAULT 0 CHECK (\`is_approved\` IN (0, 1)),
        \`is_resulted\` integer NULL DEFAULT 0 CHECK (\`is_resulted\` IN (0, 1)),
        \`is_result_published\` integer NULL DEFAULT 0 CHECK (\`is_result_published\` IN (0, 1)),
        \`total_registration\` integer NULL DEFAULT 0,
        \`is_open_registration\` integer NULL DEFAULT 1 CHECK (\`is_open_registration\` IN (0, 1)),
        \`program_poster\` text NULL,
        \`is_conducted\` integer NULL DEFAULT 0 CHECK (\`is_conducted\` IN (0, 1)),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`collaborator\` text NULL DEFAULT 'No Collaboration',
        \`is_group_program\` integer NULL DEFAULT 0 CHECK (\`is_group_program\` IN (0, 1)),
        \`venue\` text NULL,
        \`category\` text NULL,
        \`accademic_year\` text NULL,
        \`is_content_required\` integer NULL DEFAULT 0 CHECK (\`is_content_required\` IN (0, 1)),
        \`content_submition_deadLine\` text NULL,
        \`group\` text NULL,
        \`is_topic_required\` integer NULL DEFAULT 0 CHECK (\`is_topic_required\` IN (0, 1)),
        \`is_result_required\` integer NULL DEFAULT 1 CHECK (\`is_result_required\` IN (0, 1)),
        \`topic_title\` text NULL DEFAULT '',
        \`is_topic\` integer NULL DEFAULT 0 CHECK (\`is_topic\` IN (0, 1)),
        \`drive_link\` text NULL DEFAULT 'https://drive.google.com/drive/folders/1dXyDEtBW-0gcf1Q12JzFCS8V7L9bXIw4?usp=sharing',
        \`is_limitation\` integer NULL DEFAULT 0 CHECK (\`is_limitation\` IN (0, 1)),
        \`individual_limit_count\` integer NULL DEFAULT 15,
        \`group_limit_count\` integer NULL DEFAULT 7,
        \`expected_time\` text NULL,
        \`is_freezed\` integer NULL DEFAULT 0 CHECK (\`is_freezed\` IN (0, 1)),
        \`max_count_cadidate_group\` integer NULL DEFAULT 2,
        CONSTRAINT \`ProgrammesBox_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`ProgrammesBox_wing_id_fkey\` FOREIGN KEY (\`wing_id\`) REFERENCES \`SchoolWings\`(\`wing_code\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE INDEX IF NOT EXISTS \`idx_ProgrammesBox_school\` ON \`ProgrammesBox\` (\`school_id\`)`,
      `CREATE INDEX IF NOT EXISTS \`idx_ProgrammesBox_wing\` ON \`ProgrammesBox\` (\`wing_id\`)`,
      `CREATE TABLE IF NOT EXISTS \`CandidateRegistrationTable\` (
        \`CandidateUUiD\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`Program_Code\` text NULL,
        \`school_id\` text NULL,
        \`is_group\` integer NULL DEFAULT 0 CHECK (\`is_group\` IN (0, 1)),
        \`student_id\` text NULL,
        \`group_id\` text NULL,
        CONSTRAINT \`CandidateRegistrationTable_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`CandidateRegistrationTable_student_id_fkey\` FOREIGN KEY (\`student_id\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`CandidateRegistrationTable_group_id_fkey\` FOREIGN KEY (\`group_id\`) REFERENCES \`Group_Candidate\`(\`group_id\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE TABLE IF NOT EXISTS \`Program_FeedBack\` (
        \`feedback_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`student_uuid\` text NULL,
        \`program_uuid\` text NULL,
        \`school_id\` text NULL,
        \`feed_text\` text NULL DEFAULT 'feedback > 20-30 words',
        \`rating_stars\` integer NULL DEFAULT 5,
        \`is_public_feedback\` integer NULL DEFAULT 0 CHECK (\`is_public_feedback\` IN (0, 1)),
        \`public_feeder_name\` text NULL DEFAULT 'public_feeder_name',
        CONSTRAINT \`FeedBack_program_uuid_fkey\` FOREIGN KEY (\`program_uuid\`) REFERENCES \`ProgrammesBox\`(\`program_code\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`school_collaborators\` (
        \`uuid\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NULL,
        \`collaboration_title\` text NOT NULL DEFAULT 'collaboration_title',
        \`schools_id\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        \`total_programe\` integer NULL DEFAULT 0,
        CONSTRAINT \`school_collaborators_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`Program_Types\` (
        \`id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NULL,
        \`title\` text NOT NULL UNIQUE DEFAULT 'Program Title',
        \`description\` text NULL DEFAULT 'description > 20 words',
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        CONSTRAINT \`Program_Types_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`School_Event_Box\` (
        \`id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`title\` text NOT NULL DEFAULT 'Event Title',
        \`description\` text NULL,
        \`started_at\` text NULL,
        \`end_at\` text NULL,
        \`school_id\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        CONSTRAINT \`School_Event_Box_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`school_local_db\` (
        \`id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`base_folder_name\` text NULL,
        \`drive_publiced_url\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        \`school_id\` text NULL,
        CONSTRAINT \`school_local_db_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`ResultBox\` (
        \`result_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`creaded_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`program_id\` text NULL,
        \`wing_id\` text NULL,
        \`school_id\` text NULL,
        \`is_published\` integer NULL DEFAULT 0 CHECK (\`is_published\` IN (0, 1)),
        \`is_group\` integer NULL DEFAULT 0 CHECK (\`is_group\` IN (0, 1)),
        \`1st_holder_group\` text NULL,
        \`1st_group_marks\` real NULL DEFAULT 0,
        \`2nd_holder_group\` text NULL,
        \`2nd_group_marks\` real NULL DEFAULT 0,
        \`3rd_holder_group\` text NULL,
        \`3rd_group_marks\` real NULL DEFAULT 0,
        \`grade_holder_group1\` text NULL,
        \`grade_group1_marks\` real NULL DEFAULT 0,
        \`grade_holder_group2\` text NULL,
        \`grade_group2_marks\` real NULL DEFAULT 0,
        \`First_Holder_uuid\` text NULL,
        \`First_Holder_marks\` real NULL DEFAULT 0,
        \`Second_Holder_uuid\` text NULL,
        \`Second_Holder_marks\` real NULL DEFAULT 0,
        \`Third_Holder_uuid\` text NULL,
        \`Third_Holder_marks\` real NULL DEFAULT 0,
        \`Grade1_uuid\` text NULL,
        \`Grade1_marks\` real NULL DEFAULT 0,
        \`Grade2_uuid\` text NULL,
        \`Grade2_marks\` real NULL DEFAULT 0,
        CONSTRAINT \`ResultBox_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`ResultBox_wing_id_fkey\` FOREIGN KEY (\`wing_id\`) REFERENCES \`SchoolWings\`(\`wing_code\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`ResultBox_program_id_fkey\` FOREIGN KEY (\`program_id\`) REFERENCES \`ProgrammesBox\`(\`program_code\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`Topics_Box\` (
        \`topic_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NULL,
        \`topic_title\` text NULL UNIQUE DEFAULT 'topic_title',
        \`program_code\` text NULL,
        \`student_addNo\` text NULL,
        \`team_uuid\` text NULL,
        \`topic_content\` text NULL DEFAULT 'topic_content for i.e : naat lyrics etc',
        \`is_approved\` integer NULL DEFAULT 0 CHECK (\`is_approved\` IN (0, 1)),
        CONSTRAINT \`Topics_Box_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Topics_Box_program_code_fkey\` FOREIGN KEY (\`program_code\`) REFERENCES \`ProgrammesBox\`(\`program_code\`) ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT \`Topics_Box_student_addNo_fkey\` FOREIGN KEY (\`student_addNo\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`Topics_Box_team_uuid_fkey\` FOREIGN KEY (\`team_uuid\`) REFERENCES \`Group_Candidate\`(\`group_id\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE TABLE IF NOT EXISTS \`FeatureBox\` (
        \`feature_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`feature_title\` text NULL,
        \`is_active\` integer NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1))
      )`,
    ],
  },
  {
    version: '008',
    name: 'outreach_and_school_notifications_tables',
    statements: [
      `CREATE TABLE IF NOT EXISTS \`OutReach_Officers\` (
        \`officer_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NOT NULL,
        \`user_uuid\` text NOT NULL,
        \`full_name\` text NOT NULL,
        \`officer_email\` text NOT NULL,
        \`is_active\` integer NOT NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        CONSTRAINT \`OutReach_Officers_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`OutReach_Officers_user_uuid_fkey\` FOREIGN KEY (\`user_uuid\`) REFERENCES \`school_user_info\`(\`user_uuid\`) ON UPDATE CASCADE ON DELETE RESTRICT
      )`,
      `CREATE TABLE IF NOT EXISTS \`OutReach_Announcements\` (
        \`announcement_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NOT NULL,
        \`title\` text NOT NULL,
        \`organizer\` text NULL DEFAULT 'External Partner',
        \`description\` text NULL,
        \`category\` text NULL DEFAULT 'External Programme',
        \`reward_points\` integer NOT NULL DEFAULT 25,
        \`deadline_date\` text NULL,
        \`external_link\` text NULL,
        \`is_active\` integer NOT NULL DEFAULT 1 CHECK (\`is_active\` IN (0, 1)),
        \`created_by\` text NULL,
        CONSTRAINT \`OutReach_Announcements_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS \`OutReach_Submissions\` (
        \`submission_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NOT NULL,
        \`announcement_id\` text NULL,
        \`student_add_no\` text NOT NULL,
        \`student_name\` text NOT NULL,
        \`class_id\` text NULL,
        \`title\` text NOT NULL,
        \`description\` text NULL,
        \`proof_url\` text NULL,
        \`status\` text NOT NULL DEFAULT 'pending' CHECK (\`status\` IN ('pending', 'approved', 'rejected')),
        \`declared_points\` integer NOT NULL DEFAULT 25,
        \`awarded_points\` integer NOT NULL DEFAULT 0,
        \`reviewer_notes\` text NULL,
        \`reviewed_by\` text NULL,
        \`reviewed_at\` text NULL,
        CONSTRAINT \`OutReach_Submissions_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`OutReach_Submissions_student_fkey\` FOREIGN KEY (\`student_add_no\`) REFERENCES \`StudentsBox\`(\`AddNo\`) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT \`OutReach_Submissions_announcement_fkey\` FOREIGN KEY (\`announcement_id\`) REFERENCES \`OutReach_Announcements\`(\`announcement_id\`) ON UPDATE CASCADE ON DELETE SET NULL
      )`,
      `CREATE TABLE IF NOT EXISTS \`School_Notifications\` (
        \`notification_id\` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
        \`created_at\` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
        \`school_id\` text NOT NULL,
        \`title\` text NOT NULL,
        \`message\` text NOT NULL,
        \`audience\` text NOT NULL DEFAULT 'All' CHECK (\`audience\` IN ('All', 'Teachers', 'Students', 'Wings', 'OutReach', 'School')),
        \`priority\` text NOT NULL DEFAULT 'normal' CHECK (\`priority\` IN ('normal', 'important', 'urgent')),
        \`sender_role\` text NOT NULL DEFAULT 'School',
        \`sender_name\` text NULL,
        \`sender_user_id\` text NULL,
        \`target_class_id\` text NULL,
        CONSTRAINT \`School_Notifications_school_id_fkey\` FOREIGN KEY (\`school_id\`) REFERENCES \`OurSchools\`(\`school_id\`) ON UPDATE CASCADE ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS \`idx_OutReach_Submissions_school_status\` ON \`OutReach_Submissions\` (\`school_id\`, \`status\`)`,
      `CREATE INDEX IF NOT EXISTS \`idx_School_Notifications_school_audience\` ON \`School_Notifications\` (\`school_id\`, \`audience\`)`,
    ],
  },
];

export const PLATFORM_ROLES = [
  { id: 'pr_super_admin', code: 'super_admin', name: 'Super Admin', description: 'Full platform governance and tenant provisioning' },
  { id: 'pr_support', code: 'platform_support', name: 'Platform Support', description: 'Assist schools with onboarding and operational troubleshooting' },
  { id: 'pr_auditor', code: 'platform_auditor', name: 'Platform Auditor', description: 'Read-only access to platform telemetry and audit logs' },
] as const;

export const PLATFORM_PERMISSIONS = [
  { id: 'pp_schools_read', code: 'platform.schools.read', module: 'schools', description: 'View all schools' },
  { id: 'pp_schools_create', code: 'platform.schools.create', module: 'schools', description: 'Provision new schools' },
  { id: 'pp_schools_manage', code: 'platform.schools.manage', module: 'schools', description: 'Update, suspend, or archive schools' },
  { id: 'pp_onboarding_review', code: 'platform.onboarding.review', module: 'onboarding', description: 'Approve or reject school onboarding requests' },
  { id: 'pp_audit_read', code: 'platform.audit.read', module: 'audit', description: 'Inspect platform and school audit logs' },
  { id: 'pp_outbox_manage', code: 'platform.outbox.manage', module: 'outbox', description: 'Inspect and retry background outbox jobs' },
  { id: 'pp_settings_manage', code: 'platform.settings.manage', module: 'settings', description: 'Manage global system settings' },
] as const;

export const SCHOOL_PERMISSIONS = [
  { id: 'sp_school_read', code: 'school.read', module: 'school', description: 'View school dashboard & settings' },
  { id: 'sp_school_manage', code: 'school.manage', module: 'school', description: 'Manage school profile & settings' },
  { id: 'sp_users_invite', code: 'users.invite', module: 'users', description: 'Invite members and assign roles' },
  { id: 'sp_wings_manage', code: 'wings.manage', module: 'wings', description: 'Create and manage wings and teams' },
  { id: 'sp_classes_manage', code: 'classes.manage', module: 'classes', description: 'Manage classes and sections' },
  { id: 'sp_students_read', code: 'students.read', module: 'students', description: 'View student directory' },
  { id: 'sp_students_manage', code: 'students.manage', module: 'students', description: 'Add and update students' },
  { id: 'sp_staff_manage', code: 'staff.manage', module: 'staff', description: 'Manage staff profiles' },
  { id: 'sp_programmes_manage', code: 'programmes.manage', module: 'programmes', description: 'Create, edit, and publish programmes' },
  { id: 'sp_programmes_register', code: 'programmes.register', module: 'programmes', description: 'Register students for programmes' },
  { id: 'sp_achievements_manage', code: 'achievements.manage', module: 'achievements', description: 'Create and publish achievements' },
  { id: 'sp_content_manage', code: 'content.manage', module: 'content', description: 'Create and publish news, notices, and pages' },
  { id: 'sp_storage_manage', code: 'storage.manage', module: 'storage', description: 'Manage Google Drive storage connection' },
  { id: 'sp_audit_read', code: 'audit.read', module: 'audit', description: 'Read school-scoped audit logs' },
] as const;

export const DEFAULT_SCHOOL_ROLE_BUNDLES: Record<string, { name: string; description: string; permissionIds: string[] }> = {
  school_admin: {
    name: 'School Admin',
    description: 'Full institutional governance within this school',
    permissionIds: SCHOOL_PERMISSIONS.map((p) => p.id),
  },
  wing_manager: {
    name: 'Wing Manager',
    description: 'Manage wings, programmes, participants, and achievements',
    permissionIds: [
      'sp_school_read',
      'sp_wings_manage',
      'sp_students_read',
      'sp_programmes_manage',
      'sp_programmes_register',
      'sp_achievements_manage',
    ],
  },
  teacher: {
    name: 'Teacher',
    description: 'View classes, students, and register participants in programmes',
    permissionIds: [
      'sp_school_read',
      'sp_students_read',
      'sp_programmes_register',
      'sp_achievements_manage',
    ],
  },
  content_manager: {
    name: 'Content Manager',
    description: 'Manage news posts, notices, gallery albums, and public pages',
    permissionIds: [
      'sp_school_read',
      'sp_content_manage',
      'sp_achievements_manage',
    ],
  },
  student: {
    name: 'Student',
    description: 'View school programmes, notices, achievements, and register for activities',
    permissionIds: ['sp_school_read', 'sp_programmes_register'],
  },
};

export async function runMigrations(client: Client, options?: { seedDemoSchool?: boolean }): Promise<void> {
  await enforceForeignKeys(client);

  await client.execute(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )`
  );

  const existing = await client.execute('SELECT version FROM schema_migrations');
  const appliedVersions = new Set(existing.rows.map((r) => String(r.version)));

  for (const migration of MIGRATIONS) {
    if (appliedVersions.has(migration.version)) continue;
    for (const stmt of migration.statements) {
      await client.execute(stmt);
    }
    await client.execute({
      sql: 'INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (?, ?)',
      args: [migration.version, migration.name],
    });
  }

  // Seed platform roles and permissions idempotently
  for (const role of PLATFORM_ROLES) {
    await client.execute({
      sql: 'INSERT OR IGNORE INTO platform_roles (id, code, name, description) VALUES (?, ?, ?, ?)',
      args: [role.id, role.code, role.name, role.description],
    });
  }

  for (const perm of PLATFORM_PERMISSIONS) {
    await client.execute({
      sql: 'INSERT OR IGNORE INTO platform_permissions (id, code, module, description) VALUES (?, ?, ?, ?)',
      args: [perm.id, perm.code, perm.module, perm.description],
    });
    // Grant all platform permissions to super_admin
    await client.execute({
      sql: 'INSERT OR IGNORE INTO platform_role_permissions (platform_role_id, platform_permission_id) VALUES (?, ?)',
      args: ['pr_super_admin', perm.id],
    });
  }

  // Support gets read + onboarding review
  for (const permId of ['pp_schools_read', 'pp_onboarding_review', 'pp_audit_read']) {
    await client.execute({
      sql: 'INSERT OR IGNORE INTO platform_role_permissions (platform_role_id, platform_permission_id) VALUES (?, ?)',
      args: ['pr_support', permId],
    });
  }

  // Auditor gets read-only
  for (const permId of ['pp_schools_read', 'pp_audit_read']) {
    await client.execute({
      sql: 'INSERT OR IGNORE INTO platform_role_permissions (platform_role_id, platform_permission_id) VALUES (?, ?)',
      args: ['pr_auditor', permId],
    });
  }

  for (const perm of SCHOOL_PERMISSIONS) {
    await client.execute({
      sql: 'INSERT OR IGNORE INTO permissions (id, code, module, description) VALUES (?, ?, ?, ?)',
      args: [perm.id, perm.code, perm.module, perm.description],
    });
  }

  await client.execute({
    sql: `INSERT OR IGNORE INTO system_settings (key, value_json) VALUES (?, ?)`,
    args: ['platform_config', JSON.stringify({ allowPublicOnboarding: true, inviteExpiryHours: 72 })],
  });

  if (options?.seedDemoSchool !== false) {
    await seedInitialDemoDataIfEmpty(client);
    await seedInitialTursoCoreDataIfEmpty(client);
    // Align any previously seeded demo OutReach_Submissions to the seeded Secondary First Year class_id
    await client.execute(
      `UPDATE \`OutReach_Submissions\`
       SET \`class_id\` = 'cls_gw_sec1_u1'
       WHERE \`submission_id\` IN ('out_sub_001', 'out_sub_002') AND \`class_id\` = 'cls_gw_11a'`
    );
    await client.execute(
      `UPDATE \`OutReach_Submissions\`
       SET \`student_name\` = 'Zoya Khan'
       WHERE \`submission_id\` = 'out_sub_002' AND \`student_name\` = 'Diya Menon'`
    );
  }
}

async function seedInitialDemoDataIfEmpty(client: Client): Promise<void> {
  const countRes = await client.execute('SELECT COUNT(*) AS cnt FROM schools');
  const count = Number(countRes.rows[0]?.cnt ?? 0);
  if (count > 0) return;

  const schoolId = 'sch_greenwood_001';
  const now = new Date().toISOString();

  await client.execute({
    sql: `INSERT INTO schools (
      id, name, short_name, slug, status, school_code, email, phone,
      city, state, country, timezone, primary_color, secondary_color,
      about_summary, established_year, approved_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, 'Asia/Kolkata', '#1d4ed8', '#0f172a', ?, ?, ?, ?, ?)`,
    args: [
      schoolId,
      'Greenwood International Academy',
      'Greenwood',
      'greenwood-academy',
      'GWIA-2026',
      'greenwood.academy@gmail.com',
      '+91 98765 43210',
      'Bengaluru',
      'Karnataka',
      'India',
      'A multi-wing senior secondary institution blending STEM robotics, performing arts, and athletics with transparent parent-campus communications.',
      2008,
      now,
      now,
      now,
    ],
  });

  await client.execute({
    sql: `INSERT INTO school_settings (
      school_id, public_site_enabled, public_news_enabled, public_gallery_enabled,
      public_achievements_enabled, public_programmes_enabled, student_self_registration_enabled
    ) VALUES (?, 1, 1, 1, 1, 1, 1)`,
    args: [schoolId],
  });

  for (const [code, bundle] of Object.entries(DEFAULT_SCHOOL_ROLE_BUNDLES)) {
    const roleId = `sr_${schoolId}_${code}`;
    await client.execute({
      sql: 'INSERT OR IGNORE INTO school_roles (id, school_id, code, name, description, is_system) VALUES (?, ?, ?, ?, ?, 1)',
      args: [roleId, schoolId, code, bundle.name, bundle.description],
    });
    for (const permId of bundle.permissionIds) {
      await client.execute({
        sql: 'INSERT OR IGNORE INTO role_permissions (school_role_id, permission_id) VALUES (?, ?)',
        args: [roleId, permId],
      });
    }
  }

  // Seed wings
  const wings = [
    { id: 'wng_stem_001', name: 'STEM & Robotics Wing', slug: 'stem-robotics', type: 'academic', desc: 'Applied science, robotics competitions, and Olympiad mentorship.' },
    { id: 'wng_cult_001', name: 'Arts & Cultural Wing', slug: 'arts-cultural', type: 'cultural', desc: 'Debate, classical music, theatre, and literary festivals.' },
    { id: 'wng_sport_001', name: 'Athletics & Sports Wing', slug: 'athletics-sports', type: 'sports', desc: 'Inter-school track, basketball, chess, and swimming programmes.' },
  ];
  for (const w of wings) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO wings (id, school_id, name, slug, wing_type, description, status) VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      args: [w.id, schoolId, w.name, w.slug, w.type, w.desc],
    });
  }

  // Seed published public programmes + 1 internal draft (must never appear publicly)
  await client.execute({
    sql: `INSERT OR IGNORE INTO programmes (
      id, school_id, wing_id, title, slug, summary, description, programme_type,
      visibility, status, registration_required, start_at, end_at, venue, max_participants, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'competition', 'public', 'published', 1, '2026-12-10T09:00:00Z', '2026-12-11T17:00:00Z', 'Innovation Auditorium', 120, ?)`,
    args: [
      'prg_robotics_001',
      schoolId,
      'wng_stem_001',
      'Annual Inter-School Robotics Expo 2026',
      'robotics-expo-2026',
      'Autonomous line-followers, IoT climate sensors, and live student demos.',
      'Students from Grades 6 to 12 collaborate in teams of four to prototype real-world engineering solutions.',
      now,
    ],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO programmes (
      id, school_id, wing_id, title, slug, summary, description, programme_type,
      visibility, status, registration_required, start_at, end_at, venue, max_participants, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'cultural', 'public', 'published', 1, '2026-12-18T10:00:00Z', '2026-12-18T18:00:00Z', 'Main Amphitheatre', 200, ?)`,
    args: [
      'prg_literary_001',
      schoolId,
      'wng_cult_001',
      'Winter Literary & Debate Conclave',
      'winter-literary-conclave',
      'Parliamentary debate, slam poetry, and editorial journalism showcase.',
      'Open to senior school students and visiting parents with guest jury panels.',
      now,
    ],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO programmes (
      id, school_id, wing_id, title, slug, summary, programme_type, visibility, status
    ) VALUES (?, ?, ?, 'Internal Staff Planning Workshop (Draft)', 'internal-staff-draft', 'Private draft not visible on public site.', 'workshop', 'school_only', 'draft')`,
    args: ['prg_draft_001', schoolId, 'wng_stem_001'],
  });

  // Seed achievements
  await client.execute({
    sql: `INSERT OR IGNORE INTO achievements (
      id, school_id, programme_id, wing_id, title, description, achievement_level,
      achieved_on, recipient_type, recipient_name, visibility, status
    ) VALUES (?, ?, ?, ?, ?, ?, 'state', '2026-10-14', 'team', 'Greenwood Autonomous Squad', 'public', 'published')`,
    args: [
      'ach_state_001',
      schoolId,
      'prg_robotics_001',
      'wng_stem_001',
      '1st Place — State Robotics Championship',
      'Won Gold Medal out of 64 participating schools across Karnataka.',
    ],
  });

  // Seed news posts
  await client.execute({
    sql: `INSERT OR IGNORE INTO news_posts (
      id, school_id, title, slug, excerpt, body_markdown, visibility, status, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'public', 'published', ?)`,
    args: [
      'news_lab_001',
      schoolId,
      'New Solar-Powered STEM Maker Lab Inaugurated',
      'solar-stem-maker-lab-2026',
      'Equipped with 3D printers, microcontroller kits, and collaborative workbenches for Grades 5–12.',
      'Greenwood International Academy officially opened its 4,000 sq. ft. STEM Maker Lab powered entirely by rooftop solar panels.',
      now,
    ],
  });

  // Seed public notice
  await client.execute({
    sql: `INSERT OR IGNORE INTO notices (
      id, school_id, title, body, priority, audience, status, is_pinned, publish_at
    ) VALUES (?, ?, ?, ?, 'high', 'public', 'published', 1, ?)`,
    args: [
      'not_adm_001',
      schoolId,
      'Academic Session 2026–27 Admissions & Campus Tours Open',
      'Campus tours run every Saturday from 10:00 AM to 1:00 PM. Register at the admissions desk or contact greenwood.academy@gmail.com.',
      now,
    ],
  });

  // Seed sample onboarding request awaiting SuperAdmin review
  await client.execute({
    sql: `INSERT OR IGNORE INTO school_onboarding_requests (
      id, school_name, requested_slug, contact_name, contact_email, contact_phone, city, state, country, notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    args: [
      'onb_sunrise_001',
      'Sunrise Public Senior Secondary School',
      'sunrise-public',
      'Meera Deshmukh',
      'principal@sunrisepublic.edu',
      '+91 98201 55432',
      'Pune',
      'Maharashtra',
      'India',
      'Requesting 5 wings (STEM, Cultural, Sports, Eco Club, Editorial) with Google Drive archiving.',
    ],
  });

  // Seed initial audit log entry
  await client.execute({
    sql: `INSERT OR IGNORE INTO audit_logs (id, scope, school_id, action, entity_type, entity_id, metadata_json)
          VALUES (?, 'platform', ?, 'school.seeded', 'school', ?, ?)`,
    args: [
      `aud_${crypto.randomUUID().slice(0, 8)}`,
      schoolId,
      schoolId,
      JSON.stringify({ slug: 'greenwood-academy', source: 'initial_bootstrap' }),
    ],
  });
}

async function seedInitialTursoCoreDataIfEmpty(client: Client): Promise<void> {
  const countRes = await client.execute('SELECT COUNT(*) AS cnt FROM `OurSchools`');
  const count = Number(countRes.rows[0]?.cnt ?? 0);
  if (count > 0) return;

  const defaultWingLogo = '/assets/aistudio/WingDefaultLogo_285906df.png';
  const schoolId = 'sch_greenwood_001';
  const superAdminUid = 'uid_superadmin_001';
  const schoolUid = 'uid_school_greenwood_001';
  const wingUid = 'uid_wing_stem_001';
  const wingCultUid = 'uid_wing_cult_001';
  const teacher1Uid = 'uid_teacher_ananya_001';
  const teacher2Uid = 'uid_teacher_rohit_002';
  const student1Uid = 'uid_student_aarav_001';
  const student2Uid = 'uid_student_zoya_002';

  const demoUsers = [
    [superAdminUid, 'SchoolGrid SuperAdmin', 'SuperAdmin'],
    [schoolUid, 'Dr. Meenakshi Rao', 'School'],
    [wingUid, 'Prof. Arvind Kulkarni', 'Wing'],
    [wingCultUid, 'Nandini Iyer', 'Wing'],
    [teacher1Uid, 'Ananya Sharma', 'Teacher'],
    [teacher2Uid, 'Rohit Verma', 'Teacher'],
    [student1Uid, 'Aarav Patel', 'Student'],
    [student2Uid, 'Zoya Khan', 'Student'],
  ];

  for (const [uid, fullName, role] of demoUsers) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO \`school_user_info\` (\`user_uuid\`, \`full_name\`, \`user_password\`, \`user_role\`, \`is_active\`)
            VALUES (?, ?, 'scrypt$demo$seeded', ?, 1)`,
      args: [uid, fullName, role],
    });
  }

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`OurSchools\` (
      \`school_id\`, \`school_title\`, \`school_manager\`, \`is_private\`,
      \`loc_state\`, \`loc_district\`, \`loc_city_village\`, \`local_address\`,
      \`user_uuid\`, \`schoole_gmail\`, \`school_type\`, \`is_approved\`, \`logo_url\`, \`school_base_url\`
    ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    args: [
      schoolId,
      'Greenwood International Academy',
      'Dr. Meenakshi Rao',
      'Karnataka',
      'Bengaluru Urban',
      'Whitefield, Bengaluru',
      '42 Innovation Campus Road, Whitefield, Bengaluru 560066',
      schoolUid,
      'greenwood.academy@gmail.com',
      'Senior Secondary',
      '/logo.png',
      'greenwood-academy',
    ],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolInfo\` (
      \`school_info_id\`, \`school_id\`, \`total_class\`, \`primery_class_fee\`, \`seconday_class_fee\`,
      \`insta_id_link\`, \`facebook_link\`, \`youtube_link\`, \`is_computer_lab\`, \`is_library\`,
      \`about_school\`, \`school_vission\`, \`school_mission\`
    ) VALUES (?, ?, 12, 1200, 1650, ?, ?, ?, 1, 1, ?, ?, ?)`,
    args: [
      'sinfo_greenwood_001',
      schoolId,
      'https://instagram.com/greenwoodacademy',
      'https://facebook.com/greenwoodacademy',
      'https://youtube.com/@greenwoodacademy',
      'A multi-wing senior secondary institution blending STEM robotics, performing arts, and athletics with transparent student progress.',
      'To nurture analytical thinkers and compassionate leaders prepared for a rapidly evolving world.',
      'Deliver holistic, project-driven education supported by active wings, fair competitions, and modern campus labs.',
    ],
  });

  const class1Id = 'cls_gw_sec1_u1';
  const class2Id = 'cls_gw_sec2_u2';
  const teacher1Id = 'tch_gw_ananya_001';
  const teacher2Id = 'tch_gw_rohit_002';

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolClasses\` (
      \`class_id\`, \`school_id\`, \`class_title\`, \`class_teacher_id\`, \`total_students\`, \`sub_title\`, \`is_active\`
    ) VALUES (?, ?, ?, ?, 2, ?, 1)`,
    args: [class1Id, schoolId, 'Secondary First Year', teacher1Id, 'U1'],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolClasses\` (
      \`class_id\`, \`school_id\`, \`class_title\`, \`class_teacher_id\`, \`total_students\`, \`sub_title\`, \`is_active\`
    ) VALUES (?, ?, ?, ?, 0, ?, 1)`,
    args: [class2Id, schoolId, 'Secondary Second Year', null, 'U2'],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolTeachers\` (
      \`teacher_id\`, \`teacher_full_name\`, \`teacher_contact\`, \`teacher_email\`,
      \`school_id\`, \`user_id\`, \`class_id\`, \`is_active\`, \`monthly_wage\`, \`joined_at\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 42000, '2024-06-15')`,
    args: [teacher1Id, 'Ananya Sharma', '+91 98450 11223', 'teacher.ananya@greenwood.edu', schoolId, teacher1Uid, class1Id],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolTeachers\` (
      \`teacher_id\`, \`teacher_full_name\`, \`teacher_contact\`, \`teacher_email\`,
      \`school_id\`, \`user_id\`, \`class_id\`, \`is_active\`, \`monthly_wage\`, \`joined_at\`
    ) VALUES (?, ?, ?, ?, ?, ?, NULL, 1, 38000, '2025-01-10')`,
    args: [teacher2Id, 'Rohit Verma', '+91 98450 44556', 'teacher.rohit@greenwood.edu', schoolId, teacher2Uid],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`StudentsBox\` (
      \`AddNo\`, \`StudentName\`, \`StudentEmail\`, \`FatherName\`, \`school_id\`, \`stn_user_id\`,
      \`Registration_Count\`, \`Resluted_Count\`, \`Total_Point\`, \`OutReach_Count\`, \`OutReach_Points\`,
      \`Achievements_Counts\`, \`Achievements_Points\`, \`Grand_Total_Points\`, \`IsActive\`,
      \`StnState\`, \`StnDistrict\`, \`Stn_Class\`, \`Stn_Dob\`
    ) VALUES (?, ?, ?, ?, ?, ?, 4, 3, 180, 2, 40, 2, 60, 280, 1, 'Karnataka', 'Bengaluru Urban', ?, '2011-04-12')`,
    args: ['GW-2026-001', 'Aarav Patel', 'student.aarav@greenwood.edu', 'Rajesh Patel', schoolId, student1Uid, class1Id],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`StudentsBox\` (
      \`AddNo\`, \`StudentName\`, \`StudentEmail\`, \`FatherName\`, \`school_id\`, \`stn_user_id\`,
      \`Registration_Count\`, \`Resluted_Count\`, \`Total_Point\`, \`OutReach_Count\`, \`OutReach_Points\`,
      \`Achievements_Counts\`, \`Achievements_Points\`, \`Grand_Total_Points\`, \`IsActive\`,
      \`StnState\`, \`StnDistrict\`, \`Stn_Class\`, \`Stn_Dob\`
    ) VALUES (?, ?, ?, ?, ?, ?, 3, 2, 155, 1, 25, 1, 45, 225, 1, 'Karnataka', 'Bengaluru Urban', ?, '2011-09-24')`,
    args: ['GW-2026-002', 'Zoya Khan', 'student.zoya@greenwood.edu', 'Imran Khan', schoolId, student2Uid, class1Id],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolWings\` (
      \`wing_code\`, \`wing_title\`, \`wing_email\`, \`wing_manager\`, \`wing_convener\`, \`wing_assistant\`,
      \`total_registrations\`, \`total_resulted\`, \`total_points\`, \`bonus_points\`,
      \`description\`, \`wing_user_id\`, \`wing_school_id\`, \`isactive\`, \`wing_logo\`
    ) VALUES (?, ?, ?, ?, ?, ?, 48, 36, 940, 85, ?, ?, ?, 1, ?)`,
    args: [
      'GW-STEM',
      'STEM & Robotics Wing',
      'wing.stem@greenwood.edu',
      'Prof. Arvind Kulkarni',
      'Ananya Sharma',
      'Kabir Nair',
      'Applied science, autonomous robotics, coding sprints, and Olympiad mentorship.',
      wingUid,
      schoolId,
      defaultWingLogo,
    ],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolWings\` (
      \`wing_code\`, \`wing_title\`, \`wing_email\`, \`wing_manager\`, \`wing_convener\`, \`wing_assistant\`,
      \`total_registrations\`, \`total_resulted\`, \`total_points\`, \`bonus_points\`,
      \`description\`, \`wing_user_id\`, \`wing_school_id\`, \`isactive\`, \`wing_logo\`
    ) VALUES (?, ?, ?, ?, ?, ?, 62, 50, 1120, 60, ?, ?, ?, 1, ?)`,
    args: [
      'GW-CULT',
      'Literary & Cultural Wing',
      'wing.cultural@greenwood.edu',
      'Nandini Iyer',
      'Rohit Verma',
      'Diya Menon',
      'Parliamentary debate, creative writing, elocution, and stage arts festivals.',
      wingCultUid,
      schoolId,
      defaultWingLogo,
    ],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`Accademic_Info\` (
      \`accademic_id\`, \`school_id\`, \`accademic_president\`, \`accademic_secratery\`, \`accademic_treasurer\`,
      \`accademic_pro\`, \`accademic_voice_president\`, \`accademic_joint_secratery\`, \`accademic_year\`,
      \`is_active\`, \`accademic_title\`, \`total_count_program\`, \`total_resulted\`, \`total_prize_distributed\`
    ) VALUES (?, ?, 'Dr. Meenakshi Rao', 'Prof. Arvind Kulkarni', 'Suresh Menon', 'Nandini Iyer', 'Ananya Sharma', 'Rohit Verma', '2026-27', 1, 'Greenwood Academic Council 2026-27', 18, 14, 42)`,
    args: ['acad_gw_2026', schoolId],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`School_Venues\` (\`venue_id\`, \`school_id\`, \`venue_title\`, \`venue_capacity\`, \`is_active\`)
          VALUES ('ven_gw_aud', ?, 'Innovation Auditorium', 250, 1)`,
    args: [schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`Expected_Times\` (\`excution_id\`, \`school_id\`, \`excution_title\`, \`is_active\`)
          VALUES ('et_gw_15m', ?, '15 Minutes Stage Slot', 1)`,
    args: [schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`Program_Types\` (\`id\`, \`school_id\`, \`title\`, \`description\`, \`is_active\`)
          VALUES ('ptype_gw_comp', ?, 'Inter-House Competition', 'Scored academic, robotics, and cultural competitions across campus wings.', 1)`,
    args: [schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`SchoolCategory\` (\`category_id\`, \`category_title\`, \`school_id\`, \`class_id\`, \`is_active\`)
          VALUES ('cat_gw_senior', 'Senior Division', ?, ?, 1)`,
    args: [schoolId, class1Id],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`ProgrammesBox\` (
      \`program_title\`, \`program_code\`, \`school_id\`, \`wing_id\`, \`wing_code\`,
      \`description\`, \`out_comes\`, \`date\`, \`is_approved\`, \`is_resulted\`, \`is_result_published\`,
      \`total_registration\`, \`is_open_registration\`, \`is_conducted\`, \`collaborator\`,
      \`is_group_program\`, \`venue\`, \`category\`, \`accademic_year\`, \`expected_time\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '2026-12-10', 1, 1, 1, 24, 1, 1, 'No Collaboration', 0, 'Innovation Auditorium', 'Senior Division', '2026-27', '15 Minutes Stage Slot')`,
    args: [
      'Annual Inter-School Robotics Expo 2026',
      'PRG-GW-ROB01',
      schoolId,
      'GW-STEM',
      'GW-STEM',
      'Autonomous line-followers, IoT climate sensors, and live student engineering demos.',
      'Hands-on prototyping, circuit debugging, and team presentation skills.',
    ],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`ProgrammesBox\` (
      \`program_title\`, \`program_code\`, \`school_id\`, \`wing_id\`, \`wing_code\`,
      \`description\`, \`out_comes\`, \`date\`, \`is_approved\`, \`is_resulted\`, \`is_result_published\`,
      \`total_registration\`, \`is_open_registration\`, \`is_conducted\`, \`collaborator\`,
      \`is_group_program\`, \`venue\`, \`category\`, \`accademic_year\`, \`expected_time\`
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '2026-12-18', 1, 0, 0, 18, 1, 0, 'No Collaboration', 0, 'Innovation Auditorium', 'Senior Division', '2026-27', '15 Minutes Stage Slot')`,
    args: [
      'Winter Literary & Debate Conclave',
      'PRG-GW-DEB02',
      schoolId,
      'GW-CULT',
      'GW-CULT',
      'Parliamentary debate, slam poetry, and editorial journalism showcase open to campus divisions.',
      'Critical argumentation, public speaking confidence, and structured rebuttal.',
    ],
  });

  await client.execute({
    sql: `INSERT OR IGNORE INTO \`CandidateRegistrationTable\` (
      \`CandidateUUiD\`, \`Program_Code\`, \`school_id\`, \`is_group\`, \`student_id\`
    ) VALUES ('reg_gw_001', 'PRG-GW-ROB01', ?, 0, 'GW-2026-001')`,
    args: [schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`ResultBox\` (
      \`result_id\`, \`program_id\`, \`wing_id\`, \`school_id\`, \`is_published\`, \`is_group\`,
      \`First_Holder_uuid\`, \`First_Holder_marks\`, \`Second_Holder_uuid\`, \`Second_Holder_marks\`
    ) VALUES ('res_gw_rob01', 'PRG-GW-ROB01', 'GW-STEM', ?, 1, 0, 'GW-2026-001', 96.5, 'GW-2026-002', 91.0)`,
    args: [schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`School_Event_Box\` (
      \`id\`, \`title\`, \`description\`, \`started_at\`, \`end_at\`, \`school_id\`, \`is_active\`
    ) VALUES ('evt_gw_001', 'Academic Session 2026-27 Admissions & Science Open House', 'Campus tours and robotics lab showcases every Saturday from 10:00 AM to 1:00 PM.', '2026-11-25', '2026-12-30', ?, 1)`,
    args: [schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`Program_FeedBack\` (
      \`feedback_id\`, \`student_uuid\`, \`program_uuid\`, \`school_id\`, \`feed_text\`, \`rating_stars\`, \`is_public_feedback\`, \`public_feeder_name\`
    ) VALUES ('fb_gw_001', 'GW-2026-001', 'PRG-GW-ROB01', ?, 'Well-organized robotics showcase with constructive jury feedback and live hardware testing benches.', 5, 1, 'Aarav Patel')`,
    args: [schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`FeatureBox\` (\`feature_id\`, \`feature_title\`, \`is_active\`)
          VALUES ('feat_turso_sync', 'Turso Edge Multi-Wing Operations', 1),
                 ('feat_public_portal', 'Public Zero-Auth School Microsite', 1),
                 ('feat_drive_links', 'Public Google Drive Asset Sync', 1)`,
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`AuditLogs\` (\`log_id\`, \`school_id\`, \`wing_id\`, \`teacher_id\`, \`user_id\`, \`action\`, \`entity_type\`, \`entity_id\`, \`details\`)
          VALUES ('alog_gw_init', ?, 'GW-STEM', ?, ?, 'turso.schema_initialized', 'OurSchools', ?, 'Migrated SchoolGrid core tables to Turso with Supabase Auth identity bridge.')`,
    args: [schoolId, teacher1Id, schoolUid, schoolId],
  });

  // Seed OutReach officer, external announcements, student submissions, and targeted school notifications
  const outreachUid = 'uid_outreach_gw_001';
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`school_user_info\` (\`profile_uuid\`, \`user_uuid\`, \`full_name\`, \`user_password\`, \`user_role\`, \`is_active\`)
          VALUES ('prof_outreach_gw_001', ?, 'Meera Nair (OutReach Lead)', 'seed_protected', 'OutReach', 1)`,
    args: [outreachUid],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`OutReach_Officers\` (\`officer_id\`, \`school_id\`, \`user_uuid\`, \`full_name\`, \`officer_email\`, \`is_active\`)
          VALUES ('off_gw_001', ?, ?, 'Meera Nair', 'outreach.greenwood@schoolgrid.demo', 1)`,
    args: [schoolId, outreachUid],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`OutReach_Announcements\` (
      \`announcement_id\`, \`school_id\`, \`title\`, \`organizer\`, \`description\`, \`category\`,
      \`reward_points\`, \`deadline_date\`, \`external_link\`, \`is_active\`, \`created_by\`
    ) VALUES
      ('out_ann_001', ?, 'National Youth Robotics & AI Olympiad 2026', 'National Science Foundation India', 'Open inter-school robotics challenge hosted across regional science centers beyond campus. Submit your team build log or participation certificate for OutReach credit.', 'STEM External', 50, '2026-12-20', 'https://ms-school-grid.vercel.app/greenwood-academy', 1, 'Meera Nair'),
      ('out_ann_002', ?, 'State Clean-Energy & Sustainability Hackathon', 'GreenFuture Civic Trust', 'Design a community water or solar monitoring prototype and present findings to civic judges outside school.', 'Community Impact', 35, '2027-01-15', 'https://ms-school-grid.vercel.app/greenwood-academy', 1, 'Meera Nair')`,
    args: [schoolId, schoolId],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`OutReach_Submissions\` (
      \`submission_id\`, \`school_id\`, \`announcement_id\`, \`student_add_no\`, \`student_name\`, \`class_id\`,
      \`title\`, \`description\`, \`proof_url\`, \`status\`, \`declared_points\`, \`awarded_points\`, \`reviewer_notes\`, \`reviewed_by\`
    ) VALUES
      ('out_sub_001', ?, 'out_ann_001', 'GW-2026-001', 'Aarav Patel', ?, 'Autonomous Solar Irrigation Rover Demo', 'Represented Greenwood at District Science Fair and demonstrated soil moisture automation rover.', 'https://drive.google.com/file/d/demo-proof-001/view', 'pending', 50, 0, NULL, NULL),
      ('out_sub_002', ?, 'out_ann_002', 'GW-2026-002', 'Zoya Khan', ?, 'Neighborhood Rainwater Audit Report', 'Completed civic rainwater harvesting survey across 24 homes and submitted verified civic certificate.', 'https://drive.google.com/file/d/demo-proof-002/view', 'approved', 35, 35, 'Verified external civic participation certificate.', 'Meera Nair')`,
    args: [schoolId, class1Id, schoolId, class1Id],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO \`School_Notifications\` (
      \`notification_id\`, \`school_id\`, \`title\`, \`message\`, \`audience\`, \`priority\`, \`sender_role\`, \`sender_name\`
    ) VALUES
      ('not_gw_001', ?, 'Annual Robotics & Cultural Showcase Schedule', 'All students, faculty, and wings are invited to confirm stage slots before Friday 4:00 PM.', 'All', 'important', 'School', 'Dr. Rajeshwar Rao'),
      ('not_gw_002', ?, 'Homeroom Attendance & Class Roster Sync', 'Class teachers please verify updated student profiles and OutReach submissions for Secondary First Year.', 'Teachers', 'normal', 'School', 'Dr. Rajeshwar Rao'),
      ('not_gw_003', ?, 'Wing Budget & Venue Confirmation', 'STEM and Cultural wings must lock venue requests in ProgrammesBox by Monday morning.', 'Wings', 'normal', 'School', 'Dr. Rajeshwar Rao'),
      ('not_gw_004', ?, 'External OutReach Submissions Open for Q4', 'Submit verified external competition proofs in My OutReach to earn bonus Grand Total Points.', 'Students', 'important', 'OutReach', 'Meera Nair'),
      ('not_gw_005', ?, 'Request: Extra Lab Kits for Secondary First Year', 'Requesting 6 additional microcontroller kits for class robotics practice before the Olympiad.', 'School', 'normal', 'Teacher', 'Ananya Sharma')`,
    args: [schoolId, schoolId, schoolId, schoolId, schoolId],
  });
}
