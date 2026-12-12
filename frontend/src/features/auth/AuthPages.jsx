import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage, isEmail } from '@/lib/format';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Logo } from '@/components/shared/Logo';
import { FadeIn } from '@/components/shared/PageHeader';
import { InlineError } from '@/components/shared/states';

const textLink = 'rounded font-medium text-emerald-700 underline-offset-2 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

const LOOP = [
  ['Post a job', 'Paste the description. The requirements and a tailored assessment are drafted for you to edit.'],
  ['Share one link', 'Candidates apply, take the assessment and do the AI interview from the same place.'],
  ['Decide from one scorecard', 'Resume fit with evidence, assessment result and interview transcript, side by side.'],
];

/** Split screen: the form on the left, the product loop on the right (large screens only). */
function AuthLayout({ title, subtitle, children, footer }) {
  useDocumentTitle(title);
  return (
    <div className="grid min-h-dvh bg-white font-sans text-gray-900 antialiased lg:grid-cols-2">
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <FadeIn className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-2 text-[15px] text-gray-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-sm text-gray-600">{footer}</p>
        </FadeIn>
      </main>
      <aside className="hidden border-l border-gray-200 bg-gray-50 px-16 lg:flex lg:flex-col lg:justify-center">
        <p className="max-w-md font-display text-2xl leading-snug font-bold tracking-tight">
          One place for the whole hiring loop, from the job post to the decision.
        </p>
        <ol className="mt-10 max-w-md space-y-7">
          {LOOP.map(([heading, body], index) => (
            <li key={heading} className="flex gap-4">
              <span aria-hidden="true" className="font-display text-sm font-bold text-emerald-700 tabular-nums">0{index + 1}</span>
              <div>
                <p className="text-[15px] font-semibold">{heading}</p>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-12 text-sm text-gray-600">
          Just looking? <Link to="/demo" className={textLink}>Open the live demo</Link>, no account needed.
        </p>
      </aside>
    </div>
  );
}

/** Shared submit handling: validate, call the auth action, go to where the user was headed. */
function useAuthForm(validate, action) {
  const navigate = useNavigate();
  const location = useLocation();
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event, fields) => {
    event.preventDefault();
    const found = validate(fields);
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await action(fields);
      navigate(location.state?.from || '/app', { replace: true });
    } catch (error) {
      setFormError(errorMessage(error));
      setBusy(false);
    }
  };
  return { errors, formError, busy, submit };
}

export function LoginPage() {
  const { status, signIn } = useAuth();
  const [fields, setFields] = useState({ email: '', password: '' });
  const set = (name) => (event) => setFields({ ...fields, [name]: event.target.value });
  const { errors, formError, busy, submit } = useAuthForm((values) => {
    const found = {};
    if (!isEmail(values.email)) found.email = 'Enter your email address';
    if (!values.password) found.password = 'Enter your password';
    return found;
  }, ({ email, password }) => signIn({ email: email.trim(), password }));

  if (status === 'authed' && !busy) return <Navigate to="/app" replace />;

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Your jobs and candidates are waiting."
      footer={<>New to Hirevexa? <Link to="/signup" className={textLink}>Create an account</Link></>}
    >
      <form onSubmit={(event) => submit(event, fields)} noValidate className="space-y-5">
        <Field label="Email" error={errors.email}>
          <Input type="email" autoComplete="email" value={fields.email} onChange={set('email')} disabled={busy} />
        </Field>
        <Field label="Password" error={errors.password}>
          <Input type="password" autoComplete="current-password" value={fields.password} onChange={set('password')} disabled={busy} />
        </Field>
        <InlineError>{formError}</InlineError>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}

export function SignupPage() {
  const { status, signUp } = useAuth();
  const [fields, setFields] = useState({ name: '', company: '', email: '', password: '' });
  const set = (name) => (event) => setFields({ ...fields, [name]: event.target.value });
  const { errors, formError, busy, submit } = useAuthForm((values) => {
    const found = {};
    if (!values.name.trim()) found.name = 'Enter your name';
    if (!isEmail(values.email)) found.email = 'Enter a valid email address';
    if (values.password.length < 8) found.password = 'Use at least 8 characters';
    return found;
  }, ({ name, company, email, password }) => signUp({
    name: name.trim(),
    email: email.trim(),
    password,
    ...(company.trim() ? { company: company.trim() } : {}),
  }));

  if (status === 'authed' && !busy) return <Navigate to="/app" replace />;

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Post your first job in a few minutes."
      footer={<>Already have an account? <Link to="/login" className={textLink}>Sign in</Link></>}
    >
      <form onSubmit={(event) => submit(event, fields)} noValidate className="space-y-5">
        <Field label="Your name" error={errors.name}>
          <Input autoComplete="name" value={fields.name} onChange={set('name')} disabled={busy} />
        </Field>
        <Field label="Company" optional hint="Shown to candidates on your job pages">
          <Input autoComplete="organization" value={fields.company} onChange={set('company')} disabled={busy} />
        </Field>
        <Field label="Work email" error={errors.email}>
          <Input type="email" autoComplete="email" value={fields.email} onChange={set('email')} disabled={busy} />
        </Field>
        <Field label="Password" error={errors.password} hint="At least 8 characters">
          <Input type="password" autoComplete="new-password" value={fields.password} onChange={set('password')} disabled={busy} />
        </Field>
        <InlineError>{formError}</InlineError>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Create account</Button>
      </form>
    </AuthLayout>
  );
}
