import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, Globe, Lock } from 'lucide-react';
import {
  fetchTursoSchoolClasses,
  type TursoSchoolClass,
} from '../../lib/services/tursoSchoolData';
import {
  UNIVERSAL_SCHOOL_BASE_URL,
  extractSchoolSlug,
  fetchTursoProgrammes,
  fetchTursoStudents,
  fetchTursoTeachers,
  fetchTursoWings,
  type TursoProgramme,
  type TursoSchoolWing,
  type TursoStudent,
  type TursoTeacher,
} from '../../lib/services/tursoCoreClient';
import { useActiveSchool } from '../SchoolContext';

export default function SchoolOverview() {
  const { school, schoolInfo } = useActiveSchool();
  const [teachers, setTeachers] = useState<TursoTeacher[]>([]);
  const [students, setStudents] = useState<TursoStudent[]>([]);
  const [classes, setClasses] = useState<TursoSchoolClass[]>([]);
  const [wings, setWings] = useState<TursoSchoolWing[]>([]);
  const [programmes, setProgrammes] = useState<TursoProgramme[]>([]);
  const [loadingTables, setLoadingTables] = useState(true);

  const loadSchoolData = useCallback(async () => {
    if (!school) return;
    setLoadingTables(true);
    try {
      const [tRes, sRes, wRes, pRes, tursoClasses] = await Promise.all([
        fetchTursoTeachers(school.school_id),
        fetchTursoStudents(school.school_id),
        fetchTursoWings(school.school_id),
        fetchTursoProgrammes(school.school_id),
        fetchTursoSchoolClasses({ schoolId: school.school_id }),
      ]);
      setTeachers(tRes.data ?? []);
      setStudents(sRes.data ?? []);
      setWings(wRes.data ?? []);
      setProgrammes(pRes.data ?? []);
      setClasses(tursoClasses);
    } finally {
      setLoadingTables(false);
    }
  }, [school]);

  useEffect(() => {
    void loadSchoolData();
  }, [loadSchoolData]);

  if (!school) return null;

  const slug = school.slug || extractSchoolSlug(school.school_base_url || school.school_title);
  const fullPublicUrl = `${UNIVERSAL_SCHOOL_BASE_URL}/${slug}`;
  const primaryFee = schoolInfo?.primery_class_fee ?? school.primery_fee ?? 550;
  const secondaryFee = schoolInfo?.seconday_class_fee ?? school.secondary_fee ?? 750;
  const totalClassesTarget = schoolInfo?.total_class ?? school.total_class ?? 5;
  const hasComputerLab =
    schoolInfo !== null ? schoolInfo.is_computer_lab === 1 : Boolean(school.is_computer_lab);
  const hasLibrary =
    schoolInfo !== null ? schoolInfo.is_library === 1 : Boolean(school.is_library);

  const teacherNameById = new Map(teachers.map((t) => [t.teacher_id, t.teacher_full_name]));

  const featureRows = [
    {
      name: 'Google Drive Public Link Sync',
      enabled: school.is_gdrive_allowed,
      detail: 'Uploads set public link access and persist URLs in Turso school_local_db',
    },
    {
      name: 'Targeted Notifications',
      enabled: true,
      detail: 'Send notices to Teachers, Students, Wings, OutReach, or All school users',
    },
    {
      name: 'Public School Microsite',
      enabled: Boolean(school.is_approved),
      detail: fullPublicUrl,
    },
    {
      name: 'Wing & Programme Engine',
      enabled: true,
      detail: `${wings.length} active wing(s) · ${programmes.length} programme(s) in Turso`,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">School Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Turso-backed institutional workspace strictly isolated to {school.school_title}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/${slug}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Globe className="h-4 w-4 text-indigo-600" />
            Open Public Website
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/school-dashboard/notifications"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
          >
            Post Notice
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Public Base URL Banner */}
      <div className="flex flex-col gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
            Zero-Login Public School Microsite
          </p>
          <p className="truncate font-mono text-sm font-semibold text-slate-900">{fullPublicUrl}</p>
        </div>
        <Link
          to={`/${slug}`}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Preview Live Site
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Link
          to="/school-dashboard/teachers"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-semibold text-slate-500">Teachers</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {teachers.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Turso · SchoolTeachers</p>
        </Link>

        <Link
          to="/school-dashboard/students"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-semibold text-slate-500">Students</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {students.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Turso · StudentsBox</p>
        </Link>

        <Link
          to="/school-dashboard/school"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-semibold text-slate-500">Classes</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {classes.length} / {totalClassesTarget}
          </p>
          <p className="mt-1 text-xs text-slate-500">Turso · SchoolClasses</p>
        </Link>

        <Link
          to="/school-dashboard/wings"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-semibold text-slate-500">Wings</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {wings.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Turso · SchoolWings</p>
        </Link>

        <Link
          to="/school-dashboard/programmes"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
        >
          <p className="text-xs font-semibold text-slate-500">Programmes</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {programmes.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Turso · ProgrammesBox</p>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Capabilities */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Active School Services</h2>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Own-school isolated
            </span>
          </div>

          <ul className="mt-4 divide-y divide-slate-100">
            {featureRows.map((row) => (
              <li key={row.name} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{row.name}</p>
                  <p className="truncate text-xs text-slate-500">{row.detail}</p>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    row.enabled ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                >
                  {row.enabled ? 'Active' : 'Inactive'}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Fee Structure & Profile */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-900">
            Fee Structure &amp; Campus Facilities
          </h2>

          <dl className="mt-4 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Primary / Secondary Fee</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                ₹{primaryFee} / ₹{secondaryFee}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Facilities</dt>
              <dd className="font-medium text-slate-900">
                {hasComputerLab ? 'Computer Lab' : 'No Lab'} ·{' '}
                {hasLibrary ? 'Library' : 'No Library'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">School Email</dt>
              <dd className="font-medium text-slate-900">{school.schoole_gmail || '—'}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Location</dt>
              <dd className="max-w-[60%] truncate text-right text-slate-700">
                {[school.loc_city_village, school.loc_district, school.loc_state]
                  .filter(Boolean)
                  .join(', ') || '—'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Teachers & Classes Tables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">Teachers ({teachers.length})</h2>
            <Link
              to="/school-dashboard/teachers"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Manage All
            </Link>
          </div>
          {loadingTables ? (
            <div className="p-5 text-xs text-slate-500">Loading teachers...</div>
          ) : teachers.length === 0 ? (
            <div className="p-5 text-xs text-slate-500">No teachers registered yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Name</th>
                    <th className="px-4 py-2.5 font-semibold">Email</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Wage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teachers.slice(0, 6).map((t) => (
                    <tr key={t.teacher_id}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {t.teacher_full_name}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{t.teacher_email || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                        ₹{Number(t.monthly_wage ?? 5500).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">
              Classes &amp; Units ({classes.length})
            </h2>
            <Link
              to="/school-dashboard/school"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Manage All
            </Link>
          </div>
          {loadingTables ? (
            <div className="p-5 text-xs text-slate-500">Loading classes...</div>
          ) : classes.length === 0 ? (
            <div className="p-5 text-xs text-slate-500">No classes created yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Class</th>
                    <th className="px-4 py-2.5 font-semibold">Class Teacher</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Students</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classes.slice(0, 6).map((c) => (
                    <tr key={c.class_id}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {c.class_title} ({c.sub_title})
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {(c.class_teacher_id && teacherNameById.get(c.class_teacher_id)) ||
                          'Unassigned'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                        {c.total_students}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
