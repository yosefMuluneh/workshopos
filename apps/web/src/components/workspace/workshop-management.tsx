'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createWorkshopRequestSchema,
  updateWorkshopRequestSchema,
  organizationCategoryListResponseSchema,
  organizationWorkshopListResponseSchema,
  workshopSchema,
  type Category,
  type Workshop,
} from '@workshopos/contracts';

import { useAuth } from '@/components/auth-provider';

export function WorkshopManagement({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [sessionCounts, setSessionCounts] = useState<Record<string, number>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'UNLISTED'>('PUBLIC');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingWorkshop, setEditingWorkshop] = useState<Workshop | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editVisibility, setEditVisibility] = useState<'PUBLIC' | 'UNLISTED'>('PUBLIC');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [workshopResponse, categoryResponse] = await Promise.all([
        apiFetch('/api/backend/organizations/' + organizationId + '/workshops'),
        apiFetch('/api/backend/categories'),
      ]);
      const [workshopPayload, categoryPayload] = await Promise.all([
        workshopResponse.json().catch(() => null),
        categoryResponse.json().catch(() => null),
      ]);
      const parsedWorkshops = organizationWorkshopListResponseSchema.safeParse(workshopPayload);
      const parsedCategories = organizationCategoryListResponseSchema.safeParse(categoryPayload);
      if (!workshopResponse.ok || !parsedWorkshops.success) throw new Error('Workshops could not be loaded.');
      setWorkshops(parsedWorkshops.data.workshops);
      setSessionCounts(Object.fromEntries(parsedWorkshops.data.workshops.map((item) => [item.id, item._count.sessions])));
      if (categoryResponse.ok && parsedCategories.success) setCategories(parsedCategories.data.categories);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workshop data is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, organizationId]);

  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = createWorkshopRequestSchema.safeParse({
      title,
      summary: summary || null,
      description: description || null,
      categoryId: categoryId || null,
      visibility,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the workshop details.');
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch('/api/backend/organizations/' + organizationId + '/workshops', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const payload: unknown = await response.json().catch(() => null);
      const value = typeof payload === 'object' && payload !== null && 'workshop' in payload ? payload.workshop : null;
      const result = workshopSchema.safeParse(value);
      if (!response.ok || !result.success) {
        const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error && typeof payload.error.message === 'string' ? payload.error.message : 'Workshop could not be created.';
        throw new Error(message);
      }
      setTitle('');
      setSummary('');
      setDescription('');
      setCategoryId('');
      setNotice('Workshop created as a draft. Review it before publishing.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workshop could not be created.');
    } finally {
      setSaving(false);
    }
  }

  async function transition(workshop: Workshop, action: 'publish' | 'archive') {
    if (action === 'archive' && !window.confirm('Archive "' + workshop.title + '"? This removes it from public discovery.')) return;
    setError(null);
    setNotice(null);
    try {
      const response = await apiFetch('/api/backend/organizations/' + organizationId + '/workshops/' + workshop.id + '/' + action, { method: 'POST' });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error && typeof payload.error.message === 'string' ? payload.error.message : 'Workshop state could not be changed.';
        throw new Error(message);
      }
      setNotice(action === 'publish' ? 'Workshop published.' : 'Workshop archived.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workshop state could not be changed.');
    }
  }

  function beginEdit(workshop: Workshop) {
    setEditingWorkshop(workshop);
    setEditTitle(workshop.title);
    setEditSummary(workshop.summary ?? '');
    setEditDescription(workshop.description ?? '');
    setEditCategoryId(workshop.categoryId ?? '');
    setEditVisibility(workshop.visibility);
    setError(null);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingWorkshop) return;
    const parsed = updateWorkshopRequestSchema.safeParse({
      title: editTitle,
      summary: editSummary || null,
      description: editDescription || null,
      categoryId: editCategoryId || null,
      visibility: editVisibility,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the workshop details.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await apiFetch('/api/backend/organizations/' + organizationId + '/workshops/' + editingWorkshop.id, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const payload: unknown = await response.json().catch(() => null);
      const value = typeof payload === 'object' && payload !== null && 'workshop' in payload ? payload.workshop : null;
      const result = workshopSchema.safeParse(value);
      if (!response.ok || !result.success) {
        const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error && typeof payload.error.message === 'string' ? payload.error.message : 'Workshop changes could not be saved.';
        throw new Error(message);
      }
      setEditingWorkshop(null);
      setNotice('Workshop changes saved.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workshop changes could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const field = 'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]';
  return <section><header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">Your catalogue</p><h2 className="mt-2 text-3xl font-semibold tracking-[-0.055em]">Workshops</h2><p className="mt-2 text-sm text-[var(--muted)]">Create, prepare, and publish the experiences your organization offers.</p></header>
    {error ? <p role="alert" className="mt-5 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]">{error}</p> : null}{notice ? <p role="status" className="mt-5 rounded-lg bg-[var(--success-surface)] p-3 text-sm text-[var(--success)]">{notice}</p> : null}
    <form onSubmit={create} className="mt-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"><div><h3 className="font-semibold">Create a workshop</h3><p className="mt-1 text-xs text-[var(--muted)]">New workshops start as drafts and are not visible publicly until published.</p></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold sm:col-span-2">Workshop title<input className={field} value={title} onChange={(event) => setTitle(event.target.value)} minLength={3} maxLength={180} required placeholder="e.g. Introduction to pottery" /></label><label className="text-xs font-semibold">Category<select className={field} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">No category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label className="text-xs font-semibold">Visibility<select className={field} value={visibility} onChange={(event) => setVisibility(event.target.value as 'PUBLIC' | 'UNLISTED')}><option value="PUBLIC">Public</option><option value="UNLISTED">Unlisted</option></select></label><label className="text-xs font-semibold sm:col-span-2">Short summary<textarea className={field + ' min-h-20 py-3'} value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={500} /></label><label className="text-xs font-semibold sm:col-span-2">Description<textarea className={field + ' min-h-28 py-3'} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={20000} /></label></div><div className="mt-5 flex justify-end"><button type="submit" disabled={saving || title.trim().length < 3} className="min-h-11 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)] disabled:opacity-50">{saving ? 'Creating…' : 'Create draft'}</button></div></form>
    <div className="mt-9"><div className="flex items-end justify-between gap-3"><h3 className="text-lg font-semibold">All workshops</h3><span className="text-xs text-[var(--muted)]">{workshops.length} total</span></div>{loading ? <div className="mt-4 h-40 animate-pulse rounded-xl bg-[var(--surface-muted)]" /> : workshops.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center"><p className="font-semibold">Your catalogue is empty.</p><p className="mt-2 text-sm text-[var(--muted)]">Create your first workshop above.</p></div> : <div className="mt-4 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">{workshops.map((workshop) => <article key={workshop.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"><div className="min-w-0"><h4 className="text-sm font-semibold">{workshop.title}</h4><p className="mt-1 text-xs text-[var(--muted)]">{workshop.categoryId ? categories.find((item) => item.id === workshop.categoryId)?.name ?? 'Category' : 'Uncategorized'} · {sessionCounts[workshop.id] ?? 0} sessions · {workshop.visibility.toLowerCase()}</p></div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase text-[var(--muted)]">{workshop.status}</span><button type="button" onClick={() => beginEdit(workshop)} className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--primary)]">Edit</button>{workshop.status === 'DRAFT' ? <button type="button" onClick={() => void transition(workshop, 'publish')} className="min-h-9 rounded-lg bg-[var(--primary)] px-3 text-xs font-semibold text-white hover:bg-[var(--primary-strong)]">Publish</button> : null}{workshop.status !== 'ARCHIVED' ? <button type="button" onClick={() => void transition(workshop, 'archive')} className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--muted)] hover:bg-[var(--surface-muted)]">Archive</button> : null}</div></article>)}</div>}</div>
    {editingWorkshop ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"><form role="dialog" aria-modal="true" aria-labelledby="edit-workshop-title" onSubmit={saveEdit} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-[var(--surface)] p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary)]">Workshop details</p><h3 id="edit-workshop-title" className="mt-2 text-xl font-semibold">Edit workshop</h3></div><button type="button" disabled={saving} onClick={() => setEditingWorkshop(null)} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold">Close</button></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold sm:col-span-2">Title<input className={field} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} minLength={3} maxLength={180} required /></label><label className="text-xs font-semibold">Category<select className={field} value={editCategoryId} onChange={(event) => setEditCategoryId(event.target.value)}><option value="">No category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label className="text-xs font-semibold">Visibility<select className={field} value={editVisibility} onChange={(event) => setEditVisibility(event.target.value as 'PUBLIC' | 'UNLISTED')}><option value="PUBLIC">Public</option><option value="UNLISTED">Unlisted</option></select></label><label className="text-xs font-semibold sm:col-span-2">Short summary<textarea className={field + ' min-h-20 py-3'} value={editSummary} onChange={(event) => setEditSummary(event.target.value)} maxLength={500} /></label><label className="text-xs font-semibold sm:col-span-2">Description<textarea className={field + ' min-h-28 py-3'} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={20000} /></label></div><div className="mt-6 flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setEditingWorkshop(null)} className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-xs font-semibold">Cancel</button><button type="submit" disabled={saving || editTitle.trim().length < 3} className="min-h-10 rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save changes'}</button></div></form></div> : null}
  </section>;
}
