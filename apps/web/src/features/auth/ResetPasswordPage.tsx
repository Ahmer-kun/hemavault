import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { resetPassword } from '../../lib/api/auth';
import { errorMessage } from '../../lib/api/client';
import { AuthLayout } from './AuthLayout';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    password?: string;
    confirmPassword?: string;
    form?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (token.trim().length === 0) nextErrors.form = 'A reset token is required.';
    if (password.length < 12) nextErrors.password = 'Use at least 12 characters.';
    if (password !== confirmPassword) nextErrors.confirmPassword = 'Passwords do not match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setBusy(true);
    try {
      await resetPassword(token.trim(), password);
      setSuccess(true);
    } catch (cause) {
      setErrors({ form: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  if (success) {
    return (
      <AuthLayout title="Password updated" subtitle="Your password has been reset.">
        <Alert tone="success" title="All set">
          Sign in with your new password. Other sessions have been invalidated as part of the reset.
        </Alert>
        <p className="mt-4">
          <Link className="font-medium text-brand-700 underline" to="/sign-in">
            Continue to sign in
          </Link>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Reset links are single-use and expire quickly."
      footer={
        <p>
          <Link className="font-medium text-brand-700 underline" to="/sign-in">
            Back to sign in
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {errors.form ? (
          <Alert tone="danger" title="Reset failed">
            {errors.form}
          </Alert>
        ) : null}
        <TextField
          label="Reset token"
          hint="Pre-filled when you arrive from the reset email."
          required
          value={token}
          onChange={(event) => setToken(event.target.value)}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="12–128 characters."
          required
          error={errors.password}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <TextField
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.confirmPassword}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        <Button type="submit" busy={busy} loadingLabel="Updating password…">
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
