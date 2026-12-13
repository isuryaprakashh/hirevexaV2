import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn, PageHeader } from '@/components/shared/PageHeader';
import { ErrorState, InlineError } from '@/components/shared/states';

const EDITABLE = ['name', 'phone', 'headline', 'location'];
const toFields = (profile) => Object.fromEntries(EDITABLE.map((key) => [key, profile[key] ?? '']));

function ProfileForm({ profile, onSaved }) {
  const { updateUser } = useAuth();
  const [fields, setFields] = useState(() => toFields(profile));
  const [nameError, setNameError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (name) => (event) => setFields({ ...fields, [name]: event.target.value });
  const changed = EDITABLE.some((key) => fields[key].trim() !== (profile[key] ?? ''));

  const submit = async (event) => {
    event.preventDefault();
    const name = fields.name.trim();
    setNameError(name ? '' : 'Enter your name');
    if (!name) return;
    setBusy(true);
    setFormError('');
    try {
      // Cleared optional fields are sent as null so the profile forgets them.
      const body = Object.fromEntries(EDITABLE.map((key) => [key, fields[key].trim() || (key === 'name' ? name : null)]));
      const { profile: saved } = await api.me.updateProfile(body);
      onSaved(saved);
      setFields(toFields(saved));
      updateUser({ name: saved.name });
      toast.success('Profile saved');
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="max-w-lg space-y-5">
      <Field label="Name" error={nameError}>
        <Input autoComplete="name" value={fields.name} onChange={set('name')} disabled={busy} />
      </Field>
      <Field label="Email" hint="Applications made with this email are linked to your account. It cannot be changed here.">
        <Input type="email" value={profile.email} readOnly disabled />
      </Field>
      <Field label="Phone" optional hint="Filled in for you when you apply">
        <Input type="tel" autoComplete="tel" value={fields.phone} onChange={set('phone')} disabled={busy} />
      </Field>
      <Field label="Headline" optional hint="One line, for example: Frontend engineer, design systems">
        <Input value={fields.headline} onChange={set('headline')} disabled={busy} maxLength={120} />
      </Field>
      <Field label="Location" optional>
        <Input autoComplete="address-level2" value={fields.location} onChange={set('location')} disabled={busy} />
      </Field>
      <InlineError>{formError}</InlineError>
      <Button type="submit" loading={busy} disabled={!changed}>Save changes</Button>
    </form>
  );
}

/** /me/profile: the details used to prefill applications. */
export function MeProfilePage() {
  const { data, error, loading, reload, setData } = useResource('me-profile', api.me.profile);
  return (
    <>
      <PageHeader title="Profile" description="Your details, used to fill in applications for you." />
      {loading && (
        <div role="status" aria-label="Loading your profile" className="max-w-lg space-y-5">
          {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-16 w-full" />)}
        </div>
      )}
      {error && <ErrorState title="Your profile could not be loaded" error={error} onRetry={reload} />}
      {data && (
        <FadeIn>
          <ProfileForm profile={data.profile} onSaved={(profile) => setData({ profile })} />
        </FadeIn>
      )}
    </>
  );
}
