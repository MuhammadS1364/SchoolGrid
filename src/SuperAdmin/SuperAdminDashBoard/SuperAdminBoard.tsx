import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Database,
  Globe,
  GraduationCap,
  Package,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  DEFAULT_WING_LOGO,
  extractSchoolSlug,
  fetchTursoSuperAdminOverview,
  type TursoSuperAdminOverview,
} from '../../lib/services/tursoCoreClient';

type Icon = ComponentType<{ className?: string }>;
type DbTab =
  | 'schools'
  | 'users'
  | 'wings'
  | 'teachers'
  | 'students'
  | 'classes'
  | 'programmes'
  | 'auditLogs';

interface StatCardProps {
  title: string;
  value: string;
  caption: string;
  icon: Icon;
  tone?: 'default' | 'green' | 'orange' | 'blue' | 'purple';
}

const TONES: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'bg-white border-slate-200',
  green: 'bg-emerald-50/60 border-emerald-200',
  orange: 'bg-amber-50/60 border-amber-200',
  blue: 'bg-blue-50/60 border-blue-200',
  purple: 'bg-violet-50/60 border-violet-200',
};

function StatCard({ title, value, caption, icon: IconComp, tone = 'default' }: StatCardProps) {
  return (
    <div className={`rounded-xl border p-5 shadow-sm transition-shadow hover:shadow-md ${TONES[tone]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-600">{title}</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{caption}</p>
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <IconComp className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminBoard() {
  const [overview, setOverview] = useState<TursoSuperAdminOverview | null>(null);
  const [activeDbTab, setActiveDbTab] = useState<DbTab>('schools');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchTursoSuperAdminOverview();
    if (res.error || !res.data) {
      setError(res.error || 'Failed to load full Turso platform overview.');
      setOverview(null);
    } else {
      setOverview(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const schools = overview?.schools ?? [];
  const users = overview?.users ?? [];
  const wings = overview?.wings ?? [];
  const teachers = overview?.teachers ?? [];
  const students = overview?.students ?? [];
  const classes = overview?.classes ?? [];
  const programmes = overview?.programmes ?? [];
  const auditLogs = overview?.auditLogs ?? [];

  const schoolLookup = useMemo(
    () => new Map(schools.map((s) => [s.school_id, s])),
    [schools]
  );

  const stateChartData = useMemo(() => {
    const map = new Map<string, { state: string; approved: number; pending: number }>();
    schools.forEach((school) => {
      const stateName = school.loc_state?.trim() || 'Unspecified';
      const entry = map.get(stateName) ?? { state: stateName, approved: 0, pending: 0 };
      if (Boolean(school.is_approved)) {
        entry.approved += 1;
      } else {
        entry.pending += 1;
      }
      map.set(stateName, entry);
    });
    return Array.from(map.values()).sort(
      (a, b) => b.approved + b.pending - (a.approved + a.pending)
    );
  }, [schools]);

  const approvedCount = schools.filter((s) => Boolean(s.is_approved)).length;
  const pendingCount = schools.length - approvedCount;

  const primaryStats: StatCardProps[] = [
    {
      title: 'Registered Schools',
      value: schools.length.toLocaleString(),
      caption: `${approvedCount} approved · ${pendingCount} pending`,
      icon: Building2,
    },
    {
      title: 'Total Students (StudentsBox)',
      value: students.length.toLocaleString(),
      caption: 'Synced across all schools in Turso',
      icon: Users,
    },
    {
      title: 'Teachers & Faculty',
      value: teachers.length.toLocaleString(),
      caption: 'Turso SchoolTeachers directory',
      icon: GraduationCap,
    },
    {
      title: 'School Wings',
      value: wings.length.toLocaleString(),
      caption: 'Turso SchoolWings accounts',
      icon: Sparkles,
    },
  ];

  const secondaryStats: StatCardProps[] = [
    {
      title: 'Portal Users (school_user_info)',
      value: users.length.toLocaleString(),
      caption: 'SuperAdmin · School · Wing · Teacher · Student · OutReach',
      icon: ShieldCheck,
      tone: 'blue',
    },
    {
      title: 'Programmes (ProgrammesBox)',
      value: programmes.length.toLocaleString(),
      caption: 'Approved & open competitions',
      icon: Calendar,
      tone: 'green',
    },
    {
      title: 'Classes (SchoolClasses)',
      value: classes.length.toLocaleString(),
      caption: 'Active classrooms & sections',
      icon: BookOpen,
      tone: 'orange',
    },
    {
      title: 'Turso Audit Logs',
      value: auditLogs.length.toLocaleString(),
      caption: '26 active Turso tables',
      icon: Database,
      tone: 'purple',
    },
  ];

  return (
    <div className="min-h-full bg-slate-50/40">
      <div className="p-6 space-y-6">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              SuperAdmin Full Turso Database
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Platform-wide governance across all 26 Turso tables with Supabase Auth identity
              resolution.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/super-admin-dashboard/services"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Package className="h-3.5 w-3.5" />
              Plans &amp; Services
            </Link>
            <Link
              to="/super-admin-dashboard/schools"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Manage Schools
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="text-sm text-slate-500">Loading full Turso database overview...</div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {primaryStats.map((s) => (
                <StatCard key={s.title} {...s} />
              ))}
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {secondaryStats.map((s) => (
                <StatCard key={s.title} {...s} />
              ))}
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-semibold text-slate-900">
                    Schools by State &amp; Approval Status
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Live distribution from Turso OurSchools
                  </p>
                  <div className="mt-6 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stateChartData}
                        margin={{ top: 8, right: 16, bottom: 0, left: -12 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="state" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
                        <Bar dataKey="approved" name="Approved Schools" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="pending" name="Pending Approval" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-base font-semibold text-slate-900">Recent Audit Activity</h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">Latest events in Turso AuditLogs</p>
                {auditLogs.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">No audit logs recorded yet.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {auditLogs.slice(0, 6).map((log) => (
                      <li key={log.log_id} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                        <p className="font-mono text-xs font-semibold text-indigo-700">
                          {log.action}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                          {log.details || `${log.entity_type || 'record'} updated`}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-slate-400">
                          {log.created_at}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Full Turso Database Explorer */}
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Full Turso Database Explorer
                  </h2>
                  <p className="text-xs text-slate-500">
                    Inspect every core table across the entire multi-tenant platform
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'schools', label: `OurSchools (${schools.length})` },
                      { id: 'users', label: `school_user_info (${users.length})` },
                      { id: 'wings', label: `SchoolWings (${wings.length})` },
                      { id: 'teachers', label: `SchoolTeachers (${teachers.length})` },
                      { id: 'students', label: `StudentsBox (${students.length})` },
                      { id: 'classes', label: `SchoolClasses (${classes.length})` },
                      { id: 'programmes', label: `ProgrammesBox (${programmes.length})` },
                      { id: 'auditLogs', label: `AuditLogs (${auditLogs.length})` },
                    ] as Array<{ id: DbTab; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveDbTab(tab.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        activeDbTab === tab.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                {activeDbTab === 'schools' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">School Title</th>
                        <th className="px-4 py-3">Public Microsite</th>
                        <th className="px-4 py-3">Manager</th>
                        <th className="px-4 py-3">Location</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {schools.map((s) => {
                        const slug = extractSchoolSlug(s.school_base_url || s.school_title);
                        return (
                          <tr key={s.school_id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-semibold text-slate-900">{s.school_title}</td>
                            <td className="px-4 py-3">
                              <Link
                                to={`/${slug}`}
                                className="inline-flex items-center gap-1 font-mono text-indigo-700 hover:underline"
                              >
                                <Globe className="h-3 w-3" />/{slug}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-slate-600">{s.school_manager || '—'}</td>
                            <td className="px-4 py-3 text-slate-600">
                              {[s.loc_district, s.loc_state].filter(Boolean).join(', ') || '—'}
                            </td>
                            <td className="px-4 py-3 font-semibold">
                              <span className={Boolean(s.is_approved) ? 'text-emerald-700' : 'text-amber-700'}>
                                {Boolean(s.is_approved) ? 'Approved' : 'Pending'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {activeDbTab === 'users' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Full Name</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Auth User UUID</th>
                        <th className="px-4 py-3">Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => (
                        <tr key={u.profile_uuid}>
                          <td className="px-4 py-3 font-semibold text-slate-900">{u.full_name || '—'}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-indigo-700">{u.user_role}</td>
                          <td className="px-4 py-3 font-mono text-slate-600">{u.user_uuid}</td>
                          <td className="px-4 py-3 font-semibold">
                            <span className={Boolean(u.is_active) ? 'text-emerald-700' : 'text-rose-600'}>
                              {Boolean(u.is_active) ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeDbTab === 'wings' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Wing</th>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">School</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3 text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {wings.map((w) => (
                        <tr key={w.wing_code}>
                          <td className="px-4 py-3 flex items-center gap-2 font-semibold text-slate-900">
                            <img
                              src={w.wing_logo || DEFAULT_WING_LOGO}
                              alt={w.wing_title}
                              className="h-6 w-6 rounded border border-slate-200 object-contain"
                            />
                            {w.wing_title}
                          </td>
                          <td className="px-4 py-3 font-mono text-indigo-700">{w.wing_code}</td>
                          <td className="px-4 py-3 text-slate-700">
                            {schoolLookup.get(w.wing_school_id)?.school_title || w.wing_school_id}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{w.wing_email}</td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {w.total_points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeDbTab === 'teachers' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Teacher</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">School</th>
                        <th className="px-4 py-3 text-right">Wage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teachers.map((t) => (
                        <tr key={t.teacher_id}>
                          <td className="px-4 py-3 font-semibold text-slate-900">{t.teacher_full_name}</td>
                          <td className="px-4 py-3 text-slate-600">{t.teacher_email || '—'}</td>
                          <td className="px-4 py-3 text-slate-700">
                            {schoolLookup.get(t.school_id)?.school_title || t.school_id}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            ₹{Number(t.monthly_wage ?? 5500).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeDbTab === 'students' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">AddNo</th>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">School</th>
                        <th className="px-4 py-3 text-right">Grand Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((st) => (
                        <tr key={st.AddNo}>
                          <td className="px-4 py-3 font-mono font-semibold text-indigo-700">{st.AddNo}</td>
                          <td className="px-4 py-3 font-semibold text-slate-900">{st.StudentName}</td>
                          <td className="px-4 py-3 text-slate-700">
                            {schoolLookup.get(st.school_id)?.school_title || st.school_id}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {st.Grand_Total_Points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeDbTab === 'classes' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Class</th>
                        <th className="px-4 py-3">Unit</th>
                        <th className="px-4 py-3">School</th>
                        <th className="px-4 py-3 text-right">Students</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classes.map((c) => (
                        <tr key={c.class_id}>
                          <td className="px-4 py-3 font-semibold text-slate-900">{c.class_title}</td>
                          <td className="px-4 py-3 font-mono text-slate-600">{c.sub_title}</td>
                          <td className="px-4 py-3 text-slate-700">
                            {(c.school_id && schoolLookup.get(c.school_id)?.school_title) || '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{c.total_students}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeDbTab === 'programmes' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Programme</th>
                        <th className="px-4 py-3">Wing</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {programmes.map((p) => (
                        <tr key={p.program_code}>
                          <td className="px-4 py-3 font-mono font-semibold text-indigo-700">{p.program_code}</td>
                          <td className="px-4 py-3 font-semibold text-slate-900">{p.program_title}</td>
                          <td className="px-4 py-3 font-mono text-slate-600">{p.wing_code || '—'}</td>
                          <td className="px-4 py-3 font-semibold">
                            <span className={Number(p.is_approved) === 1 ? 'text-emerald-700' : 'text-amber-700'}>
                              {Number(p.is_approved) === 1 ? 'Approved' : 'Pending'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {activeDbTab === 'auditLogs' && (
                  <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Action</th>
                        <th className="px-4 py-3">Entity</th>
                        <th className="px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditLogs.map((l) => (
                        <tr key={l.log_id}>
                          <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{l.created_at}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-indigo-700">{l.action}</td>
                          <td className="px-4 py-3 text-slate-700">{l.entity_type || '—'}</td>
                          <td className="px-4 py-3 text-slate-600">{l.details || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}