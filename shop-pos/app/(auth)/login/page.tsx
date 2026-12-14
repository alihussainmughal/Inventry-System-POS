'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUpRight, Wrench } from 'lucide-react';
import { getClient, emulatorMode, configured } from '@/lib/firebase/client';
import { useAuth } from '@/components/shared/auth-provider';
import { Button, Field, Input } from '@/components/ui';
import { t } from '@/lib/i18n';

const signInSchema = z.object({
  email: z.email('Enter a valid email.'),
  password: z.string().min(6, 'Enter your password (at least 6 characters).'),
});
const createSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name.'),
    email: z.email('Enter a valid email.'),
    password: z.string().min(6, 'Use at least 6 characters.'),
    confirm: z.string().min(6, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match.',
  });

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const [mode, setMode] = useState<'signin' | 'create'>('signin');
  const [error, setError] = useState('');
  const signInForm = useForm<z.infer<typeof signInSchema>>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: emulatorMode ? 'admin@motorco.test' : '', password: '' },
  });
  const createForm = useForm<z.infer<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '', email: '', password: '', confirm: '' },
  });
  useEffect(() => {
    if (auth.admin) router.replace('/');
  }, [auth.admin, router]);

  const switchMode = (next: 'signin' | 'create') => {
    setError('');
    setMode(next);
  };

  return (
    <main className="login-page">
      <section className="login-story">
        <div className="brand">
          <div className="brand-mark">
            <Wrench size={23} />
          </div>
          <div>
            <strong>{t.brand}</strong>
            <small>{t.tagline}</small>
          </div>
        </div>
        <div>
          <span className="eyebrow">{t.copy.less_admin_more_business}</span>
          <h1>
            {t.copy.your_shop}
            <br />
            {t.copy.all_in_good_order}
          </h1>
          <p>
            {t.copy.from_the_first_sale_to_the_last_balance}
            <br />
            {t.copy.everything_you_need_in_one_place}
          </p>
          <div className="login-metric">
            <span>{t.copy.text_01}</span>
            {t.copy.one_shop_one_clear_picture}
          </div>
        </div>
        <small>{t.copy.built_for_the_way_you_work}</small>
      </section>
      <section className="login-form">
        <div>
          <div className="auth-switch" role="tablist" aria-label="Account">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={mode === 'signin' ? 'active' : ''}
              onClick={() => switchMode('signin')}
            >
              {t.login.signIn}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              className={mode === 'create' ? 'active' : ''}
              onClick={() => switchMode('create')}
            >
              {t.login.createAccount}
            </button>
          </div>
          <div className="eyebrow">{t.copy.the_owner_s_desk}</div>
          <h2>{mode === 'create' ? t.login.createTitle : t.login.title}</h2>
          <p>{mode === 'create' ? t.login.createSubtitle : t.login.subtitle}</p>
          {mode === 'signin' ? (
            <form
              onSubmit={signInForm.handleSubmit(async (values) => {
                try {
                  setError('');
                  await signInWithEmailAndPassword(getClient().auth, values.email, values.password);
                } catch {
                  setError(t.login.signInFailed);
                }
              })}
            >
              <Field label={t.login.email} error={signInForm.formState.errors.email?.message}>
                <Input type="email" autoComplete="username" {...signInForm.register('email')} />
              </Field>
              <Field label={t.login.password} error={signInForm.formState.errors.password?.message}>
                <Input
                  type="password"
                  autoComplete="current-password"
                  {...signInForm.register('password')}
                />
              </Field>
              {(error || auth.error) && (
                <p className="error-banner" role="alert">
                  {error || auth.error}
                </p>
              )}
              <Button disabled={signInForm.formState.isSubmitting || !configured} type="submit">
                {signInForm.formState.isSubmitting ? t.login.signingIn : t.login.submit}
                <ArrowUpRight size={18} />
              </Button>
            </form>
          ) : (
            <form
              onSubmit={createForm.handleSubmit(async (values) => {
                try {
                  setError('');
                  if (!emulatorMode) {
                    setError(t.login.localOnly);
                    return;
                  }
                  const response = await fetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      displayName: values.name,
                      email: values.email,
                      password: values.password,
                    }),
                  });
                  const body = (await response.json().catch(() => null)) as {
                    error?: string;
                  } | null;
                  if (!response.ok) {
                    setError(body?.error || t.login.localOnly);
                    return;
                  }
                  await signInWithEmailAndPassword(getClient().auth, values.email, values.password);
                } catch {
                  setError(t.login.signInFailed);
                }
              })}
            >
              <Field label={t.login.name} error={createForm.formState.errors.name?.message}>
                <Input type="text" autoComplete="name" {...createForm.register('name')} />
              </Field>
              <Field label={t.login.email} error={createForm.formState.errors.email?.message}>
                <Input type="email" autoComplete="username" {...createForm.register('email')} />
              </Field>
              <Field label={t.login.password} error={createForm.formState.errors.password?.message}>
                <Input
                  type="password"
                  autoComplete="new-password"
                  {...createForm.register('password')}
                />
              </Field>
              <Field
                label={t.login.confirmPassword}
                error={createForm.formState.errors.confirm?.message}
              >
                <Input
                  type="password"
                  autoComplete="new-password"
                  {...createForm.register('confirm')}
                />
              </Field>
              {(error || auth.error) && (
                <p className="error-banner" role="alert">
                  {error || auth.error}
                </p>
              )}
              <Button disabled={createForm.formState.isSubmitting || !configured} type="submit">
                {createForm.formState.isSubmitting ? t.login.creating : t.login.createSubmit}
                <ArrowUpRight size={18} />
              </Button>
            </form>
          )}
          {emulatorMode && (
            <div className="demo-note">
              <strong>{t.copy.local_emulator}</strong>
              <br />
              {t.login.localAccountNote}
            </div>
          )}
          <small>{t.copy.private_access_shop_administrator_only}</small>
        </div>
      </section>
    </main>
  );
}
