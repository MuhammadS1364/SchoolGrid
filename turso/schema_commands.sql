-- =============================================================================
-- SchoolGrid Complete Turso (LibSQL / SQLite) Schema
-- All 26 Application Tables Live in Turso; ONLY Supabase Auth (`auth.users`)
-- handles authentication identity (`user_uuid` / `user_id` / `stn_user_id`).
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. school_user_info (Auth Bridge Table)
CREATE TABLE IF NOT EXISTS `school_user_info` (
  `profile_uuid` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `user_uuid` text NULL UNIQUE,
  `full_name` text NULL,
  `user_password` text NULL,
  `user_role` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1))
);
CREATE UNIQUE INDEX IF NOT EXISTS `idx_school_user_info_user_uuid` ON `school_user_info` (`user_uuid`);

-- 2. OurSchools (Includes `school_base_url` for public microsite at https://ms-school-grid.vercel.app/<slug>)
CREATE TABLE IF NOT EXISTS `OurSchools` (
  `school_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_title` text NULL DEFAULT '',
  `school_manager` text NULL,
  `is_private` integer NULL DEFAULT 1 CHECK (`is_private` IN (0, 1)),
  `loc_state` text NULL,
  `loc_district` text NULL,
  `loc_city_village` text NULL,
  `local_address` text NULL,
  `user_uuid` text NULL UNIQUE,
  `schoole_gmail` text NULL,
  `school_type` text NULL,
  `is_approved` integer NULL DEFAULT 0 CHECK (`is_approved` IN (0, 1)),
  `logo_url` text NULL,
  `school_base_url` text NULL,
  CONSTRAINT `OurSchools_user_uuid_fkey` FOREIGN KEY (`user_uuid`) REFERENCES `school_user_info`(`user_uuid`) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS `idx_OurSchools_base_url` ON `OurSchools` (`school_base_url`);
CREATE INDEX IF NOT EXISTS `idx_OurSchools_gmail` ON `OurSchools` (`schoole_gmail`);

-- 3. SchoolInfo
CREATE TABLE IF NOT EXISTS `SchoolInfo` (
  `school_info_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text,
  `total_class` integer DEFAULT 5,
  `primery_class_fee` integer DEFAULT 550,
  `seconday_class_fee` integer DEFAULT 750,
  `insta_id_link` text,
  `facebook_link` text,
  `youtube_link` text,
  `is_computer_lab` integer DEFAULT 0 CHECK (`is_computer_lab` IN (0, 1)),
  `is_library` integer DEFAULT 0 CHECK (`is_library` IN (0, 1)),
  `about_school` text,
  `school_vission` text,
  `school_mission` text
);
CREATE INDEX IF NOT EXISTS `idx_turso_schoolinfo_school_id` ON `SchoolInfo`(`school_id`);

-- 4. SchoolClasses
CREATE TABLE IF NOT EXISTS `SchoolClasses` (
  `class_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text,
  `class_title` text DEFAULT 'Seconday First Year',
  `class_teacher_id` text,
  `total_students` integer DEFAULT 0,
  `sub_title` text DEFAULT 'U1',
  `is_active` integer DEFAULT 1 CHECK (`is_active` IN (0, 1))
);
CREATE INDEX IF NOT EXISTS `idx_turso_schoolclasses_school_id` ON `SchoolClasses`(`school_id`);
CREATE INDEX IF NOT EXISTS `idx_turso_schoolclasses_teacher_id` ON `SchoolClasses`(`class_teacher_id`);

-- 5. SchoolTeachers
CREATE TABLE IF NOT EXISTS `SchoolTeachers` (
  `teacher_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `teacher_full_name` text NULL,
  `teacher_contact` text NULL,
  `teacher_email` text NULL,
  `school_id` text NULL,
  `user_id` text NULL,
  `class_id` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  `monthly_wage` integer NULL DEFAULT 5500,
  `joined_at` text NULL DEFAULT (strftime('%d %m %Y', 'now', '+5 hours', '+30 minutes')),
  `left_at` text NULL,
  `teacher_img` text NULL,
  CONSTRAINT `SchoolTeachers_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `SchoolTeachers_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `school_user_info`(`user_uuid`) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS `idx_SchoolTeachers_school` ON `SchoolTeachers` (`school_id`);
CREATE INDEX IF NOT EXISTS `idx_SchoolTeachers_user` ON `SchoolTeachers` (`user_id`);

-- 6. StudentsBox
CREATE TABLE IF NOT EXISTS `StudentsBox` (
  `AddNo` text PRIMARY KEY NOT NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `StudentName` text NULL,
  `StudentEmail` text NULL,
  `FatherName` text NULL,
  `school_id` text NULL,
  `stn_user_id` text NULL,
  `Registration_Count` integer NULL DEFAULT 0,
  `Resluted_Count` integer NULL DEFAULT 0,
  `Total_Point` integer NULL DEFAULT 0,
  `OutReach_Count` integer NULL DEFAULT 0,
  `OutReach_Points` integer NULL DEFAULT 0,
  `Achievements_Counts` integer NULL DEFAULT 0,
  `Achievements_Points` integer NULL DEFAULT 0,
  `Grand_Total_Points` integer NULL DEFAULT 0,
  `IsActive` integer NULL DEFAULT 1 CHECK (`IsActive` IN (0, 1)),
  `Student_Photo_Urls` text NULL,
  `StnState` text NULL DEFAULT '',
  `StnDistrict` text NULL DEFAULT '',
  `Stn_Class` text NULL,
  `Stn_Dob` text NULL,
  CONSTRAINT `StudentsBox_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `StudentsBox_stn_user_id_fkey` FOREIGN KEY (`stn_user_id`) REFERENCES `school_user_info`(`user_uuid`) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS `idx_StudentsBox_school` ON `StudentsBox` (`school_id`);
CREATE INDEX IF NOT EXISTS `idx_StudentsBox_user` ON `StudentsBox` (`stn_user_id`);
CREATE INDEX IF NOT EXISTS `idx_StudentsBox_class` ON `StudentsBox` (`Stn_Class`);

-- 7. SchoolWings (Defaults to /assets/aistudio/WingDefaultLogo_285906df.png in application layer)
CREATE TABLE IF NOT EXISTS `SchoolWings` (
  `wing_code` text PRIMARY KEY NOT NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `wing_title` text NULL,
  `wing_email` text NULL,
  `wing_manager` text NULL,
  `wing_convener` text NULL,
  `wing_assistant` text NULL,
  `total_registrations` integer NULL DEFAULT 0,
  `total_resulted` integer NULL DEFAULT 0,
  `total_points` integer NULL DEFAULT 0,
  `bonus_points` integer NULL DEFAULT 0,
  `description` text NULL,
  `wing_user_id` text NULL,
  `wing_school_id` text NULL,
  `isactive` integer NULL DEFAULT 1 CHECK (`isactive` IN (0, 1)),
  `wing_logo` text NULL DEFAULT '',
  CONSTRAINT `SchoolWings_wing_user_id_fkey` FOREIGN KEY (`wing_user_id`) REFERENCES `school_user_info`(`user_uuid`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `SchoolWings_wing_school_id_fkey` FOREIGN KEY (`wing_school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS `idx_SchoolWings_school` ON `SchoolWings` (`wing_school_id`);
CREATE INDEX IF NOT EXISTS `idx_SchoolWings_user` ON `SchoolWings` (`wing_user_id`);

-- 8. AuditLogs
CREATE TABLE IF NOT EXISTS `AuditLogs` (
  `log_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `school_id` text NULL,
  `wing_id` text NULL,
  `teacher_id` text NULL,
  `user_id` text NULL,
  `action` text NOT NULL,
  `entity_type` text NULL,
  `entity_id` text NULL,
  `details` text NULL,
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  CONSTRAINT `AuditLogs_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `AuditLogs_wing_id_fkey` FOREIGN KEY (`wing_id`) REFERENCES `SchoolWings`(`wing_code`) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `AuditLogs_teacher_id_fkey` FOREIGN KEY (`teacher_id`) REFERENCES `SchoolTeachers`(`teacher_id`) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `AuditLogs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `school_user_info`(`user_uuid`) ON UPDATE CASCADE ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS `idx_AuditLogs_school_created` ON `AuditLogs` (`school_id`, `created_at`);

-- 9. Accademic_Info
CREATE TABLE IF NOT EXISTS `Accademic_Info` (
  `accademic_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NULL,
  `accademic_president` text NULL DEFAULT 'accademic_president',
  `accademic_secratery` text NULL DEFAULT 'accademic_secratery',
  `accademic_treasurer` text NULL DEFAULT 'accademic_treasurer',
  `accademic_pro` text NULL DEFAULT 'accademic_pro',
  `accademic_voice_president` text NULL DEFAULT 'accademic_voice_president',
  `accademic_joint_secratery` text NULL DEFAULT 'accademic_joint_secratery',
  `accademic_year` text NULL DEFAULT '2026-27',
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  `accademic_title` text NULL DEFAULT 'accademic_title',
  `total_count_program` integer NULL DEFAULT 0,
  `total_resulted` integer NULL DEFAULT 0,
  `total_prize_distributed` integer NULL DEFAULT 0,
  CONSTRAINT `fk_Accademic_Info_school_id_OurSchools_school_id_fk` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 10. SchoolCategory
CREATE TABLE IF NOT EXISTS `SchoolCategory` (
  `category_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `category_title` text NOT NULL UNIQUE DEFAULT 'category_title',
  `school_id` text NULL,
  `class_id` text NULL,
  `class_1` text NULL,
  `class_2` text NULL,
  `class_3` text NULL,
  `class_4` text NULL,
  `class_5` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  CONSTRAINT `SchoolCategory_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `SchoolCategory_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `SchoolClasses`(`class_id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `SchoolCategory_class_1_fkey` FOREIGN KEY (`class_1`) REFERENCES `SchoolClasses`(`class_id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `SchoolCategory_class_2_fkey` FOREIGN KEY (`class_2`) REFERENCES `SchoolClasses`(`class_id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `SchoolCategory_class_3_fkey` FOREIGN KEY (`class_3`) REFERENCES `SchoolClasses`(`class_id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `SchoolCategory_class_4_fkey` FOREIGN KEY (`class_4`) REFERENCES `SchoolClasses`(`class_id`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `SchoolCategory_class_5_fkey` FOREIGN KEY (`class_5`) REFERENCES `SchoolClasses`(`class_id`) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 11. School_Venues
CREATE TABLE IF NOT EXISTS `School_Venues` (
  `venue_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NULL,
  `venue_title` text NOT NULL UNIQUE DEFAULT 'Venue Title',
  `venue_capacity` integer NULL DEFAULT 27,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  CONSTRAINT `School_Venues_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 12. Expected_Times
CREATE TABLE IF NOT EXISTS `Expected_Times` (
  `excution_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NULL,
  `excution_title` text NULL DEFAULT 'excution_title',
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  CONSTRAINT `Expected_Times_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 13. Group_Candidate
CREATE TABLE IF NOT EXISTS `Group_Candidate` (
  `group_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NULL,
  `group_title` text NOT NULL UNIQUE DEFAULT 'Group Unique Name',
  `member1_uuid` text NULL,
  `member2_uuid` text NULL,
  `member3_uuid` text NULL,
  `member4_uuid` text NULL,
  `member5_uuid` text NULL,
  `member6_uuid` text NULL,
  `member7_uuid` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  `total_particiations` integer NULL DEFAULT 0,
  `is_suspented` integer NULL DEFAULT 0 CHECK (`is_suspented` IN (0, 1)),
  `total_points` integer NULL DEFAULT 0,
  `winning_rate` real NULL DEFAULT 0,
  CONSTRAINT `Group_Candidate_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Group_Candidate_member1_fkey` FOREIGN KEY (`member1_uuid`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `Group_Candidate_member2_fkey` FOREIGN KEY (`member2_uuid`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Group_Candidate_member3_fkey` FOREIGN KEY (`member3_uuid`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Group_Candidate_member4_fkey` FOREIGN KEY (`member4_uuid`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Group_Candidate_member5_fkey` FOREIGN KEY (`member5_uuid`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Group_Candidate_member6_fkey` FOREIGN KEY (`member6_uuid`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Group_Candidate_member7_fkey` FOREIGN KEY (`member7_uuid`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 14. ProgrammesBox
CREATE TABLE IF NOT EXISTS `ProgrammesBox` (
  `program_title` text NULL,
  `program_code` text PRIMARY KEY NOT NULL,
  `school_id` text NULL,
  `wing_id` text NULL,
  `wing_code` text NULL,
  `description` text NULL,
  `out_comes` text NULL,
  `date` text NULL,
  `is_approved` integer NULL DEFAULT 0 CHECK (`is_approved` IN (0, 1)),
  `is_resulted` integer NULL DEFAULT 0 CHECK (`is_resulted` IN (0, 1)),
  `is_result_published` integer NULL DEFAULT 0 CHECK (`is_result_published` IN (0, 1)),
  `total_registration` integer NULL DEFAULT 0,
  `is_open_registration` integer NULL DEFAULT 1 CHECK (`is_open_registration` IN (0, 1)),
  `program_poster` text NULL,
  `is_conducted` integer NULL DEFAULT 0 CHECK (`is_conducted` IN (0, 1)),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `collaborator` text NULL DEFAULT 'No Collaboration',
  `is_group_program` integer NULL DEFAULT 0 CHECK (`is_group_program` IN (0, 1)),
  `venue` text NULL,
  `category` text NULL,
  `accademic_year` text NULL,
  `is_content_required` integer NULL DEFAULT 0 CHECK (`is_content_required` IN (0, 1)),
  `content_submition_deadLine` text NULL,
  `group` text NULL,
  `is_topic_required` integer NULL DEFAULT 0 CHECK (`is_topic_required` IN (0, 1)),
  `is_result_required` integer NULL DEFAULT 1 CHECK (`is_result_required` IN (0, 1)),
  `topic_title` text NULL DEFAULT '',
  `is_topic` integer NULL DEFAULT 0 CHECK (`is_topic` IN (0, 1)),
  `drive_link` text NULL DEFAULT 'https://drive.google.com/drive/folders/1dXyDEtBW-0gcf1Q12JzFCS8V7L9bXIw4?usp=sharing',
  `is_limitation` integer NULL DEFAULT 0 CHECK (`is_limitation` IN (0, 1)),
  `individual_limit_count` integer NULL DEFAULT 15,
  `group_limit_count` integer NULL DEFAULT 7,
  `expected_time` text NULL,
  `is_freezed` integer NULL DEFAULT 0 CHECK (`is_freezed` IN (0, 1)),
  `max_count_cadidate_group` integer NULL DEFAULT 2,
  CONSTRAINT `ProgrammesBox_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `ProgrammesBox_wing_id_fkey` FOREIGN KEY (`wing_id`) REFERENCES `SchoolWings`(`wing_code`) ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS `idx_ProgrammesBox_school` ON `ProgrammesBox` (`school_id`);
CREATE INDEX IF NOT EXISTS `idx_ProgrammesBox_wing` ON `ProgrammesBox` (`wing_id`);

-- 15. CandidateRegistrationTable
CREATE TABLE IF NOT EXISTS `CandidateRegistrationTable` (
  `CandidateUUiD` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `Program_Code` text NULL,
  `school_id` text NULL,
  `is_group` integer NULL DEFAULT 0 CHECK (`is_group` IN (0, 1)),
  `student_id` text NULL,
  `group_id` text NULL,
  CONSTRAINT `CandidateRegistrationTable_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `CandidateRegistrationTable_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `CandidateRegistrationTable_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `Group_Candidate`(`group_id`) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 16. Program_FeedBack
CREATE TABLE IF NOT EXISTS `Program_FeedBack` (
  `feedback_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `student_uuid` text NULL,
  `program_uuid` text NULL,
  `school_id` text NULL,
  `feed_text` text NULL DEFAULT 'feedback > 20-30 words',
  `rating_stars` integer NULL DEFAULT 5,
  `is_public_feedback` integer NULL DEFAULT 0 CHECK (`is_public_feedback` IN (0, 1)),
  `public_feeder_name` text NULL DEFAULT 'public_feeder_name',
  CONSTRAINT `FeedBack_program_uuid_fkey` FOREIGN KEY (`program_uuid`) REFERENCES `ProgrammesBox`(`program_code`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 17. school_collaborators
CREATE TABLE IF NOT EXISTS `school_collaborators` (
  `uuid` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NULL,
  `collaboration_title` text NOT NULL DEFAULT 'collaboration_title',
  `schools_id` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  `total_programe` integer NULL DEFAULT 0,
  CONSTRAINT `school_collaborators_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 18. Program_Types
CREATE TABLE IF NOT EXISTS `Program_Types` (
  `id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NULL,
  `title` text NOT NULL UNIQUE DEFAULT 'Program Title',
  `description` text NULL DEFAULT 'description > 20 words',
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  CONSTRAINT `Program_Types_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 19. School_Event_Box
CREATE TABLE IF NOT EXISTS `School_Event_Box` (
  `id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `title` text NOT NULL DEFAULT 'Event Title',
  `description` text NULL,
  `started_at` text NULL,
  `end_at` text NULL,
  `school_id` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  CONSTRAINT `School_Event_Box_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 20. school_local_db (Public Google Drive Folder & Asset Links)
CREATE TABLE IF NOT EXISTS `school_local_db` (
  `id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `base_folder_name` text NULL,
  `drive_publiced_url` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  `school_id` text NULL,
  CONSTRAINT `school_local_db_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 21. ResultBox
CREATE TABLE IF NOT EXISTS `ResultBox` (
  `result_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `creaded_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `program_id` text NULL,
  `wing_id` text NULL,
  `school_id` text NULL,
  `is_published` integer NULL DEFAULT 0 CHECK (`is_published` IN (0, 1)),
  `is_group` integer NULL DEFAULT 0 CHECK (`is_group` IN (0, 1)),
  `1st_holder_group` text NULL,
  `1st_group_marks` real NULL DEFAULT 0,
  `2nd_holder_group` text NULL,
  `2nd_group_marks` real NULL DEFAULT 0,
  `3rd_holder_group` text NULL,
  `3rd_group_marks` real NULL DEFAULT 0,
  `grade_holder_group1` text NULL,
  `grade_group1_marks` real NULL DEFAULT 0,
  `grade_holder_group2` text NULL,
  `grade_group2_marks` real NULL DEFAULT 0,
  `First_Holder_uuid` text NULL,
  `First_Holder_marks` real NULL DEFAULT 0,
  `Second_Holder_uuid` text NULL,
  `Second_Holder_marks` real NULL DEFAULT 0,
  `Third_Holder_uuid` text NULL,
  `Third_Holder_marks` real NULL DEFAULT 0,
  `Grade1_uuid` text NULL,
  `Grade1_marks` real NULL DEFAULT 0,
  `Grade2_uuid` text NULL,
  `Grade2_marks` real NULL DEFAULT 0,
  CONSTRAINT `ResultBox_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `ResultBox_wing_id_fkey` FOREIGN KEY (`wing_id`) REFERENCES `SchoolWings`(`wing_code`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `ResultBox_program_id_fkey` FOREIGN KEY (`program_id`) REFERENCES `ProgrammesBox`(`program_code`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 22. Topics_Box
CREATE TABLE IF NOT EXISTS `Topics_Box` (
  `topic_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NULL,
  `topic_title` text NULL UNIQUE DEFAULT 'topic_title',
  `program_code` text NULL,
  `student_addNo` text NULL,
  `team_uuid` text NULL,
  `topic_content` text NULL DEFAULT 'topic_content for i.e : naat lyrics etc',
  `is_approved` integer NULL DEFAULT 0 CHECK (`is_approved` IN (0, 1)),
  CONSTRAINT `Topics_Box_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Topics_Box_program_code_fkey` FOREIGN KEY (`program_code`) REFERENCES `ProgrammesBox`(`program_code`) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `Topics_Box_student_addNo_fkey` FOREIGN KEY (`student_addNo`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `Topics_Box_team_uuid_fkey` FOREIGN KEY (`team_uuid`) REFERENCES `Group_Candidate`(`group_id`) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 23. FeatureBox
CREATE TABLE IF NOT EXISTS `FeatureBox` (
  `feature_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `feature_title` text NULL,
  `is_active` integer NULL DEFAULT 1 CHECK (`is_active` IN (0, 1))
);

-- 24. OutReach_Officers
CREATE TABLE IF NOT EXISTS `OutReach_Officers` (
  `officer_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NOT NULL,
  `user_uuid` text NOT NULL,
  `full_name` text NOT NULL,
  `officer_email` text NOT NULL,
  `is_active` integer NOT NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  CONSTRAINT `OutReach_Officers_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `OutReach_Officers_user_uuid_fkey` FOREIGN KEY (`user_uuid`) REFERENCES `school_user_info`(`user_uuid`) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 25. OutReach_Announcements (External programmes beyond school)
CREATE TABLE IF NOT EXISTS `OutReach_Announcements` (
  `announcement_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NOT NULL,
  `title` text NOT NULL,
  `organizer` text NULL DEFAULT 'External Partner',
  `description` text NULL,
  `category` text NULL DEFAULT 'External Programme',
  `reward_points` integer NOT NULL DEFAULT 25,
  `deadline_date` text NULL,
  `external_link` text NULL,
  `is_active` integer NOT NULL DEFAULT 1 CHECK (`is_active` IN (0, 1)),
  `created_by` text NULL,
  CONSTRAINT `OutReach_Announcements_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 26. OutReach_Submissions (Student work -> Approve/Reject -> Rewards StudentsBox points)
CREATE TABLE IF NOT EXISTS `OutReach_Submissions` (
  `submission_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NOT NULL,
  `announcement_id` text NULL,
  `student_add_no` text NOT NULL,
  `student_name` text NOT NULL,
  `class_id` text NULL,
  `title` text NOT NULL,
  `description` text NULL,
  `proof_url` text NULL,
  `status` text NOT NULL DEFAULT 'pending' CHECK (`status` IN ('pending', 'approved', 'rejected')),
  `declared_points` integer NOT NULL DEFAULT 25,
  `awarded_points` integer NOT NULL DEFAULT 0,
  `reviewer_notes` text NULL,
  `reviewed_by` text NULL,
  `reviewed_at` text NULL,
  CONSTRAINT `OutReach_Submissions_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `OutReach_Submissions_student_fkey` FOREIGN KEY (`student_add_no`) REFERENCES `StudentsBox`(`AddNo`) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `OutReach_Submissions_announcement_fkey` FOREIGN KEY (`announcement_id`) REFERENCES `OutReach_Announcements`(`announcement_id`) ON UPDATE CASCADE ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS `idx_OutReach_Submissions_school_status` ON `OutReach_Submissions` (`school_id`, `status`);

-- 27. School_Notifications (Audience-targeted notices: All, Teachers, Students, Wings, OutReach, School)
CREATE TABLE IF NOT EXISTS `School_Notifications` (
  `notification_id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))),
  `created_at` text NOT NULL DEFAULT (strftime('%d %m %Y %H:%M:%S', 'now', '+5 hours', '+30 minutes')),
  `school_id` text NOT NULL,
  `title` text NOT NULL,
  `message` text NOT NULL,
  `audience` text NOT NULL DEFAULT 'All' CHECK (`audience` IN ('All', 'Teachers', 'Students', 'Wings', 'OutReach', 'School')),
  `priority` text NOT NULL DEFAULT 'normal' CHECK (`priority` IN ('normal', 'important', 'urgent')),
  `sender_role` text NOT NULL DEFAULT 'School',
  `sender_name` text NULL,
  `sender_user_id` text NULL,
  `target_class_id` text NULL,
  CONSTRAINT `School_Notifications_school_id_fkey` FOREIGN KEY (`school_id`) REFERENCES `OurSchools`(`school_id`) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS `idx_School_Notifications_school_audience` ON `School_Notifications` (`school_id`, `audience`);
