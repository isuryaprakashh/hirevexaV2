import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { cn } from '@/lib/utils';
import { errorMessage, formatDate } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { FadeIn, Page, PageHeader } from '@/components/shared/PageHeader';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { ListControls, ListSkeleton } from './ListControls';
import { useListParams } from './useListParams';

const PER_PAGE = 25;
const ROLE_OPTIONS = [['', 'All roles'], ['recruiter', 'Recruiters'], ['candidate', 'Candidates'], ['admin', 'Admins']];
const ROLE_LABEL = { recruiter: 'Recruiter', candidate: 'Candidate', admin: 'Admin' };

/** What the counts mean for each role. */
function activity(user) {
  if (user.role === 'recruiter') return `${user.jobs_count} job${user.jobs_count === 1 ? '' : 's'}`;
  if (user.role === 'candidate') return `${user.applications_count} application${user.applications_count === 1 ? '' : 's'}`;
  return '';
}

function UserRow({ user, self, onToggle }) {
  return (
    <li className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_7rem_8rem_auto] sm:items-center">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className={cn('truncate text-sm font-medium', user.disabled ? 'text-gray-600' : 'text-gray-900')}>{user.name}</span>
          {user.disabled && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">Disabled</span>}
          {self && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">You</span>}
        </p>
        <p className="truncate text-[13px] text-gray-600">{user.email}{user.company ? ` · ${user.company}` : ''}</p>
      </div>
      <p className="text-sm text-gray-700">
        {ROLE_LABEL[user.role] ?? user.role}
        {activity(user) && <span className="block text-[13px] text-gray-600">{activity(user)}</span>}
      </p>
      <p className="text-[13px] text-gray-600">Joined {formatDate(user.created_at)}</p>
      <div className="sm:justify-self-end">
        {self ? (
          <span className="text-[13px] text-gray-600">Cannot disable yourself</span>
        ) : (
          <Button variant={user.disabled ? 'outline' : 'ghost'} size="sm" onClick={() => onToggle(user)}
            className={user.disabled ? undefined : 'text-rose-700 hover:bg-rose-50 hover:text-rose-800'}
            aria-label={`${user.disabled ? 'Enable' : 'Disable'} ${user.name}`}
          >
            {user.disabled ? 'Enable' : 'Disable'}
          </Button>
        )}
      </div>
    </li>
  );
}

/** /admin/users: everyone on the platform, with disable and enable. Admins never see resumes or scorecards. */
export function AdminUsersPage() {
  const { user: me } = useAuth();
  const { q, filter: role, page, update } = useListParams('role');
  const params = { q, role, page, per_page: PER_PAGE };
  const { data, error, loading, reload, setData } = useResource(`admin-users:${JSON.stringify(params)}`, () => api.admin.users(params));
  // The dialog keeps showing the last account while it animates closed.
  const [pending, setPending] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ask = (user) => { setPending(user); setOpen(true); };

  const confirm = async () => {
    setBusy(true);
    try {
      const { user } = await api.admin.updateUser(pending.id, { disabled: !pending.disabled });
      setData((current) => ({ ...current, users: current.users.map((item) => (item.id === user.id ? { ...item, ...user } : item)) }));
      toast.success(user.disabled ? `${user.name} is disabled` : `${user.name} is enabled again`);
      setOpen(false);
    } catch (failure) {
      toast.error('The account could not be changed', { description: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader title="Users" description="Recruiters, candidates and admins. Disabling an account signs it out everywhere." />
      <ListControls
        q={q}
        filter={role}
        onChange={({ filter, ...rest }) => update(filter !== undefined ? { role: filter } : rest)}
        searchLabel="Name, email or company"
        filterLabel="Role"
        options={ROLE_OPTIONS}
      />
      {loading && <ListSkeleton label="Loading users" />}
      {error && <ErrorState title="Users could not be loaded" error={error} onRetry={reload} />}
      {data && (data.users.length ? (
        <FadeIn>
          <p className="mb-2 text-[13px] text-gray-600" aria-live="polite">{data.total.toLocaleString()} user{data.total === 1 ? '' : 's'}</p>
          <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
            {data.users.map((user) => <UserRow key={user.id} user={user} self={user.id === me?.id} onToggle={ask} />)}
          </ul>
          <Pagination page={data.page} total={data.total} perPage={data.per_page} onPage={(next) => update({ page: next > 1 ? String(next) : '' })} />
        </FadeIn>
      ) : (
        <EmptyState title="No users match" body={q || role ? 'Try another search or role.' : 'Nobody has signed up yet.'} />
      ))}

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={pending?.disabled ? `Enable ${pending?.name}?` : `Disable ${pending?.name}?`}
        description={pending?.disabled
          ? 'They can sign in again straight away.'
          : 'They are signed out everywhere and cannot sign in until you enable the account again. Nothing they created is deleted.'}
        confirmLabel={pending?.disabled ? 'Enable account' : 'Disable account'}
        destructive={!pending?.disabled}
        busy={busy}
        onConfirm={confirm}
      />
    </Page>
  );
}
