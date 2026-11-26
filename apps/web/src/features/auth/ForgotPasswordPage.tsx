import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { forgotPassword } from '../../lib/api/auth';
import { errorMessage } from '../../lib/api/client';
import { AuthLayout } from './AuthLayout';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await forgotPassword(email.trim());
      setMessage(result.message);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email address and we will send reset instructions if an account exists."
      footer={
        <p>
          <Link className="font-medium text-brand-700 underline" to="/sign-in">
            Back to sign in
          </Link>
        </p>
      }
    >
      {message ? (
        <Alert tone="info" title="Check your inbox">
          {message}
        </Alert>
      ) : (
        <form className="space-y-4" onSubmit={onSubmit} noValidate>
          {error ? (
            <Alert tone="danger" title="Request failed">
              {error}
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
          <Button type="submit" busy={busy} loadingLabel="Sending…">
            Send reset instructions
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
