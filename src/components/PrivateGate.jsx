import { useState } from 'react';
import './PrivateGate.css';
import { LockKeyhole, MessageCircle, UserRound, LoaderCircle } from 'lucide-react';

const VERIFY_URL = 'https://kpcwtxpxfzogzgrrjrdz.supabase.co/functions/v1/verify-prianime-access-code';
const SESSION_KEY = 'prianime_gate_unlocked';

export default function PrivateGate({ children }) {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(SESSION_KEY) === '1');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (unlocked) return children;

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!code.trim()) return setError('Enter your access code to continue.');
    setBusy(true);
    try {
      const response = await fetch(VERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const result = await response.json();
      if (!response.ok || !result.valid) throw new Error('That access code is invalid or expired.');
      sessionStorage.setItem(SESSION_KEY, '1');
      setUnlocked(true);
    } catch (err) {
      setError(err.message || 'Could not verify the code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="prianime-gate">
      <video className="prianime-gate-video" src="/prianime-lock-bg.mp4.mp4" autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
      <div className="prianime-gate-video-shade" aria-hidden="true" />
      <section className="prianime-gate-panel" aria-labelledby="prianime-gate-title">
        <LockKeyhole className="prianime-gate-lock" size={29} strokeWidth={2.2} />
        <h1 id="prianime-gate-title">PRIANIME</h1>
        <p className="prianime-gate-description">This site is private. Enter your access code to continue.</p>
        <form onSubmit={submit}>
          <label className="sr-only" htmlFor="prianime-access-code">Access code</label>
          <input id="prianime-access-code" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} placeholder="Access code" aria-invalid={!!error} />
          <button className="prianime-gate-unlock" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="animate-spin" size={16}/> Checking…</> : 'Unlock'}</button>
          {error && <p className="prianime-gate-error" role="alert">{error}</p>}
        </form>
        <div className="prianime-gate-divider" />
        <a className="prianime-gate-discord" href="https://discord.gg/3qHHWUV7R" target="_blank" rel="noreferrer"><MessageCircle size={16}/> Join Discord Server</a>
        <div className="prianime-gate-user"><UserRound size={13}/> PRIANIME Community</div>
        <p className="prianime-gate-note">Note: To receive an access code, be active on our Discord server.</p>
      </section>
    </main>
  );
}
