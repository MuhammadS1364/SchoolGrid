import SupaBaseClientFunction, {
  isUsingMockSupabase,
} from '../SupaBaseClient/SupaBaseClientFunction';

export const DEFAULT_WING_LOGO = '/assets/aistudio/WingDefaultLogo_285906df.png';
export const UNIVERSAL_SCHOOL_BASE_URL = 'https://ms-school-grid.vercel.app';

export interface TursoApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

export interface TursoOurSchool {
  school_id: string;
  created_at?: string;
  school_title: string;
  school_manager?: string | null;
  is_private?: number | boolean | null;
  loc_state?: string | null;
  loc_district?: string | null;
  loc_city_village?: string | null;
  local_address?: string | null;
  user_uuid?: string | null;
  schoole_gmail?: string | null;
  school_type?: string | null;
  is_approved?: number | boolean | null;
  logo_url?: string | null;
  school_base_url?: string | null;
  slug?: string;
  public_url?: string;
  wing_count?: number;
  programme_count?: number;
  about_school?: string | null;
  total_class?: number | null;
  is_computer_lab?: number | boolean | null;
  is_library?: number | boolean | null;
}

export interface TursoSchoolInfo {
  school_info_id: string;
  created_at?: string;
  school_id: string;
  total_class: number;
  primery_class_fee: number;
  seconday_class_fee: number;
  insta_id_link?: string | null;
  facebook_link?: string | null;
  youtube_link?: string | null;
  is_computer_lab: number | boolean;
  is_library: number | boolean;
  about_school?: string | null;
  school_vission?: string | null;
  school_mission?: string | null;
}

export interface TursoSchoolWing {
  wing_code: string;
  created_at?: string;
  wing_title: string;
  wing_manager?: string | null;
  wing_convener?: string | null;
  wing_assistant?: string | null;
  wing_email: string;
  wing_user_id?: string | null;
  wing_school_id: string;
  total_registrations: number;
  total_resulted: number;
  total_points: number;
  bonus_points: number;
  isactive: number | boolean;
  description?: string | null;
  wing_logo?: string | null;
}

export interface TursoTeacher {
  teacher_id: string;
  created_at?: string;
  teacher_full_name: string;
  teacher_contact?: string | null;
  teacher_email?: string | null;
  school_id: string;
  user_id?: string | null;
  class_id?: string | null;
  is_active: number | boolean;
  monthly_wage?: number | null;
  joined_at?: string | null;
  left_at?: string | null;
  teacher_img?: string | null;
}

export interface TursoStudent {
  AddNo: string;
  StudentName: string;
  StudentEmail?: string | null;
  FatherName?: string | null;
  school_id: string;
  stn_user_id?: string | null;
  Registration_Count: number;
  Resluted_Count: number;
  Total_Point: number;
  OutReach_Count: number;
  OutReach_Points: number;
  Achievements_Counts: number;
  Achievements_Points: number;
  Grand_Total_Points: number;
  IsActive: number | boolean;
  Student_Photo_Urls?: string | null;
  StnState?: string | null;
  StnDistrict?: string | null;
  Stn_Class?: string | null;
  Stn_Dob?: string | null;
}

export interface TursoClass {
  class_id: string;
  created_at?: string;
  school_id?: string | null;
  class_title: string;
  class_teacher_id?: string | null;
  total_students: number;
  sub_title: string;
  is_active: number | boolean;
}

export interface TursoProgramme {
  program_code: string;
  created_at?: string;
  program_title: string;
  school_id: string;
  wing_id?: string | null;
  wing_code?: string | null;
  description?: string | null;
  out_comes?: string | null;
  date?: string | null;
  is_approved: number | boolean;
  is_resulted: number | boolean;
  is_result_published: number | boolean;
  total_registration: number;
  is_open_registration: number | boolean;
  program_poster?: string | null;
  is_conducted: number | boolean;
  is_group_program: number | boolean;
  venue?: string | null;
  category?: string | null;
  is_freezed: number | boolean;
  accademic_year?: string | null;
  expected_time?: string | null;
  collaborator?: string | null;
}

export interface TursoUserInfoRow {
  profile_uuid: string;
  created_at?: string;
  user_uuid: string;
  full_name?: string | null;
  user_role: string;
  is_active: number | boolean;
}

export interface TursoAuditLog {
  log_id: string;
  school_id?: string | null;
  wing_id?: string | null;
  teacher_id?: string | null;
  user_id?: string | null;
  action: string;
  entity_type?: string | null;
  entity_id?: string | null;
  details?: string | null;
  created_at: string;
}

export interface TursoPublicSchoolPayload {
  school: TursoOurSchool & { slug: string; public_url: string };
  schoolInfo: TursoSchoolInfo | null;
  stats: {
    activeClasses: number;
    activeTeachers: number;
    activeStudents: number;
    activeWings: number;
  };
  wings: TursoSchoolWing[];
  programmes: TursoProgramme[];
  results: Array<Record<string, unknown>>;
  events: Array<{
    id: string;
    title: string;
    description?: string | null;
    started_at?: string | null;
    end_at?: string | null;
  }>;
  academicInfo: Record<string, unknown> | null;
  feedback: Array<{
    feedback_id: string;
    program_uuid?: string | null;
    feed_text?: string | null;
    rating_stars?: number | null;
    public_feeder_name?: string | null;
    created_at?: string;
  }>;
  features: Array<{ feature_id: string; feature_title: string }>;
}

export interface TursoSuperAdminOverview {
  schools: TursoOurSchool[];
  users: TursoUserInfoRow[];
  wings: TursoSchoolWing[];
  teachers: TursoTeacher[];
  students: TursoStudent[];
  classes: TursoClass[];
  programmes: TursoProgramme[];
  results: Array<Record<string, unknown>>;
  events: Array<Record<string, unknown>>;
  features: Array<Record<string, unknown>>;
  auditLogs: TursoAuditLog[];
}

export interface TursoOutReachAnnouncement {
  announcement_id: string;
  created_at?: string;
  school_id: string;
  title: string;
  organizer?: string | null;
  description?: string | null;
  category?: string | null;
  reward_points: number;
  deadline_date?: string | null;
  external_link?: string | null;
  is_active: number | boolean;
  created_by?: string | null;
}

export interface TursoOutReachSubmission {
  submission_id: string;
  created_at?: string;
  school_id: string;
  announcement_id?: string | null;
  student_add_no: string;
  student_name: string;
  class_id?: string | null;
  title: string;
  description?: string | null;
  proof_url?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  declared_points: number;
  awarded_points: number;
  reviewer_notes?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
}

export interface TursoNotification {
  notification_id: string;
  created_at?: string;
  school_id: string;
  title: string;
  message: string;
  audience: 'All' | 'Teachers' | 'Students' | 'Wings' | 'OutReach' | 'School';
  priority: 'normal' | 'important' | 'urgent';
  sender_role: string;
  sender_name?: string | null;
  sender_user_id?: string | null;
  target_class_id?: string | null;
}

export interface TursoPortalTeacherPayload {
  role: 'Teacher';
  school: TursoOurSchool | null;
  schoolInfo: TursoSchoolInfo | null;
  teacher: TursoTeacher | null;
  isClassTeacher: boolean;
  assignedClasses: TursoClass[];
  classStudents: TursoStudent[];
  outreachSubmissions: TursoOutReachSubmission[];
  notifications: TursoNotification[];
}

export interface TursoPortalWingPayload {
  role: 'Wing';
  school: TursoOurSchool | null;
  schoolInfo: TursoSchoolInfo | null;
  wing: TursoSchoolWing | null;
  programmes: TursoProgramme[];
  results: Array<Record<string, unknown>>;
  registrations: Array<Record<string, unknown>>;
  topics: Array<Record<string, unknown>>;
  notifications: TursoNotification[];
}

export interface TursoPortalOutReachPayload {
  role: 'OutReach';
  school: TursoOurSchool | null;
  schoolInfo: TursoSchoolInfo | null;
  officer: Record<string, unknown> | null;
  announcements: TursoOutReachAnnouncement[];
  submissions: TursoOutReachSubmission[];
  notifications: TursoNotification[];
}

export interface TursoPortalStudentPayload {
  role: 'Student';
  school: TursoOurSchool | null;
  schoolInfo: TursoSchoolInfo | null;
  student: TursoStudent | null;
  myClass: TursoClass | null;
  registrations: Array<Record<string, unknown>>;
  groups: Array<Record<string, unknown>>;
  results: Array<Record<string, unknown>>;
  openProgrammes: TursoProgramme[];
  events: Array<Record<string, unknown>>;
  outreachAnnouncements: TursoOutReachAnnouncement[];
  myOutreachSubmissions: TursoOutReachSubmission[];
  notifications: TursoNotification[];
}

export type TursoPortalPayload =
  | TursoPortalTeacherPayload
  | TursoPortalWingPayload
  | TursoPortalOutReachPayload
  | TursoPortalStudentPayload;

export function extractSchoolSlug(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/+s\//i, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildPublicSchoolLink(slugOrUrl?: string | null): string {
  const slug = extractSchoolSlug(slugOrUrl);
  return slug ? `${UNIVERSAL_SCHOOL_BASE_URL}/${slug}` : UNIVERSAL_SCHOOL_BASE_URL;
}

export function isSandboxSessionActive(): boolean {
  if (isUsingMockSupabase()) return true;
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('sandbox') === '1') return true;
  }
  return false;
}

async function getBearerToken(): Promise<string | null> {
  if (isUsingMockSupabase()) return null;
  try {
    const supabase = SupaBaseClientFunction();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function tursoRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    accessToken?: string | null;
    publicEndpoint?: boolean;
  } = {}
): Promise<{ data: T | null; error: string | null; status: number }> {
  const method = options.method ?? 'GET';
  const token = options.publicEndpoint
    ? null
    : options.accessToken !== undefined
      ? options.accessToken
      : await getBearerToken();

  let url = `/api/turso${path}`;
  if (method === 'GET' && !options.publicEndpoint && !token && isSandboxSessionActive()) {
    url += url.includes('?') ? '&sandbox=1' : '?sandbox=1';
  }

  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as TursoApiEnvelope<T> | null;
    if (!res.ok || !json?.success) {
      return {
        data: null,
        error: json?.error?.message || `Request failed (${res.status}).`,
        status: res.status,
      };
    }
    return { data: (json.data ?? null) as T | null, error: null, status: res.status };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Network error communicating with Turso API.',
      status: 0,
    };
  }
}

// =========================================================================
// Public Zero-Auth Endpoints
// =========================================================================
export function fetchTursoPublicSchools() {
  return tursoRequest<TursoOurSchool[]>('/public/schools', { publicEndpoint: true });
}

export function fetchTursoPublicSchoolBySlug(slug: string) {
  return tursoRequest<TursoPublicSchoolPayload>(
    `/public/school/${encodeURIComponent(slug)}`,
    { publicEndpoint: true }
  );
}

// =========================================================================
// Auth Resolution & Strict Self-Scoped Role Portals
// =========================================================================
export function resolveTursoAuth(accessToken: string) {
  return tursoRequest<{
    userId: string;
    email: string;
    fullName: string;
    role: string;
    dashboardPath: string;
    profileUuid: string | null;
    schoolId: string | null;
    wingCode: string | null;
    teacherId: string | null;
    studentAddNo: string | null;
    classId: string | null;
    isActive: boolean;
    source: string;
  }>('/auth/resolve', { accessToken });
}

export function fetchTursoPortalMe(role?: 'Teacher' | 'Wing' | 'Student' | 'OutReach') {
  const qs = role ? `?role=${encodeURIComponent(role)}` : '';
  return tursoRequest<TursoPortalPayload>(`/portal/me${qs}`);
}

// =========================================================================
// SuperAdmin Overview & Schools CRUD
// =========================================================================
export function fetchTursoSuperAdminOverview() {
  return tursoRequest<TursoSuperAdminOverview>('/superadmin/overview');
}

export function fetchTursoSchools() {
  return tursoRequest<TursoOurSchool[]>('/schools');
}

export function fetchTursoSchoolById(schoolId: string) {
  return tursoRequest<TursoOurSchool>(`/schools/${encodeURIComponent(schoolId)}`);
}

export function createTursoSchool(payload: Record<string, unknown>) {
  return tursoRequest<TursoOurSchool>('/schools', { method: 'POST', body: payload });
}

export function updateTursoSchool(schoolId: string, payload: Record<string, unknown>) {
  return tursoRequest<TursoOurSchool>(`/schools/${encodeURIComponent(schoolId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteTursoSchool(schoolId: string) {
  return tursoRequest<{ school_id: string }>(`/schools/${encodeURIComponent(schoolId)}`, {
    method: 'DELETE',
  });
}

// =========================================================================
// Teachers, Students, Wings, Programmes CRUD
// =========================================================================
export function fetchTursoTeachers(schoolId?: string) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<TursoTeacher[]>(`/teachers${qs}`);
}

export function createTursoTeacher(payload: Record<string, unknown>) {
  return tursoRequest<TursoTeacher>('/teachers', { method: 'POST', body: payload });
}

export function updateTursoTeacher(teacherId: string, payload: Record<string, unknown>) {
  return tursoRequest<TursoTeacher>(`/teachers/${encodeURIComponent(teacherId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteTursoTeacher(teacherId: string) {
  return tursoRequest<{ teacher_id: string }>(`/teachers/${encodeURIComponent(teacherId)}`, {
    method: 'DELETE',
  });
}

export function fetchTursoStudents(schoolId?: string) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<TursoStudent[]>(`/students${qs}`);
}

export function createTursoStudent(payload: Record<string, unknown>) {
  return tursoRequest<TursoStudent>('/students', { method: 'POST', body: payload });
}

export function updateTursoStudent(addNo: string, payload: Record<string, unknown>) {
  return tursoRequest<TursoStudent>(`/students/${encodeURIComponent(addNo)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteTursoStudent(addNo: string) {
  return tursoRequest<{ AddNo: string }>(`/students/${encodeURIComponent(addNo)}`, {
    method: 'DELETE',
  });
}

export function fetchTursoWings(schoolId?: string) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<TursoSchoolWing[]>(`/wings${qs}`);
}

export function createTursoWing(payload: Record<string, unknown>) {
  return tursoRequest<TursoSchoolWing>('/wings', { method: 'POST', body: payload });
}

export function deleteTursoWing(wingCode: string) {
  return tursoRequest<{ wing_code: string }>(`/wings/${encodeURIComponent(wingCode)}`, {
    method: 'DELETE',
  });
}

export function fetchTursoProgrammes(schoolId?: string) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<TursoProgramme[]>(`/programmes${qs}`);
}

export function createTursoProgramme(payload: Record<string, unknown>) {
  return tursoRequest<TursoProgramme>('/programmes', { method: 'POST', body: payload });
}

export function updateTursoProgramme(programCode: string, payload: Record<string, unknown>) {
  return tursoRequest<TursoProgramme>(`/programmes/${encodeURIComponent(programCode)}`, {
    method: 'PATCH',
    body: payload,
  });
}

// =========================================================================
// Generic Allowlisted Secondary Turso Tables
// =========================================================================
export type TursoSecondaryTable =
  | 'Accademic_Info'
  | 'SchoolCategory'
  | 'School_Venues'
  | 'Expected_Times'
  | 'Group_Candidate'
  | 'CandidateRegistrationTable'
  | 'Program_FeedBack'
  | 'school_collaborators'
  | 'Program_Types'
  | 'School_Event_Box'
  | 'school_local_db'
  | 'ResultBox'
  | 'Topics_Box'
  | 'FeatureBox'
  | 'AuditLogs';

export function fetchTursoTableRecords<T = Record<string, unknown>>(
  table: TursoSecondaryTable,
  schoolId?: string
) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<T[]>(`/records/${encodeURIComponent(table)}${qs}`);
}

export function createTursoTableRecord<T = Record<string, unknown>>(
  table: TursoSecondaryTable,
  payload: Record<string, unknown>
) {
  return tursoRequest<T>(`/records/${encodeURIComponent(table)}`, {
    method: 'POST',
    body: payload,
  });
}

export function deleteTursoTableRecord(table: TursoSecondaryTable, recordId: string) {
  return tursoRequest<Record<string, unknown>>(
    `/records/${encodeURIComponent(table)}/${encodeURIComponent(recordId)}`,
    { method: 'DELETE' }
  );
}

// =========================================================================
// OutReach Announcements, Submissions, Reviews & Targeted School Notifications
// =========================================================================
export function fetchTursoOutReachAnnouncements(schoolId?: string) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<TursoOutReachAnnouncement[]>(`/outreach/announcements${qs}`);
}

export function createTursoOutReachAnnouncement(payload: Record<string, unknown>) {
  return tursoRequest<TursoOutReachAnnouncement>('/outreach/announcements', {
    method: 'POST',
    body: payload,
  });
}

export function fetchTursoOutReachSubmissions(schoolId?: string) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<TursoOutReachSubmission[]>(`/outreach/submissions${qs}`);
}

export function createTursoOutReachSubmission(payload: Record<string, unknown>) {
  return tursoRequest<TursoOutReachSubmission>('/outreach/submissions', {
    method: 'POST',
    body: payload,
  });
}

export function reviewTursoOutReachSubmission(
  submissionId: string,
  payload: { decision: 'approved' | 'rejected'; awarded_points?: number; reviewer_notes?: string | null }
) {
  return tursoRequest<TursoOutReachSubmission>(
    `/outreach/submissions/${encodeURIComponent(submissionId)}/review`,
    { method: 'PATCH', body: payload }
  );
}

export function fetchTursoNotifications(schoolId?: string) {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  return tursoRequest<TursoNotification[]>(`/notifications${qs}`);
}

export function createTursoNotification(payload: {
  school_id: string;
  title: string;
  message: string;
  audience: 'All' | 'Teachers' | 'Students' | 'Wings' | 'OutReach' | 'School';
  priority?: 'normal' | 'important' | 'urgent';
  target_class_id?: string | null;
}) {
  return tursoRequest<TursoNotification>('/notifications', {
    method: 'POST',
    body: payload,
  });
}

export function deleteTursoNotification(notificationId: string) {
  return tursoRequest<{ notification_id: string }>(
    `/notifications/${encodeURIComponent(notificationId)}`,
    { method: 'DELETE' }
  );
}
