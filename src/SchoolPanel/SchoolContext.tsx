import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { SchoolRecord } from '../lib/SupaBaseClient/mockSupabase';
import { useAuth } from '../lib/auth/AuthContext';
import { ROLES } from '../lib/auth/roleResolver';
import {
  fetchTursoSchoolInfo,
  type TursoSchoolInfo,
} from '../lib/services/tursoSchoolData';
import {
  extractSchoolSlug,
  fetchTursoSchoolById,
  fetchTursoSchools,
  type TursoOurSchool,
} from '../lib/services/tursoCoreClient';

interface SchoolContextValue {
  school: (SchoolRecord & { school_base_url?: string | null; slug?: string }) | null;
  schoolInfo: TursoSchoolInfo | null;
  allSchools: Array<SchoolRecord & { school_base_url?: string | null; slug?: string }>;
  loading: boolean;
  canSwitchSchools: boolean;
  selectSchoolById: (schoolId: string) => void;
  refreshSchool: () => Promise<void>;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);
const ACTIVE_SCHOOL_KEY = 'schoolgrid_active_school_id';

function toSchoolRecord(
  row: TursoOurSchool
): SchoolRecord & { school_base_url?: string | null; slug?: string } {
  const slug = row.slug || extractSchoolSlug(row.school_base_url || row.school_title);
  return {
    school_id: row.school_id,
    created_at: row.created_at ?? new Date().toISOString(),
    school_title: row.school_title,
    school_manager: row.school_manager ?? null,
    is_private: Boolean(row.is_private),
    loc_state: row.loc_state ?? null,
    loc_district: row.loc_district ?? null,
    loc_city_village: row.loc_city_village ?? null,
    local_address: row.local_address ?? null,
    user_uuid: row.user_uuid ?? null,
    schoole_gmail: row.schoole_gmail ?? null,
    school_type: row.school_type ?? 'Senior Secondary',
    is_approved: row.is_approved === undefined ? true : Boolean(row.is_approved),
    logo_url: row.logo_url ?? null,
    school_base_url: row.school_base_url ?? slug,
    slug,
    is_gdrive_allowed: true,
    is_import_export_allowed: true,
    is_email_service: true,
    is_collaburation_allowed: true,
    allowed_count_wing: 7,
    primery_fee: 550,
    secondary_fee: 750,
    senior_secondary_fee: 950,
    youtub_link: null,
    insta_link: null,
    facebook_link: null,
    total_class: Number(row.total_class ?? 5),
    is_computer_lab: Boolean(row.is_computer_lab),
    is_library: Boolean(row.is_library),
  };
}

export function SchoolProvider({ children }: { children: ReactNode }) {
  const { user, userId, role, schoolId: profileSchoolId, loading: authLoading } = useAuth();
  const [allSchools, setAllSchools] = useState<
    Array<SchoolRecord & { school_base_url?: string | null; slug?: string }>
  >([]);
  const [school, setSchool] = useState<
    (SchoolRecord & { school_base_url?: string | null; slug?: string }) | null
  >(null);
  const [schoolInfo, setSchoolInfo] = useState<TursoSchoolInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const isLockedToOwnSchool = Boolean(user && role && role !== ROLES.SUPER_ADMIN);
  const canSwitchSchools = !isLockedToOwnSchool && allSchools.length > 1;

  const loadSchoolInfo = useCallback(async (targetSchoolId?: string | null) => {
    if (!targetSchoolId) {
      setSchoolInfo(null);
      return;
    }
    const info = await fetchTursoSchoolInfo(targetSchoolId);
    setSchoolInfo(info);
  }, []);

  const loadSchool = useCallback(async () => {
    if (authLoading) return;
    setLoading(true);
    try {
      const userEmail = user?.email?.trim().toLowerCase() ?? '';

      if (isLockedToOwnSchool) {
        let matched: (SchoolRecord & { school_base_url?: string | null; slug?: string }) | null =
          null;

        if (profileSchoolId) {
          const singleRes = await fetchTursoSchoolById(profileSchoolId);
          if (singleRes.data) matched = toSchoolRecord(singleRes.data);
        }

        if (!matched) {
          const listRes = await fetchTursoSchools();
          const list = (listRes.data ?? []).map(toSchoolRecord);
          matched =
            list.find((s) => profileSchoolId && s.school_id === profileSchoolId) ??
            list.find((s) => userId && s.user_uuid === userId) ??
            list.find((s) => userEmail && s.schoole_gmail?.toLowerCase() === userEmail) ??
            list[0] ??
            null;
        }

        setAllSchools(matched ? [matched] : []);
        setSchool(matched);
        await loadSchoolInfo(matched?.school_id);
        return;
      }

      // SuperAdmin or sandbox preview
      const listRes = await fetchTursoSchools();
      const schoolsList = (listRes.data ?? []).map(toSchoolRecord);
      setAllSchools(schoolsList);

      let storedId: string | null = null;
      try {
        storedId = window.localStorage.getItem(ACTIVE_SCHOOL_KEY);
      } catch {
        storedId = null;
      }

      const matched =
        schoolsList.find((s) => storedId && s.school_id === storedId) ??
        schoolsList.find((s) => profileSchoolId && s.school_id === profileSchoolId) ??
        schoolsList.find((s) => userId && s.user_uuid === userId) ??
        schoolsList.find((s) => userEmail && s.schoole_gmail?.toLowerCase() === userEmail) ??
        schoolsList.find((s) => s.is_approved) ??
        schoolsList[0] ??
        null;

      setSchool(matched);
      await loadSchoolInfo(matched?.school_id);
    } finally {
      setLoading(false);
    }
  }, [authLoading, isLockedToOwnSchool, loadSchoolInfo, profileSchoolId, user?.email, userId]);

  useEffect(() => {
    void loadSchool();
  }, [loadSchool]);

  const selectSchoolById = useCallback(
    (schoolId: string) => {
      if (isLockedToOwnSchool) return;
      const next = allSchools.find((s) => s.school_id === schoolId) ?? null;
      setSchool(next);
      void loadSchoolInfo(next?.school_id);
      try {
        window.localStorage.setItem(ACTIVE_SCHOOL_KEY, schoolId);
      } catch {
        // Ignore storage errors
      }
    },
    [allSchools, isLockedToOwnSchool, loadSchoolInfo]
  );

  return (
    <SchoolContext.Provider
      value={{
        school,
        schoolInfo,
        allSchools,
        loading: authLoading || loading,
        canSwitchSchools,
        selectSchoolById,
        refreshSchool: loadSchool,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
}

export function useActiveSchool() {
  const ctx = useContext(SchoolContext);
  if (!ctx) {
    throw new Error('useActiveSchool must be used within SchoolProvider');
  }
  return ctx;
}
