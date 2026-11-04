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
const schema = z.object({ email: z.email('Enter a valid email.'), password: z.string().min(6, 'Enter your password (at least 6 characters).') });
export default function LoginPage() {
  const router = useRouter(); const auth = useAuth(); const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: emulatorMode ? 'admin@motorco.test' : '', password: '' } });
  useEffect(() => { if (auth.admin) router.replace('/'); }, [auth.admin, router]);
  return <main className="login-page"><section className="login-story"><div className="brand"><div className="brand-mark"><Wrench size={23} /></div><div><strong>{t.brand}</strong><small>{t.tagline}</small></div></div><div><span className="eyebrow">LESS ADMIN. MORE BUSINESS.</span><h1>Your shop.<br />All in good order.</h1><p>From the first sale to the last balance.<br />Everything you need, in one place.</p><div className="login-metric"><span>01 /</span> ONE SHOP. ONE CLEAR PICTURE.</div></div><small>Built for the way you work.</small></section><section className="login-form"><div><div className="eyebrow">THE OWNER’S DESK</div><h2>{t.login.title}</h2><p>{t.login.subtitle}</p><form onSubmit={handleSubmit(async values => { try { setError(''); await signInWithEmailAndPassword(getClient().auth, values.email, values.password); } catch { setError('Sign-in failed. Check your email, password and connection.'); } })}><Field label={t.login.email} error={errors.email?.message}><Input type="email" autoComplete="username" {...register('email')} /></Field><Field label={t.login.password} error={errors.password?.message}><Input type="password" autoComplete="current-password" {...register('password')} /></Field>{(error || auth.error) && <p className="error-banner" role="alert">{error || auth.error}</p>}<Button disabled={isSubmitting || !configured} type="submit">{isSubmitting ? 'Signing in…' : t.login.submit}<ArrowUpRight size={18} /></Button></form>{emulatorMode && <div className="demo-note"><strong>Local emulator</strong><br />Run the seed script, then use admin@motorco.test / ShopDemo123!</div>}<small>Private access · Shop administrator only</small></div></section></main>;
}
