import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Calendar,
  ExternalLink,
  Globe,
  GraduationCap,
  Layers,
  Mail,
  MapPin,
  MessageSquare,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  DEFAULT_WING_LOGO,
  UNIVERSAL_SCHOOL_BASE_URL,
  fetchTursoPublicSchoolBySlug,
  type TursoPublicSchoolPayload,
} from '../lib/services/tursoCoreClient';
import { isSafeHttpUrl } from '../lib/GooglDrive/GoogleDrive';
import { usePageSeo } from '../lib/seo/usePageSeo';
import PublicFooter from '../GlobalComponents/PublicFooter';

function safeWingLogo(raw?: string | null): string {
  if (!raw) return DEFAULT_WING_LOGO;
  if (raw.startsWith('/assets/')) return raw;
  return isSafeHttpUrl(raw) ? raw : DEFAULT_WING_LOGO;
}

export default function PublicSchoolWebsite() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<TursoPublicSchoolPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  usePageSeo({
    title: data?.school?.school_title
      ? `${data.school.school_title} | SchoolGrid Portal`
      : 'School Portal | SchoolGrid',
    description:
      data?.schoolInfo?.about_school ||
      'Official zero-login public school website powered by SchoolGrid featuring wings, programmes, published results, campus events, and academic leadership.',
    path: slug ? `/${slug}` : '/schools',
  });

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    fetchTursoPublicSchoolBySlug(slug)
      .then((res) => {
        if (!active) return;
        if (res.error || !res.data) {
          setData(null);
          setError(res.error || 'Public school website not found.');
        } else {
          setData(res.data);
          setError(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading school portal...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">School Portal Unavailable</h1>
          <p className="text-sm text-slate-600">
            {error || 'This school microsite is not active or has not been published yet.'}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              to="/schools"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Schools Directory
            </Link>
            <Link
              to="/login"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Portal Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { school, schoolInfo, stats, wings, programmes, results, events, academicInfo, feedback } =
    data;
  const canonicalUrl = `${UNIVERSAL_SCHOOL_BASE_URL}/${school.slug}`;
  const locationText = [school.loc_city_village, school.loc_district, school.loc_state]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col">
      {/* Top School Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/schools"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Directory
            </Link>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="truncate text-sm font-bold text-slate-900">{school.school_title}</span>
          </div>
          <Link
            to="/login"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 shrink-0"
          >
            Member Login
          </Link>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4 min-w-0">
              {school.logo_url && isSafeHttpUrl(school.logo_url) ? (
                <img
                  src={school.logo_url}
                  alt={school.school_title}
                  className="h-16 w-16 shrink-0 rounded-xl border border-slate-700 bg-white object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-indigo-300">
                  <Building2 className="h-7 w-7" />
                </div>
              )}
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 font-mono text-xs text-indigo-300">
                  <Globe className="h-3.5 w-3.5" />
                  {canonicalUrl}
                </p>
                <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                  {school.school_title}
                </h1>
                {schoolInfo?.about_school && (
                  <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
                    {schoolInfo.about_school}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-5 text-xs text-slate-300">
            {locationText && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-indigo-400" />
                {locationText}
              </span>
            )}
            {school.schoole_gmail && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-indigo-400" />
                {school.schoole_gmail}
              </span>
            )}
            {school.school_type && (
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-indigo-400" />
                {school.school_type}
              </span>
            )}
            {school.school_manager && (
              <span className="inline-flex items-center gap-1.5">
                Principal / Manager: <strong className="text-white">{school.school_manager}</strong>
              </span>
            )}
          </div>

          {/* Public Snapshot Metrics */}
          <div className="mt-8 grid grid-cols-2 gap-3 border-t border-slate-800 pt-6 sm:grid-cols-4">
            <div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                {stats.activeWings}
              </p>
              <p className="text-xs text-slate-400">Active Wings</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                {stats.activeClasses}
              </p>
              <p className="text-xs text-slate-400">Classes &amp; Units</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                {stats.activeTeachers}
              </p>
              <p className="text-xs text-slate-400">Faculty Members</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                {stats.activeStudents}
              </p>
              <p className="text-xs text-slate-400">Enrolled Students</p>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 space-y-12">
        {/* Vision, Mission & Facilities */}
        {(schoolInfo?.school_vission || schoolInfo?.school_mission) && (
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {schoolInfo.school_vission && (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                  Vision
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {schoolInfo.school_vission}
                </p>
              </div>
            )}
            {schoolInfo.school_mission && (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                  Mission
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {schoolInfo.school_mission}
                </p>
              </div>
            )}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                Campus Snapshot
              </h2>
              <p className="text-sm text-slate-700">
                Computer Lab:{' '}
                <strong>{Number(schoolInfo.is_computer_lab) === 1 ? 'Available' : 'N/A'}</strong>
              </p>
              <p className="text-sm text-slate-700">
                Library: <strong>{Number(schoolInfo.is_library) === 1 ? 'Available' : 'N/A'}</strong>
              </p>
              <p className="text-sm text-slate-700">
                Fee Range:{' '}
                <strong className="font-mono tabular-nums">
                  ₹{schoolInfo.primery_class_fee} – ₹{schoolInfo.seconday_class_fee}
                </strong>
              </p>
            </div>
          </section>
        )}

        {/* Institutional Wings */}
        <section aria-labelledby="wings-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-indigo-600" />
            <h2 id="wings-heading" className="text-lg font-bold text-slate-900">
              School Wings ({wings.length})
            </h2>
          </div>
          {wings.length === 0 ? (
            <p className="text-sm text-slate-500">No active wings published yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {wings.map((wing) => (
                <article
                  key={wing.wing_code}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={safeWingLogo(wing.wing_logo)}
                      alt={`${wing.wing_title} emblem`}
                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                    />
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-indigo-600">
                        {wing.wing_code}
                      </p>
                      <h3 className="truncate text-base font-bold text-slate-900">
                        {wing.wing_title}
                      </h3>
                    </div>
                  </div>
                  {wing.description && (
                    <p className="text-sm leading-relaxed text-slate-600">{wing.description}</p>
                  )}
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>Convener: {wing.wing_convener || wing.wing_manager || 'Faculty'}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {wing.total_points} pts
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Programmes */}
        <section aria-labelledby="programmes-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-indigo-600" />
            <h2 id="programmes-heading" className="text-lg font-bold text-slate-900">
              Approved Programmes ({programmes.length})
            </h2>
          </div>
          {programmes.length === 0 ? (
            <p className="text-sm text-slate-500">No public programmes published yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {programmes.map((prog) => (
                <article
                  key={prog.program_code}
                  className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold uppercase text-indigo-600">
                      {prog.program_code} {prog.category ? `· ${prog.category}` : ''}
                    </span>
                    {prog.date && <span className="font-mono tabular-nums">{prog.date}</span>}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{prog.program_title}</h3>
                  {prog.description && (
                    <p className="text-sm leading-relaxed text-slate-600">{prog.description}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>Venue: {prog.venue || 'Campus Main Hall'}</span>
                    <span className="font-semibold text-emerald-700">
                      {Number(prog.is_open_registration) === 1
                        ? 'Registration Open'
                        : Number(prog.is_result_published) === 1
                          ? 'Results Published'
                          : 'Scheduled'}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Published Results & Events */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section aria-labelledby="results-heading" className="space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-emerald-600" />
              <h2 id="results-heading" className="text-lg font-bold text-slate-900">
                Published Results ({results.length})
              </h2>
            </div>
            {results.length === 0 ? (
              <p className="text-sm text-slate-500">No published results yet.</p>
            ) : (
              <div className="space-y-3">
                {results.map((r, idx) => (
                  <article
                    key={String(r.result_id ?? idx)}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-indigo-700">
                        {String(r.program_id || 'Programme')}
                      </span>
                      <span className="font-mono text-slate-500">
                        {String(r.accademic_year || '')}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                      <div className="rounded-lg bg-emerald-50 p-2.5">
                        <p className="font-semibold text-emerald-800">1st Place</p>
                        <p className="mt-0.5 font-mono text-slate-900">
                          {String(r.first_id || '—')}
                        </p>
                        <p className="text-[11px] text-emerald-700">
                          {Number(r.first_points ?? 0)} pts
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="font-semibold text-slate-700">2nd Place</p>
                        <p className="mt-0.5 font-mono text-slate-900">
                          {String(r.second_id || '—')}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {Number(r.second_points ?? 0)} pts
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="font-semibold text-slate-700">3rd Place</p>
                        <p className="mt-0.5 font-mono text-slate-900">
                          {String(r.third_id || '—')}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {Number(r.third_points ?? 0)} pts
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="events-heading" className="space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              <h2 id="events-heading" className="text-lg font-bold text-slate-900">
                Campus Events ({events.length})
              </h2>
            </div>
            {events.length === 0 ? (
              <p className="text-sm text-slate-500">No upcoming events listed yet.</p>
            ) : (
              <div className="space-y-3">
                {events.map((ev) => (
                  <article
                    key={ev.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5"
                  >
                    <h3 className="text-sm font-bold text-slate-900">{ev.title}</h3>
                    {ev.description && (
                      <p className="text-sm text-slate-600 leading-relaxed">{ev.description}</p>
                    )}
                    {(ev.started_at || ev.end_at) && (
                      <p className="pt-1 font-mono text-xs text-slate-500">
                        {[ev.started_at, ev.end_at].filter(Boolean).join(' → ')}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Academic Council & Feedback */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {academicInfo && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">
                  {String(academicInfo.accademic_title || 'Academic Council')} (
                  {String(academicInfo.accademic_year || '2026-27')})
                </h2>
              </div>
              <dl className="divide-y divide-slate-100 text-sm">
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">President</dt>
                  <dd className="font-medium text-slate-900">
                    {String(academicInfo.accademic_president || '—')}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Secretary</dt>
                  <dd className="font-medium text-slate-900">
                    {String(academicInfo.accademic_secratery || '—')}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Treasurer</dt>
                  <dd className="font-medium text-slate-900">
                    {String(academicInfo.accademic_treasurer || '—')}
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Public Relations (PRO)</dt>
                  <dd className="font-medium text-slate-900">
                    {String(academicInfo.accademic_pro || '—')}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {feedback.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Community Feedback ({feedback.length})
                </h2>
              </div>
              <div className="space-y-3">
                {feedback.map((fb) => (
                  <blockquote
                    key={fb.feedback_id}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-4"
                  >
                    <p className="text-sm text-slate-700">&ldquo;{fb.feed_text}&rdquo;</p>
                    <footer className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {fb.public_feeder_name || 'Parent / Visitor'}
                      </span>
                      {fb.rating_stars ? (
                        <span className="font-mono text-amber-700">{fb.rating_stars} / 5</span>
                      ) : null}
                    </footer>
                  </blockquote>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Social Links */}
        {(schoolInfo?.insta_id_link || schoolInfo?.facebook_link || schoolInfo?.youtube_link) && (
          <section className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-6 text-xs">
            <span className="font-semibold text-slate-500">Official Channels:</span>
            {schoolInfo.insta_id_link && isSafeHttpUrl(schoolInfo.insta_id_link) && (
              <a
                href={schoolInfo.insta_id_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
              >
                Instagram <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {schoolInfo.facebook_link && isSafeHttpUrl(schoolInfo.facebook_link) && (
              <a
                href={schoolInfo.facebook_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
              >
                Facebook <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {schoolInfo.youtube_link && isSafeHttpUrl(schoolInfo.youtube_link) && (
              <a
                href={schoolInfo.youtube_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
              >
                YouTube <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
