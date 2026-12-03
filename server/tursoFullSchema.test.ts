import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { createClient, type Client } from '@libsql/client';
import { runMigrations } from './db/migrations';
import {
  createTursoCoreRouter,
  DEFAULT_WING_LOGO,
  UNIVERSAL_SITE_BASE_URL,
} from './routes/tursoCoreApi';
import type { TokenVerifier } from './middleware/auth';

const MOCK_TOKENS: Record<string, { supabaseAuthId: string; email: string; fullName: string }> = {
  'tok-superadmin': {
    supabaseAuthId: 'uid_superadmin_001',
    email: 'superadmin@schoolgrid.edu',
    fullName: 'SchoolGrid SuperAdmin',
  },
  'tok-school': {
    supabaseAuthId: 'uid_school_greenwood_001',
    email: 'greenwood.academy@gmail.com',
    fullName: 'Dr. Meenakshi Rao',
  },
  'tok-wing-stem': {
    supabaseAuthId: 'uid_wing_stem_001',
    email: 'wing.stem@greenwood.edu',
    fullName: 'Prof. Arvind Kulkarni',
  },
  'tok-wing-cult': {
    supabaseAuthId: 'uid_wing_cult_001',
    email: 'wing.cultural@greenwood.edu',
    fullName: 'Nandini Iyer',
  },
  'tok-teacher-class': {
    supabaseAuthId: 'uid_teacher_ananya_001',
    email: 'teacher.ananya@greenwood.edu',
    fullName: 'Ananya Sharma',
  },
  'tok-teacher-subject': {
    supabaseAuthId: 'uid_teacher_rohit_002',
    email: 'teacher.rohit@greenwood.edu',
    fullName: 'Rohit Verma',
  },
  'tok-student': {
    supabaseAuthId: 'uid_student_aarav_001',
    email: 'student.aarav@greenwood.edu',
    fullName: 'Aarav Patel',
  },
  'tok-outreach': {
    supabaseAuthId: 'uid_outreach_gw_001',
    email: 'outreach.greenwood@schoolgrid.demo',
    fullName: 'Meera Nair',
  },
};

const mockVerifier: TokenVerifier = async (token: string) => {
  const user = MOCK_TOKENS[token];
  if (!user) throw new Error('Invalid mock token');
  return user;
};

describe('Turso Full 26-Table Schema, 6-Role Isolation, Public Microsite & OutReach Points', () => {
  let client: Client;
  let server: http.Server;
  let baseUrl = '';

  async function reqJson<T = Record<string, unknown>>(
    path: string,
    options?: { method?: string; token?: string; body?: unknown }
  ): Promise<{ status: number; json: T }> {
    const res = await fetch(`${baseUrl}${path}`, {
      method: options?.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = (await res.json()) as T;
    return { status: res.status, json };
  }

  before(async () => {
    client = createClient({ url: ':memory:' });
    await runMigrations(client, { seedDemoSchool: true });

    const app = express();
    app.use(express.json());
    app.use('/api/turso', createTursoCoreRouter(client, { tokenVerifier: mockVerifier }));

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    client.close();
  });

  it('provisions all 26+ Turso application tables cleanly with foreign keys enabled', async () => {
    const res = await client.execute(
      `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name ASC`
    );
    const tables = new Set(res.rows.map((r) => String(r.name)));
    const expected = [
      'school_user_info',
      'OurSchools',
      'SchoolInfo',
      'SchoolClasses',
      'SchoolTeachers',
      'StudentsBox',
      'SchoolWings',
      'AuditLogs',
      'Accademic_Info',
      'SchoolCategory',
      'School_Venues',
      'Expected_Times',
      'Group_Candidate',
      'ProgrammesBox',
      'CandidateRegistrationTable',
      'Program_FeedBack',
      'school_collaborators',
      'Program_Types',
      'School_Event_Box',
      'school_local_db',
      'ResultBox',
      'Topics_Box',
      'FeatureBox',
      'OutReach_Officers',
      'OutReach_Announcements',
      'OutReach_Submissions',
      'School_Notifications',
    ];
    for (const tbl of expected) {
      assert.ok(tables.has(tbl), `Expected Turso table ${tbl} to exist`);
    }
  });

  it('serves zero-auth public school directory and microsite with default Wing logo & no password leak', async () => {
    const dir = await reqJson<{ success: boolean; data: Array<Record<string, unknown>> }>(
      '/api/turso/public/schools'
    );
    assert.equal(dir.status, 200);
    assert.equal(dir.json.success, true);
    assert.ok(dir.json.data.length >= 1);
    const gw = dir.json.data.find((s) => s.slug === 'greenwood-academy');
    assert.ok(gw, 'Greenwood Academy should appear in public directory');
    assert.equal(gw.public_url, `${UNIVERSAL_SITE_BASE_URL}/greenwood-academy`);

    const site = await reqJson<{
      success: boolean;
      data: {
        school: Record<string, unknown>;
        wings: Array<Record<string, unknown>>;
        programmes: Array<Record<string, unknown>>;
        results: Array<Record<string, unknown>>;
      };
    }>('/api/turso/public/school/greenwood-academy');
    assert.equal(site.status, 200);
    assert.equal(site.json.data.school.school_title, 'Greenwood International Academy');
    assert.equal(site.json.data.school.public_url, `${UNIVERSAL_SITE_BASE_URL}/greenwood-academy`);
    assert.ok(site.json.data.wings.length >= 2);
    for (const w of site.json.data.wings) {
      assert.equal(w.wing_logo, DEFAULT_WING_LOGO);
    }
    assert.ok(site.json.data.programmes.length >= 2);
    assert.ok(site.json.data.results.length >= 1);
    assert.equal(JSON.stringify(site.json).includes('user_password'), false);
  });

  it('resolves Supabase Auth JWT to exact Turso role, dashboardPath & linked school_id for all 6 roles', async () => {
    const cases: Array<[string, string, string, string | null]> = [
      ['tok-superadmin', 'SuperAdmin', '/super-admin-dashboard', null],
      ['tok-school', 'School', '/school-dashboard', 'sch_greenwood_001'],
      ['tok-wing-stem', 'Wing', '/wing-dashboard', 'sch_greenwood_001'],
      ['tok-teacher-class', 'Teacher', '/teacher-dashboard', 'sch_greenwood_001'],
      ['tok-student', 'Student', '/student-dashboard', 'sch_greenwood_001'],
      ['tok-outreach', 'OutReach', '/outreach-dashboard', 'sch_greenwood_001'],
    ];

    for (const [token, expectedRole, expectedPath, expectedSchoolId] of cases) {
      const res = await reqJson<{
        success: boolean;
        data: { role: string; dashboardPath: string; schoolId: string | null };
      }>('/api/turso/auth/resolve', { token });
      assert.equal(res.status, 200, `Failed for ${expectedRole}`);
      assert.equal(res.json.data.role, expectedRole);
      assert.equal(res.json.data.dashboardPath, expectedPath);
      assert.equal(res.json.data.schoolId, expectedSchoolId);
    }
  });

  it('enforces Teacher class-teacher vs non-class-teacher isolation on /portal/me', async () => {
    // Class teacher Ananya sees her assigned class and its 2 students + their OutReach submissions
    const classTeacher = await reqJson<{
      success: boolean;
      data: {
        isClassTeacher: boolean;
        assignedClasses: Array<Record<string, unknown>>;
        classStudents: Array<Record<string, unknown>>;
        outreachSubmissions: Array<Record<string, unknown>>;
      };
    }>('/api/turso/portal/me', { token: 'tok-teacher-class' });
    assert.equal(classTeacher.status, 200);
    assert.equal(classTeacher.json.data.isClassTeacher, true);
    assert.equal(classTeacher.json.data.assignedClasses.length, 1);
    assert.equal(classTeacher.json.data.classStudents.length, 2);
    assert.equal(classTeacher.json.data.outreachSubmissions.length, 2);

    // Non-class teacher Rohit sees zero classStudents
    const subjectTeacher = await reqJson<{
      success: boolean;
      data: {
        isClassTeacher: boolean;
        assignedClasses: Array<Record<string, unknown>>;
        classStudents: Array<Record<string, unknown>>;
      };
    }>('/api/turso/portal/me', { token: 'tok-teacher-subject' });
    assert.equal(subjectTeacher.status, 200);
    assert.equal(subjectTeacher.json.data.isClassTeacher, false);
    assert.equal(subjectTeacher.json.data.assignedClasses.length, 0);
    assert.equal(subjectTeacher.json.data.classStudents.length, 0);
  });

  it('enforces strict Wing-only isolation on /portal/me and blocks cross-wing mutations (403)', async () => {
    const stemPortal = await reqJson<{
      success: boolean;
      data: {
        wing: Record<string, unknown>;
        programmes: Array<Record<string, unknown>>;
        results: Array<Record<string, unknown>>;
      };
    }>('/api/turso/portal/me', { token: 'tok-wing-stem' });
    assert.equal(stemPortal.status, 200);
    assert.equal(stemPortal.json.data.wing.wing_code, 'GW-STEM');
    assert.equal(stemPortal.json.data.wing.wing_logo, DEFAULT_WING_LOGO);
    assert.ok(stemPortal.json.data.programmes.every((p) => p.wing_code === 'GW-STEM'));

    // STEM Wing attempting to edit Cultural Wing's programme PRG-GW-DEB02 must fail with 403
    const crossWingEdit = await reqJson<{ success: boolean }>(
      '/api/turso/programmes/PRG-GW-DEB02',
      {
        method: 'PATCH',
        token: 'tok-wing-stem',
        body: { program_title: 'Hijacked Debate' },
      }
    );
    assert.equal(crossWingEdit.status, 403);
  });

  it('approving an OutReach submission atomically rewards declared points into StudentsBox and logs audit', async () => {
    const beforeStudent = await client.execute({
      sql: `SELECT OutReach_Count, OutReach_Points, Grand_Total_Points FROM StudentsBox WHERE AddNo = 'GW-2026-001'`,
      args: [],
    });
    const beforeCount = Number(beforeStudent.rows[0].OutReach_Count);
    const beforePts = Number(beforeStudent.rows[0].OutReach_Points);
    const beforeGrand = Number(beforeStudent.rows[0].Grand_Total_Points);

    // OutReach Officer approves pending submission out_sub_001 (declared 50 pts)
    const review = await reqJson<{
      success: boolean;
      data: { status: string; awarded_points: number };
    }>('/api/turso/outreach/submissions/out_sub_001/review', {
      method: 'PATCH',
      token: 'tok-outreach',
      body: {
        decision: 'approved',
        awarded_points: 50,
        reviewer_notes: 'Verified district science fair rover demo.',
      },
    });
    assert.equal(review.status, 200);
    assert.equal(review.json.data.status, 'approved');
    assert.equal(review.json.data.awarded_points, 50);

    // Double-approval must be blocked with 400
    const repeat = await reqJson<{ success: boolean }>(
      '/api/turso/outreach/submissions/out_sub_001/review',
      {
        method: 'PATCH',
        token: 'tok-outreach',
        body: { decision: 'approved', awarded_points: 50 },
      }
    );
    assert.equal(repeat.status, 400);

    const afterStudent = await client.execute({
      sql: `SELECT OutReach_Count, OutReach_Points, Grand_Total_Points FROM StudentsBox WHERE AddNo = 'GW-2026-001'`,
      args: [],
    });
    assert.equal(Number(afterStudent.rows[0].OutReach_Count), beforeCount + 1);
    assert.equal(Number(afterStudent.rows[0].OutReach_Points), beforePts + 50);
    assert.equal(Number(afterStudent.rows[0].Grand_Total_Points), beforeGrand + 50);

    const audit = await client.execute({
      sql: `SELECT action, entity_id FROM AuditLogs WHERE action = 'outreach.approved' AND entity_id = 'out_sub_001'`,
      args: [],
    });
    assert.equal(audit.rows.length, 1);
  });

  it('creates targeted School_Notifications and blocks cross-school notification writes (403)', async () => {
    const created = await reqJson<{
      success: boolean;
      data: { notification_id: string; audience: string; sender_role: string };
    }>('/api/turso/notifications', {
      method: 'POST',
      token: 'tok-school',
      body: {
        school_id: 'sch_greenwood_001',
        title: 'Wing Coordinators Sync Meeting',
        message: 'All Wing Managers meet in Conference Room B at 3 PM.',
        audience: 'Wings',
        priority: 'important',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.audience, 'Wings');
    assert.equal(created.json.data.sender_role, 'School');

    // Cross-school attempt by School admin must fail with 403
    const crossSchool = await reqJson<{ success: boolean }>('/api/turso/notifications', {
      method: 'POST',
      token: 'tok-school',
      body: {
        school_id: 'sch_other_unauthorized',
        title: 'Unauthorized Notice',
        message: 'Should be blocked.',
        audience: 'All',
        priority: 'normal',
      },
    });
    assert.equal(crossSchool.status, 403);
  });
});
