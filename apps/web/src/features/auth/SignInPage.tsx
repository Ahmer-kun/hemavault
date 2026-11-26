import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Alert } from '../../components/ui/Alert';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import { isSafeInternalPath } from '../../lib/utils';
import { useAuth } from './useAuth';
import { AuthLayout } from './AuthLayout';

export function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { status, signIn } = useAuth();
  const { notify } = useToast();

  const from = params.get('from');
  const redirectTo = isSafeInternalPath(from) ? from : '/';

  useEffect(() => {
    if (status === 'authenticated') navigate(redirectTo, { replace: true });
  }, [status, navigate, redirectTo]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
      notify({ title: 'Signed in', tone: 'success' });
      navigate(redirectTo, { replace: true });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Use your organisation credentials to access the operations workspace."
      footer={
        <p>
          New to Hemavault?{' '}
          <Link className="font-medium text-brand-700 underline" to="/register">
            Create an account
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {error ? (
          <Alert tone="danger" title="Sign-in failed">
            {error}
          </Alert>
        ) : null}
        <TextField
          label="Email address"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <div className="flex items-center justify-between gap-3">
          <Link className="text-sm font-medium text-brand-700 underline" to="/forgot-password">
            Forgot your password?
          </Link>
          <Button type="submit" busy={busy} loadingLabel="Signing in…">
            Sign in
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
