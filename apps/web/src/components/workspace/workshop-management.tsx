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
import { CustomSelect } from '@/components/ui/select';

export function WorkshopManagement({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [sessionCounts, setSessionCounts] = useState<Record<string, number>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [customCategoryName, setCustomCategoryName] = useState('');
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
  const [editCustomCategoryName, setEditCustomCategoryName] = useState('');
  const [editVisibility, setEditVisibility] = useState<'PUBLIC' | 'UNLISTED'>('PUBLIC');
  const [workshopQuery, setWorkshopQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>(
    'ALL',
  );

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
      if (!workshopResponse.ok || !parsedWorkshops.success)
        throw new Error('Workshops could not be loaded.');
      setWorkshops(parsedWorkshops.data.workshops);
      setSessionCounts(
        Object.fromEntries(
          parsedWorkshops.data.workshops.map((item) => [item.id, item._count.sessions]),
        ),
      );
      if (categoryResponse.ok && parsedCategories.success)
        setCategories(parsedCategories.data.categories);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workshop data is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = createWorkshopRequestSchema.safeParse({
      title,
      summary: summary || null,
      description: description || null,
      ...(categoryId === '__custom__'
        ? { categoryName: customCategoryName }
        : { categoryId: categoryId || null }),
      visibility,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the workshop details.');
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/workshops',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      const payload: unknown = await response.json().catch(() => null);
      const value =
        typeof payload === 'object' && payload !== null && 'workshop' in payload
          ? payload.workshop
          : null;
      const result = workshopSchema.safeParse(value);
      if (!response.ok || !result.success) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'Workshop could not be created.';
        throw new Error(message);
      }
      setTitle('');
      setSummary('');
      setDescription('');
      setCategoryId('');
      setCustomCategoryName('');
      setNotice('Workshop created as a draft. Review it before publishing.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workshop could not be created.');
    } finally {
      setSaving(false);
    }
  }

  async function transition(workshop: Workshop, action: 'publish' | 'archive') {
    if (
      action === 'archive' &&
      !window.confirm('Archive "' + workshop.title + '"? This removes it from public discovery.')
    )
      return;
    setError(null);
    setNotice(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/workshops/' + workshop.id + '/' + action,
        { method: 'POST' },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'Workshop state could not be changed.';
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
    setEditCustomCategoryName('');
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
      ...(editCategoryId === '__custom__'
        ? { categoryName: editCustomCategoryName }
        : { categoryId: editCategoryId || null }),
      visibility: editVisibility,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the workshop details.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/workshops/' + editingWorkshop.id,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      const payload: unknown = await response.json().catch(() => null);
      const value =
        typeof payload === 'object' && payload !== null && 'workshop' in payload
          ? payload.workshop
          : null;
      const result = workshopSchema.safeParse(value);
      if (!response.ok || !result.success) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'Workshop changes could not be saved.';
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

  const field =
    'mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]';
  const visibleWorkshops = workshops.filter((workshop) => {
    const matchesQuery = (workshop.title + ' ' + (workshop.summary ?? ''))
      .toLowerCase()
      .includes(workshopQuery.trim().toLowerCase());
    return matchesQuery && (statusFilter === 'ALL' || workshop.status === statusFilter);
  });
  return (
    <section className="motion-enter">
      <header className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--primary)]">
          Your catalogue
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.065em] sm:text-4xl">
          Experiences worth{' '}
          <em className="font-serif font-normal text-[var(--primary)]">sharing.</em>
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
          Create, prepare, and publish the experiences your organization offers. Each workshop can
          have its own schedule and reservations.
        </p>
        <div className="mt-5 inline-flex rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold text-[var(--muted)]">
          Workshop catalogue · Draft to published
        </div>
      </header>
      {error ? (
        <p
          role="alert"
          className="mt-5 rounded-lg bg-[var(--danger-surface)] p-3 text-sm text-[var(--danger)]"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="mt-5 rounded-lg bg-[var(--success-surface)] p-3 text-sm text-[var(--success)]"
        >
          {notice}
        </p>
      ) : null}
      <form
        id="create-workshop"
        onSubmit={create}
        className="motion-enter mt-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_12px_38px_rgba(24,37,30,.045)] sm:p-7"
      >
        <div>
          <h3 className="font-semibold">Create a workshop</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">
            New workshops start as drafts and are not visible publicly until published.
          </p>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold sm:col-span-2">
            Workshop title
            <input
              className={field}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={3}
              maxLength={180}
              required
              placeholder="e.g. Introduction to pottery"
            />
          </label>
          <label className="text-xs font-semibold">
            Category
            <CustomSelect
              ariaLabel="Category"
              value={categoryId}
              onChange={setCategoryId}
              options={[
                { value: '', label: 'No category' },
                ...categories.map((category) => ({ value: category.id, label: category.name })),
                { value: '__custom__', label: '+ Add a custom category' },
              ]}
            />
            {categoryId === '__custom__' ? (
              <input
                className={field + ' mt-2'}
                value={customCategoryName}
                onChange={(event) => setCustomCategoryName(event.target.value)}
                minLength={1}
                maxLength={100}
                required
                placeholder="Enter a category name"
                aria-label="New category name"
              />
            ) : null}
          </label>
          <label className="text-xs font-semibold">
            Visibility
            <CustomSelect
              ariaLabel="Visibility"
              value={visibility}
              onChange={(value) => setVisibility(value as 'PUBLIC' | 'UNLISTED')}
              options={[
                { value: 'PUBLIC', label: 'Public' },
                { value: 'UNLISTED', label: 'Unlisted' },
              ]}
            />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Short summary
            <textarea
              className={field + ' min-h-20 py-3'}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              maxLength={500}
            />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Description
            <textarea
              className={field + ' min-h-28 py-3'}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={20000}
            />
          </label>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving || title.trim().length < 3}
            className="min-h-11 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)] disabled:opacity-50"
          >
            {saving ? 'Creating…' : 'Create draft'}
          </button>
        </div>
      </form>
      <div className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[var(--primary)]">
              Your collection
            </p>
            <h3 className="mt-1 text-xl font-semibold tracking-[-.04em]">All workshops</h3>
          </div>
          <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold text-[var(--muted)]">
            {workshops.length} in your catalogue
          </span>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">Search workshops</span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-[var(--muted)]"
            >
              ⌕
            </span>
            <input
              value={workshopQuery}
              onChange={(event) => setWorkshopQuery(event.target.value)}
              placeholder="Search your workshops…"
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 text-xs outline-none transition focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/10"
            />
          </label>
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filter workshops by status"
          >
            {(['ALL', 'PUBLISHED', 'DRAFT', 'ARCHIVED'] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                className={
                  'min-h-9 rounded-full border px-3.5 text-[10px] font-semibold transition ' +
                  (statusFilter === status
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--primary)] hover:text-[var(--primary)]')
                }
              >
                {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="h-40 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
            <div className="h-40 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
          </div>
        ) : workshops.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center">
            <p className="font-semibold">Your catalogue is ready for its first idea.</p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Create a workshop above. You can publish it after adding a future session.
            </p>
          </div>
        ) : visibleWorkshops.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-10 text-center text-sm text-[var(--muted)]">
            No workshops match this search or status filter.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {visibleWorkshops.map((workshop, index) => (
              <article
                key={workshop.id}
                className="motion-card relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_8px_28px_rgba(24,37,30,.035)]"
              >
                <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--primary)] via-[#9aaf88] to-[#d5e3a2]" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase tracking-[.14em] text-[var(--muted)]">
                      {workshop.categoryId
                        ? (categories.find((item) => item.id === workshop.categoryId)?.name ??
                          'Category')
                        : 'Uncategorized'}
                    </p>
                    <h4 className="mt-2 line-clamp-2 text-base font-semibold tracking-[-.035em]">
                      {workshop.title}
                    </h4>
                  </div>
                  <span
                    className={
                      'shrink-0 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide ' +
                      (workshop.status === 'PUBLISHED'
                        ? 'bg-[var(--success-surface)] text-[var(--success)]'
                        : workshop.status === 'DRAFT'
                          ? 'bg-[var(--warning-surface)] text-[var(--warning)]'
                          : 'bg-[var(--surface-muted)] text-[var(--muted)]')
                    }
                  >
                    {workshop.status}
                  </span>
                </div>
                <div className="mt-5 flex items-center gap-4 border-t border-[var(--border)] pt-4 text-[10px] text-[var(--muted)]">
                  <span>{sessionCounts[workshop.id] ?? 0} sessions</span>
                  <span>{workshop.visibility.toLowerCase()} listing</span>
                  <span className="ml-auto">#{String(index + 1).padStart(2, '0')}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => beginEdit(workshop)}
                    className="min-h-9 rounded-lg border border-[var(--border)] px-3.5 text-[10px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
                  >
                    Edit details
                  </button>
                  {workshop.status === 'DRAFT' ? (
                    <button
                      type="button"
                      onClick={() => void transition(workshop, 'publish')}
                      className="motion-press min-h-9 rounded-lg bg-[var(--primary)] px-3.5 text-[10px] font-semibold text-white transition hover:bg-[var(--primary-strong)]"
                    >
                      Publish
                    </button>
                  ) : null}
                  {workshop.status !== 'ARCHIVED' ? (
                    <button
                      type="button"
                      onClick={() => void transition(workshop, 'archive')}
                      className="min-h-9 rounded-lg px-3.5 text-[10px] font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-muted)]"
                    >
                      Archive
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      {editingWorkshop ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-workshop-title"
            onSubmit={saveEdit}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-[var(--surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary)]">
                  Workshop details
                </p>
                <h3 id="edit-workshop-title" className="mt-2 text-xl font-semibold">
                  Edit workshop
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingWorkshop(null)}
                className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold sm:col-span-2">
                Title
                <input
                  className={field}
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  minLength={3}
                  maxLength={180}
                  required
                />
              </label>
              <label className="text-xs font-semibold">
                Category
                <CustomSelect
                  ariaLabel="Edit category"
                  value={editCategoryId}
                  onChange={setEditCategoryId}
                  options={[
                    { value: '', label: 'No category' },
                    ...categories.map((category) => ({ value: category.id, label: category.name })),
                    { value: '__custom__', label: '+ Add a custom category' },
                  ]}
                />
                {editCategoryId === '__custom__' ? (
                  <input
                    className={field + ' mt-2'}
                    value={editCustomCategoryName}
                    onChange={(event) => setEditCustomCategoryName(event.target.value)}
                    minLength={1}
                    maxLength={100}
                    required
                    placeholder="Enter a category name"
                    aria-label="New category name"
                  />
                ) : null}
              </label>
              <label className="text-xs font-semibold">
                Visibility
                <CustomSelect
                  ariaLabel="Edit visibility"
                  value={editVisibility}
                  onChange={(value) => setEditVisibility(value as 'PUBLIC' | 'UNLISTED')}
                  options={[
                    { value: 'PUBLIC', label: 'Public' },
                    { value: 'UNLISTED', label: 'Unlisted' },
                  ]}
                />
              </label>
              <label className="text-xs font-semibold sm:col-span-2">
                Short summary
                <textarea
                  className={field + ' min-h-20 py-3'}
                  value={editSummary}
                  onChange={(event) => setEditSummary(event.target.value)}
                  maxLength={500}
                />
              </label>
              <label className="text-xs font-semibold sm:col-span-2">
                Description
                <textarea
                  className={field + ' min-h-28 py-3'}
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                  maxLength={20000}
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingWorkshop(null)}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || editTitle.trim().length < 3}
                className="min-h-10 rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
