import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  Compass,
  ExternalLink,
  FolderOpen,
  Globe,
  HardDrive,
  Send,
  Settings,
  Trash2,
  XCircle,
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
import { useActiveSchool } from '../SchoolContext';
import OurClassInfo from '../ClassesBox/OurClassInfo';
import {
  UNIVERSAL_SCHOOL_BASE_URL,
  createTursoNotification,
  createTursoTableRecord,
  deleteTursoNotification,
  extractSchoolSlug,
  fetchTursoNotifications,
  fetchTursoOutReachAnnouncements,
  fetchTursoOutReachSubmissions,
  fetchTursoProgrammes,
  fetchTursoStudents,
  fetchTursoTableRecords,
  fetchTursoTeachers,
  fetchTursoWings,
  reviewTursoOutReachSubmission,
  updateTursoSchool,
  type TursoAuditLog,
  type TursoNotification,
  type TursoOutReachAnnouncement,
  type TursoOutReachSubmission,
} from '../../lib/services/tursoCoreClient';
import { saveTursoSchoolInfo } from '../../lib/services/tursoSchoolData';
import { isSafeHttpUrl } from '../../lib/GooglDrive/GoogleDrive';

// ============================================================================
// 1. School Profile, Public Microsite & Classes ("School" nav item)
// ============================================================================
export function SchoolProfileAndClassesPage() {
  const { school, schoolInfo } = useActiveSchool();
  if (!school) return null;
  const slug = school.slug || extractSchoolSlug(school.school_base_url || school.school_title);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {school.school_title} — Institution Profile &amp; Classes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Public Website:{' '}
            <Link to={`/${slug}`} className="font-mono text-indigo-600 hover:underline">
              {UNIVERSAL_SCHOOL_BASE_URL}/{slug}
            </Link>
          </p>
        </div>
        <Link
          to="/school-dashboard/settings"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Settings className="h-3.5 w-3.5" />
          Edit School Settings
        </Link>
      </div>

      <section className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">Manager / Principal</p>
          <p className="mt-1 text-sm font-bold text-slate-900">{school.school_manager || '—'}</p>
          <p className="mt-0.5 text-xs text-slate-500">{school.schoole_gmail || '—'}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-500">Location</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {[school.loc_city_village, school.loc_district, school.loc_state]
              .filter(Boolean)
              .join(', ') || '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{school.local_address || 'Campus'}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-500">Vision &amp; Facilities</p>
          <p className="mt-1 text-xs text-slate-700 line-clamp-2">
            {schoolInfo?.school_vission || schoolInfo?.about_school || 'Managed in Settings'}
          </p>
        </div>
      </section>

      <OurClassInfo />
    </div>
  );
}

// ============================================================================
// 2. School OutReach (Upcoming preview + live own-school announcements & reviews)
// ============================================================================
export function SchoolOutReachPage() {
  const { school } = useActiveSchool();
  const [announcements, setAnnouncements] = useState<TursoOutReachAnnouncement[]>([]);
  const [submissions, setSubmissions] = useState<TursoOutReachSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    const [aRes, sRes] = await Promise.all([
      fetchTursoOutReachAnnouncements(school.school_id),
      fetchTursoOutReachSubmissions(school.school_id),
    ]);
    setAnnouncements(aRes.data ?? []);
    setSubmissions(sRes.data ?? []);
    setLoading(false);
  }, [school]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReview = async (sub: TursoOutReachSubmission, decision: 'approved' | 'rejected') => {
    const res = await reviewTursoOutReachSubmission(sub.submission_id, {
      decision,
      awarded_points: decision === 'approved' ? sub.declared_points : 0,
    });
    if (res.error) {
      setStatusMsg(res.error);
    } else {
      setStatusMsg(
        decision === 'approved'
          ? `Approved "${sub.title}" (+${sub.declared_points} pts credited to ${sub.student_name}).`
          : `Rejected "${sub.title}".`
      );
      await load();
    }
  };

  if (!school) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
            Upcoming Module · Early Access Preview
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            OutReach &amp; External Programmes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor external competitions beyond {school.school_title} and review student point
            submissions.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          {statusMsg}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading OutReach records...</div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">
                Active External Announcements ({announcements.length})
              </h2>
            </div>
            {announcements.length === 0 ? (
              <p className="text-sm text-slate-500">No external announcements published yet.</p>
            ) : (
              <div className="space-y-3">
                {announcements.map((a) => (
                  <article key={a.announcement_id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-indigo-700">{a.category || 'External'}</span>
                      <span className="font-mono font-bold text-emerald-700">+{a.reward_points} pts</span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-slate-900">{a.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{a.description || '—'}</p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Student Submissions ({submissions.length})
            </h2>
            {submissions.length === 0 ? (
              <p className="text-sm text-slate-500">No student OutReach submissions yet.</p>
            ) : (
              <div className="space-y-3">
                {submissions.map((sub) => (
                  <div key={sub.submission_id} className="rounded-lg border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{sub.title}</p>
                      <span className="text-xs font-semibold uppercase text-slate-600">{sub.status}</span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {sub.student_name} ({sub.student_add_no}) · {sub.declared_points} pts
                    </p>
                    {sub.status === 'pending' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleReview(sub, 'approved')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve (+{sub.declared_points} pts)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReview(sub, 'rejected')}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. School Audit Logs (Strictly own school_id only)
// ============================================================================
export function SchoolAuditLogsPage() {
  const { school } = useActiveSchool();
  const [logs, setLogs] = useState<TursoAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!school) return;
    setLoading(true);
    fetchTursoTableRecords<TursoAuditLog>('AuditLogs', school.school_id)
      .then((res) => setLogs(res.data ?? []))
      .finally(() => setLoading(false));
  }, [school]);

  if (!school) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            School Audit Logs
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Immutable activity log strictly filtered to {school.school_title} ({school.school_id}).
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No audit entries recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.log_id}>
                    <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                      {log.created_at}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-indigo-700">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {log.entity_type || '—'} {log.entity_id ? `(${log.entity_id.slice(0, 10)})` : ''}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-md truncate">
                      {log.details || '—'}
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

// ============================================================================
// 4. School Analytics (Own-school Turso charts)
// ============================================================================
export function SchoolAnalyticsPage() {
  const { school } = useActiveSchool();
  const [wingChart, setWingChart] = useState<Array<{ name: string; points: number; registrations: number }>>([]);
  const [topStudents, setTopStudents] = useState<Array<{ name: string; points: number }>>([]);
  const [counts, setCounts] = useState({ teachers: 0, students: 0, wings: 0, programmes: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!school) return;
    setLoading(true);
    Promise.all([
      fetchTursoTeachers(school.school_id),
      fetchTursoStudents(school.school_id),
      fetchTursoWings(school.school_id),
      fetchTursoProgrammes(school.school_id),
    ])
      .then(([t, s, w, p]) => {
        const teachers = t.data ?? [];
        const students = s.data ?? [];
        const wings = w.data ?? [];
        const programmes = p.data ?? [];
        setCounts({
          teachers: teachers.length,
          students: students.length,
          wings: wings.length,
          programmes: programmes.length,
        });
        setWingChart(
          wings.map((item) => ({
            name: item.wing_code,
            points: Number(item.total_points ?? 0),
            registrations: Number(item.total_registrations ?? 0),
          }))
        );
        setTopStudents(
          [...students]
            .sort((a, b) => Number(b.Grand_Total_Points ?? 0) - Number(a.Grand_Total_Points ?? 0))
            .slice(0, 6)
            .map((st) => ({
              name: st.StudentName,
              points: Number(st.Grand_Total_Points ?? 0),
            }))
        );
      })
      .finally(() => setLoading(false));
  }, [school]);

  if (!school) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">School Analytics</h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Performance metrics across {school.school_title} wings, programmes, and top students.
        </p>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Computing school analytics...</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Teachers</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{counts.teachers}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Students</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{counts.students}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Wings</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{counts.wings}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Programmes</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{counts.programmes}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">Wing Points Comparison</h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={wingChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="points" name="Wing Points" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">Top Student Grand Points</h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topStudents}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="points" name="Grand Total Points" fill="#059669" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// 5 & 6. School Storage & Drive Settings (school_local_db + Public Drive Links)
// ============================================================================
export function SchoolStoragePage() {
  return <SchoolDriveAndStorageView mode="storage" />;
}

export function SchoolDriveSettingsPage() {
  return <SchoolDriveAndStorageView mode="drive" />;
}

function SchoolDriveAndStorageView({ mode }: { mode: 'storage' | 'drive' }) {
  const { school } = useActiveSchool();
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [folderTitle, setFolderTitle] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    const res = await fetchTursoTableRecords('school_local_db', school.school_id);
    setRecords(res.data ?? []);
    setLoading(false);
  }, [school]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!school || !folderTitle.trim() || !driveUrl.trim()) return;
    setSaving(true);
    setMsg(null);
    const res = await createTursoTableRecord('school_local_db', {
      school_id: school.school_id,
      title: folderTitle.trim(),
      url: driveUrl.trim(),
      is_active: 1,
    });
    setSaving(false);
    if (res.error) {
      setMsg(res.error);
    } else {
      setFolderTitle('');
      setDriveUrl('');
      setMsg('Public Drive folder / document link saved to Turso school_local_db.');
      await load();
    }
  };

  if (!school) return null;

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
            {mode === 'storage' ? 'School Storage & Assets' : 'Drive Settings & Public Folders'}
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          All Google Drive uploads are shared with public anyone-with-link access and stored in
          Turso <code className="font-mono">school_local_db</code>.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Save Public Google Drive Folder / Document Link
        </h2>
        <form onSubmit={handleAddDocument} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="text"
            required
            value={folderTitle}
            onChange={(e) => setFolderTitle(e.target.value)}
            placeholder="Folder or Document Title *"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="url"
            required
            value={driveUrl}
            onChange={(e) => setDriveUrl(e.target.value)}
            placeholder="https://drive.google.com/..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-10 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Public Link'}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Stored Drive Folders &amp; Documents ({records.length})
          </h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading storage records...</div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No public Drive links recorded for {school.school_title} yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((rec, idx) => {
              const url = String(rec.url || '');
              return (
                <div key={String(rec.id ?? idx)} className="flex items-center justify-between gap-4 px-6 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {String(rec.title || 'School Document')}
                    </p>
                    <p className="truncate font-mono text-xs text-slate-500">{url || '—'}</p>
                  </div>
                  {url && isSafeHttpUrl(url) && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      Open Link
                      <ExternalLink className="h-3.5 w-3.5" />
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

// ============================================================================
// 7. School Settings (Edit OurSchools + school_base_url + SchoolInfo)
// ============================================================================
export function SchoolSettingsPage() {
  const { school, schoolInfo, refreshSchool } = useActiveSchool();
  const [title, setTitle] = useState('');
  const [manager, setManager] = useState('');
  const [slug, setSlug] = useState('');
  const [about, setAbout] = useState('');
  const [vision, setVision] = useState('');
  const [mission, setMission] = useState('');
  const [primaryFee, setPrimaryFee] = useState(550);
  const [secondaryFee, setSecondaryFee] = useState(750);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!school) return;
    setTitle(school.school_title || '');
    setManager(school.school_manager || '');
    setSlug(school.slug || extractSchoolSlug(school.school_base_url || school.school_title));
    setAbout(schoolInfo?.about_school || '');
    setVision(schoolInfo?.school_vission || '');
    setMission(schoolInfo?.school_mission || '');
    setPrimaryFee(schoolInfo?.primery_class_fee ?? 550);
    setSecondaryFee(schoolInfo?.seconday_class_fee ?? 750);
  }, [school, schoolInfo]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!school) return;
    setSaving(true);
    setMsg(null);
    const cleanSlug = extractSchoolSlug(slug || title);
    const res = await updateTursoSchool(school.school_id, {
      school_title: title.trim(),
      school_manager: manager.trim() || null,
      school_base_url: cleanSlug,
    });
    await saveTursoSchoolInfo(school.school_id, {
      total_class: schoolInfo?.total_class ?? 5,
      primery_class_fee: Number(primaryFee) || 550,
      seconday_class_fee: Number(secondaryFee) || 750,
      about_school: about.trim() || null,
      school_vission: vision.trim() || null,
      school_mission: mission.trim() || null,
      is_computer_lab: schoolInfo?.is_computer_lab ?? 1,
      is_library: schoolInfo?.is_library ?? 1,
    });
    setSaving(false);
    if (res.error) {
      setMsg(`Save failed: ${res.error}`);
    } else {
      setMsg('School settings & public website URL updated in Turso.');
      await refreshSchool();
    }
  };

  if (!school) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">School Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure your institution title, public website slug, fee structure, vision, and mission.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          {msg}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">School Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Principal / Manager
            </label>
            <input
              type="text"
              value={manager}
              onChange={(e) => setManager(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Public Microsite Slug (school_base_url)
            </label>
            <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden">
              <span className="bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500 border-r border-slate-200">
                {UNIVERSAL_SCHOOL_BASE_URL}/
              </span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="flex-1 px-3 py-2 font-mono text-sm focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Primary Class Fee (₹)
            </label>
            <input
              type="number"
              value={primaryFee}
              onChange={(e) => setPrimaryFee(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Secondary Class Fee (₹)
            </label>
            <input
              type="number"
              value={secondaryFee}
              onChange={(e) => setSecondaryFee(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">About School</label>
            <textarea
              rows={2}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Vision</label>
            <textarea
              rows={2}
              value={vision}
              onChange={(e) => setVision(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mission</label>
            <textarea
              rows={2}
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          <Globe className="h-4 w-4" />
          {saving ? 'Saving Settings...' : 'Save School Settings'}
        </button>
      </form>
    </div>
  );
}

// ============================================================================
// 8. School Notifications (Create & Target: Teachers, Students, Wings, OutReach, All)
// ============================================================================
export function SchoolNotificationsPage() {
  const { school } = useActiveSchool();
  const [notifications, setNotifications] = useState<TursoNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'All' | 'Teachers' | 'Students' | 'Wings' | 'OutReach'>('All');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    const res = await fetchTursoNotifications(school.school_id);
    setNotifications(res.data ?? []);
    setLoading(false);
  }, [school]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!school || !title.trim() || !message.trim()) return;
    setSaving(true);
    setStatusMsg(null);
    const res = await createTursoNotification({
      school_id: school.school_id,
      title: title.trim(),
      message: message.trim(),
      audience,
      priority,
    });
    setSaving(false);
    if (res.error) {
      setStatusMsg(`Error: ${res.error}`);
    } else {
      setTitle('');
      setMessage('');
      setStatusMsg(`Notice published for audience: ${audience}.`);
      await load();
    }
  };

  const handleDelete = async (id: string) => {
    await deleteTursoNotification(id);
    await load();
  };

  if (!school) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            School Notifications &amp; Targeted Notices
          </h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Create notices and target specific audiences within {school.school_title}: Teachers,
          Students, Wings, OutReach, or All related users.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Create Targeted Notice</h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Target Audience *
              </label>
              <select
                aria-label="Target Audience"
                value={audience}
                onChange={(e) =>
                  setAudience(
                    e.target.value as 'All' | 'Teachers' | 'Students' | 'Wings' | 'OutReach'
                  )
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="All">For All Related School Users</option>
                <option value="Teachers">For Teachers Only</option>
                <option value="Students">For Students Only</option>
                <option value="Wings">For Wings Only</option>
                <option value="OutReach">For OutReach Only</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'normal' | 'important' | 'urgent')}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Notice Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annual Sports Week Schedule"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Message *</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write clear instructions for the selected audience..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {saving ? 'Publishing...' : 'Publish Targeted Notice'}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-3">
          <h2 className="text-base font-bold text-slate-900">
            Published Notices ({notifications.length})
          </h2>
          {loading ? (
            <p className="text-sm text-slate-500">Loading notices...</p>
          ) : notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notices sent yet.</p>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <article
                  key={n.notification_id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-indigo-700">
                        Audience: {n.audience} · Priority: {n.priority.toUpperCase()} · By{' '}
                        {n.sender_role}
                      </p>
                      <h3 className="mt-0.5 text-sm font-bold text-slate-900">{n.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(n.notification_id)}
                      aria-label={`Delete ${n.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">{n.message}</p>
                  <p className="font-mono text-[11px] text-slate-400">{n.created_at}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
