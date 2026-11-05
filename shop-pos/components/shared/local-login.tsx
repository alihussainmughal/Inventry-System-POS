'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Wrench, ArrowUpRight } from 'lucide-react';
import { Button, Field, Input } from '@/components/ui';
import { useAuth } from './auth-provider';
import { authChanged, localRequest, refreshLocalSession } from '@/lib/local/client';
export function LocalLogin() {
  const router = useRouter(),
    auth = useAuth();
  const [setup, setSetup] = useState<boolean | null>(null);
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    refreshLocalSession()
      .then((s) => setSetup(s.setupRequired))
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    if (auth.admin) router.replace('/');
  }, [auth.admin, router]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (setup && password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await localRequest(setup ? 'setup' : 'login', { email, password });
      await refreshLocalSession();
      authChanged();
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <section className="login-story">
        <div className="brand">
          <div className="brand-mark">
            <Wrench size={23} />
          </div>
          <div>
            <strong>MOTOR &amp; CO.</strong>
            <small>LOCAL SHOP MANAGEMENT</small>
          </div>
        </div>
        <div>
          <span className="eyebrow">READY WHEN YOU ARE</span>
          <h1>
            Your shop.
            <br />
            On this PC.
          </h1>
          <p>
            Sales, stock, purchases and customer balances.
            <br />
            Works without an internet connection.
          </p>
          <div className="login-metric">
            <span>01</span>One shop. One clear picture.
          </div>
        </div>
        <small>Your records stay on this computer.</small>
      </section>
      <section className="login-form">
        <div>
          <div className="eyebrow">THE OWNER’S DESK</div>
          <h2>{setup ? 'Set up your shop' : 'Welcome back'}</h2>
          <p>
            {setup
              ? 'Create your private owner account. Keep these sign-in details somewhere safe.'
              : 'Sign in to your local shop.'}
          </p>
          <form onSubmit={submit}>
            <Field label="Owner email">
              <Input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                required
                minLength={setup ? 10 : 1}
                maxLength={256}
                autoComplete={setup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {setup && (
              <Field label="Confirm password">
                <Input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </Field>
            )}
            {(error || auth.error) && (
              <p role="alert" className="error-banner">
                {error || auth.error}
              </p>
            )}
            <Button type="submit" disabled={busy || setup === null}>
              {busy ? 'Please wait…' : setup ? 'Create owner account' : 'Sign in'}
              <ArrowUpRight size={18} />
            </Button>
          </form>
          <div className="demo-note">
            <strong>Standalone PC edition</strong>
            <br />
            {setup
              ? 'Start with a clean shop, or import your existing JSON backup in Settings after signing in.'
              : 'Use Backup Shop to save a copy of your database.'}
          </div>
          <small>Private access · Shop administrator only</small>
        </div>
      </section>
    </main>
  );
}
