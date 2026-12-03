import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useSearchParams } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  Clock,
  Compass,
  FolderOpen,
  Globe,
  GraduationCap,
  HardDrive,
  Layers,
  LayoutDashboard,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import Sidebar, { type NavItem } from '../../GlobalComponents/SideBar';
import { useAuth } from '../../lib/auth/AuthContext';
import { canAccessDashboard, ROLES } from '../../lib/auth/roleResolver';
import { isUsingMockSupabase } from '../../lib/SupaBaseClient/SupaBaseClientFunction';
import { extractSchoolSlug } from '../../lib/services/tursoCoreClient';
import { SchoolProvider, useActiveSchool } from '../SchoolContext';

const COLLAPSE_KEY = 'school-sidebar-collapsed';
const BASE = '/school-dashboard';

const SCHOOL_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: BASE, icon: LayoutDashboard },
  { label: 'School', to: `${BASE}/school`, icon: Building2 },
  { label: 'Teachers', to: `${BASE}/teachers`, icon: GraduationCap },
  { label: 'Students', to: `${BASE}/students`, icon: Users },
  { label: 'Programmes', to: `${BASE}/programmes`, icon: Calendar },
  { label: 'Wings', to: `${BASE}/wings`, icon: Sparkles },
  { label: 'OutReach', to: `${BASE}/outreach`, icon: Compass, badge: 'Soon' },
  { label: 'Audit Logs', to: `${BASE}/audit-logs`, icon: Activity },
  { label: 'Analytics', to: `${BASE}/analytics`, icon: BarChart3 },
  { label: 'Storage', to: `${BASE}/storage`, icon: HardDrive },
  { label: 'Drive Settings', to: `${BASE}/drive-settings`, icon: FolderOpen },
  { label: 'Settings', to: `${BASE}/settings`, icon: Settings },
  { label: 'Plan', to: `${BASE}/features`, icon: Layers },
  { label: 'Notifications', to: `${BASE}/notifications`, icon: Bell },
];

const readCollapsed = (): boolean => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

function SchoolDashboardShell() {
  const { user, role, dashboardPath, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const { school, allSchools, loading, canSwitchSchools, selectSchoolById } = useActiveSchool();
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);
  const isSandboxPreview = searchParams.get('sandbox') === '1' || isUsingMockSupabase();

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [collapsed]);

  const toggleCollapsed = useCallback(() => setCollapsed((prev) => !prev), []);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading School Dashboard...
      </div>
    );
  }

  if (user && !canAccessDashboard(role, 'School')) {
    return <Navigate to={dashboardPath} replace />;
  }

  if (!user && !isSandboxPreview) {
    return <Navigate to="/login" replace />;
  }

  if (!school) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">No School Linked Yet</h1>
          <p className="text-sm text-slate-600">
            Your account is authenticated, but no <code className="font-mono">school_id</code> is
            linked to your <code className="font-mono">OurSchools</code> record in Turso yet.
          </p>
          <div className="flex flex-col gap-2">
            <Link
              to="/services"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              View Service Plans
            </Link>
            <Link
              to="/login"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!school.is_approved) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Clock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Verification Pending</h1>
          <p className="text-sm text-slate-600">
            <strong>{school.school_title}</strong> is waiting for SuperAdmin approval before its
            School Dashboard opens.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            {role === ROLES.SUPER_ADMIN && (
              <Link
                to="/super-admin-dashboard/schools"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
              >
                Approve in SuperAdmin Console
              </Link>
            )}
            <Link
              to="/login"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const publicSlug =
    school.slug || extractSchoolSlug(school.school_base_url || school.school_title);

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50">
      <Sidebar
        navItems={SCHOOL_NAV_ITEMS}
        collapsed={collapsed}
        onToggle={toggleCollapsed}
        loginPath="/login"
        title={school.school_title}
        subtitle={school.school_type || 'School Console'}
        userLabel={school.school_manager || 'School Admin'}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 pl-16 sm:px-6 lg:pl-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{school.school_title}</p>
            <p className="truncate text-xs text-slate-500">
              {school.schoole_gmail || 'No email linked'} · {school.school_type || 'School'} ·{' '}
              {[school.loc_city_village, school.loc_state].filter(Boolean).join(', ') || 'Campus'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {publicSlug && (
              <Link
                to={`/${publicSlug}`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                <Globe className="h-3.5 w-3.5" />/{publicSlug}
              </Link>
            )}
            {canSwitchSchools && (
              <>
                <select
                  aria-label="Switch active school"
                  value={school.school_id}
                  onChange={(e) => selectSchoolById(e.target.value)}
                  className="hidden h-9 max-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 md:block"
                >
                  {allSchools.map((s) => (
                    <option key={s.school_id} value={s.school_id}>
                      {s.school_title} {!s.is_approved ? '(Pending)' : ''}
                    </option>
                  ))}
                </select>
                <Link
                  to="/super-admin-dashboard/schools"
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  SuperAdmin
                </Link>
              </>
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default function SchoolDashBoard() {
  return (
    <SchoolProvider>
      <SchoolDashboardShell />
    </SchoolProvider>
  );
}