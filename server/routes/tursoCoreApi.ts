import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type { Client } from '@libsql/client';
import { z } from 'zod';
import {
  createAuthMiddleware,
  defaultVerifySupabaseToken,
  type AuthenticatedRequest,
  type TokenVerifier,
} from '../middleware/auth';
import { normalizeSlug } from '../services/schoolProvisioning';

export const DEFAULT_WING_LOGO = '/assets/aistudio/WingDefaultLogo_285906df.png';
export const UNIVERSAL_SITE_BASE_URL = 'https://ms-school-grid.vercel.app';

export type TursoAppRole = 'SuperAdmin' | 'School' | 'Wing' | 'Teacher' | 'Student' | 'OutReach';

export interface ResolvedTursoActor {
  supabaseAuthId: string;
  email: string;
  fullName: string;
  role: TursoAppRole;
  profileUuid: string | null;
  schoolId: string | null;
  wingCode: string | null;
  teacherId: string | null;
  studentAddNo: string | null;
  classId: string | null;
  isActive: boolean;
}

export function normalizeTursoRole(raw: unknown): TursoAppRole | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!cleaned) return null;
  if (cleaned === 'superadmin' || cleaned === 'super_admin' || cleaned === 'superadmi' || cleaned === 'admin') {
    return 'SuperAdmin';
  }
  if (cleaned === 'school' || cleaned === 'schooladmin' || cleaned === 'school_admin' || cleaned === 'principal') {
    return 'School';
  }
  if (
    cleaned === 'wing' ||
    cleaned === 'wing_manager' ||
    cleaned === 'wingmanager' ||
    cleaned === 'wing_admin' ||
    cleaned === 'coordinator' ||
    cleaned === 'content_manager'
  ) {
    return 'Wing';
  }
  if (cleaned === 'outreach' || cleaned === 'out_reach' || cleaned === 'outreach_officer' || cleaned === 'outreach_admin') {
    return 'OutReach';
  }
  if (cleaned === 'teacher' || cleaned === 'staff' || cleaned === 'faculty') {
    return 'Teacher';
  }
  if (cleaned === 'student') {
    return 'Student';
  }
  return null;
}

/**
 * Extracts a clean URL slug from either a bare slug ("greenwood-academy")
 * or a full URL ("https://ms-school-grid.vercel.app/greenwood-academy").
 */
export function extractSchoolBaseSlug(raw: string | null | undefined): string {
  if (!raw) return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';
  trimmed = trimmed.replace(/^https?:\/\/[^/]+/i, '');
  trimmed = trimmed.replace(/^\/+s\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
  return normalizeSlug(trimmed);
}

export function formatPublicSchoolUrl(slugOrUrl: string | null | undefined): string {
  const slug = extractSchoolBaseSlug(slugOrUrl);
  return slug ? `${UNIVERSAL_SITE_BASE_URL}/${slug}` : UNIVERSAL_SITE_BASE_URL;
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function toBit(val: unknown, fallback: 0 | 1 = 1): 0 | 1 {
  if (val === undefined || val === null) return fallback;
  return val === true || val === 1 || val === '1' ? 1 : 0;
}

function sendErr(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ success: false, error: { code, message } });
}

function sendZodErr(res: Response, parsed: { error: z.ZodError }) {
  const first = parsed.error.issues[0];
  sendErr(
    res,
    400,
    'VALIDATION_ERROR',
    first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input payload.'
  );
}

function sanitizeUserRow(row: Record<string, unknown>): Record<string, unknown> {
  const { user_password: _hidden, ...safe } = row;
  return safe;
}

function isSandboxReadAllowed(req: Request): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (req.headers.authorization) return false;
  return req.query.sandbox === '1';
}

async function recordTursoAudit(
  client: Client,
  params: {
    schoolId?: string | null;
    wingId?: string | null;
    teacherId?: string | null;
    userId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: string | null;
  }
): Promise<void> {
  try {
    await client.execute({
      sql: `INSERT INTO \`AuditLogs\` (
              \`log_id\`, \`school_id\`, \`wing_id\`, \`teacher_id\`, \`user_id\`,
              \`action\`, \`entity_type\`, \`entity_id\`, \`details\`
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        crypto.randomUUID(),
        params.schoolId ?? null,
        params.wingId ?? null,
        params.teacherId ?? null,
        params.userId ?? null,
        params.action,
        params.entityType,
        params.entityId ?? null,
        params.details ?? null,
      ],
    });
  } catch {
    // Audit logging should never block primary business operations if an FK is absent
  }
}

/**
 * Resolves a verified Supabase Auth user against Turso `school_user_info`
 * and locates their exact linked `school_id`, `wing_code`, `teacher_id`, `AddNo`, and `class_id`.
 */
export async function resolveTursoActor(
  client: Client,
  supabaseAuthId: string,
  email: string,
  fallbackFullName: string,
  isPlatformSuperAdminHint = false
): Promise<ResolvedTursoActor> {
  const normalizedEmail = email.trim().toLowerCase();

  // 1. Primary lookup in Turso `school_user_info` by user_uuid = auth.users.id
  const infoRes = await client.execute({
    sql: `SELECT \`profile_uuid\`, \`user_uuid\`, \`full_name\`, \`user_role\`, \`is_active\`
          FROM \`school_user_info\`
          WHERE \`user_uuid\` = ?
          LIMIT 1`,
    args: [supabaseAuthId],
  });
  const infoRow = infoRes.rows[0] as Record<string, unknown> | undefined;

  if (infoRow && Number(infoRow.is_active ?? 1) === 0) {
    throw new Error(
      'Your SchoolGrid account is currently inactive. Please contact SuperAdmin or your School Administrator.'
    );
  }

  let role: TursoAppRole | null = infoRow ? normalizeTursoRole(infoRow.user_role) : null;
  let fullName = String(infoRow?.full_name || fallbackFullName || normalizedEmail.split('@')[0]);
  const profileUuid = infoRow?.profile_uuid ? String(infoRow.profile_uuid) : null;

  let schoolId: string | null = null;
  let wingCode: string | null = null;
  let teacherId: string | null = null;
  let studentAddNo: string | null = null;
  let classId: string | null = null;

  if (role === 'SuperAdmin') {
    return {
      supabaseAuthId,
      email: normalizedEmail,
      fullName,
      role: 'SuperAdmin',
      profileUuid,
      schoolId: null,
      wingCode: null,
      teacherId: null,
      studentAddNo: null,
      classId: null,
      isActive: true,
    };
  }

  const checkSchool = async (): Promise<boolean> => {
    const res = await client.execute({
      sql: `SELECT \`school_id\`, \`school_manager\`, \`school_title\`
            FROM \`OurSchools\`
            WHERE \`user_uuid\` = ? OR LOWER(\`schoole_gmail\`) = ?
            LIMIT 1`,
      args: [supabaseAuthId, normalizedEmail],
    });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (row?.school_id) {
      schoolId = String(row.school_id);
      role = role ?? 'School';
      if (!infoRow?.full_name && row.school_manager) fullName = String(row.school_manager);
      return true;
    }
    return false;
  };

  const checkWing = async (): Promise<boolean> => {
    const res = await client.execute({
      sql: `SELECT \`wing_code\`, \`wing_school_id\`, \`wing_manager\`, \`wing_title\`
            FROM \`SchoolWings\`
            WHERE \`wing_user_id\` = ? OR LOWER(\`wing_email\`) = ?
            LIMIT 1`,
      args: [supabaseAuthId, normalizedEmail],
    });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (row?.wing_code) {
      wingCode = String(row.wing_code);
      schoolId = row.wing_school_id ? String(row.wing_school_id) : null;
      role = role ?? 'Wing';
      if (!infoRow?.full_name && row.wing_manager) fullName = String(row.wing_manager);
      return true;
    }
    return false;
  };

  const checkTeacher = async (): Promise<boolean> => {
    const res = await client.execute({
      sql: `SELECT \`teacher_id\`, \`school_id\`, \`class_id\`, \`teacher_full_name\`
            FROM \`SchoolTeachers\`
            WHERE \`user_id\` = ? OR LOWER(\`teacher_email\`) = ?
            LIMIT 1`,
      args: [supabaseAuthId, normalizedEmail],
    });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (row?.teacher_id) {
      teacherId = String(row.teacher_id);
      schoolId = row.school_id ? String(row.school_id) : null;
      classId = row.class_id ? String(row.class_id) : null;
      role = role ?? 'Teacher';
      if (!infoRow?.full_name && row.teacher_full_name) fullName = String(row.teacher_full_name);
      return true;
    }
    return false;
  };

  const checkStudent = async (): Promise<boolean> => {
    const res = await client.execute({
      sql: `SELECT \`AddNo\`, \`school_id\`, \`Stn_Class\`, \`StudentName\`
            FROM \`StudentsBox\`
            WHERE \`stn_user_id\` = ? OR LOWER(\`StudentEmail\`) = ?
            LIMIT 1`,
      args: [supabaseAuthId, normalizedEmail],
    });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (row?.AddNo) {
      studentAddNo = String(row.AddNo);
      schoolId = row.school_id ? String(row.school_id) : null;
      classId = row.Stn_Class ? String(row.Stn_Class) : null;
      role = role ?? 'Student';
      if (!infoRow?.full_name && row.StudentName) fullName = String(row.StudentName);
      return true;
    }
    return false;
  };

  const checkOutReach = async (): Promise<boolean> => {
    try {
      const res = await client.execute({
        sql: `SELECT \`officer_id\`, \`school_id\`, \`full_name\`
              FROM \`OutReach_Officers\`
              WHERE \`user_uuid\` = ? OR LOWER(\`officer_email\`) = ?
              LIMIT 1`,
        args: [supabaseAuthId, normalizedEmail],
      });
      const row = res.rows[0] as Record<string, unknown> | undefined;
      if (row?.school_id) {
        schoolId = String(row.school_id);
        role = role ?? 'OutReach';
        if (!infoRow?.full_name && row.full_name) fullName = String(row.full_name);
        return true;
      }
    } catch {
      // Table may not exist on older test DBs
    }
    return false;
  };

  const orderedChecks =
    role === 'Teacher'
      ? [checkTeacher, checkWing, checkOutReach, checkSchool, checkStudent]
      : role === 'Student'
        ? [checkStudent, checkTeacher, checkWing, checkOutReach, checkSchool]
        : role === 'Wing'
          ? [checkWing, checkOutReach, checkTeacher, checkSchool, checkStudent]
          : role === 'OutReach'
            ? [checkOutReach, checkWing, checkSchool, checkTeacher, checkStudent]
            : [checkSchool, checkWing, checkOutReach, checkTeacher, checkStudent];

  for (const runCheck of orderedChecks) {
    if (await runCheck()) break;
  }

  // Fallback to platform SuperAdmin only if explicitly granted in platform RBAC and no school role matched
  if (!role) {
    role = isPlatformSuperAdminHint ? 'SuperAdmin' : 'School';
  }

  return {
    supabaseAuthId,
    email: normalizedEmail,
    fullName,
    role,
    profileUuid,
    schoolId: role === 'SuperAdmin' ? null : schoolId,
    wingCode,
    teacherId,
    studentAddNo,
    classId,
    isActive: true,
  };
}

// Allowlisted metadata for secondary Turso school tables (strict SQL-injection protection)
interface AllowlistedTableSpec {
  table: string;
  pk: string;
  schoolIdCol: string | null;
  columns: readonly string[];
  boolCols?: readonly string[];
}

const TURSO_EXTRA_TABLES: Record<string, AllowlistedTableSpec> = {
  Accademic_Info: {
    table: 'Accademic_Info',
    pk: 'accademic_id',
    schoolIdCol: 'school_id',
    columns: [
      'school_id', 'accademic_president', 'accademic_secratery', 'accademic_treasurer',
      'accademic_pro', 'accademic_voice_president', 'accademic_joint_secratery',
      'accademic_year', 'is_active', 'accademic_title', 'total_count_program',
      'total_resulted', 'total_prize_distributed',
    ],
    boolCols: ['is_active'],
  },
  SchoolCategory: {
    table: 'SchoolCategory',
    pk: 'category_id',
    schoolIdCol: 'school_id',
    columns: ['category_title', 'school_id', 'class_id', 'class_1', 'class_2', 'class_3', 'class_4', 'class_5', 'is_active'],
    boolCols: ['is_active'],
  },
  School_Venues: {
    table: 'School_Venues',
    pk: 'venue_id',
    schoolIdCol: 'school_id',
    columns: ['school_id', 'venue_title', 'venue_capacity', 'is_active'],
    boolCols: ['is_active'],
  },
  Expected_Times: {
    table: 'Expected_Times',
    pk: 'excution_id',
    schoolIdCol: 'school_id',
    columns: ['school_id', 'excution_title', 'is_active'],
    boolCols: ['is_active'],
  },
  Group_Candidate: {
    table: 'Group_Candidate',
    pk: 'group_id',
    schoolIdCol: 'school_id',
    columns: [
      'school_id', 'group_title', 'member1_uuid', 'member2_uuid', 'member3_uuid',
      'member4_uuid', 'member5_uuid', 'member6_uuid', 'member7_uuid', 'is_active',
      'total_particiations', 'is_suspented', 'total_points', 'winning_rate',
    ],
    boolCols: ['is_active', 'is_suspented'],
  },
  CandidateRegistrationTable: {
    table: 'CandidateRegistrationTable',
    pk: 'CandidateUUiD',
    schoolIdCol: 'school_id',
    columns: ['Program_Code', 'school_id', 'is_group', 'student_id', 'group_id'],
    boolCols: ['is_group'],
  },
  Program_FeedBack: {
    table: 'Program_FeedBack',
    pk: 'feedback_id',
    schoolIdCol: 'school_id',
    columns: ['student_uuid', 'program_uuid', 'school_id', 'feed_text', 'rating_stars', 'is_public_feedback', 'public_feeder_name'],
    boolCols: ['is_public_feedback'],
  },
  school_collaborators: {
    table: 'school_collaborators',
    pk: 'uuid',
    schoolIdCol: 'school_id',
    columns: ['school_id', 'collaboration_title', 'schools_id', 'is_active', 'total_programe'],
    boolCols: ['is_active'],
  },
  Program_Types: {
    table: 'Program_Types',
    pk: 'id',
    schoolIdCol: 'school_id',
    columns: ['school_id', 'title', 'description', 'is_active'],
    boolCols: ['is_active'],
  },
  School_Event_Box: {
    table: 'School_Event_Box',
    pk: 'id',
    schoolIdCol: 'school_id',
    columns: ['title', 'description', 'started_at', 'end_at', 'school_id', 'is_active'],
    boolCols: ['is_active'],
  },
  school_local_db: {
    table: 'school_local_db',
    pk: 'id',
    schoolIdCol: 'school_id',
    columns: ['base_folder_name', 'drive_publiced_url', 'is_active', 'school_id'],
    boolCols: ['is_active'],
  },
  ResultBox: {
    table: 'ResultBox',
    pk: 'result_id',
    schoolIdCol: 'school_id',
    columns: [
      'program_id', 'wing_id', 'school_id', 'is_published', 'is_group',
      '1st_holder_group', '1st_group_marks', '2nd_holder_group', '2nd_group_marks',
      '3rd_holder_group', '3rd_group_marks', 'grade_holder_group1', 'grade_group1_marks',
      'grade_holder_group2', 'grade_group2_marks',
      'First_Holder_uuid', 'First_Holder_marks', 'Second_Holder_uuid', 'Second_Holder_marks',
      'Third_Holder_uuid', 'Third_Holder_marks', 'Grade1_uuid', 'Grade1_marks',
      'Grade2_uuid', 'Grade2_marks',
    ],
    boolCols: ['is_published', 'is_group'],
  },
  Topics_Box: {
    table: 'Topics_Box',
    pk: 'topic_id',
    schoolIdCol: 'school_id',
    columns: ['school_id', 'topic_title', 'program_code', 'student_addNo', 'team_uuid', 'topic_content', 'is_approved'],
    boolCols: ['is_approved'],
  },
  FeatureBox: {
    table: 'FeatureBox',
    pk: 'feature_id',
    schoolIdCol: null,
    columns: ['feature_title', 'is_active'],
    boolCols: ['is_active'],
  },
  AuditLogs: {
    table: 'AuditLogs',
    pk: 'log_id',
    schoolIdCol: 'school_id',
    columns: ['school_id', 'wing_id', 'teacher_id', 'user_id', 'action', 'entity_type', 'entity_id', 'details'],
  },
};

export interface TursoCoreRouterOptions {
  tokenVerifier?: TokenVerifier;
}

export function createTursoCoreRouter(
  client: Client,
  options: TursoCoreRouterOptions = {}
): Router {
  const router = express.Router();
  const { requireAuth } = createAuthMiddleware(
    client,
    options.tokenVerifier ?? defaultVerifySupabaseToken
  );

  // Middleware that resolves the Turso actor after Supabase Auth verification
  const withActor = async (
    req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor },
    res: Response,
    next: NextFunction
  ) => {
    try {
      const auth = req.authUser!;
      const isPlatformSuperAdmin = auth.platformRoles.includes('super_admin');
      req.tursoActor = await resolveTursoActor(
        client,
        auth.supabaseAuthId,
        auth.email,
        auth.fullName,
        isPlatformSuperAdmin
      );
      next();
    } catch (err) {
      sendErr(
        res,
        403,
        'ACCOUNT_INACTIVE',
        err instanceof Error ? err.message : 'Account access denied.'
      );
    }
  };

  // Optional auth middleware for read-only GETs that also support `?sandbox=1` demo preview in non-prod
  const requireAuthOrSandboxRead = (
    req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor },
    res: Response,
    next: NextFunction
  ) => {
    if (isSandboxReadAllowed(req)) {
      next();
      return;
    }
    void requireAuth(req, res, () => {
      void withActor(req, res, next);
    });
  };

  function assertSchoolWriteScope(
    actor: ResolvedTursoActor,
    targetSchoolId: string | null | undefined,
    allowedRoles: TursoAppRole[] = ['SuperAdmin', 'School']
  ): { ok: true; schoolId: string } | { ok: false; status: number; message: string } {
    if (!allowedRoles.includes(actor.role)) {
      return { ok: false, status: 403, message: `Role "${actor.role}" is not permitted for this action.` };
    }
    if (actor.role === 'SuperAdmin') {
      const sid = (targetSchoolId || '').trim();
      if (!sid) return { ok: false, status: 400, message: 'school_id is required.' };
      return { ok: true, schoolId: sid };
    }
    if (!actor.schoolId) {
      return { ok: false, status: 403, message: 'No linked school_id found for your account.' };
    }
    if (targetSchoolId && targetSchoolId.trim() && targetSchoolId.trim() !== actor.schoolId) {
      return { ok: false, status: 403, message: 'Cross-school access denied.' };
    }
    return { ok: true, schoolId: actor.schoolId };
  }

  // =========================================================================
  // 1. PUBLIC ZERO-AUTH SCHOOL PORTAL & DIRECTORY (`school_base_url`)
  // =========================================================================
  router.get('/public/schools', async (_req: Request, res: Response) => {
    try {
      const result = await client.execute(
        `SELECT s.\`school_id\`, s.\`school_title\`, s.\`school_manager\`, s.\`is_private\`,
                s.\`loc_state\`, s.\`loc_district\`, s.\`loc_city_village\`, s.\`local_address\`,
                s.\`schoole_gmail\`, s.\`school_type\`, s.\`is_approved\`, s.\`logo_url\`,
                s.\`school_base_url\`, s.\`created_at\`,
                si.\`about_school\`, si.\`total_class\`, si.\`is_computer_lab\`, si.\`is_library\`,
                (SELECT COUNT(*) FROM \`SchoolWings\` w WHERE w.\`wing_school_id\` = s.\`school_id\` AND w.\`isactive\` = 1) AS wing_count,
                (SELECT COUNT(*) FROM \`ProgrammesBox\` p WHERE p.\`school_id\` = s.\`school_id\` AND p.\`is_approved\` = 1) AS programme_count
         FROM \`OurSchools\` s
         LEFT JOIN \`SchoolInfo\` si ON si.\`school_id\` = s.\`school_id\`
         WHERE s.\`is_approved\` = 1
         ORDER BY s.\`school_title\` ASC`
      );
      const rows = result.rows.map((r) => {
        const slug = extractSchoolBaseSlug(
          String(r.school_base_url || r.school_title || r.school_id)
        );
        return {
          ...r,
          slug,
          public_url: formatPublicSchoolUrl(slug),
        };
      });
      res.json({ success: true, data: rows });
    } catch {
      sendErr(res, 500, 'TURSO_PUBLIC_SCHOOLS_ERROR', 'Failed to load public schools directory.');
    }
  });

  router.get('/public/school/:slug', async (req: Request, res: Response) => {
    const rawSlug = String(req.params.slug || '').trim();
    const slug = extractSchoolBaseSlug(rawSlug);
    if (!slug) {
      sendErr(res, 404, 'SCHOOL_NOT_FOUND', 'Public school website not found.');
      return;
    }

    try {
      const fullUrlVariant = `${UNIVERSAL_SITE_BASE_URL}/${slug}`;
      const schoolRes = await client.execute({
        sql: `SELECT \`school_id\`, \`school_title\`, \`school_manager\`, \`is_private\`,
                     \`loc_state\`, \`loc_district\`, \`loc_city_village\`, \`local_address\`,
                     \`schoole_gmail\`, \`school_type\`, \`is_approved\`, \`logo_url\`,
                     \`school_base_url\`, \`created_at\`
              FROM \`OurSchools\`
              WHERE \`is_approved\` = 1
                AND (
                  LOWER(COALESCE(\`school_base_url\`, '')) = ?
                  OR LOWER(COALESCE(\`school_base_url\`, '')) = ?
                  OR \`school_id\` = ?
                )
              LIMIT 1`,
        args: [slug.toLowerCase(), fullUrlVariant.toLowerCase(), rawSlug],
      });

      const schoolRow = schoolRes.rows[0] as Record<string, unknown> | undefined;
      if (!schoolRow?.school_id) {
        sendErr(res, 404, 'SCHOOL_NOT_FOUND', 'Public school website not found or not yet approved.');
        return;
      }

      const schoolId = String(schoolRow.school_id);
      const [
        infoRes,
        wingsRes,
        programmesRes,
        resultsRes,
        eventsRes,
        academicRes,
        feedbackRes,
        featuresRes,
        classCountRes,
        teacherCountRes,
        studentCountRes,
      ] = await Promise.all([
        client.execute({
          sql: `SELECT * FROM \`SchoolInfo\` WHERE \`school_id\` = ? ORDER BY rowid DESC LIMIT 1`,
          args: [schoolId],
        }),
        client.execute({
          sql: `SELECT \`wing_code\`, \`wing_title\`, \`wing_manager\`, \`wing_convener\`, \`wing_assistant\`,
                       \`total_registrations\`, \`total_resulted\`, \`total_points\`, \`bonus_points\`,
                       \`description\`, \`wing_logo\`
                FROM \`SchoolWings\`
                WHERE \`wing_school_id\` = ? AND \`isactive\` = 1
                ORDER BY \`total_points\` DESC, \`wing_title\` ASC`,
          args: [schoolId],
        }),
        client.execute({
          sql: `SELECT \`program_code\`, \`program_title\`, \`wing_code\`, \`description\`, \`out_comes\`,
                       \`date\`, \`is_result_published\`, \`total_registration\`, \`is_open_registration\`,
                       \`program_poster\`, \`is_conducted\`, \`is_group_program\`, \`venue\`, \`category\`,
                       \`accademic_year\`, \`expected_time\`
                FROM \`ProgrammesBox\`
                WHERE \`school_id\` = ? AND \`is_approved\` = 1
                ORDER BY \`date\` DESC, rowid DESC`,
          args: [schoolId],
        }),
        client.execute({
          sql: `SELECT r.\`result_id\`, r.\`program_id\`, p.\`program_title\`, r.\`wing_id\`, r.\`is_group\`,
                       r.\`First_Holder_uuid\`, r.\`First_Holder_marks\`,
                       r.\`Second_Holder_uuid\`, r.\`Second_Holder_marks\`,
                       r.\`Third_Holder_uuid\`, r.\`Third_Holder_marks\`,
                       r.\`1st_holder_group\`, r.\`1st_group_marks\`,
                       r.\`2nd_holder_group\`, r.\`2nd_group_marks\`,
                       r.\`3rd_holder_group\`, r.\`3rd_group_marks\`,
                       r.\`creaded_at\`
                FROM \`ResultBox\` r
                LEFT JOIN \`ProgrammesBox\` p ON p.\`program_code\` = r.\`program_id\`
                WHERE r.\`school_id\` = ? AND r.\`is_published\` = 1
                ORDER BY r.rowid DESC LIMIT 20`,
          args: [schoolId],
        }),
        client.execute({
          sql: `SELECT \`id\`, \`title\`, \`description\`, \`started_at\`, \`end_at\`, \`created_at\`
                FROM \`School_Event_Box\`
                WHERE \`school_id\` = ? AND \`is_active\` = 1
                ORDER BY rowid DESC LIMIT 20`,
          args: [schoolId],
        }),
        client.execute({
          sql: `SELECT \`accademic_id\`, \`accademic_title\`, \`accademic_year\`, \`accademic_president\`,
                       \`accademic_voice_president\`, \`accademic_secratery\`, \`accademic_joint_secratery\`,
                       \`accademic_treasurer\`, \`accademic_pro\`, \`total_count_program\`,
                       \`total_resulted\`, \`total_prize_distributed\`
                FROM \`Accademic_Info\`
                WHERE \`school_id\` = ? AND \`is_active\` = 1
                ORDER BY rowid DESC LIMIT 1`,
          args: [schoolId],
        }),
        client.execute({
          sql: `SELECT \`feedback_id\`, \`program_uuid\`, \`feed_text\`, \`rating_stars\`, \`public_feeder_name\`, \`created_at\`
                FROM \`Program_FeedBack\`
                WHERE \`school_id\` = ? AND \`is_public_feedback\` = 1
                ORDER BY rowid DESC LIMIT 12`,
          args: [schoolId],
        }),
        client.execute(`SELECT \`feature_id\`, \`feature_title\` FROM \`FeatureBox\` WHERE \`is_active\` = 1`),
        client.execute({ sql: `SELECT COUNT(*) AS cnt FROM \`SchoolClasses\` WHERE \`school_id\` = ? AND \`is_active\` = 1`, args: [schoolId] }),
        client.execute({ sql: `SELECT COUNT(*) AS cnt FROM \`SchoolTeachers\` WHERE \`school_id\` = ? AND \`is_active\` = 1`, args: [schoolId] }),
        client.execute({ sql: `SELECT COUNT(*) AS cnt FROM \`StudentsBox\` WHERE \`school_id\` = ? AND \`IsActive\` = 1`, args: [schoolId] }),
      ]);

      const normalizedWings = wingsRes.rows.map((w) => ({
        ...w,
        wing_logo: String(w.wing_logo || '').trim() || DEFAULT_WING_LOGO,
      }));

      res.json({
        success: true,
        data: {
          school: {
            ...schoolRow,
            slug,
            public_url: formatPublicSchoolUrl(slug),
          },
          schoolInfo: infoRes.rows[0] ?? null,
          stats: {
            activeClasses: Number(classCountRes.rows[0]?.cnt ?? 0),
            activeTeachers: Number(teacherCountRes.rows[0]?.cnt ?? 0),
            activeStudents: Number(studentCountRes.rows[0]?.cnt ?? 0),
            activeWings: normalizedWings.length,
          },
          wings: normalizedWings,
          programmes: programmesRes.rows,
          results: resultsRes.rows,
          events: eventsRes.rows,
          academicInfo: academicRes.rows[0] ?? null,
          feedback: feedbackRes.rows,
          features: featuresRes.rows,
        },
      });
    } catch {
      sendErr(res, 500, 'TURSO_PUBLIC_SCHOOL_DETAIL_ERROR', 'Failed to load public school portal.');
    }
  });

  // =========================================================================
  // 2. UNIVERSAL AUTH ROLE & LINKED SCHOOL RESOLUTION (Supabase Auth -> Turso)
  // =========================================================================
  router.get(
    '/auth/resolve',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor!;
      const dashboardMap: Record<TursoAppRole, string> = {
        SuperAdmin: '/super-admin-dashboard',
        School: '/school-dashboard',
        Wing: '/wing-dashboard',
        Teacher: '/teacher-dashboard',
        Student: '/student-dashboard',
        OutReach: '/outreach-dashboard',
      };
      res.json({
        success: true,
        data: {
          userId: actor.supabaseAuthId,
          email: actor.email,
          fullName: actor.fullName,
          role: actor.role,
          dashboardPath: dashboardMap[actor.role],
          profileUuid: actor.profileUuid,
          schoolId: actor.schoolId,
          wingCode: actor.wingCode,
          teacherId: actor.teacherId,
          studentAddNo: actor.studentAddNo,
          classId: actor.classId,
          isActive: actor.isActive,
          source: 'turso_school_user_info',
        },
      });
    }
  );

  // =========================================================================
  // 3. STRICT SELF-SCOPED PORTAL DATA (Teacher / Wing / Student)
  //    Renders ONLY that user's own data (+ Class Teacher's class & students)
  // =========================================================================
  router.get(
    '/portal/me',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      try {
        const actor = req.tursoActor;
        const requestedRole = normalizeTursoRole(String(req.query.role || ''));
        const role: TursoAppRole = actor
          ? actor.role === 'SuperAdmin' && requestedRole
            ? requestedRole
            : actor.role
          : requestedRole ?? 'Teacher';

        // ---- TEACHER: Own SchoolTeachers row + Class Teacher assigned class(es) & students in THAT class ONLY ----
        if (role === 'Teacher') {
          let teacherRow: Record<string, unknown> | null = null;
          if (actor && actor.role === 'Teacher') {
            const tRes = await client.execute({
              sql: `SELECT * FROM \`SchoolTeachers\` WHERE \`user_id\` = ? OR LOWER(\`teacher_email\`) = ? LIMIT 1`,
              args: [actor.supabaseAuthId, actor.email],
            });
            teacherRow = (tRes.rows[0] as Record<string, unknown> | undefined) ?? null;
          } else {
            const tRes = await client.execute(`SELECT * FROM \`SchoolTeachers\` ORDER BY rowid ASC LIMIT 1`);
            teacherRow = (tRes.rows[0] as Record<string, unknown> | undefined) ?? null;
          }

          if (!teacherRow?.school_id) {
            res.json({
              success: true,
              data: { role: 'Teacher', school: null, schoolInfo: null, teacher: teacherRow, isClassTeacher: false, assignedClasses: [], classStudents: [] },
            });
            return;
          }

          const schoolId = String(teacherRow.school_id);
          const teacherId = String(teacherRow.teacher_id);
          const directClassId = teacherRow.class_id ? String(teacherRow.class_id) : null;

          const [schoolRes, infoRes, classesRes] = await Promise.all([
            client.execute({ sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`, args: [schoolId] }),
            client.execute({ sql: `SELECT * FROM \`SchoolInfo\` WHERE \`school_id\` = ? ORDER BY rowid DESC LIMIT 1`, args: [schoolId] }),
            directClassId
              ? client.execute({
                  sql: `SELECT * FROM \`SchoolClasses\` WHERE \`school_id\` = ? AND (\`class_teacher_id\` = ? OR \`class_id\` = ?)`,
                  args: [schoolId, teacherId, directClassId],
                })
              : client.execute({
                  sql: `SELECT * FROM \`SchoolClasses\` WHERE \`school_id\` = ? AND \`class_teacher_id\` = ?`,
                  args: [schoolId, teacherId],
                }),
          ]);

          const assignedClasses = classesRes.rows;
          const isClassTeacher = assignedClasses.length > 0;
          let classStudents: unknown[] = [];
          let classOutreachSubmissions: unknown[] = [];

          if (isClassTeacher) {
            const classIds = assignedClasses.map((c) => String(c.class_id));
            const placeholders = classIds.map(() => '?').join(', ');
            const [stRes, outRes] = await Promise.all([
              client.execute({
                sql: `SELECT * FROM \`StudentsBox\` WHERE \`school_id\` = ? AND \`Stn_Class\` IN (${placeholders}) ORDER BY \`StudentName\` ASC`,
                args: [schoolId, ...classIds],
              }),
              client
                .execute({
                  sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`school_id\` = ? AND \`class_id\` IN (${placeholders}) ORDER BY rowid DESC`,
                  args: [schoolId, ...classIds],
                })
                .catch(() => ({ rows: [] })),
            ]);
            classStudents = stRes.rows;
            classOutreachSubmissions = outRes.rows;
          }

          const notificationsRes = await client
            .execute({
              sql: `SELECT * FROM \`School_Notifications\`
                    WHERE \`school_id\` = ? AND (\`audience\` IN ('All', 'Teachers') OR \`sender_role\` = 'Teacher')
                    ORDER BY rowid DESC LIMIT 50`,
              args: [schoolId],
            })
            .catch(() => ({ rows: [] }));

          res.json({
            success: true,
            data: {
              role: 'Teacher',
              school: schoolRes.rows[0] ?? null,
              schoolInfo: infoRes.rows[0] ?? null,
              teacher: teacherRow,
              isClassTeacher,
              assignedClasses,
              classStudents,
              outreachSubmissions: classOutreachSubmissions,
              notifications: notificationsRes.rows,
            },
          });
          return;
        }

        // ---- WING: Own SchoolWings row + ONLY its own ProgrammesBox, ResultBox, Registrations, Topics_Box, Notifications ----
        if (role === 'Wing') {
          let wingRow: Record<string, unknown> | null = null;
          if (actor && actor.role === 'Wing') {
            const wRes = await client.execute({
              sql: `SELECT * FROM \`SchoolWings\` WHERE \`wing_user_id\` = ? OR LOWER(\`wing_email\`) = ? LIMIT 1`,
              args: [actor.supabaseAuthId, actor.email],
            });
            wingRow = (wRes.rows[0] as Record<string, unknown> | undefined) ?? null;
          } else {
            const wRes = await client.execute(`SELECT * FROM \`SchoolWings\` ORDER BY rowid ASC LIMIT 1`);
            wingRow = (wRes.rows[0] as Record<string, unknown> | undefined) ?? null;
          }

          if (!wingRow?.wing_school_id) {
            res.json({
              success: true,
              data: {
                role: 'Wing',
                school: null,
                schoolInfo: null,
                wing: wingRow,
                programmes: [],
                results: [],
                registrations: [],
                topics: [],
                notifications: [],
              },
            });
            return;
          }

          const schoolId = String(wingRow.wing_school_id);
          const wingCode = String(wingRow.wing_code);
          const normalizedWing = {
            ...wingRow,
            wing_logo: String(wingRow.wing_logo || '').trim() || DEFAULT_WING_LOGO,
          };

          const [schoolRes, infoRes, programmesRes, resultsRes, registrationsRes, topicsRes, notificationsRes] =
            await Promise.all([
              client.execute({ sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`, args: [schoolId] }),
              client.execute({ sql: `SELECT * FROM \`SchoolInfo\` WHERE \`school_id\` = ? ORDER BY rowid DESC LIMIT 1`, args: [schoolId] }),
              client.execute({
                sql: `SELECT * FROM \`ProgrammesBox\` WHERE \`school_id\` = ? AND (\`wing_id\` = ? OR \`wing_code\` = ?) ORDER BY rowid DESC`,
                args: [schoolId, wingCode, wingCode],
              }),
              client.execute({
                sql: `SELECT r.*, p.\`program_title\` FROM \`ResultBox\` r
                      LEFT JOIN \`ProgrammesBox\` p ON p.\`program_code\` = r.\`program_id\`
                      WHERE r.\`school_id\` = ? AND r.\`wing_id\` = ? ORDER BY r.rowid DESC`,
                args: [schoolId, wingCode],
              }),
              client.execute({
                sql: `SELECT c.*, p.\`program_title\`, s.\`StudentName\`
                      FROM \`CandidateRegistrationTable\` c
                      JOIN \`ProgrammesBox\` p ON p.\`program_code\` = c.\`Program_Code\`
                      LEFT JOIN \`StudentsBox\` s ON s.\`AddNo\` = c.\`student_id\`
                      WHERE c.\`school_id\` = ? AND (p.\`wing_id\` = ? OR p.\`wing_code\` = ?)
                      ORDER BY c.rowid DESC`,
                args: [schoolId, wingCode, wingCode],
              }),
              client.execute({
                sql: `SELECT t.* FROM \`Topics_Box\` t
                      JOIN \`ProgrammesBox\` p ON p.\`program_code\` = t.\`program_code\`
                      WHERE t.\`school_id\` = ? AND (p.\`wing_id\` = ? OR p.\`wing_code\` = ?)
                      ORDER BY t.rowid DESC`,
                args: [schoolId, wingCode, wingCode],
              }),
              client
                .execute({
                  sql: `SELECT * FROM \`School_Notifications\`
                        WHERE \`school_id\` = ? AND \`audience\` IN ('All', 'Wings')
                        ORDER BY rowid DESC LIMIT 50`,
                  args: [schoolId],
                })
                .catch(() => ({ rows: [] })),
            ]);

          res.json({
            success: true,
            data: {
              role: 'Wing',
              school: schoolRes.rows[0] ?? null,
              schoolInfo: infoRes.rows[0] ?? null,
              wing: normalizedWing,
              programmes: programmesRes.rows,
              results: resultsRes.rows,
              registrations: registrationsRes.rows,
              topics: topicsRes.rows,
              notifications: notificationsRes.rows,
            },
          });
          return;
        }

        // ---- OUTREACH: School-scoped OutReach Officer + Announcements + Student Submissions + Notifications ----
        if (role === 'OutReach') {
          let officerRow: Record<string, unknown> | null = null;
          if (actor && actor.role === 'OutReach') {
            const oRes = await client
              .execute({
                sql: `SELECT * FROM \`OutReach_Officers\` WHERE \`user_uuid\` = ? OR LOWER(\`officer_email\`) = ? LIMIT 1`,
                args: [actor.supabaseAuthId, actor.email],
              })
              .catch(() => ({ rows: [] }));
            officerRow = (oRes.rows[0] as Record<string, unknown> | undefined) ?? null;
          } else {
            const oRes = await client
              .execute(`SELECT * FROM \`OutReach_Officers\` ORDER BY rowid ASC LIMIT 1`)
              .catch(() => ({ rows: [] }));
            officerRow = (oRes.rows[0] as Record<string, unknown> | undefined) ?? null;
          }

          let schoolId: string | null = officerRow?.school_id
            ? String(officerRow.school_id)
            : actor?.schoolId ?? null;
          if (!schoolId && !actor) {
            const firstSch = await client.execute(`SELECT \`school_id\` FROM \`OurSchools\` ORDER BY rowid ASC LIMIT 1`);
            schoolId = firstSch.rows[0]?.school_id ? String(firstSch.rows[0].school_id) : null;
          }

          if (!schoolId) {
            res.json({
              success: true,
              data: {
                role: 'OutReach',
                school: null,
                schoolInfo: null,
                officer: officerRow,
                announcements: [],
                submissions: [],
                notifications: [],
              },
            });
            return;
          }

          const [schoolRes, infoRes, announcementsRes, submissionsRes, notificationsRes] = await Promise.all([
            client.execute({ sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`, args: [schoolId] }),
            client.execute({ sql: `SELECT * FROM \`SchoolInfo\` WHERE \`school_id\` = ? ORDER BY rowid DESC LIMIT 1`, args: [schoolId] }),
            client
              .execute({
                sql: `SELECT * FROM \`OutReach_Announcements\` WHERE \`school_id\` = ? ORDER BY rowid DESC`,
                args: [schoolId],
              })
              .catch(() => ({ rows: [] })),
            client
              .execute({
                sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`school_id\` = ? ORDER BY CASE \`status\` WHEN 'pending' THEN 0 ELSE 1 END, rowid DESC`,
                args: [schoolId],
              })
              .catch(() => ({ rows: [] })),
            client
              .execute({
                sql: `SELECT * FROM \`School_Notifications\`
                      WHERE \`school_id\` = ? AND (\`audience\` IN ('All', 'OutReach') OR \`sender_role\` = 'OutReach')
                      ORDER BY rowid DESC LIMIT 50`,
                args: [schoolId],
              })
              .catch(() => ({ rows: [] })),
          ]);

          res.json({
            success: true,
            data: {
              role: 'OutReach',
              school: schoolRes.rows[0] ?? null,
              schoolInfo: infoRes.rows[0] ?? null,
              officer: officerRow,
              announcements: announcementsRes.rows,
              submissions: submissionsRes.rows,
              notifications: notificationsRes.rows,
            },
          });
          return;
        }

        // ---- STUDENT: Own StudentsBox row + Own Class + Own Registrations, Groups, Results, All Events, OutReach Announcements, My OutReach, Notifications ----
        let studentRow: Record<string, unknown> | null = null;
        if (actor && actor.role === 'Student') {
          const sRes = await client.execute({
            sql: `SELECT * FROM \`StudentsBox\` WHERE \`stn_user_id\` = ? OR LOWER(\`StudentEmail\`) = ? LIMIT 1`,
            args: [actor.supabaseAuthId, actor.email],
          });
          studentRow = (sRes.rows[0] as Record<string, unknown> | undefined) ?? null;
        } else {
          const sRes = await client.execute(`SELECT * FROM \`StudentsBox\` ORDER BY rowid ASC LIMIT 1`);
          studentRow = (sRes.rows[0] as Record<string, unknown> | undefined) ?? null;
        }

        if (!studentRow?.school_id) {
          res.json({
            success: true,
            data: {
              role: 'Student',
              school: null,
              schoolInfo: null,
              student: studentRow,
              myClass: null,
              registrations: [],
              groups: [],
              results: [],
              openProgrammes: [],
              events: [],
              outreachAnnouncements: [],
              myOutreachSubmissions: [],
              notifications: [],
            },
          });
          return;
        }

        const schoolId = String(studentRow.school_id);
        const addNo = String(studentRow.AddNo);
        const stnClassId = studentRow.Stn_Class ? String(studentRow.Stn_Class) : null;

        const [
          schoolRes,
          infoRes,
          classRes,
          regsRes,
          groupsRes,
          resultsRes,
          openProgsRes,
          eventsRes,
          outreachAnnRes,
          myOutreachRes,
          notificationsRes,
        ] = await Promise.all([
          client.execute({ sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`, args: [schoolId] }),
          client.execute({ sql: `SELECT * FROM \`SchoolInfo\` WHERE \`school_id\` = ? ORDER BY rowid DESC LIMIT 1`, args: [schoolId] }),
          stnClassId
            ? client.execute({ sql: `SELECT * FROM \`SchoolClasses\` WHERE \`class_id\` = ? LIMIT 1`, args: [stnClassId] })
            : Promise.resolve({ rows: [] }),
          client.execute({
            sql: `SELECT r.*, p.\`program_title\`, p.\`date\`, p.\`venue\`, p.\`wing_code\`, p.\`category\`
                  FROM \`CandidateRegistrationTable\` r
                  LEFT JOIN \`ProgrammesBox\` p ON p.\`program_code\` = r.\`Program_Code\`
                  WHERE r.\`school_id\` = ? AND r.\`student_id\` = ?
                  ORDER BY r.rowid DESC`,
            args: [schoolId, addNo],
          }),
          client.execute({
            sql: `SELECT * FROM \`Group_Candidate\`
                  WHERE \`school_id\` = ?
                    AND (\`member1_uuid\` = ? OR \`member2_uuid\` = ? OR \`member3_uuid\` = ? OR \`member4_uuid\` = ? OR \`member5_uuid\` = ? OR \`member6_uuid\` = ? OR \`member7_uuid\` = ?)`,
            args: [schoolId, addNo, addNo, addNo, addNo, addNo, addNo, addNo],
          }),
          client.execute({
            sql: `SELECT r.*, p.\`program_title\`
                  FROM \`ResultBox\` r
                  LEFT JOIN \`ProgrammesBox\` p ON p.\`program_code\` = r.\`program_id\`
                  WHERE r.\`school_id\` = ? AND r.\`is_published\` = 1
                    AND (r.\`First_Holder_uuid\` = ? OR r.\`Second_Holder_uuid\` = ? OR r.\`Third_Holder_uuid\` = ? OR r.\`Grade1_uuid\` = ? OR r.\`Grade2_uuid\` = ?)`,
            args: [schoolId, addNo, addNo, addNo, addNo, addNo],
          }),
          client.execute({
            sql: `SELECT \`program_code\`, \`program_title\`, \`wing_code\`, \`date\`, \`venue\`, \`category\`, \`is_group_program\`, \`description\`, \`is_open_registration\`
                  FROM \`ProgrammesBox\`
                  WHERE \`school_id\` = ? AND \`is_approved\` = 1 AND \`is_freezed\` = 0
                  ORDER BY \`date\` ASC LIMIT 30`,
            args: [schoolId],
          }),
          client.execute({
            sql: `SELECT * FROM \`School_Event_Box\` WHERE \`school_id\` = ? AND \`is_active\` = 1 ORDER BY rowid DESC LIMIT 20`,
            args: [schoolId],
          }),
          client
            .execute({
              sql: `SELECT * FROM \`OutReach_Announcements\` WHERE \`school_id\` = ? AND \`is_active\` = 1 ORDER BY rowid DESC`,
              args: [schoolId],
            })
            .catch(() => ({ rows: [] })),
          client
            .execute({
              sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`school_id\` = ? AND \`student_add_no\` = ? ORDER BY rowid DESC`,
              args: [schoolId, addNo],
            })
            .catch(() => ({ rows: [] })),
          client
            .execute({
              sql: `SELECT * FROM \`School_Notifications\`
                    WHERE \`school_id\` = ? AND \`audience\` IN ('All', 'Students')
                      AND (\`target_class_id\` IS NULL OR \`target_class_id\` = ?)
                    ORDER BY rowid DESC LIMIT 50`,
              args: [schoolId, stnClassId ?? ''],
            })
            .catch(() => ({ rows: [] })),
        ]);

        res.json({
          success: true,
          data: {
            role: 'Student',
            school: schoolRes.rows[0] ?? null,
            schoolInfo: infoRes.rows[0] ?? null,
            student: studentRow,
            myClass: classRes.rows[0] ?? null,
            registrations: regsRes.rows,
            groups: groupsRes.rows,
            results: resultsRes.rows,
            openProgrammes: openProgsRes.rows,
            events: eventsRes.rows,
            outreachAnnouncements: outreachAnnRes.rows,
            myOutreachSubmissions: myOutreachRes.rows,
            notifications: notificationsRes.rows,
          },
        });
      } catch {
        sendErr(res, 500, 'TURSO_PORTAL_LOAD_ERROR', 'Could not load role-scoped portal data.');
      }
    }
  );

  // =========================================================================
  // 4. UNIFIED AUTH + TURSO `school_user_info` PROVISIONING
  //    Creates user in Supabase Auth (auth.users) -> saves user_uuid + role in Turso `school_user_info`
  // =========================================================================
  const provisionUserSchema = z.object({
    email: z.string().trim().email(),
    password: z.string().min(6).max(128),
    full_name: z.string().trim().min(1).max(160),
    user_role: z.enum(['SuperAdmin', 'School', 'Wing', 'Teacher', 'Student', 'OutReach']),
    school_id: z.string().trim().nullable().optional(),
    existing_user_uuid: z.string().trim().min(4).max(120).optional(),
  });

  router.post(
    '/provision-user',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = provisionUserSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }

      const actor = req.tursoActor!;
      const { email, password, full_name, user_role, school_id, existing_user_uuid } = parsed.data;
      const normalizedEmail = email.toLowerCase();

      // Authorization: Only SuperAdmin can create SuperAdmin or School accounts
      if ((user_role === 'SuperAdmin' || user_role === 'School') && actor.role !== 'SuperAdmin') {
        sendErr(
          res,
          403,
          'FORBIDDEN_ROLE_PROVISIONING',
          'Permission denied: only SuperAdmin can create SuperAdmin or School accounts.'
        );
        return;
      }
      if (actor.role !== 'SuperAdmin' && actor.role !== 'School') {
        sendErr(
          res,
          403,
          'FORBIDDEN_ROLE_PROVISIONING',
          'Only SuperAdmin or School administrators can create user accounts.'
        );
        return;
      }

      // Enforce school scope when School admin creates Wing/Teacher/Student
      const targetSchoolId = actor.role === 'SuperAdmin' ? school_id ?? null : actor.schoolId;
      if (actor.role === 'School' && school_id && school_id !== actor.schoolId) {
        sendErr(res, 403, 'CROSS_SCHOOL_DENIED', 'Cannot provision users for another school.');
        return;
      }

      let resolvedUserUuid = existing_user_uuid?.trim() || '';

      // If caller did not already create the Supabase auth user via ephemeral client, create via Admin API
      if (!resolvedUserUuid) {
        const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
        const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

        if (!supabaseUrl || !serviceRoleKey) {
          sendErr(
            res,
            503,
            'SUPABASE_ADMIN_UNCONFIGURED',
            'Server-side SUPABASE_SERVICE_ROLE_KEY is not configured.'
          );
          return;
        }

        try {
          const authRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
            method: 'POST',
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email: normalizedEmail,
              password,
              email_confirm: true,
              user_metadata: {
                role: user_role,
                full_name,
                ...(targetSchoolId ? { school_id: targetSchoolId } : {}),
              },
            }),
          });

          const authJson = (await authRes.json().catch(() => ({}))) as {
            id?: string;
            msg?: string;
            message?: string;
            error_description?: string;
          };

          if (!authRes.ok || !authJson.id) {
            sendErr(
              res,
              authRes.status >= 400 && authRes.status < 500 ? authRes.status : 400,
              'SUPABASE_AUTH_CREATE_FAILED',
              authJson.msg || authJson.message || authJson.error_description || 'Could not create auth user in Supabase.'
            );
            return;
          }
          resolvedUserUuid = authJson.id;
        } catch {
          sendErr(res, 502, 'SUPABASE_PROVISION_ERROR', 'Failed to communicate with Supabase Auth Admin API.');
          return;
        }
      }

      try {
        const profileUuid = crypto.randomUUID();
        const passwordHash = hashPasswordScrypt(password);

        await client.execute({
          sql: `INSERT INTO \`school_user_info\` (
                  \`profile_uuid\`, \`user_uuid\`, \`full_name\`, \`user_password\`, \`user_role\`, \`is_active\`
                ) VALUES (?, ?, ?, ?, ?, 1)
                ON CONFLICT(\`user_uuid\`) DO UPDATE SET
                  \`full_name\` = excluded.\`full_name\`,
                  \`user_password\` = excluded.\`user_password\`,
                  \`user_role\` = excluded.\`user_role\`,
                  \`is_active\` = 1`,
          args: [profileUuid, resolvedUserUuid, full_name, passwordHash, user_role],
        });

        const savedRes = await client.execute({
          sql: `SELECT \`profile_uuid\`, \`user_uuid\`, \`full_name\`, \`user_role\`, \`is_active\`, \`created_at\`
                FROM \`school_user_info\` WHERE \`user_uuid\` = ? LIMIT 1`,
          args: [resolvedUserUuid],
        });
        const saved = savedRes.rows[0] as Record<string, unknown> | undefined;

        await recordTursoAudit(client, {
          schoolId: targetSchoolId,
          userId: actor.supabaseAuthId,
          action: 'user.provisioned',
          entityType: 'school_user_info',
          entityId: resolvedUserUuid,
          details: `Provisioned ${user_role} (${normalizedEmail}) in Supabase Auth + Turso school_user_info.`,
        });

        res.status(201).json({
          success: true,
          data: {
            user_uuid: resolvedUserUuid,
            profile_uuid: saved?.profile_uuid ? String(saved.profile_uuid) : profileUuid,
            email: normalizedEmail,
            user_role,
            full_name,
          },
        });
      } catch {
        sendErr(res, 500, 'TURSO_USER_INFO_SAVE_ERROR', 'Could not save user profile into Turso school_user_info.');
      }
    }
  );

  // =========================================================================
  // 5. SUPERADMIN FULL DATABASE OVERVIEW (ALL TURSO TABLES)
  // =========================================================================
  router.get(
    '/superadmin/overview',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      if (actor && actor.role !== 'SuperAdmin') {
        sendErr(res, 403, 'SUPERADMIN_ONLY', 'SuperAdmin access is required.');
        return;
      }
      try {
        const [schools, users, wings, teachers, students, classes, programmes, results, events, features, audits] =
          await Promise.all([
            client.execute(`SELECT * FROM \`OurSchools\` ORDER BY rowid DESC`),
            client.execute(
              `SELECT \`profile_uuid\`, \`created_at\`, \`user_uuid\`, \`full_name\`, \`user_role\`, \`is_active\`
               FROM \`school_user_info\` ORDER BY rowid DESC`
            ),
            client.execute(`SELECT * FROM \`SchoolWings\` ORDER BY rowid DESC`),
            client.execute(`SELECT * FROM \`SchoolTeachers\` ORDER BY rowid DESC`),
            client.execute(`SELECT * FROM \`StudentsBox\` ORDER BY rowid DESC`),
            client.execute(`SELECT * FROM \`SchoolClasses\` ORDER BY rowid DESC`),
            client.execute(`SELECT * FROM \`ProgrammesBox\` ORDER BY rowid DESC`),
            client.execute(`SELECT * FROM \`ResultBox\` ORDER BY rowid DESC LIMIT 100`),
            client.execute(`SELECT * FROM \`School_Event_Box\` ORDER BY rowid DESC LIMIT 100`),
            client.execute(`SELECT * FROM \`FeatureBox\` ORDER BY rowid DESC`),
            client.execute(`SELECT * FROM \`AuditLogs\` ORDER BY rowid DESC LIMIT 100`),
          ]);

        res.json({
          success: true,
          data: {
            schools: schools.rows,
            users: users.rows.map((r) => sanitizeUserRow(r as Record<string, unknown>)),
            wings: wings.rows.map((w) => ({
              ...w,
              wing_logo: String(w.wing_logo || '').trim() || DEFAULT_WING_LOGO,
            })),
            teachers: teachers.rows,
            students: students.rows,
            classes: classes.rows,
            programmes: programmes.rows,
            results: results.rows,
            events: events.rows,
            features: features.rows,
            auditLogs: audits.rows,
          },
        });
      } catch {
        sendErr(res, 500, 'TURSO_OVERVIEW_ERROR', 'Could not load SuperAdmin Turso database overview.');
      }
    }
  );

  // =========================================================================
  // 6. `OurSchools` CRUD (Turso)
  // =========================================================================
  const createOurSchoolSchema = z.object({
    school_title: z.string().trim().min(2).max(180),
    school_manager: z.string().trim().max(140).nullable().optional(),
    is_private: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(1),
    loc_state: z.string().trim().max(100).nullable().optional(),
    loc_district: z.string().trim().max(100).nullable().optional(),
    loc_city_village: z.string().trim().max(120).nullable().optional(),
    local_address: z.string().trim().max(400).nullable().optional(),
    user_uuid: z.string().trim().min(4).max(120),
    schoole_gmail: z.string().trim().email().max(160),
    school_type: z.string().trim().max(100).nullable().optional(),
    is_approved: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(0),
    logo_url: z.string().trim().max(500).nullable().optional(),
    school_base_url: z.string().trim().max(260).nullable().optional(),
  });

  const updateOurSchoolSchema = createOurSchoolSchema.partial();

  router.get(
    '/schools',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      try {
        if (actor && actor.role !== 'SuperAdmin') {
          if (!actor.schoolId) {
            res.json({ success: true, data: [] });
            return;
          }
          const result = await client.execute({
            sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`,
            args: [actor.schoolId],
          });
          res.json({ success: true, data: result.rows });
          return;
        }
        const result = await client.execute(`SELECT * FROM \`OurSchools\` ORDER BY rowid DESC`);
        res.json({ success: true, data: result.rows });
      } catch {
        sendErr(res, 500, 'TURSO_SCHOOLS_READ_ERROR', 'Could not load OurSchools from Turso.');
      }
    }
  );

  router.get(
    '/schools/:schoolId',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const schoolId = String(req.params.schoolId || '').trim();
      const actor = req.tursoActor;
      if (actor && actor.role !== 'SuperAdmin' && actor.schoolId !== schoolId) {
        sendErr(res, 403, 'CROSS_SCHOOL_DENIED', 'Cannot access another school record.');
        return;
      }
      try {
        const result = await client.execute({
          sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`,
          args: [schoolId],
        });
        res.json({ success: true, data: result.rows[0] ?? null });
      } catch {
        sendErr(res, 500, 'TURSO_SCHOOL_READ_ERROR', 'Could not load school record.');
      }
    }
  );

  router.post(
    '/schools',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor!;
      if (actor.role !== 'SuperAdmin') {
        sendErr(res, 403, 'SUPERADMIN_ONLY', 'Only SuperAdmin can create schools directly.');
        return;
      }
      const parsed = createOurSchoolSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const d = parsed.data;
      const schoolId = crypto.randomUUID();
      const baseSlug = extractSchoolBaseSlug(d.school_base_url || d.school_title) || `school-${schoolId.slice(0, 8)}`;

      try {
        await client.execute({
          sql: `INSERT INTO \`OurSchools\` (
                  \`school_id\`, \`school_title\`, \`school_manager\`, \`is_private\`,
                  \`loc_state\`, \`loc_district\`, \`loc_city_village\`, \`local_address\`,
                  \`user_uuid\`, \`schoole_gmail\`, \`school_type\`, \`is_approved\`,
                  \`logo_url\`, \`school_base_url\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            schoolId,
            d.school_title,
            d.school_manager ?? null,
            toBit(d.is_private, 1),
            d.loc_state ?? null,
            d.loc_district ?? null,
            d.loc_city_village ?? null,
            d.local_address ?? null,
            d.user_uuid,
            d.schoole_gmail.toLowerCase(),
            d.school_type ?? 'Senior Secondary',
            toBit(d.is_approved, 0),
            d.logo_url ?? null,
            baseSlug,
          ],
        });

        const saved = await client.execute({
          sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`,
          args: [schoolId],
        });

        await recordTursoAudit(client, {
          schoolId,
          userId: actor.supabaseAuthId,
          action: 'school.created',
          entityType: 'OurSchools',
          entityId: schoolId,
          details: `Created school "${d.school_title}" with public slug /${baseSlug}`,
        });

        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch (err) {
        sendErr(
          res,
          400,
          'TURSO_SCHOOL_CREATE_ERROR',
          err instanceof Error && err.message.toLowerCase().includes('unique')
            ? 'A school with that public URL slug or user_uuid already exists.'
            : 'Could not create school in Turso OurSchools.'
        );
      }
    }
  );

  router.patch(
    '/schools/:schoolId',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor!;
      const schoolId = String(req.params.schoolId || '').trim();
      const scope = assertSchoolWriteScope(actor, schoolId, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }

      const parsed = updateOurSchoolSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const d = parsed.data;
      const sets: string[] = [];
      const args: Array<string | number | null> = [];

      const pushStr = (col: string, val: string | null | undefined) => {
        if (val !== undefined) {
          sets.push(`\`${col}\` = ?`);
          args.push(val);
        }
      };

      pushStr('school_title', d.school_title);
      pushStr('school_manager', d.school_manager);
      if (d.is_private !== undefined) {
        sets.push(`\`is_private\` = ?`);
        args.push(toBit(d.is_private, 1));
      }
      pushStr('loc_state', d.loc_state);
      pushStr('loc_district', d.loc_district);
      pushStr('loc_city_village', d.loc_city_village);
      pushStr('local_address', d.local_address);
      pushStr('schoole_gmail', d.schoole_gmail?.toLowerCase());
      pushStr('school_type', d.school_type);
      pushStr('logo_url', d.logo_url);
      if (d.school_base_url !== undefined) {
        sets.push(`\`school_base_url\` = ?`);
        args.push(d.school_base_url ? extractSchoolBaseSlug(d.school_base_url) : null);
      }
      // Only SuperAdmin may approve/unapprove schools or reassign user_uuid
      if (actor.role === 'SuperAdmin') {
        if (d.is_approved !== undefined) {
          sets.push(`\`is_approved\` = ?`);
          args.push(toBit(d.is_approved, 0));
        }
        pushStr('user_uuid', d.user_uuid);
      }

      if (sets.length === 0) {
        sendErr(res, 400, 'EMPTY_UPDATE', 'No fields provided to update.');
        return;
      }
      args.push(scope.schoolId);

      try {
        await client.execute({
          sql: `UPDATE \`OurSchools\` SET ${sets.join(', ')} WHERE \`school_id\` = ?`,
          args,
        });
        const updated = await client.execute({
          sql: `SELECT * FROM \`OurSchools\` WHERE \`school_id\` = ? LIMIT 1`,
          args: [scope.schoolId],
        });
        res.json({ success: true, data: updated.rows[0] ?? null });
      } catch {
        sendErr(res, 500, 'TURSO_SCHOOL_UPDATE_ERROR', 'Could not update OurSchools.');
      }
    }
  );

  router.delete(
    '/schools/:schoolId',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor!;
      if (actor.role !== 'SuperAdmin') {
        sendErr(res, 403, 'SUPERADMIN_ONLY', 'Only SuperAdmin can delete schools.');
        return;
      }
      const schoolId = String(req.params.schoolId || '').trim();
      try {
        await client.execute({ sql: `DELETE FROM \`OurSchools\` WHERE \`school_id\` = ?`, args: [schoolId] });
        res.json({ success: true, data: { school_id: schoolId } });
      } catch {
        sendErr(res, 400, 'TURSO_SCHOOL_DELETE_ERROR', 'Could not delete school (remove linked teachers/students first).');
      }
    }
  );

  // =========================================================================
  // 7. `SchoolTeachers` CRUD (Turso)
  // =========================================================================
  const createTeacherSchema = z.object({
    school_id: z.string().trim().min(1),
    user_id: z.string().trim().min(1),
    teacher_full_name: z.string().trim().min(1).max(160),
    teacher_email: z.string().trim().email().max(160),
    teacher_contact: z.string().trim().max(40).nullable().optional(),
    class_id: z.string().trim().max(120).nullable().optional(),
    is_active: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(1),
    monthly_wage: z.coerce.number().int().min(0).max(10000000).optional().default(5500),
    joined_at: z.string().trim().max(40).nullable().optional(),
    left_at: z.string().trim().max(40).nullable().optional(),
    teacher_img: z.string().trim().max(600).nullable().optional(),
  });

  router.get(
    '/teachers',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';

      try {
        if (actor && actor.role === 'Teacher') {
          const r = await client.execute({
            sql: `SELECT * FROM \`SchoolTeachers\` WHERE \`user_id\` = ? OR LOWER(\`teacher_email\`) = ?`,
            args: [actor.supabaseAuthId, actor.email],
          });
          res.json({ success: true, data: r.rows });
          return;
        }
        const effectiveSchoolId =
          actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;

        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`SchoolTeachers\` WHERE \`school_id\` = ? ORDER BY rowid DESC`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`SchoolTeachers\` ORDER BY rowid DESC LIMIT 300`);

        res.json({ success: true, data: r.rows });
      } catch {
        sendErr(res, 500, 'TURSO_TEACHERS_READ_ERROR', 'Could not load SchoolTeachers.');
      }
    }
  );

  router.post(
    '/teachers',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = createTeacherSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      const scope = assertSchoolWriteScope(actor, parsed.data.school_id, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      const d = parsed.data;
      const teacherId = crypto.randomUUID();

      try {
        await client.execute({
          sql: `INSERT INTO \`SchoolTeachers\` (
                  \`teacher_id\`, \`teacher_full_name\`, \`teacher_contact\`, \`teacher_email\`,
                  \`school_id\`, \`user_id\`, \`class_id\`, \`is_active\`, \`monthly_wage\`,
                  \`joined_at\`, \`left_at\`, \`teacher_img\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            teacherId,
            d.teacher_full_name,
            d.teacher_contact ?? null,
            d.teacher_email.toLowerCase(),
            scope.schoolId,
            d.user_id,
            d.class_id ?? null,
            toBit(d.is_active, 1),
            d.monthly_wage,
            d.joined_at ?? new Date().toISOString().slice(0, 10),
            d.left_at ?? null,
            d.teacher_img ?? null,
          ],
        });

        // If a class_id was selected, also link this teacher as class_teacher_id on SchoolClasses
        if (d.class_id) {
          await client.execute({
            sql: `UPDATE \`SchoolClasses\` SET \`class_teacher_id\` = ? WHERE \`class_id\` = ? AND \`school_id\` = ?`,
            args: [teacherId, d.class_id, scope.schoolId],
          });
        }

        const saved = await client.execute({
          sql: `SELECT * FROM \`SchoolTeachers\` WHERE \`teacher_id\` = ? LIMIT 1`,
          args: [teacherId],
        });

        await recordTursoAudit(client, {
          schoolId: scope.schoolId,
          teacherId,
          userId: actor.supabaseAuthId,
          action: 'teacher.created',
          entityType: 'SchoolTeachers',
          entityId: teacherId,
          details: `Added teacher ${d.teacher_full_name} (${d.teacher_email})`,
        });

        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch {
        sendErr(res, 400, 'TURSO_TEACHER_CREATE_ERROR', 'Could not create teacher (verify user_id exists in school_user_info).');
      }
    }
  );

  router.patch(
    '/teachers/:teacherId',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const teacherId = String(req.params.teacherId || '').trim();
      const actor = req.tursoActor!;
      const existingRes = await client.execute({
        sql: `SELECT \`school_id\` FROM \`SchoolTeachers\` WHERE \`teacher_id\` = ? LIMIT 1`,
        args: [teacherId],
      });
      const existingSchoolId = existingRes.rows[0]?.school_id ? String(existingRes.rows[0].school_id) : null;
      if (!existingSchoolId) {
        sendErr(res, 404, 'TEACHER_NOT_FOUND', 'Teacher not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, existingSchoolId, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }

      const parsed = createTeacherSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const d = parsed.data;
      const sets: string[] = [];
      const args: Array<string | number | null> = [];
      if (d.teacher_full_name !== undefined) { sets.push('`teacher_full_name` = ?'); args.push(d.teacher_full_name); }
      if (d.teacher_email !== undefined) { sets.push('`teacher_email` = ?'); args.push(d.teacher_email.toLowerCase()); }
      if (d.teacher_contact !== undefined) { sets.push('`teacher_contact` = ?'); args.push(d.teacher_contact ?? null); }
      if (d.class_id !== undefined) { sets.push('`class_id` = ?'); args.push(d.class_id ?? null); }
      if (d.is_active !== undefined) { sets.push('`is_active` = ?'); args.push(toBit(d.is_active, 1)); }
      if (d.monthly_wage !== undefined) { sets.push('`monthly_wage` = ?'); args.push(d.monthly_wage); }
      if (d.joined_at !== undefined) { sets.push('`joined_at` = ?'); args.push(d.joined_at ?? null); }
      if (d.left_at !== undefined) { sets.push('`left_at` = ?'); args.push(d.left_at ?? null); }
      if (d.teacher_img !== undefined) { sets.push('`teacher_img` = ?'); args.push(d.teacher_img ?? null); }

      if (sets.length === 0) {
        sendErr(res, 400, 'EMPTY_UPDATE', 'No fields provided to update.');
        return;
      }
      args.push(teacherId);
      try {
        await client.execute({
          sql: `UPDATE \`SchoolTeachers\` SET ${sets.join(', ')} WHERE \`teacher_id\` = ?`,
          args,
        });
        if (d.class_id) {
          await client.execute({
            sql: `UPDATE \`SchoolClasses\` SET \`class_teacher_id\` = ? WHERE \`class_id\` = ? AND \`school_id\` = ?`,
            args: [teacherId, d.class_id, scope.schoolId],
          });
        }
        const updated = await client.execute({
          sql: `SELECT * FROM \`SchoolTeachers\` WHERE \`teacher_id\` = ? LIMIT 1`,
          args: [teacherId],
        });
        res.json({ success: true, data: updated.rows[0] ?? null });
      } catch {
        sendErr(res, 500, 'TURSO_TEACHER_UPDATE_ERROR', 'Could not update teacher.');
      }
    }
  );

  router.delete(
    '/teachers/:teacherId',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const teacherId = String(req.params.teacherId || '').trim();
      const actor = req.tursoActor!;
      const existingRes = await client.execute({
        sql: `SELECT \`school_id\` FROM \`SchoolTeachers\` WHERE \`teacher_id\` = ? LIMIT 1`,
        args: [teacherId],
      });
      const existingSchoolId = existingRes.rows[0]?.school_id ? String(existingRes.rows[0].school_id) : null;
      if (!existingSchoolId) {
        sendErr(res, 404, 'TEACHER_NOT_FOUND', 'Teacher not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, existingSchoolId, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      try {
        await client.execute({ sql: `DELETE FROM \`SchoolTeachers\` WHERE \`teacher_id\` = ?`, args: [teacherId] });
        res.json({ success: true, data: { teacher_id: teacherId } });
      } catch {
        sendErr(res, 500, 'TURSO_TEACHER_DELETE_ERROR', 'Could not delete teacher.');
      }
    }
  );

  // =========================================================================
  // 8. `StudentsBox` CRUD (Turso)
  // =========================================================================
  const createStudentSchema = z.object({
    AddNo: z.string().trim().min(1).max(80),
    StudentName: z.string().trim().min(1).max(160),
    StudentEmail: z.string().trim().email().max(160),
    FatherName: z.string().trim().max(160).nullable().optional(),
    school_id: z.string().trim().min(1),
    stn_user_id: z.string().trim().min(1),
    IsActive: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(1),
    Student_Photo_Urls: z.string().trim().max(600).nullable().optional(),
    StnState: z.string().trim().max(100).nullable().optional(),
    StnDistrict: z.string().trim().max(100).nullable().optional(),
    Stn_Class: z.string().trim().max(120).nullable().optional(),
    Stn_Dob: z.string().trim().max(40).nullable().optional(),
  });

  router.get(
    '/students',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';

      try {
        if (actor && actor.role === 'Student') {
          const r = await client.execute({
            sql: `SELECT * FROM \`StudentsBox\` WHERE \`stn_user_id\` = ? OR LOWER(\`StudentEmail\`) = ?`,
            args: [actor.supabaseAuthId, actor.email],
          });
          res.json({ success: true, data: r.rows });
          return;
        }
        const effectiveSchoolId =
          actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;

        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`StudentsBox\` WHERE \`school_id\` = ? ORDER BY rowid DESC`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`StudentsBox\` ORDER BY rowid DESC LIMIT 500`);

        res.json({ success: true, data: r.rows });
      } catch {
        sendErr(res, 500, 'TURSO_STUDENTS_READ_ERROR', 'Could not load StudentsBox.');
      }
    }
  );

  router.post(
    '/students',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = createStudentSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      const scope = assertSchoolWriteScope(actor, parsed.data.school_id, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      const d = parsed.data;
      try {
        await client.execute({
          sql: `INSERT INTO \`StudentsBox\` (
                  \`AddNo\`, \`StudentName\`, \`StudentEmail\`, \`FatherName\`, \`school_id\`, \`stn_user_id\`,
                  \`IsActive\`, \`Student_Photo_Urls\`, \`StnState\`, \`StnDistrict\`, \`Stn_Class\`, \`Stn_Dob\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            d.AddNo,
            d.StudentName,
            d.StudentEmail.toLowerCase(),
            d.FatherName ?? null,
            scope.schoolId,
            d.stn_user_id,
            toBit(d.IsActive, 1),
            d.Student_Photo_Urls ?? null,
            d.StnState ?? '',
            d.StnDistrict ?? '',
            d.Stn_Class ?? null,
            d.Stn_Dob ?? null,
          ],
        });

        const saved = await client.execute({
          sql: `SELECT * FROM \`StudentsBox\` WHERE \`AddNo\` = ? LIMIT 1`,
          args: [d.AddNo],
        });

        await recordTursoAudit(client, {
          schoolId: scope.schoolId,
          userId: actor.supabaseAuthId,
          action: 'student.created',
          entityType: 'StudentsBox',
          entityId: d.AddNo,
          details: `Enrolled student ${d.StudentName} (${d.AddNo})`,
        });

        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch (err) {
        sendErr(
          res,
          400,
          'TURSO_STUDENT_CREATE_ERROR',
          err instanceof Error && err.message.toLowerCase().includes('unique')
            ? `Admission No "${d.AddNo}" already exists.`
            : 'Could not enroll student in StudentsBox.'
        );
      }
    }
  );

  router.patch(
    '/students/:addNo',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const addNo = String(req.params.addNo || '').trim();
      const actor = req.tursoActor!;
      const existingRes = await client.execute({
        sql: `SELECT \`school_id\` FROM \`StudentsBox\` WHERE \`AddNo\` = ? LIMIT 1`,
        args: [addNo],
      });
      const existingSchoolId = existingRes.rows[0]?.school_id ? String(existingRes.rows[0].school_id) : null;
      if (!existingSchoolId) {
        sendErr(res, 404, 'STUDENT_NOT_FOUND', 'Student not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, existingSchoolId, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }

      const parsed = createStudentSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const d = parsed.data;
      const sets: string[] = [];
      const args: Array<string | number | null> = [];
      if (d.StudentName !== undefined) { sets.push('`StudentName` = ?'); args.push(d.StudentName); }
      if (d.StudentEmail !== undefined) { sets.push('`StudentEmail` = ?'); args.push(d.StudentEmail.toLowerCase()); }
      if (d.FatherName !== undefined) { sets.push('`FatherName` = ?'); args.push(d.FatherName ?? null); }
      if (d.IsActive !== undefined) { sets.push('`IsActive` = ?'); args.push(toBit(d.IsActive, 1)); }
      if (d.Student_Photo_Urls !== undefined) { sets.push('`Student_Photo_Urls` = ?'); args.push(d.Student_Photo_Urls ?? null); }
      if (d.StnState !== undefined) { sets.push('`StnState` = ?'); args.push(d.StnState ?? ''); }
      if (d.StnDistrict !== undefined) { sets.push('`StnDistrict` = ?'); args.push(d.StnDistrict ?? ''); }
      if (d.Stn_Class !== undefined) { sets.push('`Stn_Class` = ?'); args.push(d.Stn_Class ?? null); }
      if (d.Stn_Dob !== undefined) { sets.push('`Stn_Dob` = ?'); args.push(d.Stn_Dob ?? null); }

      if (sets.length === 0) {
        sendErr(res, 400, 'EMPTY_UPDATE', 'No fields provided to update.');
        return;
      }
      args.push(addNo);
      try {
        await client.execute({
          sql: `UPDATE \`StudentsBox\` SET ${sets.join(', ')} WHERE \`AddNo\` = ?`,
          args,
        });
        const updated = await client.execute({
          sql: `SELECT * FROM \`StudentsBox\` WHERE \`AddNo\` = ? LIMIT 1`,
          args: [addNo],
        });
        res.json({ success: true, data: updated.rows[0] ?? null });
      } catch {
        sendErr(res, 500, 'TURSO_STUDENT_UPDATE_ERROR', 'Could not update student.');
      }
    }
  );

  router.delete(
    '/students/:addNo',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const addNo = String(req.params.addNo || '').trim();
      const actor = req.tursoActor!;
      const existingRes = await client.execute({
        sql: `SELECT \`school_id\` FROM \`StudentsBox\` WHERE \`AddNo\` = ? LIMIT 1`,
        args: [addNo],
      });
      const existingSchoolId = existingRes.rows[0]?.school_id ? String(existingRes.rows[0].school_id) : null;
      if (!existingSchoolId) {
        sendErr(res, 404, 'STUDENT_NOT_FOUND', 'Student not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, existingSchoolId, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      try {
        await client.execute({ sql: `DELETE FROM \`StudentsBox\` WHERE \`AddNo\` = ?`, args: [addNo] });
        res.json({ success: true, data: { AddNo: addNo } });
      } catch {
        sendErr(res, 400, 'TURSO_STUDENT_DELETE_ERROR', 'Could not delete student (referenced by registrations or groups).');
      }
    }
  );

  // =========================================================================
  // 9. `SchoolWings` CRUD (Turso — uses WingDefaultLogo when wing_logo omitted)
  // =========================================================================
  const createWingSchema = z.object({
    wing_code: z.string().trim().min(2).max(60),
    wing_title: z.string().trim().min(2).max(160),
    wing_email: z.string().trim().email().max(160),
    wing_manager: z.string().trim().max(140).nullable().optional(),
    wing_convener: z.string().trim().max(140).nullable().optional(),
    wing_assistant: z.string().trim().max(140).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    wing_user_id: z.string().trim().min(1),
    wing_school_id: z.string().trim().min(1),
    isactive: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(1),
    wing_logo: z.string().trim().max(600).nullable().optional(),
  });

  router.get(
    '/wings',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';

      try {
        if (actor && actor.role === 'Wing') {
          const r = await client.execute({
            sql: `SELECT * FROM \`SchoolWings\` WHERE \`wing_user_id\` = ? OR LOWER(\`wing_email\`) = ?`,
            args: [actor.supabaseAuthId, actor.email],
          });
          res.json({
            success: true,
            data: r.rows.map((w) => ({ ...w, wing_logo: String(w.wing_logo || '').trim() || DEFAULT_WING_LOGO })),
          });
          return;
        }
        const effectiveSchoolId =
          actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;

        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`SchoolWings\` WHERE \`wing_school_id\` = ? ORDER BY rowid DESC`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`SchoolWings\` ORDER BY rowid DESC LIMIT 200`);

        res.json({
          success: true,
          data: r.rows.map((w) => ({ ...w, wing_logo: String(w.wing_logo || '').trim() || DEFAULT_WING_LOGO })),
        });
      } catch {
        sendErr(res, 500, 'TURSO_WINGS_READ_ERROR', 'Could not load SchoolWings.');
      }
    }
  );

  router.post(
    '/wings',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = createWingSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      const scope = assertSchoolWriteScope(actor, parsed.data.wing_school_id, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      const d = parsed.data;
      const wingCode = d.wing_code.toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
      const wingLogo = d.wing_logo?.trim() || DEFAULT_WING_LOGO;

      try {
        await client.execute({
          sql: `INSERT INTO \`SchoolWings\` (
                  \`wing_code\`, \`wing_title\`, \`wing_email\`, \`wing_manager\`, \`wing_convener\`,
                  \`wing_assistant\`, \`description\`, \`wing_user_id\`, \`wing_school_id\`, \`isactive\`, \`wing_logo\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            wingCode,
            d.wing_title,
            d.wing_email.toLowerCase(),
            d.wing_manager ?? null,
            d.wing_convener ?? null,
            d.wing_assistant ?? null,
            d.description ?? null,
            d.wing_user_id,
            scope.schoolId,
            toBit(d.isactive, 1),
            wingLogo,
          ],
        });

        const saved = await client.execute({
          sql: `SELECT * FROM \`SchoolWings\` WHERE \`wing_code\` = ? LIMIT 1`,
          args: [wingCode],
        });

        await recordTursoAudit(client, {
          schoolId: scope.schoolId,
          wingId: wingCode,
          userId: actor.supabaseAuthId,
          action: 'wing.created',
          entityType: 'SchoolWings',
          entityId: wingCode,
          details: `Created wing ${d.wing_title} (${wingCode}) with user ${d.wing_user_id}`,
        });

        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch (err) {
        sendErr(
          res,
          400,
          'TURSO_WING_CREATE_ERROR',
          err instanceof Error && err.message.toLowerCase().includes('unique')
            ? `Wing code "${wingCode}" already exists.`
            : 'Could not create wing in SchoolWings.'
        );
      }
    }
  );

  router.delete(
    '/wings/:wingCode',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const wingCode = String(req.params.wingCode || '').trim();
      const actor = req.tursoActor!;
      const existingRes = await client.execute({
        sql: `SELECT \`wing_school_id\` FROM \`SchoolWings\` WHERE \`wing_code\` = ? LIMIT 1`,
        args: [wingCode],
      });
      const existingSchoolId = existingRes.rows[0]?.wing_school_id ? String(existingRes.rows[0].wing_school_id) : null;
      if (!existingSchoolId) {
        sendErr(res, 404, 'WING_NOT_FOUND', 'Wing not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, existingSchoolId, ['SuperAdmin', 'School']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      try {
        await client.execute({ sql: `DELETE FROM \`SchoolWings\` WHERE \`wing_code\` = ?`, args: [wingCode] });
        res.json({ success: true, data: { wing_code: wingCode } });
      } catch {
        sendErr(res, 400, 'TURSO_WING_DELETE_ERROR', 'Could not delete wing (remove linked programmes first).');
      }
    }
  );

  // =========================================================================
  // 10. `ProgrammesBox` CRUD (Turso)
  // =========================================================================
  const createProgrammeSchema = z.object({
    program_code: z.string().trim().min(2).max(80).optional(),
    program_title: z.string().trim().min(2).max(200),
    school_id: z.string().trim().min(1),
    wing_id: z.string().trim().nullable().optional(),
    wing_code: z.string().trim().nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    out_comes: z.string().trim().max(1000).nullable().optional(),
    date: z.string().trim().max(40).nullable().optional(),
    is_approved: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(0),
    is_open_registration: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(1),
    is_group_program: z.union([z.boolean(), z.number().int().min(0).max(1)]).optional().default(0),
    venue: z.string().trim().max(160).nullable().optional(),
    category: z.string().trim().max(120).nullable().optional(),
    accademic_year: z.string().trim().max(40).nullable().optional(),
    expected_time: z.string().trim().max(120).nullable().optional(),
    collaborator: z.string().trim().max(160).nullable().optional(),
  });

  router.get(
    '/programmes',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';

      try {
        if (actor && actor.role === 'Wing' && actor.wingCode) {
          const r = await client.execute({
            sql: `SELECT * FROM \`ProgrammesBox\` WHERE \`school_id\` = ? AND (\`wing_id\` = ? OR \`wing_code\` = ?) ORDER BY rowid DESC`,
            args: [actor.schoolId ?? '', actor.wingCode, actor.wingCode],
          });
          res.json({ success: true, data: r.rows });
          return;
        }
        const effectiveSchoolId =
          actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;

        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`ProgrammesBox\` WHERE \`school_id\` = ? ORDER BY rowid DESC`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`ProgrammesBox\` ORDER BY rowid DESC LIMIT 200`);

        res.json({ success: true, data: r.rows });
      } catch {
        sendErr(res, 500, 'TURSO_PROGRAMMES_READ_ERROR', 'Could not load ProgrammesBox.');
      }
    }
  );

  router.post(
    '/programmes',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = createProgrammeSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      const scope = assertSchoolWriteScope(actor, parsed.data.school_id, ['SuperAdmin', 'School', 'Wing']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      const d = parsed.data;
      const programCode = (d.program_code?.trim() || `PRG-${crypto.randomUUID().slice(0, 8)}`).toUpperCase();
      const wingCode = actor.role === 'Wing' ? actor.wingCode : d.wing_id || d.wing_code || null;

      try {
        await client.execute({
          sql: `INSERT INTO \`ProgrammesBox\` (
                  \`program_code\`, \`program_title\`, \`school_id\`, \`wing_id\`, \`wing_code\`,
                  \`description\`, \`out_comes\`, \`date\`, \`is_approved\`, \`is_open_registration\`,
                  \`is_group_program\`, \`venue\`, \`category\`, \`accademic_year\`, \`expected_time\`, \`collaborator\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            programCode,
            d.program_title,
            scope.schoolId,
            wingCode,
            wingCode,
            d.description ?? null,
            d.out_comes ?? null,
            d.date ?? new Date().toISOString().slice(0, 10),
            actor.role === 'Wing' ? 0 : toBit(d.is_approved, 1),
            toBit(d.is_open_registration, 1),
            toBit(d.is_group_program, 0),
            d.venue ?? null,
            d.category ?? null,
            d.accademic_year ?? '2026-27',
            d.expected_time ?? null,
            d.collaborator ?? 'No Collaboration',
          ],
        });

        const saved = await client.execute({
          sql: `SELECT * FROM \`ProgrammesBox\` WHERE \`program_code\` = ? LIMIT 1`,
          args: [programCode],
        });

        await recordTursoAudit(client, {
          schoolId: scope.schoolId,
          wingId: wingCode,
          userId: actor.supabaseAuthId,
          action: 'programme.created',
          entityType: 'ProgrammesBox',
          entityId: programCode,
          details: `Created programme ${d.program_title} (${programCode})`,
        });

        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch {
        sendErr(res, 400, 'TURSO_PROGRAMME_CREATE_ERROR', 'Could not create programme in ProgrammesBox.');
      }
    }
  );

  router.patch(
    '/programmes/:programCode',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const programCode = String(req.params.programCode || '').trim();
      const actor = req.tursoActor!;
      const existingRes = await client.execute({
        sql: `SELECT \`school_id\`, \`wing_id\` FROM \`ProgrammesBox\` WHERE \`program_code\` = ? LIMIT 1`,
        args: [programCode],
      });
      const existingSchoolId = existingRes.rows[0]?.school_id ? String(existingRes.rows[0].school_id) : null;
      if (!existingSchoolId) {
        sendErr(res, 404, 'PROGRAMME_NOT_FOUND', 'Programme not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, existingSchoolId, ['SuperAdmin', 'School', 'Wing']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }

      const existingWingId = existingRes.rows[0]?.wing_id ? String(existingRes.rows[0].wing_id) : null;
      if (actor.role === 'Wing' && actor.wingCode && existingWingId !== actor.wingCode) {
        sendErr(res, 403, 'FORBIDDEN', 'Wings can only update their own programmes.');
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const allowedBitCols = [
        'is_approved', 'is_resulted', 'is_result_published', 'is_open_registration',
        'is_conducted', 'is_group_program', 'is_freezed',
      ];
      const allowedTextCols = ['program_title', 'description', 'out_comes', 'date', 'venue', 'category', 'expected_time'];
      const sets: string[] = [];
      const args: Array<string | number | null> = [];

      for (const col of allowedBitCols) {
        if (col === 'is_approved' && actor.role === 'Wing') continue;
        if (body[col] !== undefined) {
          sets.push(`\`${col}\` = ?`);
          args.push(toBit(body[col], 0));
        }
      }
      for (const col of allowedTextCols) {
        if (body[col] !== undefined) {
          sets.push(`\`${col}\` = ?`);
          args.push(body[col] === null ? null : String(body[col]));
        }
      }
      if (sets.length === 0) {
        sendErr(res, 400, 'EMPTY_UPDATE', 'No valid fields provided.');
        return;
      }
      args.push(programCode);

      try {
        await client.execute({
          sql: `UPDATE \`ProgrammesBox\` SET ${sets.join(', ')} WHERE \`program_code\` = ?`,
          args,
        });
        const updated = await client.execute({
          sql: `SELECT * FROM \`ProgrammesBox\` WHERE \`program_code\` = ? LIMIT 1`,
          args: [programCode],
        });
        res.json({ success: true, data: updated.rows[0] ?? null });
      } catch {
        sendErr(res, 500, 'TURSO_PROGRAMME_UPDATE_ERROR', 'Could not update programme.');
      }
    }
  );

  // =========================================================================
  // 11. GENERIC ALLOWLISTED ROUTES FOR ALL REMAINING TURSO TABLES
  //     (Accademic_Info, SchoolCategory, School_Venues, Expected_Times,
  //      Group_Candidate, CandidateRegistrationTable, Program_FeedBack,
  //      school_collaborators, Program_Types, School_Event_Box,
  //      school_local_db, ResultBox, Topics_Box, FeatureBox, AuditLogs)
  // =========================================================================
  router.get(
    '/records/:table',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const spec = TURSO_EXTRA_TABLES[String(req.params.table || '')];
      if (!spec) {
        sendErr(res, 404, 'UNKNOWN_TABLE', 'Requested Turso table is not allowlisted.');
        return;
      }
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';

      try {
        if (!spec.schoolIdCol) {
          const r = await client.execute(`SELECT * FROM \`${spec.table}\` ORDER BY rowid DESC LIMIT 200`);
          res.json({ success: true, data: r.rows });
          return;
        }
        const effectiveSchoolId =
          actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;

        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`${spec.table}\` WHERE \`${spec.schoolIdCol}\` = ? ORDER BY rowid DESC LIMIT 200`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`${spec.table}\` ORDER BY rowid DESC LIMIT 200`);

        res.json({ success: true, data: r.rows });
      } catch {
        sendErr(res, 500, 'TURSO_RECORDS_READ_ERROR', `Could not read ${spec.table}.`);
      }
    }
  );

  router.post(
    '/records/:table',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const spec = TURSO_EXTRA_TABLES[String(req.params.table || '')];
      if (!spec || spec.table === 'AuditLogs') {
        sendErr(res, 404, 'UNKNOWN_TABLE', 'Requested Turso table does not support direct creation.');
        return;
      }
      const actor = req.tursoActor!;
      const body = (req.body || {}) as Record<string, unknown>;

      if (spec.schoolIdCol) {
        const allowed: TursoAppRole[] =
          spec.table === 'Program_FeedBack' || spec.table === 'Topics_Box' || spec.table === 'CandidateRegistrationTable'
            ? ['SuperAdmin', 'School', 'Wing', 'Teacher', 'Student']
            : ['SuperAdmin', 'School', 'Wing'];
        const scope = assertSchoolWriteScope(
          actor,
          typeof body[spec.schoolIdCol] === 'string' ? String(body[spec.schoolIdCol]) : null,
          allowed
        );
        if (!scope.ok) {
          sendErr(res, scope.status, 'FORBIDDEN', scope.message);
          return;
        }
        body[spec.schoolIdCol] = scope.schoolId;
      } else if (actor.role !== 'SuperAdmin') {
        sendErr(res, 403, 'SUPERADMIN_ONLY', 'Only SuperAdmin can modify global platform tables.');
        return;
      }

      const id = typeof body[spec.pk] === 'string' && String(body[spec.pk]).trim()
        ? String(body[spec.pk]).trim()
        : crypto.randomUUID();
      const cols: string[] = [spec.pk];
      const vals: Array<string | number | null> = [id];

      for (const col of spec.columns) {
        if (body[col] !== undefined) {
          cols.push(col);
          if (spec.boolCols?.includes(col)) {
            vals.push(toBit(body[col], 1));
          } else if (body[col] === null) {
            vals.push(null);
          } else if (typeof body[col] === 'number') {
            vals.push(body[col]);
          } else {
            vals.push(String(body[col]));
          }
        }
      }

      const colSql = cols.map((c) => `\`${c}\``).join(', ');
      const placeholders = cols.map(() => '?').join(', ');

      try {
        await client.execute({
          sql: `INSERT INTO \`${spec.table}\` (${colSql}) VALUES (${placeholders})`,
          args: vals,
        });
        const saved = await client.execute({
          sql: `SELECT * FROM \`${spec.table}\` WHERE \`${spec.pk}\` = ? LIMIT 1`,
          args: [id],
        });
        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch {
        sendErr(res, 400, 'TURSO_RECORD_CREATE_ERROR', `Could not insert row into ${spec.table}.`);
      }
    }
  );

  router.delete(
    '/records/:table/:id',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const spec = TURSO_EXTRA_TABLES[String(req.params.table || '')];
      if (!spec || spec.table === 'AuditLogs') {
        sendErr(res, 404, 'UNKNOWN_TABLE', 'Requested Turso table does not support deletion.');
        return;
      }
      const actor = req.tursoActor!;
      const id = String(req.params.id || '').trim();

      if (spec.schoolIdCol) {
        const existing = await client.execute({
          sql: `SELECT \`${spec.schoolIdCol}\` AS sid FROM \`${spec.table}\` WHERE \`${spec.pk}\` = ? LIMIT 1`,
          args: [id],
        });
        const sid = existing.rows[0]?.sid ? String(existing.rows[0].sid) : null;
        if (!sid) {
          sendErr(res, 404, 'NOT_FOUND', 'Record not found.');
          return;
        }
        const scope = assertSchoolWriteScope(actor, sid, ['SuperAdmin', 'School', 'Wing']);
        if (!scope.ok) {
          sendErr(res, scope.status, 'FORBIDDEN', scope.message);
          return;
        }
      } else if (actor.role !== 'SuperAdmin') {
        sendErr(res, 403, 'SUPERADMIN_ONLY', 'Only SuperAdmin can delete global records.');
        return;
      }

      try {
        await client.execute({
          sql: `DELETE FROM \`${spec.table}\` WHERE \`${spec.pk}\` = ?`,
          args: [id],
        });
        res.json({ success: true, data: { [spec.pk]: id } });
      } catch {
        sendErr(res, 400, 'TURSO_RECORD_DELETE_ERROR', `Could not delete record from ${spec.table}.`);
      }
    }
  );

  // =========================================================================
  // 12. OUTREACH ANNOUNCEMENTS, SUBMISSIONS & POINTS REWARD APPROVAL
  // =========================================================================
  const createOutreachAnnouncementSchema = z.object({
    school_id: z.string().trim().min(1),
    title: z.string().trim().min(2).max(200),
    organizer: z.string().trim().max(160).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    category: z.string().trim().max(100).nullable().optional(),
    reward_points: z.coerce.number().int().min(1).max(1000).default(25),
    deadline_date: z.string().trim().max(40).nullable().optional(),
    external_link: z.string().trim().max(500).nullable().optional(),
  });

  const createOutreachSubmissionSchema = z.object({
    school_id: z.string().trim().min(1).optional(),
    announcement_id: z.string().trim().nullable().optional(),
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(2000).nullable().optional(),
    proof_url: z.string().trim().max(600).nullable().optional(),
    declared_points: z.coerce.number().int().min(1).max(1000).optional(),
  });

  const reviewOutreachSubmissionSchema = z.object({
    decision: z.enum(['approved', 'rejected']),
    awarded_points: z.coerce.number().int().min(0).max(1000).optional(),
    reviewer_notes: z.string().trim().max(600).nullable().optional(),
  });

  router.get(
    '/outreach/announcements',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
      const effectiveSchoolId =
        actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;
      try {
        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`OutReach_Announcements\` WHERE \`school_id\` = ? ORDER BY rowid DESC`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`OutReach_Announcements\` ORDER BY rowid DESC LIMIT 200`);
        res.json({ success: true, data: r.rows });
      } catch {
        sendErr(res, 500, 'OUTREACH_ANNOUNCEMENTS_READ_ERROR', 'Could not load OutReach announcements.');
      }
    }
  );

  router.post(
    '/outreach/announcements',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = createOutreachAnnouncementSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      const scope = assertSchoolWriteScope(actor, parsed.data.school_id, ['SuperAdmin', 'School', 'OutReach']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      const d = parsed.data;
      const id = crypto.randomUUID();
      try {
        await client.execute({
          sql: `INSERT INTO \`OutReach_Announcements\` (
                  \`announcement_id\`, \`school_id\`, \`title\`, \`organizer\`, \`description\`,
                  \`category\`, \`reward_points\`, \`deadline_date\`, \`external_link\`, \`is_active\`, \`created_by\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          args: [
            id,
            scope.schoolId,
            d.title,
            d.organizer ?? 'External Partner',
            d.description ?? null,
            d.category ?? 'External Programme',
            d.reward_points,
            d.deadline_date ?? null,
            d.external_link ?? null,
            actor.fullName,
          ],
        });
        const saved = await client.execute({
          sql: `SELECT * FROM \`OutReach_Announcements\` WHERE \`announcement_id\` = ? LIMIT 1`,
          args: [id],
        });
        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch {
        sendErr(res, 400, 'OUTREACH_ANNOUNCEMENT_CREATE_ERROR', 'Could not create OutReach announcement.');
      }
    }
  );

  router.get(
    '/outreach/submissions',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
      try {
        if (actor && actor.role === 'Student') {
          const r = await client.execute({
            sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`school_id\` = ? AND \`student_add_no\` = ? ORDER BY rowid DESC`,
            args: [actor.schoolId ?? '', actor.studentAddNo ?? ''],
          });
          res.json({ success: true, data: r.rows });
          return;
        }
        const effectiveSchoolId =
          actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;
        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`school_id\` = ? ORDER BY CASE \`status\` WHEN 'pending' THEN 0 ELSE 1 END, rowid DESC`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`OutReach_Submissions\` ORDER BY rowid DESC LIMIT 200`);
        res.json({ success: true, data: r.rows });
      } catch {
        sendErr(res, 500, 'OUTREACH_SUBMISSIONS_READ_ERROR', 'Could not load OutReach submissions.');
      }
    }
  );

  router.post(
    '/outreach/submissions',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = createOutreachSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      if (actor.role !== 'Student' && actor.role !== 'School' && actor.role !== 'SuperAdmin') {
        sendErr(res, 403, 'FORBIDDEN', 'Only Students can submit OutReach work.');
        return;
      }
      if (actor.role === 'Student' && (!actor.schoolId || !actor.studentAddNo)) {
        sendErr(res, 403, 'STUDENT_NOT_LINKED', 'Your student record is not linked to a school.');
        return;
      }
      const d = parsed.data;
      const schoolId = actor.role === 'Student' ? actor.schoolId! : (d.school_id || actor.schoolId || '');
      const studentAddNo = actor.studentAddNo || String((req.body as Record<string, unknown>).student_add_no || '');
      if (!schoolId || !studentAddNo) {
        sendErr(res, 400, 'MISSING_STUDENT', 'school_id and student_add_no are required.');
        return;
      }

      let declaredPoints = d.declared_points ?? 25;
      if (d.announcement_id) {
        const annRes = await client.execute({
          sql: `SELECT \`reward_points\` FROM \`OutReach_Announcements\` WHERE \`announcement_id\` = ? LIMIT 1`,
          args: [d.announcement_id],
        });
        if (annRes.rows[0]?.reward_points) {
          declaredPoints = Number(annRes.rows[0].reward_points);
        }
      }

      const id = crypto.randomUUID();
      try {
        await client.execute({
          sql: `INSERT INTO \`OutReach_Submissions\` (
                  \`submission_id\`, \`school_id\`, \`announcement_id\`, \`student_add_no\`,
                  \`student_name\`, \`class_id\`, \`title\`, \`description\`, \`proof_url\`,
                  \`status\`, \`declared_points\`, \`awarded_points\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0)`,
          args: [
            id,
            schoolId,
            d.announcement_id ?? null,
            studentAddNo,
            actor.fullName,
            actor.classId ?? null,
            d.title,
            d.description ?? null,
            d.proof_url ?? null,
            declaredPoints,
          ],
        });
        const saved = await client.execute({
          sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`submission_id\` = ? LIMIT 1`,
          args: [id],
        });
        await recordTursoAudit(client, {
          schoolId,
          userId: actor.supabaseAuthId,
          action: 'outreach.submitted',
          entityType: 'OutReach_Submissions',
          entityId: id,
          details: `Student ${studentAddNo} submitted "${d.title}" for ${declaredPoints} OutReach points.`,
        });
        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch {
        sendErr(res, 400, 'OUTREACH_SUBMISSION_CREATE_ERROR', 'Could not submit OutReach entry.');
      }
    }
  );

  router.patch(
    '/outreach/submissions/:submissionId/review',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const submissionId = String(req.params.submissionId || '').trim();
      const parsed = reviewOutreachSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      const existingRes = await client.execute({
        sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`submission_id\` = ? LIMIT 1`,
        args: [submissionId],
      });
      const sub = existingRes.rows[0] as Record<string, unknown> | undefined;
      if (!sub?.school_id) {
        sendErr(res, 404, 'SUBMISSION_NOT_FOUND', 'OutReach submission not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, String(sub.school_id), ['SuperAdmin', 'School', 'OutReach']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      if (String(sub.status) !== 'pending') {
        sendErr(res, 400, 'ALREADY_REVIEWED', 'This submission has already been reviewed.');
        return;
      }

      const d = parsed.data;
      const pointsToAward =
        d.decision === 'approved'
          ? d.awarded_points ?? Number(sub.declared_points ?? 25)
          : 0;
      const now = new Date().toISOString();

      try {
        await client.execute({
          sql: `UPDATE \`OutReach_Submissions\`
                SET \`status\` = ?, \`awarded_points\` = ?, \`reviewer_notes\` = ?, \`reviewed_by\` = ?, \`reviewed_at\` = ?
                WHERE \`submission_id\` = ?`,
          args: [d.decision, pointsToAward, d.reviewer_notes ?? null, actor.fullName, now, submissionId],
        });

        // Reward declared/awarded points directly to StudentsBox on approval!
        if (d.decision === 'approved' && pointsToAward > 0) {
          await client.execute({
            sql: `UPDATE \`StudentsBox\`
                  SET \`OutReach_Count\` = COALESCE(\`OutReach_Count\`, 0) + 1,
                      \`OutReach_Points\` = COALESCE(\`OutReach_Points\`, 0) + ?,
                      \`Grand_Total_Points\` = COALESCE(\`Grand_Total_Points\`, 0) + ?
                  WHERE \`AddNo\` = ? AND \`school_id\` = ?`,
            args: [pointsToAward, pointsToAward, String(sub.student_add_no), scope.schoolId],
          });
        }

        await recordTursoAudit(client, {
          schoolId: scope.schoolId,
          userId: actor.supabaseAuthId,
          action: `outreach.${d.decision}`,
          entityType: 'OutReach_Submissions',
          entityId: submissionId,
          details: `${d.decision.toUpperCase()} submission "${String(sub.title)}" for student ${String(sub.student_add_no)} (${pointsToAward} pts awarded).`,
        });

        const updated = await client.execute({
          sql: `SELECT * FROM \`OutReach_Submissions\` WHERE \`submission_id\` = ? LIMIT 1`,
          args: [submissionId],
        });
        res.json({ success: true, data: updated.rows[0] ?? null });
      } catch {
        sendErr(res, 500, 'OUTREACH_REVIEW_ERROR', 'Could not update OutReach submission.');
      }
    }
  );

  // =========================================================================
  // 13. TARGETED SCHOOL NOTIFICATIONS (`School_Notifications`)
  // =========================================================================
  const createNotificationSchema = z.object({
    school_id: z.string().trim().min(1),
    title: z.string().trim().min(2).max(200),
    message: z.string().trim().min(2).max(3000),
    audience: z.enum(['All', 'Teachers', 'Students', 'Wings', 'OutReach', 'School']).default('All'),
    priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
    target_class_id: z.string().trim().nullable().optional(),
  });

  router.get(
    '/notifications',
    requireAuthOrSandboxRead,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const actor = req.tursoActor;
      const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
      const effectiveSchoolId =
        actor && actor.role !== 'SuperAdmin' ? actor.schoolId : requestedSchoolId || null;
      try {
        const r = effectiveSchoolId
          ? await client.execute({
              sql: `SELECT * FROM \`School_Notifications\` WHERE \`school_id\` = ? ORDER BY rowid DESC LIMIT 100`,
              args: [effectiveSchoolId],
            })
          : await client.execute(`SELECT * FROM \`School_Notifications\` ORDER BY rowid DESC LIMIT 100`);
        res.json({ success: true, data: r.rows });
      } catch {
        sendErr(res, 500, 'NOTIFICATIONS_READ_ERROR', 'Could not load School_Notifications.');
      }
    }
  );

  router.post(
    '/notifications',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const parsed = createNotificationSchema.safeParse(req.body);
      if (!parsed.success) {
        sendZodErr(res, parsed);
        return;
      }
      const actor = req.tursoActor!;
      const scope = assertSchoolWriteScope(actor, parsed.data.school_id, [
        'SuperAdmin',
        'School',
        'Teacher',
        'Wing',
        'OutReach',
      ]);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      const d = parsed.data;
      const id = crypto.randomUUID();
      try {
        await client.execute({
          sql: `INSERT INTO \`School_Notifications\` (
                  \`notification_id\`, \`school_id\`, \`title\`, \`message\`, \`audience\`,
                  \`priority\`, \`sender_role\`, \`sender_name\`, \`sender_user_id\`, \`target_class_id\`
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            id,
            scope.schoolId,
            d.title,
            d.message,
            d.audience,
            d.priority,
            actor.role,
            actor.fullName,
            actor.supabaseAuthId,
            d.target_class_id ?? null,
          ],
        });
        const saved = await client.execute({
          sql: `SELECT * FROM \`School_Notifications\` WHERE \`notification_id\` = ? LIMIT 1`,
          args: [id],
        });
        await recordTursoAudit(client, {
          schoolId: scope.schoolId,
          userId: actor.supabaseAuthId,
          action: 'notification.created',
          entityType: 'School_Notifications',
          entityId: id,
          details: `${actor.role} posted "${d.title}" to audience: ${d.audience}.`,
        });
        res.status(201).json({ success: true, data: saved.rows[0] ?? null });
      } catch {
        sendErr(res, 400, 'NOTIFICATION_CREATE_ERROR', 'Could not create notification.');
      }
    }
  );

  router.delete(
    '/notifications/:notificationId',
    requireAuth,
    withActor,
    async (req: AuthenticatedRequest & { tursoActor?: ResolvedTursoActor }, res: Response) => {
      const id = String(req.params.notificationId || '').trim();
      const actor = req.tursoActor!;
      const existing = await client.execute({
        sql: `SELECT \`school_id\` FROM \`School_Notifications\` WHERE \`notification_id\` = ? LIMIT 1`,
        args: [id],
      });
      const sid = existing.rows[0]?.school_id ? String(existing.rows[0].school_id) : null;
      if (!sid) {
        sendErr(res, 404, 'NOT_FOUND', 'Notification not found.');
        return;
      }
      const scope = assertSchoolWriteScope(actor, sid, ['SuperAdmin', 'School', 'OutReach']);
      if (!scope.ok) {
        sendErr(res, scope.status, 'FORBIDDEN', scope.message);
        return;
      }
      await client.execute({
        sql: `DELETE FROM \`School_Notifications\` WHERE \`notification_id\` = ?`,
        args: [id],
      });
      res.json({ success: true, data: { notification_id: id } });
    }
  );

  return router;
}
