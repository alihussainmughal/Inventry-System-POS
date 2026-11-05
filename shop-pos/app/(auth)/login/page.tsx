'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUpRight, Wrench } from 'lucide-react';
import { localMode } from '@/lib/local/protocol';
import { LocalLogin } from '@/components/shared/local-login';
import { getClient, emulatorMode, configured } from '@/lib/firebase/client';
import { useAuth } from '@/components/shared/auth-provider';
import { Button, Field, Input } from '@/components/ui';
import { t } from '@/lib/i18n';
const schema = z.object({
  email: z.email('Enter a valid email.'),
  password: z.string().min(6, 'Enter your password (at least 6 characters).'),
});
export default function LoginPage() {
  return localMode ? <LocalLogin /> : <FirebaseLogin />;
}
function FirebaseLogin() {
  const router = useRouter();
  const auth = useAuth();
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: emulatorMode ? 'admin@motorco.test' : '', password: '' },
  });
  useEffect(() => {
    if (auth.admin) router.replace('/');
  }, [auth.admin, router]);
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
          <div className="eyebrow">{t.copy.the_owner_s_desk}</div>
          <h2>{t.login.title}</h2>
          <p>{t.login.subtitle}</p>
          <form
            onSubmit={handleSubmit(async (values) => {
              try {
                setError('');
                await signInWithEmailAndPassword(getClient().auth, values.email, values.password);
              } catch {
                setError('Sign-in failed. Check your email, password and connection.');
              }
            })}
          >
            <Field label={t.login.email} error={errors.email?.message}>
              <Input type="email" autoComplete="username" {...register('email')} />
            </Field>
            <Field label={t.login.password} error={errors.password?.message}>
              <Input type="password" autoComplete="current-password" {...register('password')} />
            </Field>
            {(error || auth.error) && (
              <p className="error-banner" role="alert">
                {error || auth.error}
              </p>
            )}
            <Button disabled={isSubmitting || !configured} type="submit">
              {isSubmitting ? 'Signing in…' : t.login.submit}
              <ArrowUpRight size={18} />
            </Button>
          </form>
          {emulatorMode && (
            <div className="demo-note">
              <strong>{t.copy.local_emulator}</strong>
              <br />
              {t.copy.run_the_seed_script_then_use_admin_motorco_test_shopdemo123}
            </div>
          )}
          <small>{t.copy.private_access_shop_administrator_only}</small>
        </div>
      </section>
    </main>
  );
}
