// Sign in with an emailed link or Google. No passwords.
import { useEffect, useState } from 'react';
import { useAuth } from './auth-store';
import { googleEnabled } from './client';

export function SignInDialog() {
  const open = useAuth((s) => s.dialog);
  const reason = useAuth((s) => s.reason);
  const { closeSignIn, signInWithEmail, signInWithGoogle } = useAuth.getState();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [google, setGoogle] = useState(false);
  useEffect(() => { if (open) void googleEnabled().then(setGoogle); }, [open]);
  if (!open) return null;

  const close = () => { closeSignIn(); setSent(false); setError(''); };
  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const err = await signInWithEmail(email.trim());
    setBusy(false);
    if (err) setError(err); else setSent(true);
  };
  const withGoogle = async () => {
    setError('');
    const err = await signInWithGoogle();
    if (err) setError(err);
  };

  return (
    <div className="bom-overlay" role="dialog" aria-modal="true" aria-label="Sign in" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="auth-card">
        <button className="picker-close" onClick={close} aria-label="Close">×</button>
        <h2>Sign in</h2>
        <p className="muted small">{reason ? `Sign in ${reason}.` : 'Save your designs to your account and open them on any phone or computer.'} No password needed.</p>
        {sent ? (
          <div className="auth-sent">
            <b>Check your email.</b>
            <p className="muted small">We sent a sign-in link to {email}. Open it on this device to finish signing in. Your current design stays here while you do.</p>
            <button className="btn ghost small" onClick={() => setSent(false)}>Use a different email</button>
          </div>
        ) : (
          <>
            {google && (
              <>
                <button className="btn google" onClick={withGoogle}>
                  <span className="g">G</span> Continue with Google
                </button>
                <div className="auth-or"><span>or</span></div>
              </>
            )}
            <form onSubmit={sendLink} className="auth-form">
              <label className="small" htmlFor="auth-email">Email</label>
              <input id="auth-email" type="email" required autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="btn primary" disabled={busy || !email.includes('@')}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
            </form>
          </>
        )}
        {error && <p className="auth-error small">{error}</p>}
        <p className="muted small auth-legal">By signing in you agree to our <a href="/terms" target="_blank">terms of use</a> and <a href="/privacy" target="_blank">privacy policy</a>.</p>
      </div>
    </div>
  );
}
