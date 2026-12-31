'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import {
  organizationInvitationListResponseSchema,
  organizationMemberListResponseSchema,
  type OrganizationInvitation,
  type OrganizationMember,
} from '@workshopos/contracts';
import { useAuth } from '@/components/auth-provider';
import { CustomSelect } from '@/components/ui/select';

type Member = OrganizationMember;
type Invitation = OrganizationInvitation;

type Role = 'ADMIN' | 'WORKSHOP_MANAGER' | 'STAFF';

export function TeamManagement({ organizationId }: { organizationId: string }) {
  const { apiFetch } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('STAFF');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [memberResponse, invitationResponse] = await Promise.all([
        apiFetch('/api/backend/organizations/' + organizationId + '/members'),
        apiFetch('/api/backend/organizations/' + organizationId + '/invitations'),
      ]);
      const [memberPayload, invitationPayload] = await Promise.all([
        memberResponse.json().catch(() => null),
        invitationResponse.json().catch(() => null),
      ]);
      const parsedMembers = organizationMemberListResponseSchema.safeParse(memberPayload);
      const parsedInvitations =
        organizationInvitationListResponseSchema.safeParse(invitationPayload);
      if (
        !memberResponse.ok ||
        !parsedMembers.success ||
        !invitationResponse.ok ||
        !parsedInvitations.success
      ) {
        throw new Error(
          memberResponse.status === 403 || invitationResponse.status === 403
            ? 'Your role does not allow team administration.'
            : 'Team information could not be loaded.',
        );
      }
      setMembers(parsedMembers.data.members);
      setInvitations(parsedInvitations.data.invitations);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Team information is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/invitations',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), role }),
        },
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
            : 'Invitation could not be created.';
        throw new Error(message);
      }
      setEmail('');
      setNotice(
        'Invitation created. The invitation email will be delivered by the background worker.',
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invitation could not be created.');
    } finally {
      setSaving(false);
    }
  }

  async function updateMember(member: Member, nextRole: Role | 'REMOVE') {
    if (
      !window.confirm(
        nextRole === 'REMOVE'
          ? 'Remove ' + member.user.displayName + ' from this organization?'
          : 'Change ' + member.user.displayName + ' role to ' + nextRole.replaceAll('_', ' ') + '?',
      )
    )
      return;
    setError(null);
    try {
      const response =
        nextRole === 'REMOVE'
          ? await apiFetch(
              '/api/backend/organizations/' + organizationId + '/members/' + member.id,
              { method: 'DELETE' },
            )
          : await apiFetch(
              '/api/backend/organizations/' + organizationId + '/members/' + member.id,
              {
                method: 'PATCH',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ role: nextRole }),
              },
            );
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error !== null &&
          'message' in payload.error &&
          typeof payload.error.message === 'string'
            ? payload.error.message
            : 'The member change could not be saved.';
        throw new Error(message);
      }
      setNotice(nextRole === 'REMOVE' ? 'Team member removed.' : 'Team role updated.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The member change could not be saved.');
    }
  }

  async function revoke(invitation: Invitation) {
    if (!window.confirm('Revoke the pending invitation for ' + invitation.email + '?')) return;
    setError(null);
    try {
      const response = await apiFetch(
        '/api/backend/organizations/' + organizationId + '/invitations/' + invitation.id,
        { method: 'DELETE' },
      );
      if (!response.ok) throw new Error('The invitation could not be revoked.');
      setNotice('Invitation revoked.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The invitation could not be revoked.');
    }
  }

  const input =
    'min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm outline-none focus:border-[var(--primary)]';
  return (
    <section className="motion-enter">
      <header className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[var(--primary)]">
          Access and collaboration
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.065em] sm:text-4xl">
          Your people, <em className="font-serif font-normal text-[var(--primary)]">together.</em>
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
          Invite trusted teammates and give each person the access they need to help your workshops
          thrive.
        </p>
        <div className="mt-5 flex flex-wrap gap-2 text-[10px] font-semibold text-[var(--muted)]">
          <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5">
            Role-based access
          </span>
          <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5">
            Invitation management
          </span>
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
        onSubmit={invite}
        className="mt-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <h3 className="font-semibold">Invite a teammate</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px_auto]">
          <label className="text-xs font-semibold">
            Email address
            <input
              className={input + ' mt-2 w-full'}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={320}
              required
              placeholder="teammate@example.com"
            />
          </label>
          <label className="text-xs font-semibold">
            Organization role
            <CustomSelect
              ariaLabel="Invitation role"
              value={role}
              onChange={(value) => setRole(value as Role)}
              options={[
                { value: 'STAFF', label: 'Staff' },
                { value: 'WORKSHOP_MANAGER', label: 'Workshop manager' },
                { value: 'ADMIN', label: 'Admin' },
              ]}
            />
          </label>
          <button
            type="submit"
            disabled={saving || !email.trim()}
            className="mt-auto min-h-11 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-strong)] disabled:opacity-50"
          >
            {saving ? 'Sending…' : 'Send invitation'}
          </button>
        </div>
        <p className="mt-3 text-[11px] text-[var(--muted)]">
          Invitations expire after seven days. The invitation link is sent by email.
        </p>
      </form>
      <section className="mt-8">
        <h3 className="text-lg font-semibold">Active members</h3>
        {loading ? (
          <div className="mt-4 h-36 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        ) : (
          <div className="mt-4 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {members.map((member) => (
              <article
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div>
                  <p className="text-sm font-semibold">{member.user.displayName}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">{member.user.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase text-[var(--muted)]">
                    {member.role.replaceAll('_', ' ')}
                  </span>
                  {member.role !== 'OWNER' ? (
                    <>
                      <CustomSelect
                        ariaLabel={'Change role for ' + member.user.displayName}
                        value={member.role}
                        onChange={(value) => void updateMember(member, value as Role)}
                        options={[
                          { value: 'ADMIN', label: 'Admin' },
                          { value: 'WORKSHOP_MANAGER', label: 'Workshop manager' },
                          { value: 'STAFF', label: 'Staff' },
                        ]}
                      />
                      <button
                        type="button"
                        onClick={() => void updateMember(member, 'REMOVE')}
                        className="min-h-9 rounded-lg border border-[var(--danger-border)] px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-surface)]"
                      >
                        Remove
                      </button>
                    </>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="mt-8">
        <h3 className="text-lg font-semibold">Invitations</h3>
        {!loading && invitations.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">No invitations to display.</p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {invitations.map((invitation) => (
              <article
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div>
                  <p className="text-sm font-semibold">{invitation.email}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {invitation.role.replaceAll('_', ' ')} · expires{' '}
                    {new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(
                      new Date(invitation.expiresAt),
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[10px] font-semibold uppercase text-[var(--muted)]">
                    {invitation.status}
                  </span>
                  {invitation.status === 'PENDING' ? (
                    <button
                      type="button"
                      onClick={() => void revoke(invitation)}
                      className="min-h-9 rounded-lg border border-[var(--danger-border)] px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-surface)]"
                    >
                      Revoke
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
