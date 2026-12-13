import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { buildPaths, DOCS_PATH } from '@/lib/paths';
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

const paths = buildPaths(false);
const DISABLED_MESSAGE = 'This account has been disabled. If you think this is a mistake, contact the people who run this Hirevexa site.';

/** What the side panel says, by the kind of account being created. */
const SIDE = {
  recruiter: {
    lead: <>One place for the whole hiring <em className="accent-serif text-emerald-700">loop</em>, from the job post to the decision.</>,
    points: [
      ['Post a job', 'Paste the description. The requirements and a tailored assessment are drafted for you to edit.'],
      ['Share one link', 'Candidates apply, take the assessment and do the AI interview from the same place.'],
      ['Decide from one scorecard', 'Resume fit with evidence, assessment result and interview transcript, side by side.'],
    ],
    aside: <>Just looking? <Link to="/demo" className={textLink}>Open the live demo</Link>, no account needed.</>,
  },
  candidate: {
    lead: <>Know how your resume <em className="accent-serif text-emerald-700">reads</em> before a recruiter does, and keep every application in one place.</>,
    points: [
      ['Score your resume', 'Seven checks, from measurable results to structure, with the exact lines worth rewriting.'],
      ['Check your fit', 'Compare your saved resume with any job on the board in one click, before you apply.'],
      ['Track every application', 'See what is left to do and where each application stands.'],
    ],
    aside: <>Not ready for an account? <Link to={paths.resumeScore} className={textLink}>Score a resume for free</Link>, nothing is stored.</>,
  },
};

/** Split screen: the form on the left, what the account gives you on the right (large screens only). */
function AuthLayout({ title, subtitle, side = SIDE.recruiter, children, footer }) {
  useDocumentTitle(title);
  return (
    <div className="grid min-h-dvh bg-background font-sans text-gray-900 antialiased lg:grid-cols-2">
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo />
          <Link to={DOCS_PATH} className="rounded text-sm text-gray-600 outline-none hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600">Docs</Link>
        </div>
        <FadeIn className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="font-display text-4xl font-light tracking-[-0.04em]">{title}</h1>
          <p className="mt-3 text-[15px] font-light leading-relaxed text-gray-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-sm text-gray-600">{footer}</p>
        </FadeIn>
      </main>
      <aside className="m-4 hidden rounded-[1.5rem] border border-gray-200/70 bg-white px-16 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)] lg:flex lg:flex-col lg:justify-center">
        <p className="max-w-md font-display text-[2rem] leading-[1.15] font-light tracking-[-0.04em] text-gray-900">{side.lead}</p>
        <ol className="mt-10 max-w-md space-y-7">
          {side.points.map(([heading, body], index) => (
            <li key={heading} className="flex gap-4">
              <span aria-hidden="true" className="font-display text-sm font-medium text-emerald-700 tabular-nums">0{index + 1}</span>
              <div>
                <p className="text-[15px] font-medium">{heading}</p>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-12 text-sm text-gray-600">{side.aside}</p>
      </aside>
    </div>
  );
}

/** Where to go after signing in: back to where they were headed if that is in their own area, otherwise their home. */
function destinationFor(user, from) {
  const home = paths.homeFor(user.role);
  return from && (from === home || from.startsWith(`${home}/`)) ? from : home;
}

/** Shared submit handling: validate, call the auth action, route by role. */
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
      const user = await action(fields);
      navigate(destinationFor(user, location.state?.from), { replace: true });
    } catch (error) {
      setFormError(error.code === 'account_disabled' ? DISABLED_MESSAGE : errorMessage(error));
      setBusy(false);
    }
  };
  return { errors, formError, busy, submit };
}

export function LoginPage() {
  const { status, user, signIn } = useAuth();
  const location = useLocation();
  const [fields, setFields] = useState({ email: '', password: '' });
  const set = (name) => (event) => setFields({ ...fields, [name]: event.target.value });
  const { errors, formError, busy, submit } = useAuthForm((values) => {
    const found = {};
    if (!isEmail(values.email)) found.email = 'Enter your email address';
    if (!values.password) found.password = 'Enter your password';
    return found;
  }, ({ email, password }) => signIn({ email: email.trim(), password }));

  if (status === 'authed' && !busy) return <Navigate to={paths.homeFor(user.role)} replace />;

  // Shown when the server ended the session because an admin disabled the account.
  const notice = location.state?.reason === 'account_disabled' ? DISABLED_MESSAGE : '';

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Pick up where you left off."
      footer={<>New to Hirevexa? <Link to="/signup" className={textLink}>Create an account</Link></>}
    >
      <form onSubmit={(event) => submit(event, fields)} noValidate className="space-y-5">
        <Field label="Email" error={errors.email}>
          <Input type="email" autoComplete="email" value={fields.email} onChange={set('email')} disabled={busy} />
        </Field>
        <Field label="Password" error={errors.password}>
          <Input type="password" autoComplete="current-password" value={fields.password} onChange={set('password')} disabled={busy} />
        </Field>
        <InlineError>{formError || notice}</InlineError>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}

const ROLE_CHOICES = [
  { role: 'recruiter', label: 'I’m hiring', hint: 'Post jobs and review candidates' },
  { role: 'candidate', label: 'I’m looking for a job', hint: 'Score your resume and track applications' },
];

/** The first decision on the signup form: which kind of account this is. */
function RoleChoice({ value, onChange, disabled }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">What brings you to Hirevexa?</legend>
      <div className="grid grid-cols-2 gap-2">
        {ROLE_CHOICES.map((choice) => {
          const selected = value === choice.role;
          return (
            <label
              key={choice.role}
              className={cn(
                'relative cursor-pointer rounded-2xl border px-4 py-3.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-emerald-600',
                selected ? 'border-emerald-600 bg-emerald-50/60' : 'border-gray-200 bg-white hover:border-gray-300'
              )}
            >
              <input
                type="radio"
                name="role"
                value={choice.role}
                checked={selected}
                onChange={() => onChange(choice.role)}
                className="sr-only"
              />
              <span className={cn('block text-sm font-medium', selected ? 'text-emerald-900' : 'text-gray-900')}>{choice.label}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">{choice.hint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function SignupPage() {
  const { status, user, signUp } = useAuth();
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState(searchParams.get('role') === 'candidate' ? 'candidate' : 'recruiter');
  const [fields, setFields] = useState({ name: '', company: '', email: '', password: '' });
  const set = (name) => (event) => setFields({ ...fields, [name]: event.target.value });
  const hiring = role === 'recruiter';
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
    role,
    ...(hiring && company.trim() ? { company: company.trim() } : {}),
  }));

  if (status === 'authed' && !busy) return <Navigate to={paths.homeFor(user.role)} replace />;

  return (
    <AuthLayout
      title="Create your account"
      subtitle={hiring ? 'Post your first job in a few minutes.' : 'Free for candidates. Applying to a job never requires an account.'}
      side={SIDE[role]}
      footer={<>Already have an account? <Link to="/login" className={textLink}>Sign in</Link></>}
    >
      <form onSubmit={(event) => submit(event, fields)} noValidate className="space-y-5">
        <RoleChoice value={role} onChange={setRole} disabled={busy} />
        <Field label="Your name" error={errors.name}>
          <Input autoComplete="name" value={fields.name} onChange={set('name')} disabled={busy} />
        </Field>
        {hiring && (
          <Field label="Company" optional hint="Shown to candidates on your job pages">
            <Input autoComplete="organization" value={fields.company} onChange={set('company')} disabled={busy} />
          </Field>
        )}
        <Field
          label={hiring ? 'Work email' : 'Email'}
          error={errors.email}
          hint={hiring ? undefined : 'Applications you already made with this email appear in your account'}
        >
          <Input type="email" autoComplete="email" value={fields.email} onChange={set('email')} disabled={busy} />
        </Field>
        <Field label="Password" error={errors.password} hint="At least 8 characters">
          <Input type="password" autoComplete="new-password" value={fields.password} onChange={set('password')} disabled={busy} />
        </Field>
        <InlineError>{formError}</InlineError>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {hiring ? 'Create recruiter account' : 'Create candidate account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
