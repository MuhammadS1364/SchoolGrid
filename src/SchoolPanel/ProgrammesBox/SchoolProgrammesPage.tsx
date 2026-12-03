import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, ExternalLink, Globe, Plus } from 'lucide-react';
import {
  createTursoProgramme,
  extractSchoolSlug,
  fetchTursoProgrammes,
  fetchTursoWings,
  updateTursoProgramme,
  type TursoProgramme,
  type TursoSchoolWing,
} from '../../lib/services/tursoCoreClient';
import { useActiveSchool } from '../SchoolContext';

export default function SchoolProgrammesPage() {
  const { school } = useActiveSchool();
  const [programmes, setProgrammes] = useState<TursoProgramme[]>([]);
  const [wings, setWings] = useState<TursoSchoolWing[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [wingCode, setWingCode] = useState('');
  const [category, setCategory] = useState('Senior');
  const [venue, setVenue] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [isGroup, setIsGroup] = useState(false);

  const loadProgrammes = useCallback(async () => {
    if (!school) return;
    setLoading(true);
    setError(null);
    const [pRes, wRes] = await Promise.all([
      fetchTursoProgrammes(school.school_id),
      fetchTursoWings(school.school_id),
    ]);
    if (pRes.error) setError(pRes.error);
    setProgrammes(pRes.data ?? []);
    setWings(wRes.data ?? []);
    setLoading(false);
  }, [school]);

  useEffect(() => {
    void loadProgrammes();
  }, [loadProgrammes]);

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!school || !title.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const res = await createTursoProgramme({
      school_id: school.school_id,
      wing_id: wingCode || null,
      wing_code: wingCode || null,
      program_title: title.trim(),
      category: category.trim() || 'General',
      venue: venue.trim() || 'Campus Auditorium',
      date: date || null,
      description: description.trim() || null,
      is_group_program: isGroup ? 1 : 0,
      is_approved: 1,
      is_open_registration: 1,
      accademic_year: '2026-27',
    });
    setSaving(false);
    if (res.error) {
      setError(res.error);
    } else {
      setTitle('');
      setVenue('');
      setDate('');
      setDescription('');
      setNotice('Programme published to Turso ProgrammesBox.');
      await loadProgrammes();
    }
  };

  const toggleFlag = async (
    prog: TursoProgramme,
    field: 'is_approved' | 'is_open_registration' | 'is_result_published'
  ) => {
    setError(null);
    const nextVal = Number(prog[field]) === 1 ? 0 : 1;
    const res = await updateTursoProgramme(prog.program_code, { [field]: nextVal });
    if (res.error) {
      setError(res.error);
    } else {
      await loadProgrammes();
    }
  };

  if (!school) return null;
  const slug = school.slug || extractSchoolSlug(school.school_base_url || school.school_title);

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Programmes &amp; Competitions (ProgrammesBox)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create school programmes, link them to wings, approve wing proposals, and open student
            registrations.
          </p>
        </div>
        <Link
          to={`/${slug}`}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Globe className="h-4 w-4 text-indigo-600" />
          Public Website
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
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

      {/* Create Programme Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex items-center gap-2">
          <Plus className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">New School Programme</h2>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Programme Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Inter-School Science & Robotics Fair"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Host Wing</label>
            <select
              value={wingCode}
              onChange={(e) => setWingCode(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="">School-Wide (No Wing)</option>
              {wings.map((w) => (
                <option key={w.wing_code} value={w.wing_code}>
                  {w.wing_title} ({w.wing_code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Senior / Junior / Open"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Venue</label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Main Auditorium"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Event Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Details for students, wings, and public visitors..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isGroup}
                onChange={(e) => setIsGroup(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Group Programme (Team Entry)
            </label>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Programme'}
            </button>
          </div>
        </form>
      </section>

      {/* Programmes Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 flex items-center gap-2">
          <Calendar className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">
            School Programmes ({programmes.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading programmes...</div>
        ) : programmes.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No programmes found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Programme</th>
                  <th className="px-5 py-3">Wing / Category</th>
                  <th className="px-5 py-3">Date &amp; Venue</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {programmes.map((p) => {
                  const approved = Number(p.is_approved) === 1;
                  const regOpen = Number(p.is_open_registration) === 1;
                  return (
                    <tr key={p.program_code}>
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs text-indigo-700">{p.program_code}</p>
                        <p className="font-semibold text-slate-900">{p.program_title}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        <p className="font-mono font-semibold text-slate-800">
                          {p.wing_code || 'School'}
                        </p>
                        <p>{p.category || 'General'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        <p>{p.date || 'TBD'}</p>
                        <p>{p.venue || 'Campus'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs space-y-1">
                        <p className={`font-semibold ${approved ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {approved ? 'Approved' : 'Pending Approval'}
                        </p>
                        <p className="text-slate-500">
                          {regOpen ? 'Registration Open' : 'Registration Closed'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => void toggleFlag(p, 'is_approved')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            {approved ? 'Unapprove' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleFlag(p, 'is_open_registration')}
                            className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            {regOpen ? 'Close Reg' : 'Open Reg'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
