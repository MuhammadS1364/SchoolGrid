import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  Compass,
  ExternalLink,
  FolderOpen,
  GraduationCap,
  HardDrive,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  DEFAULT_WING_LOGO,
  fetchTursoOutReachAnnouncements,
  fetchTursoOutReachSubmissions,
  fetchTursoSuperAdminOverview,
  fetchTursoTableRecords,
  type TursoOutReachAnnouncement,
  type TursoOutReachSubmission,
  type TursoSuperAdminOverview,
} from '../../lib/services/tursoCoreClient';
import {
  PROVISIONABLE_ROLES,
  provisionSupabaseAccountAndProfile,
  type ProvisionableRole,
} from '../../lib/auth/userProvisioning';
import { isSafeHttpUrl } from '../../lib/GooglDrive/GoogleDrive';

function useSuperAdminOverview() {
  const [data, setData] = useState<TursoSuperAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchTursoSuperAdminOverview();
    if (res.error || !res.data) {
      setError(res.error || 'Unable to load Turso platform data.');
      setData(null);
    } else {
      setData(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, reload };
}

export function SuperAdminTeachersPage() {
  const { data, loading, error } = useSuperAdminOverview();
  const schoolName = new Map((data?.schools ?? []).map((s) => [s.school_id, s.school_title]));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            All Teachers (Turso SchoolTeachers)
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Platform-wide faculty directory across every registered school.
        </p>
      </div>
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading teachers...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3">Teacher</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">School</th>
                  <th className="px-5 py-3 text-right">Monthly Wage</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.teachers ?? []).map((t) => (
                  <tr key={t.teacher_id}>
                    <td className="px-5 py-3 font-semibold text-slate-900">{t.teacher_full_name}</td>
                    <td className="px-5 py-3 text-slate-600">{t.teacher_email || '—'}</td>
                    <td className="px-5 py-3 text-slate-700">
                      {schoolName.get(t.school_id) || t.school_id}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums">
                      ₹{Number(t.monthly_wage ?? 5500).toLocaleString()}
                    </td>
                    <td className="px-5 py-3 text-xs font-semibold text-emerald-700">
                      {Boolean(t.is_active) ? 'Active' : 'Inactive'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function SuperAdminProgrammesPage() {
  const { data, loading, error } = useSuperAdminOverview();
  const schoolName = new Map((data?.schools ?? []).map((s) => [s.school_id, s.school_title]));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            All Programmes (ProgrammesBox)
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Every competition, event, and workshop hosted across SchoolGrid institutions.
        </p>
      </div>
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading programmes...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Title</th>
                  <th className="px-5 py-3">School / Wing</th>
                  <th className="px-5 py-3">Date &amp; Venue</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.programmes ?? []).map((p) => (
                  <tr key={p.program_code}>
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-700">
                      {p.program_code}
                    </td>
                    <td className="px-5 py-3 font-semibold text-slate-900">{p.program_title}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      <p className="font-medium text-slate-800">
                        {schoolName.get(p.school_id) || p.school_id}
                      </p>
                      <p className="font-mono">{p.wing_code || 'School-Wide'}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {p.date || 'TBD'} · {p.venue || 'Campus'}
                    </td>
                    <td className="px-5 py-3 text-xs font-semibold">
                      <span className={Number(p.is_approved) === 1 ? 'text-emerald-700' : 'text-amber-700'}>
                        {Number(p.is_approved) === 1 ? 'Approved' : 'Pending'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function SuperAdminWingsPage() {
  const { data, loading, error } = useSuperAdminOverview();
  const schoolName = new Map((data?.schools ?? []).map((s) => [s.school_id, s.school_title]));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            All Institutional Wings (SchoolWings)
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Every wing across all schools in Turso with default SchoolGrid crest support.
        </p>
      </div>
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      {loading ? (
        <div className="text-sm text-slate-500">Loading wings...</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(data?.wings ?? []).map((w) => (
            <article key={w.wing_code} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src={w.wing_logo || DEFAULT_WING_LOGO}
                  alt={w.wing_title}
                  className="h-11 w-11 rounded-lg border border-slate-200 object-contain p-1"
                />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-indigo-700">{w.wing_code}</p>
                  <h2 className="truncate text-sm font-bold text-slate-900">{w.wing_title}</h2>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                School: <strong>{schoolName.get(w.wing_school_id) || w.wing_school_id}</strong>
              </p>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2 font-mono text-xs">
                <span className="text-slate-500">{w.wing_email}</span>
                <span className="font-semibold text-indigo-700">{w.total_points} pts</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function SuperAdminOutReachPage() {
  const [announcements, setAnnouncements] = useState<TursoOutReachAnnouncement[]>([]);
  const [submissions, setSubmissions] = useState<TursoOutReachSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchTursoOutReachAnnouncements(), fetchTursoOutReachSubmissions()])
      .then(([a, s]) => {
        setAnnouncements(a.data ?? []);
        setSubmissions(s.data ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
          Upcoming Platform Module · Live Preview
        </p>
        <div className="mt-1 flex items-center gap-2">
          <Compass className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Platform OutReach Overview
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Cross-school external competition announcements and student point submissions.
        </p>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading OutReach platform records...</div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              External Announcements ({announcements.length})
            </h2>
            {announcements.map((a) => (
              <div key={a.announcement_id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-indigo-700">{a.category || 'External'}</span>
                  <span className="font-mono font-bold text-emerald-700">+{a.reward_points} pts</span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900">{a.title}</p>
                <p className="text-xs text-slate-500">{a.organizer || 'External Body'}</p>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Student Submissions ({submissions.length})
            </h2>
            {submissions.map((sub) => (
              <div key={sub.submission_id} className="rounded-lg border border-slate-200 p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900">{sub.title}</p>
                  <p className="text-xs text-slate-600">
                    {sub.student_name} ({sub.student_add_no})
                  </p>
                </div>
                <span className="text-xs font-semibold uppercase text-slate-700">{sub.status}</span>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}

export function SuperAdminAuditLogsPage() {
  const { data, loading, error } = useSuperAdminOverview();

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Platform Audit Logs (Turso AuditLogs)
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Complete immutable audit trail across all schools, wings, teachers, students, and OutReach
          point approvals.
        </p>
      </div>
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">School ID</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.auditLogs ?? []).map((log) => (
                  <tr key={log.log_id}>
                    <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{log.created_at}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-indigo-700">{log.action}</td>
                    <td className="px-4 py-3 text-slate-700">{log.entity_type || '—'}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{log.school_id || 'Platform'}</td>
                    <td className="px-4 py-3 text-slate-600">{log.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function SuperAdminAnalyticsPage() {
  const { data, loading } = useSuperAdminOverview();

  const chartData = (data?.schools ?? []).map((s) => ({
    name: s.school_title.slice(0, 18),
    teachers: (data?.teachers ?? []).filter((t) => t.school_id === s.school_id).length,
    students: (data?.students ?? []).filter((st) => st.school_id === s.school_id).length,
    wings: (data?.wings ?? []).filter((w) => w.wing_school_id === s.school_id).length,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Platform Analytics</h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Cross-institution growth across schools, students, faculty, and wings.
        </p>
      </div>
      {loading ? (
        <div className="text-sm text-slate-500">Loading analytics...</div>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Students, Teachers &amp; Wings by School</h2>
          <div className="mt-4 h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="students" name="Students" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="teachers" name="Teachers" fill="#059669" radius={[6, 6, 0, 0]} />
                <Bar dataKey="wings" name="Wings" fill="#d97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
}

export function SuperAdminStoragePage() {
  return <SuperAdminDriveAndStorageView mode="storage" />;
}

export function SuperAdminDriveSettingsPage() {
  return <SuperAdminDriveAndStorageView mode="drive" />;
}

function SuperAdminDriveAndStorageView({ mode }: { mode: 'storage' | 'drive' }) {
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTursoTableRecords('school_local_db')
      .then((res) => setRecords(res.data ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          {mode === 'storage' ? (
            <HardDrive className="h-5 w-5 text-indigo-600" />
          ) : (
            <FolderOpen className="h-5 w-5 text-indigo-600" />
          )}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {mode === 'storage' ? 'Platform Storage Overview' : 'Global Google Drive Settings'}
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Public anyone-with-link Google Drive files and folders persisted across all schools in
          Turso <code className="font-mono">school_local_db</code>.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Saved Drive Folders &amp; Public Links ({records.length})
          </h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading storage entries...</div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No public Drive folder links saved across schools yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((r, i) => {
              const url = String(r.url || '');
              return (
                <div key={String(r.id ?? i)} className="flex items-center justify-between gap-4 px-6 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {String(r.title || 'Drive Asset')}
                    </p>
                    <p className="truncate font-mono text-xs text-slate-500">
                      {String(r.school_id || '')} · {url || '—'}
                    </p>
                  </div>
                  {url && isSafeHttpUrl(url) && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      Open Link <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function SuperAdminUsersPage() {
  const { data, loading, error, reload } = useSuperAdminOverview();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<ProvisionableRole>('SuperAdmin');
  const [schoolId, setSchoolId] = useState('');
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || password.length < 6) return;
    setCreating(true);
    setMsg(null);
    try {
      const res = await provisionSupabaseAccountAndProfile({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        role,
        schoolId: schoolId || null,
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setMsg(
        `Created ${res.user_role} user (${res.user_uuid.slice(0, 8)}...) in Supabase Auth & Turso school_user_info.`
      );
      await reload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to provision user.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Platform Users (school_user_info)
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Provision Supabase Auth accounts paired with Turso <code className="font-mono">school_user_info</code>{' '}
          roles (SuperAdmin, School, Wing, Teacher, Student, OutReach).
        </p>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      {msg && <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">{msg}</div>}

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">Provision New Portal User</h2>
        </div>
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name *"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email *"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars) *"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ProvisionableRole)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            {PROVISIONABLE_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            value={schoolId}
            onChange={(e) => setSchoolId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">Optional School Link...</option>
            {(data?.schools ?? []).map((s) => (
              <option key={s.school_id} value={s.school_id}>
                {s.school_title}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creating}
            className="h-10 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {creating ? 'Provisioning...' : 'Create Account'}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading users...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3">Full Name</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Auth UUID</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.users ?? []).map((u) => (
                  <tr key={u.profile_uuid}>
                    <td className="px-5 py-3 font-semibold text-slate-900">{u.full_name || '—'}</td>
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-700">
                      {u.user_role}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">{u.user_uuid}</td>
                    <td className="px-5 py-3 text-xs font-semibold text-emerald-700">
                      {Boolean(u.is_active) ? 'Active' : 'Inactive'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
