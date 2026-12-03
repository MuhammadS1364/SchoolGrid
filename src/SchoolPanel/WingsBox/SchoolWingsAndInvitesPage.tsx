import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Layers, Plus, Trash2 } from 'lucide-react';
import { useActiveSchool } from '../SchoolContext';
import {
  DEFAULT_WING_LOGO,
  createTursoWing,
  deleteTursoWing,
  fetchTursoWings,
  type TursoSchoolWing,
} from '../../lib/services/tursoCoreClient';
import {
  buildWingInsertPayload,
  provisionSupabaseAccountAndProfile,
} from '../../lib/auth/userProvisioning';
import { isSafeHttpUrl } from '../../lib/GooglDrive/GoogleDrive';

function safeLogo(raw?: string | null): string {
  if (!raw) return DEFAULT_WING_LOGO;
  if (raw.startsWith('/assets/')) return raw;
  return isSafeHttpUrl(raw) ? raw : DEFAULT_WING_LOGO;
}

export default function SchoolWingsAndInvitesPage() {
  const { school } = useActiveSchool();
  const [wings, setWings] = useState<TursoSchoolWing[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [wingCode, setWingCode] = useState('');
  const [wingTitle, setWingTitle] = useState('');
  const [wingEmail, setWingEmail] = useState('');
  const [wingPassword, setWingPassword] = useState('');
  const [wingManager, setWingManager] = useState('');
  const [wingConvener, setWingConvener] = useState('');
  const [wingAssistant, setWingAssistant] = useState('');
  const [wingLogo, setWingLogo] = useState('');
  const [description, setDescription] = useState('');

  const loadWings = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    setError(null);
    const res = await fetchTursoWings(school.school_id);
    if (res.error) {
      setError(res.error);
      setWings([]);
    } else {
      setWings(res.data ?? []);
    }
    setLoading(false);
  }, [school]);

  useEffect(() => {
    void loadWings();
  }, [loadWings]);

  const handleCreateWing = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!school) return;
    if (!wingCode.trim() || !wingTitle.trim() || !wingEmail.trim()) {
      setError('Wing code, title, and email are required.');
      return;
    }
    if (wingPassword.length < 6) {
      setError('Set a login password of at least 6 characters for the Wing account.');
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const provisioned = await provisionSupabaseAccountAndProfile({
        email: wingEmail.trim(),
        password: wingPassword,
        fullName: wingTitle.trim(),
        role: 'Wing',
        schoolId: school.school_id,
      });

      const payload = buildWingInsertPayload({
        wing_code: wingCode.trim().toUpperCase(),
        wing_title: wingTitle.trim(),
        wing_email: wingEmail.trim().toLowerCase(),
        wing_user_id: provisioned.user_uuid,
        wing_school_id: school.school_id,
        wing_manager: wingManager.trim() || undefined,
        wing_convener: wingConvener.trim() || undefined,
        wing_assistant: wingAssistant.trim() || undefined,
        description: description.trim() || undefined,
        wing_logo: wingLogo.trim() || DEFAULT_WING_LOGO,
      });

      const res = await createTursoWing(payload);
      if (res.error) {
        throw new Error(res.error);
      }

      setWingCode('');
      setWingTitle('');
      setWingEmail('');
      setWingPassword('');
      setWingManager('');
      setWingConvener('');
      setWingAssistant('');
      setWingLogo('');
      setDescription('');
      setNotice(
        `Created Wing "${payload.wing_title}" (${payload.wing_code}) with Supabase Auth login & Turso SchoolWings profile.`
      );
      await loadWings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create wing.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (code: string) => {
    setError(null);
    const res = await deleteTursoWing(code);
    if (res.error) {
      setError(res.error);
    } else {
      setNotice(`Removed wing ${code}.`);
      await loadWings();
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          School Wings (Turso SchoolWings)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Create institutional wings with dedicated Wing credentials (Supabase Auth + Turso{' '}
          <code className="font-mono">school_user_info</code>). Wings default to the SchoolGrid
          crest emblem if no custom logo URL is supplied.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Create Wing Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Plus className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">
            Create Wing &amp; Wing Login Account
          </h2>
        </div>

        <form onSubmit={handleCreateWing} className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Wing Code *</label>
            <input
              type="text"
              required
              value={wingCode}
              onChange={(e) => setWingCode(e.target.value)}
              placeholder="e.g. GW-SPORTS"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Wing Title *</label>
            <input
              type="text"
              required
              value={wingTitle}
              onChange={(e) => setWingTitle(e.target.value)}
              placeholder="e.g. Sports & Athletics Wing"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Wing Login Email *</label>
            <input
              type="email"
              required
              value={wingEmail}
              onChange={(e) => setWingEmail(e.target.value)}
              placeholder="sports.wing@school.edu"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Set Password * (min 6 chars)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={wingPassword}
              onChange={(e) => setWingPassword(e.target.value)}
              placeholder="Account password"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Wing Manager</label>
            <input
              type="text"
              value={wingManager}
              onChange={(e) => setWingManager(e.target.value)}
              placeholder="Faculty Manager Name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Wing Convener</label>
            <input
              type="text"
              value={wingConvener}
              onChange={(e) => setWingConvener(e.target.value)}
              placeholder="Convener Name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Wing Assistant</label>
            <input
              type="text"
              value={wingAssistant}
              onChange={(e) => setWingAssistant(e.target.value)}
              placeholder="Assistant Name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Wing Logo URL (Optional — uses default crest if empty)
            </label>
            <input
              type="text"
              value={wingLogo}
              onChange={(e) => setWingLogo(e.target.value)}
              placeholder={DEFAULT_WING_LOGO}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Wing objectives, annual events, and responsibilities..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Provisioning Wing...' : 'Create Wing Account'}
            </button>
          </div>
        </form>
      </section>

      {/* Active Wings Grid */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">Active Wings ({wings.length})</h2>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading wings from Turso...</p>
        ) : wings.length === 0 ? (
          <p className="text-sm text-slate-500">No wings created for this school yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {wings.map((w) => (
              <article
                key={w.wing_code}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-5 space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={safeLogo(w.wing_logo)}
                        alt={`${w.wing_title} logo`}
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                      />
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-indigo-600">
                          {w.wing_code}
                        </p>
                        <h3 className="truncate text-sm font-bold text-slate-900">
                          {w.wing_title}
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(w.wing_code)}
                      aria-label={`Delete ${w.wing_title}`}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {w.description && <p className="text-xs text-slate-600">{w.description}</p>}

                  <dl className="space-y-1 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Email</dt>
                      <dd className="truncate font-medium text-slate-800">{w.wing_email}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Manager / Convener</dt>
                      <dd className="truncate text-slate-800">
                        {w.wing_manager || '—'} / {w.wing_convener || '—'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 font-mono text-xs">
                  <span className="text-slate-500">{w.total_registrations} regs</span>
                  <span className="font-semibold text-indigo-700">{w.total_points} pts</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
