import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Compass,
  ExternalLink,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  Send,
  Sparkles,
  Trophy,
  Users,
  X,
  XCircle,
  type LucideIcon,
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
import { useAuth } from '../lib/auth/AuthContext';
import { canAccessDashboard } from '../lib/auth/roleResolver';
import { isUsingMockSupabase } from '../lib/SupaBaseClient/SupaBaseClientFunction';
import { isSafeHttpUrl } from '../lib/GooglDrive/GoogleDrive';
import {
  DEFAULT_WING_LOGO,
  UNIVERSAL_SCHOOL_BASE_URL,
  createTursoNotification,
  createTursoOutReachAnnouncement,
  createTursoOutReachSubmission,
  createTursoProgramme,
  createTursoTableRecord,
  extractSchoolSlug,
  fetchTursoPortalMe,
  reviewTursoOutReachSubmission,
  type TursoNotification,
  type TursoOutReachAnnouncement,
  type TursoOutReachSubmission,
  type TursoPortalOutReachPayload,
  type TursoPortalPayload,
  type TursoPortalStudentPayload,
  type TursoPortalTeacherPayload,
  type TursoPortalWingPayload,
} from '../lib/services/tursoCoreClient';

export interface RolePortalPageProps {
  role: 'Wing' | 'Teacher' | 'Student' | 'OutReach';
}

interface PortalNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

function safeWingLogo(raw?: string | null): string {
  if (!raw) return DEFAULT_WING_LOGO;
  if (raw.startsWith('/assets/')) return raw;
  return isSafeHttpUrl(raw) ? raw : DEFAULT_WING_LOGO;
}

export default function RolePortalPage({ role }: RolePortalPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    user,
    role: activeRole,
    dashboardPath,
    fullName: authFullName,
    loading: authLoading,
    signOut,
  } = useAuth();
  const isSandboxPreview = searchParams.get('sandbox') === '1' || isUsingMockSupabase();

  const [portal, setPortal] = useState<TursoPortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Interactive form states
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifAudience, setNotifAudience] = useState<'Students' | 'School' | 'All'>('Students');
  const notifPriority: 'normal' | 'important' | 'urgent' = 'normal';
  const [submitting, setSubmitting] = useState(false);

  // Wing create programme form
  const [progTitle, setProgTitle] = useState('');
  const [progCategory, setProgCategory] = useState('Senior');
  const [progVenue, setProgVenue] = useState('');
  const [progDate, setProgDate] = useState('');
  const [progDesc, setProgDesc] = useState('');

  // Student OutReach submission form
  const [subTitle, setSubTitle] = useState('');
  const [subAnnouncementId, setSubAnnouncementId] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subProofUrl, setSubProofUrl] = useState('');
  const [subPoints, setSubPoints] = useState<number>(30);

  // Student category filter for All Events
  const [eventCategoryFilter, setEventCategoryFilter] = useState<string>('ALL');

  // OutReach announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annOrganizer, setAnnOrganizer] = useState('');
  const [annCategory, setAnnCategory] = useState('STEM');
  const [annRewardPoints, setAnnRewardPoints] = useState<number>(50);
  const [annDeadline, setAnnDeadline] = useState('');
  const [annLink, setAnnLink] = useState('');
  const [annDesc, setAnnDesc] = useState('');

  const loadPortal = useCallback(async () => {
    if (authLoading) return;
    setLoading(true);
    setError(null);
    const res = await fetchTursoPortalMe(role);
    if (res.error || !res.data) {
      setError(res.error || `Unable to load ${role} portal.`);
      setPortal(null);
    } else {
      setPortal(res.data);
    }
    setLoading(false);
  }, [authLoading, role]);

  useEffect(() => {
    setActiveTab('dashboard');
    setStatusMsg(null);
    void loadPortal();
  }, [loadPortal]);

  // Exact role-specific sidebar nav buttons requested
  const navItems = useMemo<PortalNavItem[]>(() => {
    if (role === 'Teacher') {
      const tp = portal?.role === 'Teacher' ? (portal as TursoPortalTeacherPayload) : null;
      const isClassTeacher = tp ? tp.isClassTeacher : true;
      const items: PortalNavItem[] = [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }];
      if (isClassTeacher) {
        items.push({ id: 'students', label: 'Students', icon: Users });
        items.push({ id: 'class', label: 'Class', icon: BookOpen });
      }
      items.push({ id: 'outreach', label: 'OutReach', icon: Compass });
      items.push({ id: 'notifications', label: 'Notifications', icon: Bell });
      return items;
    }

    if (role === 'Wing') {
      return [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'programmes', label: 'Programmes', icon: Calendar },
        { id: 'results', label: 'Results', icon: Trophy },
        { id: 'registrations', label: 'Registrations', icon: ClipboardList },
        { id: 'analytics', label: 'Analytics', icon: BarChart3 },
        { id: 'notifications', label: 'Notifications', icon: Bell },
      ];
    }

    if (role === 'Student') {
      return [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'my-programmes', label: 'My Programmes', icon: Calendar },
        { id: 'my-results', label: 'My Results', icon: Trophy },
        { id: 'registrations', label: 'Registrations', icon: ClipboardList },
        { id: 'all-events', label: 'All Events', icon: Sparkles },
        { id: 'outreach-announcements', label: 'OutReach Announcements', icon: Megaphone },
        { id: 'my-outreach', label: 'My OutReach', icon: Compass },
        { id: 'notifications', label: 'Notifications', icon: Bell },
      ];
    }

    // OutReach role
    return [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'announcements', label: 'Announcements', icon: Megaphone },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'submissions', label: 'Student Submissions', icon: Award },
    ];
  }, [role, portal]);

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Verifying session...
      </div>
    );
  }

  if (user && !canAccessDashboard(activeRole, role)) {
    return <Navigate to={dashboardPath} replace />;
  }

  if (!user && !isSandboxPreview) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const school = portal?.school ?? null;
  const schoolSlug = school
    ? school.slug || extractSchoolSlug(school.school_base_url) || extractSchoolSlug(school.school_title)
    : '';

  const teacherData = portal?.role === 'Teacher' ? (portal as TursoPortalTeacherPayload) : null;
  const wingData = portal?.role === 'Wing' ? (portal as TursoPortalWingPayload) : null;
  const studentData = portal?.role === 'Student' ? (portal as TursoPortalStudentPayload) : null;
  const outreachData = portal?.role === 'OutReach' ? (portal as TursoPortalOutReachPayload) : null;

  const displayName =
    teacherData?.teacher?.teacher_full_name ||
    wingData?.wing?.wing_title ||
    studentData?.student?.StudentName ||
    String(outreachData?.officer?.officer_name || '') ||
    authFullName ||
    `${role} Portal`;

  const displaySubtitle =
    role === 'Teacher'
      ? teacherData?.isClassTeacher
        ? 'Class Teacher'
        : 'Subject Faculty'
      : role === 'Wing'
        ? wingData?.wing?.wing_code || 'School Wing'
        : role === 'Student'
          ? studentData?.student?.AddNo
            ? `AddNo · ${studentData.student.AddNo}`
            : 'Student Portal'
          : 'OutReach Desk';

  const handlePostNotification = async (e: FormEvent) => {
    e.preventDefault();
    if (!school || !notifTitle.trim() || !notifBody.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);
    const targetClassId =
      role === 'Teacher' && notifAudience === 'Students'
        ? teacherData?.assignedClasses[0]?.class_id ?? null
        : null;
    const res = await createTursoNotification({
      school_id: school.school_id,
      title: notifTitle.trim(),
      message: notifBody.trim(),
      audience: role === 'OutReach' ? (notifAudience === 'School' ? 'All' : notifAudience) : notifAudience,
      priority: notifPriority,
      target_class_id: targetClassId,
    });
    setSubmitting(false);
    if (res.error) {
      setStatusMsg(`Notice error: ${res.error}`);
    } else {
      setNotifTitle('');
      setNotifBody('');
      setStatusMsg('Notification sent successfully.');
      await loadPortal();
    }
  };

  const handleCreateWingProgramme = async (e: FormEvent) => {
    e.preventDefault();
    if (!school || !wingData?.wing || !progTitle.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);
    const res = await createTursoProgramme({
      school_id: school.school_id,
      wing_id: wingData.wing.wing_code,
      wing_code: wingData.wing.wing_code,
      program_title: progTitle.trim(),
      category: progCategory,
      venue: progVenue.trim() || 'Campus Auditorium',
      date: progDate || null,
      description: progDesc.trim() || null,
      is_open_registration: 1,
    });
    setSubmitting(false);
    if (res.error) {
      setStatusMsg(`Could not create programme: ${res.error}`);
    } else {
      setProgTitle('');
      setProgVenue('');
      setProgDate('');
      setProgDesc('');
      setStatusMsg('Programme submitted to school schedule.');
      await loadPortal();
    }
  };

  const handleStudentRegisterProgramme = async (programCode: string, wingCode?: string | null) => {
    if (!school || !studentData?.student) return;
    setSubmitting(true);
    setStatusMsg(null);
    const res = await createTursoTableRecord('CandidateRegistrationTable', {
      school_id: school.school_id,
      program_id: programCode,
      student_id: studentData.student.AddNo,
      wing_code: wingCode || null,
      status: 'registered',
      accademic_year: '2026-27',
    });
    setSubmitting(false);
    if (res.error) {
      setStatusMsg(`Registration failed: ${res.error}`);
    } else {
      setStatusMsg(`Registered for programme ${programCode}.`);
      await loadPortal();
    }
  };

  const handleCreateStudentSubmission = async (e: FormEvent) => {
    e.preventDefault();
    if (!school || !studentData?.student || !subTitle.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);
    const res = await createTursoOutReachSubmission({
      school_id: school.school_id,
      announcement_id: subAnnouncementId || null,
      student_add_no: studentData.student.AddNo,
      student_name: studentData.student.StudentName,
      class_id: studentData.student.Stn_Class || null,
      title: subTitle.trim(),
      description: subDesc.trim() || null,
      proof_url: subProofUrl.trim() || null,
      declared_points: Number(subPoints) || 25,
    });
    setSubmitting(false);
    if (res.error) {
      setStatusMsg(`Submission error: ${res.error}`);
    } else {
      setSubTitle('');
      setSubDesc('');
      setSubProofUrl('');
      setStatusMsg('OutReach work submitted for review.');
      await loadPortal();
    }
  };

  const handleCreateOutReachAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!school || !annTitle.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);
    const res = await createTursoOutReachAnnouncement({
      school_id: school.school_id,
      title: annTitle.trim(),
      organizer: annOrganizer.trim() || null,
      category: annCategory,
      reward_points: Number(annRewardPoints) || 50,
      deadline_date: annDeadline || null,
      external_link: annLink.trim() || null,
      description: annDesc.trim() || null,
    });
    setSubmitting(false);
    if (res.error) {
      setStatusMsg(`Announcement error: ${res.error}`);
    } else {
      setAnnTitle('');
      setAnnOrganizer('');
      setAnnDeadline('');
      setAnnLink('');
      setAnnDesc('');
      setStatusMsg('External OutReach announcement published.');
      await loadPortal();
    }
  };

  const handleReviewSubmission = async (
    sub: TursoOutReachSubmission,
    decision: 'approved' | 'rejected'
  ) => {
    setSubmitting(true);
    setStatusMsg(null);
    const res = await reviewTursoOutReachSubmission(sub.submission_id, {
      decision,
      awarded_points: decision === 'approved' ? sub.declared_points : 0,
      reviewer_notes:
        decision === 'approved'
          ? `Approved by OutReach — ${sub.declared_points} pts awarded to ${sub.student_name}`
          : 'Rejected by OutReach coordinator',
    });
    setSubmitting(false);
    if (res.error) {
      setStatusMsg(`Review failed: ${res.error}`);
    } else {
      setStatusMsg(
        decision === 'approved'
          ? `Approved "${sub.title}" and awarded ${sub.declared_points} pts to ${sub.student_name}.`
          : `Marked "${sub.title}" as rejected.`
      );
      await loadPortal();
    }
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50 text-slate-900">
      {/* Mobile Drawer Backdrop */}
      {mobileNavOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        aria-label={`${role} Navigation`}
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {role === 'Wing' ? (
              <img
                src={safeWingLogo(wingData?.wing?.wing_logo)}
                alt="Wing Logo"
                className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
              <p className="truncate text-[11px] text-slate-500">{displaySubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3" aria-label="Portal sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-100 font-semibold text-slate-900'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 space-y-2">
          {school && (
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="truncate text-xs font-semibold text-slate-800">{school.school_title}</p>
              {schoolSlug && (
                <Link
                  to={`/${schoolSlug}`}
                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline"
                >
                  <Globe className="h-3 w-3" />
                  Public Website
                </Link>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                {role} Dashboard · {navItems.find((i) => i.id === activeTab)?.label ?? 'Dashboard'}
              </p>
              <p className="truncate text-xs text-slate-500">
                {school?.school_title || 'Loading school...'}
                {school?.loc_city_village ? ` · ${school.loc_city_village}` : ''}
              </p>
            </div>
          </div>
          {schoolSlug && (
            <Link
              to={`/${schoolSlug}`}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-indigo-600" />
              {UNIVERSAL_SCHOOL_BASE_URL.replace(/^https?:\/\//, '')}/{schoolSlug}
            </Link>
          )}
        </header>

        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-6xl space-y-6">
            {statusMsg && (
              <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
                <span>{statusMsg}</span>
                <button
                  type="button"
                  onClick={() => setStatusMsg(null)}
                  className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading {role} workspace from Turso...
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
                {error}
              </div>
            ) : !school ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
                <Building2 className="mx-auto h-8 w-8 text-slate-400" />
                <h2 className="text-base font-bold text-slate-900">No School Linked Yet</h2>
                <p className="text-sm text-slate-500">
                  Your account was authenticated, but no linked school record was found in Turso.
                </p>
              </div>
            ) : (
              <>
                {/* ================================================================= */}
                {/* TEACHER VIEWS                                                     */}
                {/* ================================================================= */}
                {teacherData && (
                  <>
                    {activeTab === 'dashboard' && (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Role Status</p>
                            <p className="mt-1.5 text-lg font-bold text-slate-900">
                              {teacherData.isClassTeacher ? 'Class Teacher' : 'Subject Faculty'}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {teacherData.assignedClasses[0]
                                ? `${teacherData.assignedClasses[0].class_title} (${teacherData.assignedClasses[0].sub_title})`
                                : 'No class assigned'}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Class Students</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                              {teacherData.classStudents.length}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">Scoped to assigned class</p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Class OutReach</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                              {teacherData.outreachSubmissions.length}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">Student submissions</p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">School Notices</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                              {teacherData.notifications.length}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">Active updates</p>
                          </div>
                        </div>

                        <section className="rounded-xl border border-slate-200 bg-white p-6">
                          <h2 className="text-base font-bold text-slate-900">Faculty Profile</h2>
                          <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                            <div>
                              <dt className="text-xs text-slate-500">Full Name</dt>
                              <dd className="font-semibold text-slate-900">
                                {teacherData.teacher?.teacher_full_name || '—'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs text-slate-500">Email</dt>
                              <dd className="text-slate-700">
                                {teacherData.teacher?.teacher_email || '—'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs text-slate-500">Monthly Wage · Joined</dt>
                              <dd className="font-mono text-slate-900 tabular-nums">
                                ₹{Number(teacherData.teacher?.monthly_wage ?? 5500).toLocaleString()} ·{' '}
                                {teacherData.teacher?.joined_at || '—'}
                              </dd>
                            </div>
                          </dl>
                        </section>
                      </div>
                    )}

                    {activeTab === 'students' && (
                      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div className="border-b border-slate-100 px-6 py-4">
                          <h2 className="text-base font-bold text-slate-900">
                            My Class Students ({teacherData.classStudents.length})
                          </h2>
                          <p className="text-xs text-slate-500">
                            Strictly filtered to students enrolled in your assigned class.
                          </p>
                        </div>
                        {teacherData.classStudents.length === 0 ? (
                          <div className="p-8 text-center text-sm text-slate-500">
                            No students currently assigned to your class.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500">
                                <tr>
                                  <th className="px-5 py-3">AddNo</th>
                                  <th className="px-5 py-3">Student Name</th>
                                  <th className="px-5 py-3">Father Name</th>
                                  <th className="px-5 py-3 text-right">OutReach Pts</th>
                                  <th className="px-5 py-3 text-right">Grand Points</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {teacherData.classStudents.map((st) => (
                                  <tr key={st.AddNo}>
                                    <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-700">
                                      {st.AddNo}
                                    </td>
                                    <td className="px-5 py-3 font-semibold text-slate-900">
                                      {st.StudentName}
                                    </td>
                                    <td className="px-5 py-3 text-slate-600">{st.FatherName || '—'}</td>
                                    <td className="px-5 py-3 text-right font-mono text-slate-700 tabular-nums">
                                      {st.OutReach_Points}
                                    </td>
                                    <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                      {st.Grand_Total_Points}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    )}

                    {activeTab === 'class' && (
                      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                        <h2 className="text-base font-bold text-slate-900">
                          Assigned Class Details
                        </h2>
                        {teacherData.assignedClasses.length === 0 ? (
                          <p className="text-sm text-slate-500">
                            You are not currently designated as a Class Teacher.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {teacherData.assignedClasses.map((cls) => (
                              <div
                                key={cls.class_id}
                                className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-2"
                              >
                                <div className="flex items-center justify-between">
                                  <h3 className="text-base font-bold text-slate-900">
                                    {cls.class_title}
                                  </h3>
                                  <span className="font-mono text-xs font-semibold text-indigo-700">
                                    {cls.sub_title}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600">
                                  Class ID: <code className="font-mono">{cls.class_id}</code>
                                </p>
                                <p className="text-xs text-slate-600">
                                  Enrolled Roster:{' '}
                                  <strong className="font-mono">{teacherData.classStudents.length}</strong>{' '}
                                  students (Capacity target: {cls.total_students})
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    )}

                    {activeTab === 'outreach' && (
                      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div className="border-b border-slate-100 px-6 py-4">
                          <h2 className="text-base font-bold text-slate-900">
                            My Class Students&apos; OutReach Submissions (
                            {teacherData.outreachSubmissions.length})
                          </h2>
                          <p className="text-xs text-slate-500">
                            Track external programme submissions made by students in your class.
                          </p>
                        </div>
                        {teacherData.outreachSubmissions.length === 0 ? (
                          <div className="p-8 text-center text-sm text-slate-500">
                            No OutReach submissions from your class students yet.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {teacherData.outreachSubmissions.map((sub) => (
                              <div key={sub.submission_id} className="p-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <p className="text-sm font-bold text-slate-900">{sub.title}</p>
                                  <p className="text-xs text-slate-600">
                                    {sub.student_name} ({sub.student_add_no}) · {sub.description || 'Submitted work'}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <span
                                    className={`text-xs font-semibold uppercase ${
                                      sub.status === 'approved'
                                        ? 'text-emerald-700'
                                        : sub.status === 'rejected'
                                          ? 'text-rose-700'
                                          : 'text-amber-700'
                                    }`}
                                  >
                                    {sub.status}
                                  </span>
                                  <p className="font-mono text-xs text-slate-500">
                                    {sub.status === 'approved'
                                      ? `+${sub.awarded_points} pts rewarded`
                                      : `${sub.declared_points} pts declared`}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    )}

                    {activeTab === 'notifications' && (
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                          <h2 className="text-base font-bold text-slate-900">
                            Send Notice to Students or Request to School
                          </h2>
                          <form onSubmit={handlePostNotification} className="space-y-3">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Target Recipient
                              </label>
                              <select
                                value={notifAudience}
                                onChange={(e) =>
                                  setNotifAudience(e.target.value as 'Students' | 'School')
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                              >
                                <option value="Students">My Class Students</option>
                                <option value="School">Request to School Administration</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Title *
                              </label>
                              <input
                                type="text"
                                required
                                value={notifTitle}
                                onChange={(e) => setNotifTitle(e.target.value)}
                                placeholder="e.g. Lab Practical Reminder or Supply Request"
                                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Message *
                              </label>
                              <textarea
                                rows={3}
                                required
                                value={notifBody}
                                onChange={(e) => setNotifBody(e.target.value)}
                                placeholder="Write details for your students or school office..."
                                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Send className="h-4 w-4" />
                              Send Message
                            </button>
                          </form>
                        </section>

                        <NotificationFeed notifications={teacherData.notifications} />
                      </div>
                    )}
                  </>
                )}

                {/* ================================================================= */}
                {/* WING VIEWS                                                        */}
                {/* ================================================================= */}
                {wingData && (
                  <>
                    {activeTab === 'dashboard' && (
                      <div className="space-y-6">
                        <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-4">
                            <img
                              src={safeWingLogo(wingData.wing?.wing_logo)}
                              alt={wingData.wing?.wing_title || 'Wing Emblem'}
                              className="h-14 w-14 rounded-xl border border-slate-200 bg-white object-contain p-1"
                            />
                            <div>
                              <p className="font-mono text-xs font-semibold text-indigo-600">
                                {wingData.wing?.wing_code}
                              </p>
                              <h1 className="text-xl font-bold text-slate-900">
                                {wingData.wing?.wing_title}
                              </h1>
                              <p className="text-xs text-slate-500">
                                Manager: {wingData.wing?.wing_manager || '—'} · Convener:{' '}
                                {wingData.wing?.wing_convener || '—'}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-slate-500">Wing Score</p>
                            <p className="font-mono text-2xl font-bold text-indigo-700 tabular-nums">
                              {wingData.wing?.total_points ?? 0} pts
                            </p>
                          </div>
                        </section>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Wing Programmes</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
                              {wingData.programmes.length}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Registrations</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
                              {wingData.registrations.length}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Published Results</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
                              {wingData.results.length}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">School Notices</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
                              {wingData.notifications.length}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === 'programmes' && (
                      <div className="space-y-6">
                        <section className="rounded-xl border border-slate-200 bg-white p-6">
                          <div className="mb-4 flex items-center gap-2">
                            <Plus className="h-4 w-4 text-indigo-600" />
                            <h2 className="text-base font-bold text-slate-900">
                              Announce Wing Programme
                            </h2>
                          </div>
                          <form
                            onSubmit={handleCreateWingProgramme}
                            className="grid grid-cols-1 gap-3 md:grid-cols-2"
                          >
                            <input
                              type="text"
                              required
                              value={progTitle}
                              onChange={(e) => setProgTitle(e.target.value)}
                              placeholder="Programme Title *"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <input
                              type="text"
                              value={progCategory}
                              onChange={(e) => setProgCategory(e.target.value)}
                              placeholder="Category (e.g. Senior, Junior)"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <input
                              type="text"
                              value={progVenue}
                              onChange={(e) => setProgVenue(e.target.value)}
                              placeholder="Venue"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <input
                              type="date"
                              value={progDate}
                              onChange={(e) => setProgDate(e.target.value)}
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <textarea
                              rows={2}
                              value={progDesc}
                              onChange={(e) => setProgDesc(e.target.value)}
                              placeholder="Programme rules & outcomes..."
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm md:col-span-2"
                            />
                            <div className="md:col-span-2">
                              <button
                                type="submit"
                                disabled={submitting}
                                className="h-10 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                              >
                                Create Wing Programme
                              </button>
                            </div>
                          </form>
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                          <div className="border-b border-slate-100 px-6 py-4">
                            <h2 className="text-base font-bold text-slate-900">
                              My Wing Programmes ({wingData.programmes.length})
                            </h2>
                          </div>
                          <div className="divide-y divide-slate-100">
                            {wingData.programmes.map((p) => (
                              <div key={p.program_code} className="p-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <p className="font-mono text-xs text-indigo-700">
                                    {p.program_code} · {p.category || 'General'}
                                  </p>
                                  <p className="text-sm font-bold text-slate-900">{p.program_title}</p>
                                  <p className="text-xs text-slate-500">
                                    {p.venue || 'Campus'} · {p.date || 'TBD'}
                                  </p>
                                </div>
                                <div className="text-right text-xs">
                                  <p className="font-semibold text-emerald-700">
                                    {Number(p.is_approved) === 1 ? 'Approved' : 'Pending Approval'}
                                  </p>
                                  <p className="font-mono text-slate-500">
                                    {p.total_registration} registered
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      </div>
                    )}

                    {activeTab === 'results' && (
                      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                        <h2 className="text-base font-bold text-slate-900">
                          Wing Results ({wingData.results.length})
                        </h2>
                        {wingData.results.length === 0 ? (
                          <p className="text-sm text-slate-500">No results published for this wing yet.</p>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {wingData.results.map((r, i) => (
                              <div key={String(r.result_id ?? i)} className="rounded-xl border border-slate-200 p-4 space-y-2">
                                <p className="font-mono text-xs font-semibold text-indigo-700">
                                  {String(r.program_id || 'Programme')} · {String(r.accademic_year || '')}
                                </p>
                                <p className="text-xs text-slate-700">
                                  1st: <strong>{String(r.first_id || '—')}</strong> ({Number(r.first_points ?? 0)} pts)
                                </p>
                                <p className="text-xs text-slate-700">
                                  2nd: <strong>{String(r.second_id || '—')}</strong> ({Number(r.second_points ?? 0)} pts)
                                </p>
                                <p className="text-xs text-slate-700">
                                  3rd: <strong>{String(r.third_id || '—')}</strong> ({Number(r.third_points ?? 0)} pts)
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    )}

                    {activeTab === 'registrations' && (
                      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div className="border-b border-slate-100 px-6 py-4">
                          <h2 className="text-base font-bold text-slate-900">
                            Wing Registrations ({wingData.registrations.length})
                          </h2>
                        </div>
                        {wingData.registrations.length === 0 ? (
                          <div className="p-8 text-center text-sm text-slate-500">
                            No student registrations recorded for this wing yet.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500">
                                <tr>
                                  <th className="px-5 py-3">Reg ID</th>
                                  <th className="px-5 py-3">Programme</th>
                                  <th className="px-5 py-3">Student AddNo</th>
                                  <th className="px-5 py-3">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {wingData.registrations.map((reg, i) => (
                                  <tr key={String(reg.reg_id ?? i)}>
                                    <td className="px-5 py-3 font-mono text-xs text-slate-600">
                                      {String(reg.reg_id || '—').slice(0, 12)}
                                    </td>
                                    <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-700">
                                      {String(reg.program_id || '—')}
                                    </td>
                                    <td className="px-5 py-3 font-mono text-xs text-slate-900">
                                      {String(reg.student_id || '—')}
                                    </td>
                                    <td className="px-5 py-3 text-xs font-semibold text-emerald-700 uppercase">
                                      {String(reg.status || 'registered')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    )}

                    {activeTab === 'analytics' && (
                      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-bold text-slate-900">
                            Wing Analytics ({wingData.wing?.wing_title})
                          </h2>
                          <p className="text-xs text-slate-500">
                            Registration volume across programmes managed exclusively by this wing.
                          </p>
                        </div>
                        <div className="h-72 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={wingData.programmes.map((p) => ({
                                name: p.program_title.slice(0, 22),
                                registrations: Number(p.total_registration ?? 0),
                              }))}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                              <Tooltip />
                              <Bar dataKey="registrations" name="Registrations" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}

                    {activeTab === 'notifications' && (
                      <NotificationFeed notifications={wingData.notifications} />
                    )}
                  </>
                )}

                {/* ================================================================= */}
                {/* STUDENT VIEWS                                                     */}
                {/* ================================================================= */}
                {studentData && (
                  <>
                    {activeTab === 'dashboard' && (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Grand Total Points</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
                              {studentData.student?.Grand_Total_Points ?? 0}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">OutReach Points</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                              {studentData.student?.OutReach_Points ?? 0}
                            </p>
                            <p className="text-xs text-slate-500">
                              {studentData.student?.OutReach_Count ?? 0} approved
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">My Class</p>
                            <p className="mt-1.5 text-base font-bold text-slate-900">
                              {studentData.myClass
                                ? `${studentData.myClass.class_title} (${studentData.myClass.sub_title})`
                                : studentData.student?.Stn_Class || 'Not Assigned'}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Registrations</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                              {studentData.registrations.length}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                          <section className="rounded-xl border border-slate-200 bg-white p-6">
                            <h2 className="text-base font-bold text-slate-900">Student Profile</h2>
                            <dl className="mt-4 divide-y divide-slate-100 text-sm">
                              <div className="flex justify-between py-2">
                                <dt className="text-slate-500">Admission No</dt>
                                <dd className="font-mono font-semibold text-slate-900">
                                  {studentData.student?.AddNo || '—'}
                                </dd>
                              </div>
                              <div className="flex justify-between py-2">
                                <dt className="text-slate-500">Father&apos;s Name</dt>
                                <dd className="text-slate-900">
                                  {studentData.student?.FatherName || '—'}
                                </dd>
                              </div>
                              <div className="flex justify-between py-2">
                                <dt className="text-slate-500">Location</dt>
                                <dd className="text-slate-900">
                                  {[studentData.student?.StnDistrict, studentData.student?.StnState]
                                    .filter(Boolean)
                                    .join(', ') || '—'}
                                </dd>
                              </div>
                            </dl>
                          </section>

                          <NotificationFeed notifications={studentData.notifications.slice(0, 4)} />
                        </div>
                      </div>
                    )}

                    {activeTab === 'my-programmes' && (
                      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div className="border-b border-slate-100 px-6 py-4">
                          <h2 className="text-base font-bold text-slate-900">
                            My Registered Programmes ({studentData.registrations.length})
                          </h2>
                        </div>
                        {studentData.registrations.length === 0 ? (
                          <div className="p-8 text-center text-sm text-slate-500">
                            You have not registered for any programmes yet. Explore &ldquo;All Events&rdquo;.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {studentData.registrations.map((reg, i) => (
                              <div key={String(reg.reg_id ?? i)} className="p-5 flex items-center justify-between">
                                <div>
                                  <p className="font-mono text-xs font-semibold text-indigo-700">
                                    {String(reg.program_id || 'Programme')}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    Wing: {String(reg.wing_code || 'School')} · Academic Year:{' '}
                                    {String(reg.accademic_year || '2026-27')}
                                  </p>
                                </div>
                                <span className="text-xs font-semibold uppercase text-emerald-700">
                                  {String(reg.status || 'registered')}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    )}

                    {activeTab === 'my-results' && (
                      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                        <h2 className="text-base font-bold text-slate-900">
                          My Published Results ({studentData.results.length})
                        </h2>
                        {studentData.results.length === 0 ? (
                          <p className="text-sm text-slate-500">No published results linked to your AddNo yet.</p>
                        ) : (
                          <div className="space-y-3">
                            {studentData.results.map((r, i) => {
                              const addNo = studentData.student?.AddNo;
                              const place =
                                r.first_id === addNo
                                  ? `1st Place (+${Number(r.first_points ?? 0)} pts)`
                                  : r.second_id === addNo
                                    ? `2nd Place (+${Number(r.second_points ?? 0)} pts)`
                                    : `3rd Place (+${Number(r.third_points ?? 0)} pts)`;
                              return (
                                <div key={String(r.result_id ?? i)} className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 flex items-center justify-between">
                                  <div>
                                    <p className="font-mono text-xs font-semibold text-indigo-700">
                                      {String(r.program_id)}
                                    </p>
                                    <p className="text-sm font-bold text-slate-900">{place}</p>
                                  </div>
                                  <Trophy className="h-5 w-5 text-emerald-600" />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    )}

                    {activeTab === 'registrations' && (
                      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                        <h2 className="text-base font-bold text-slate-900">
                          Open Programme Registrations ({studentData.openProgrammes.length})
                        </h2>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          {studentData.openProgrammes.map((prog) => {
                            const alreadyReg = studentData.registrations.some(
                              (r) => String(r.program_id) === prog.program_code
                            );
                            return (
                              <div key={prog.program_code} className="rounded-xl border border-slate-200 p-5 space-y-3">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-mono font-semibold text-indigo-700">
                                    {prog.program_code}
                                  </span>
                                  <span className="text-slate-500">{prog.category || 'Open'}</span>
                                </div>
                                <h3 className="text-sm font-bold text-slate-900">{prog.program_title}</h3>
                                {prog.description && (
                                  <p className="text-xs text-slate-600">{prog.description}</p>
                                )}
                                <button
                                  type="button"
                                  disabled={alreadyReg || submitting}
                                  onClick={() =>
                                    void handleStudentRegisterProgramme(prog.program_code, prog.wing_code)
                                  }
                                  className="h-9 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-600 cursor-pointer"
                                >
                                  {alreadyReg ? 'Already Registered' : 'Register Now'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {activeTab === 'all-events' && (
                      <div className="space-y-6">
                        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <h2 className="text-base font-bold text-slate-900">
                                All School Wing Events &amp; Programmes
                              </h2>
                              <p className="text-xs text-slate-500">
                                Announced by {school.school_title} wings — filter by category.
                              </p>
                            </div>
                            <select
                              aria-label="Filter events by category"
                              value={eventCategoryFilter}
                              onChange={(e) => setEventCategoryFilter(e.target.value)}
                              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium"
                            >
                              <option value="ALL">All Categories</option>
                              {Array.from(
                                new Set(
                                  studentData.openProgrammes
                                    .map((p) => p.category)
                                    .filter((c): c is string => Boolean(c))
                                )
                              ).map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {studentData.openProgrammes
                              .filter(
                                (p) =>
                                  eventCategoryFilter === 'ALL' ||
                                  p.category === eventCategoryFilter
                              )
                              .map((p) => (
                                <div key={p.program_code} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                                  <p className="font-mono text-xs text-indigo-700">
                                    {p.wing_code || 'WING'} · {p.category || 'All'}
                                  </p>
                                  <h3 className="text-sm font-bold text-slate-900">{p.program_title}</h3>
                                  <p className="text-xs text-slate-600">{p.description || 'School wing event'}</p>
                                  <p className="text-xs text-slate-500">
                                    {p.venue || 'Campus'} · {p.date || 'Upcoming'}
                                  </p>
                                </div>
                              ))}
                          </div>
                        </section>

                        {studentData.events.length > 0 && (
                          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                            <h3 className="text-sm font-bold text-slate-900">Campus Festivals &amp; Events</h3>
                            {studentData.events.map((ev, i) => (
                              <div key={String(ev.id ?? i)} className="rounded-lg bg-slate-50 p-4">
                                <p className="text-sm font-bold text-slate-900">{String(ev.title || '')}</p>
                                <p className="text-xs text-slate-600">{String(ev.description || '')}</p>
                              </div>
                            ))}
                          </section>
                        )}
                      </div>
                    )}

                    {activeTab === 'outreach-announcements' && (
                      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                        <h2 className="text-base font-bold text-slate-900">
                          OutReach Announcements ({studentData.outreachAnnouncements.length})
                        </h2>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          {studentData.outreachAnnouncements.map((ann) => (
                            <article key={ann.announcement_id} className="rounded-xl border border-slate-200 p-5 space-y-2.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-indigo-700">
                                  {ann.category || 'External Programme'}
                                </span>
                                <span className="font-mono font-bold text-emerald-700">
                                  +{ann.reward_points} pts
                                </span>
                              </div>
                              <h3 className="text-sm font-bold text-slate-900">{ann.title}</h3>
                              {ann.organizer && (
                                <p className="text-xs text-slate-500">Organizer: {ann.organizer}</p>
                              )}
                              {ann.description && (
                                <p className="text-xs text-slate-600">{ann.description}</p>
                              )}
                              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                                <span className="font-mono text-xs text-slate-500">
                                  Deadline: {ann.deadline_date || 'Open'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSubAnnouncementId(ann.announcement_id);
                                    setSubTitle(ann.title);
                                    setSubPoints(ann.reward_points);
                                    setActiveTab('my-outreach');
                                  }}
                                  className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                                >
                                  Submit Entry →
                                </button>
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>
                    )}

                    {activeTab === 'my-outreach' && (
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                          <h2 className="text-base font-bold text-slate-900">
                            Create New OutReach Submission
                          </h2>
                          <form onSubmit={handleCreateStudentSubmission} className="space-y-3">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Linked OutReach Announcement (Optional)
                              </label>
                              <select
                                value={subAnnouncementId}
                                onChange={(e) => {
                                  const id = e.target.value;
                                  setSubAnnouncementId(id);
                                  const match = studentData.outreachAnnouncements.find(
                                    (a) => a.announcement_id === id
                                  );
                                  if (match) {
                                    setSubTitle(match.title);
                                    setSubPoints(match.reward_points);
                                  }
                                }}
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                              >
                                <option value="">Independent External Achievement</option>
                                {studentData.outreachAnnouncements.map((a) => (
                                  <option key={a.announcement_id} value={a.announcement_id}>
                                    {a.title} (+{a.reward_points} pts)
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Submission Title *
                              </label>
                              <input
                                type="text"
                                required
                                value={subTitle}
                                onChange={(e) => setSubTitle(e.target.value)}
                                placeholder="e.g. Regional Robotics Prototype"
                                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                  Declared Points
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={500}
                                  value={subPoints}
                                  onChange={(e) => setSubPoints(Number(e.target.value))}
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                  Proof / Drive Link
                                </label>
                                <input
                                  type="url"
                                  value={subProofUrl}
                                  onChange={(e) => setSubProofUrl(e.target.value)}
                                  placeholder="https://drive.google.com/..."
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Work Summary
                              </label>
                              <textarea
                                rows={3}
                                value={subDesc}
                                onChange={(e) => setSubDesc(e.target.value)}
                                placeholder="Describe your external participation, award, or certificate..."
                                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="h-10 w-full rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              Submit to OutReach Desk
                            </button>
                          </form>
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                          <h2 className="text-base font-bold text-slate-900">
                            My Submissions ({studentData.myOutreachSubmissions.length})
                          </h2>
                          {studentData.myOutreachSubmissions.length === 0 ? (
                            <p className="text-sm text-slate-500">No submissions sent yet.</p>
                          ) : (
                            <div className="space-y-3">
                              {studentData.myOutreachSubmissions.map((sub) => (
                                <div key={sub.submission_id} className="rounded-lg border border-slate-200 p-4 space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-bold text-slate-900">{sub.title}</p>
                                    <span
                                      className={`text-xs font-semibold uppercase ${
                                        sub.status === 'approved'
                                          ? 'text-emerald-700'
                                          : sub.status === 'rejected'
                                            ? 'text-rose-700'
                                            : 'text-amber-700'
                                      }`}
                                    >
                                      {sub.status}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600">{sub.description || '—'}</p>
                                  <p className="font-mono text-xs text-slate-500">
                                    {sub.status === 'approved'
                                      ? `Rewarded +${sub.awarded_points} pts`
                                      : `Declared ${sub.declared_points} pts`}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </section>
                      </div>
                    )}

                    {activeTab === 'notifications' && (
                      <NotificationFeed notifications={studentData.notifications} />
                    )}
                  </>
                )}

                {/* ================================================================= */}
                {/* OUTREACH VIEWS                                                    */}
                {/* ================================================================= */}
                {outreachData && (
                  <>
                    {activeTab === 'dashboard' && (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">External Announcements</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
                              {outreachData.announcements.length}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Pending Reviews</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                              {outreachData.submissions.filter((s) => s.status === 'pending').length}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Approved Entries</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                              {outreachData.submissions.filter((s) => s.status === 'approved').length}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <p className="text-xs font-semibold text-slate-500">Points Rewarded</p>
                            <p className="mt-1.5 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
                              {outreachData.submissions.reduce(
                                (sum, s) => sum + (s.status === 'approved' ? Number(s.awarded_points ?? 0) : 0),
                                0
                              )}
                            </p>
                          </div>
                        </div>

                        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                          <div className="flex items-center justify-between">
                            <h2 className="text-base font-bold text-slate-900">
                              Pending Student Submissions Queue
                            </h2>
                            <button
                              type="button"
                              onClick={() => setActiveTab('submissions')}
                              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                            >
                              Open Review Desk →
                            </button>
                          </div>
                          {outreachData.submissions.filter((s) => s.status === 'pending').length === 0 ? (
                            <p className="text-sm text-slate-500">All student submissions have been reviewed.</p>
                          ) : (
                            <div className="space-y-2">
                              {outreachData.submissions
                                .filter((s) => s.status === 'pending')
                                .map((sub) => (
                                  <div
                                    key={sub.submission_id}
                                    className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div>
                                      <p className="text-sm font-bold text-slate-900">{sub.title}</p>
                                      <p className="text-xs text-slate-600">
                                        {sub.student_name} ({sub.student_add_no}) · Declared{' '}
                                        <strong>+{sub.declared_points} pts</strong>
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => void handleReviewSubmission(sub, 'approved')}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Approve (+{sub.declared_points} pts)
                                      </button>
                                      <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => void handleReviewSubmission(sub, 'rejected')}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                      >
                                        <XCircle className="h-3.5 w-3.5" />
                                        Reject
                                      </button>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          )}
                        </section>
                      </div>
                    )}

                    {activeTab === 'announcements' && (
                      <div className="space-y-6">
                        <section className="rounded-xl border border-slate-200 bg-white p-6">
                          <h2 className="mb-4 text-base font-bold text-slate-900">
                            Publish External Programme Announcement
                          </h2>
                          <form
                            onSubmit={handleCreateOutReachAnnouncement}
                            className="grid grid-cols-1 gap-3 md:grid-cols-2"
                          >
                            <input
                              type="text"
                              required
                              value={annTitle}
                              onChange={(e) => setAnnTitle(e.target.value)}
                              placeholder="External Programme Title *"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <input
                              type="text"
                              value={annOrganizer}
                              onChange={(e) => setAnnOrganizer(e.target.value)}
                              placeholder="External Organizer / Institution"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <input
                              type="text"
                              value={annCategory}
                              onChange={(e) => setAnnCategory(e.target.value)}
                              placeholder="Category (STEM, Robotics, Debate...)"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <input
                              type="number"
                              min={5}
                              max={500}
                              value={annRewardPoints}
                              onChange={(e) => setAnnRewardPoints(Number(e.target.value))}
                              placeholder="Reward Points"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                            />
                            <input
                              type="date"
                              value={annDeadline}
                              onChange={(e) => setAnnDeadline(e.target.value)}
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <input
                              type="url"
                              value={annLink}
                              onChange={(e) => setAnnLink(e.target.value)}
                              placeholder="External Info / Registration URL"
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <textarea
                              rows={2}
                              value={annDesc}
                              onChange={(e) => setAnnDesc(e.target.value)}
                              placeholder="Details, eligibility, and submission guidelines..."
                              className="rounded-lg border border-slate-200 px-3 py-2 text-sm md:col-span-2"
                            />
                            <div className="md:col-span-2">
                              <button
                                type="submit"
                                disabled={submitting}
                                className="h-10 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                              >
                                Publish Announcement
                              </button>
                            </div>
                          </form>
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                          <h2 className="text-base font-bold text-slate-900">
                            Active External Announcements ({outreachData.announcements.length})
                          </h2>
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {outreachData.announcements.map((ann: TursoOutReachAnnouncement) => (
                              <article key={ann.announcement_id} className="rounded-xl border border-slate-200 p-5 space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-semibold text-indigo-700">
                                    {ann.category || 'External'}
                                  </span>
                                  <span className="font-mono font-bold text-emerald-700">
                                    +{ann.reward_points} pts
                                  </span>
                                </div>
                                <h3 className="text-sm font-bold text-slate-900">{ann.title}</h3>
                                <p className="text-xs text-slate-600">{ann.description || '—'}</p>
                                <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
                                  <span>{ann.organizer || 'External Body'}</span>
                                  {ann.external_link && isSafeHttpUrl(ann.external_link) && (
                                    <a
                                      href={ann.external_link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                                    >
                                      Link <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>
                              </article>
                            ))}
                          </div>
                        </section>
                      </div>
                    )}

                    {activeTab === 'notifications' && (
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                          <h2 className="text-base font-bold text-slate-900">
                            Broadcast OutReach Notice
                          </h2>
                          <form onSubmit={handlePostNotification} className="space-y-3">
                            <select
                              value={notifAudience}
                              onChange={(e) =>
                                setNotifAudience(e.target.value as 'Students' | 'All')
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                            >
                              <option value="Students">Students</option>
                              <option value="All">All School Members</option>
                            </select>
                            <input
                              type="text"
                              required
                              value={notifTitle}
                              onChange={(e) => setNotifTitle(e.target.value)}
                              placeholder="Notification Title *"
                              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <textarea
                              rows={3}
                              required
                              value={notifBody}
                              onChange={(e) => setNotifBody(e.target.value)}
                              placeholder="Notification details..."
                              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                            />
                            <button
                              type="submit"
                              disabled={submitting}
                              className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Send className="h-4 w-4" />
                              Send Notice
                            </button>
                          </form>
                        </section>
                        <NotificationFeed notifications={outreachData.notifications} />
                      </div>
                    )}

                    {activeTab === 'submissions' && (
                      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div className="border-b border-slate-100 px-6 py-4">
                          <h2 className="text-base font-bold text-slate-900">
                            Student OutReach Submissions ({outreachData.submissions.length})
                          </h2>
                          <p className="text-xs text-slate-500">
                            Approving a submission automatically credits declared points to the
                            student&apos;s OutReach &amp; Grand Total score in Turso StudentsBox.
                          </p>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {outreachData.submissions.map((sub) => (
                            <div
                              key={sub.submission_id}
                              className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-bold text-slate-900">{sub.title}</p>
                                  <span
                                    className={`text-xs font-semibold uppercase ${
                                      sub.status === 'approved'
                                        ? 'text-emerald-700'
                                        : sub.status === 'rejected'
                                          ? 'text-rose-700'
                                          : 'text-amber-700'
                                    }`}
                                  >
                                    {sub.status}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600">
                                  {sub.student_name} ({sub.student_add_no}) · {sub.description || '—'}
                                </p>
                                {sub.proof_url && isSafeHttpUrl(sub.proof_url) && (
                                  <a
                                    href={sub.proof_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                                  >
                                    View Proof Link <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {sub.status === 'pending' ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={() => void handleReviewSubmission(sub, 'approved')}
                                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Approve (+{sub.declared_points} pts)
                                    </button>
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={() => void handleReviewSubmission(sub, 'rejected')}
                                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      Reject
                                    </button>
                                  </>
                                ) : (
                                  <span className="font-mono text-xs text-slate-500">
                                    {sub.status === 'approved'
                                      ? `Awarded +${sub.awarded_points} pts`
                                      : 'Rejected'}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function NotificationFeed({ notifications }: { notifications: TursoNotification[] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Bell className="h-4 w-4 text-indigo-600" />
        <h2 className="text-base font-bold text-slate-900">
          Notifications ({notifications.length})
        </h2>
      </div>
      {notifications.length === 0 ? (
        <p className="text-sm text-slate-500">No notifications for your role yet.</p>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <article key={n.notification_id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-indigo-700">
                  {n.sender_role} → {n.audience}
                </span>
                <span className="font-mono text-slate-500">{n.created_at || ''}</span>
              </div>
              <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
              <p className="text-xs leading-relaxed text-slate-600">{n.message}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
