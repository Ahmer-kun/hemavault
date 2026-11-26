import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { LoadingState } from '../../components/ui/States';
import { verifyEmail } from '../../lib/api/auth';
import { errorMessage } from '../../lib/api/client';
import { AuthLayout } from './AuthLayout';

const attemptedTokens = new Set<string>();

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const queryToken = params.get('token') ?? '';
  const [token, setToken] = useState(queryToken);
  const [state, setState] = useState<'idle' | 'verifying' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!queryToken || attemptedTokens.has(queryToken)) return;
    attemptedTokens.add(queryToken);
    setState('verifying');
    verifyEmail(queryToken)
      .then((result) => {
        setState('success');
        setMessage(result.message);
      })
      .catch((cause: unknown) => {
        setState('error');
        setMessage(errorMessage(cause));
      });
  }, [queryToken]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState('verifying');
    setMessage(null);
    try {
      const result = await verifyEmail(token.trim());
      setState('success');
      setMessage(result.message);
    } catch (cause) {
      setState('error');
      setMessage(errorMessage(cause));
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Verification links expire. If yours has expired, request a new one from your administrator."
      footer={
        <p>
          <Link className="font-medium text-brand-700 underline" to="/sign-in">
            Back to sign in
          </Link>
        </p>
      }
    >
      {state === 'verifying' ? <LoadingState label="Verifying your email…" /> : null}
      {state === 'success' ? (
        <div className="space-y-4">
          <Alert tone="success" title="Email verified">
            {message ?? 'Your email address is verified. You can sign in now.'}
          </Alert>
          <Link className="font-medium text-brand-700 underline" to="/sign-in">
            Continue to sign in
          </Link>
        </div>
      ) : null}
      {state === 'error' ? (
        <div className="space-y-4">
          <Alert tone="danger" title="Verification failed">
            {message}
          </Alert>
        </div>
      ) : null}
      {state === 'idle' || state === 'error' ? (
        <form className="space-y-4" onSubmit={onSubmit} noValidate>
          <TextField
            label="Verification token"
            hint="Paste the token from your verification email if it is not already in the address bar."
            required
            value={token}
            onChange={(event) => setToken(event.target.value)}
          />
          <Button type="submit" loadingLabel="Verifying…">
            Verify email
          </Button>
        </form>
      ) : null}
    </AuthLayout>
  );
}
