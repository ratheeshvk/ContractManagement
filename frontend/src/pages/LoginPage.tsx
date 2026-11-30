import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, SESSION_EXPIRED_KEY } from '../api';
import { homeFor, ROLE_LABEL, SEEDED_USERS } from '../auth/roles';
import { useAuth } from '../auth/useAuth';
import { ThemeToggle } from '../components/ThemeToggle';

/** Only same-app paths are accepted as ?next= so the login page can't redirect off-site. */
function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : null;
}

function messageOf(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Sign-in failed, please try again.';
}

export function LoginPage() {
  const { user, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  const [expired] = useState(() => sessionStorage.getItem(SESSION_EXPIRED_KEY) === '1');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return null;
  if (user && !busy) return <Navigate to={next ?? homeFor(user.role)} replace />;

  async function go(address: string, onError: (message: string) => void) {
    setBusy(true);
    setEmailError(null);
    setCardError(null);
    try {
      const signedIn = await signIn(address);
      navigate(next ?? homeFor(signedIn.role), { replace: true });
    } catch (err) {
      onError(messageOf(err));
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const address = email.trim();
    if (!address) {
      setEmailError('Enter an email address');
      return;
    }
    void go(address, setEmailError);
  }

  return (
    <div className="login">
      <div className="login-theme">
        <ThemeToggle />
      </div>
      <section className="card login-card" aria-labelledby="login-title">
        <div className="brand login-brand">
          <span className="brand-mark" aria-hidden="true">N</span>
          Northstar CLM
        </div>
        <h1 id="login-title">Sign in as…</h1>

        {expired && (
          <p className="notice" role="alert">
            Your session expired, please sign in again.
          </p>
        )}

        <ul className="user-grid" aria-label="Seeded users">
          {SEEDED_USERS.map((u) => (
            <li key={u.email}>
              <button
                type="button"
                className="user-card"
                disabled={busy}
                onClick={() => void go(u.email, setCardError)}
              >
                <span className="user-card-name">{u.name}</span>
                <span className="user-card-role">{ROLE_LABEL[u.role]}</span>
              </button>
            </li>
          ))}
        </ul>
        {cardError && (
          <p className="field-error" role="alert">
            {cardError}
          </p>
        )}

        <form className="login-email" onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor="login-email">or sign in with email</label>
            <div className="row">
              <input
                id="login-email"
                className="input"
                type="email"
                autoComplete="email"
                placeholder="name@northstar.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={emailError ? 'true' : undefined}
                aria-describedby={emailError ? 'login-email-error' : undefined}
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Sign in
              </button>
            </div>
            {emailError && (
              <span id="login-email-error" className="field-error" role="alert">
                {emailError}
              </span>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
