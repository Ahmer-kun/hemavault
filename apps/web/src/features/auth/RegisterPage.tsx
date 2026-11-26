import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { errorMessage } from '../../lib/api/client';
import { register } from '../../lib/api/auth';
import { AuthLayout } from './AuthLayout';

export function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    password?: string;
    confirmPassword?: string;
    form?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (password.length < 12) nextErrors.password = 'Use at least 12 characters.';
    if (password !== confirmPassword) nextErrors.confirmPassword = 'Passwords do not match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setBusy(true);
    try {
      const result = await register(email.trim(), password);
      setSubmitted(result.message);
    } catch (cause) {
      setErrors({ form: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle="Account created"
        footer={
          <p>
            Already verified?{' '}
            <Link className="font-medium text-brand-700 underline" to="/sign-in">
              Sign in
            </Link>
          </p>
        }
      >
        <Alert tone="success" title="Verification required">
          {submitted}
        </Alert>
        <p className="mt-4 text-sm text-ink-muted">
          Follow the verification link in the email, then sign in. If it does not arrive, check your
          spam folder or contact your platform administrator.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Registration requires email verification before you can sign in."
      footer={
        <p>
          Already have an account?{' '}
          <Link className="font-medium text-brand-700 underline" to="/sign-in">
            Sign in
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {errors.form ? (
          <Alert tone="danger" title="Registration failed">
            {errors.form}
          </Alert>
        ) : null}
        <TextField
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          name="new-password"
          autoComplete="new-password"
          required
          hint="12–128 characters."
          error={errors.password}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <TextField
          label="Confirm password"
          type="password"
          name="confirm-password"
          autoComplete="new-password"
          required
          error={errors.confirmPassword}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        <Button type="submit" busy={busy} loadingLabel="Creating account…">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
