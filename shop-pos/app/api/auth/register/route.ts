import { NextResponse } from 'next/server';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';

const schema = z.object({
  displayName: z.string().trim().min(2).max(80),
  email: z.email(),
  password: z.string().min(6).max(128),
});

function localAuth() {
  if (process.env.NEXT_PUBLIC_USE_EMULATORS !== 'true') return null;
  const host = process.env.NEXT_PUBLIC_EMULATOR_HOST || '127.0.0.1';
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = `${host}:9099`;
  }
  const hostname = process.env.FIREBASE_AUTH_EMULATOR_HOST.split(':')[0];
  if (hostname !== '127.0.0.1' && hostname !== 'localhost' && hostname !== '::1') return null;
  const projectId =
    process.env.GCLOUD_PROJECT || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'demo-shop-pos';
  if (!getApps().length) initializeApp({ projectId });
  return getAuth();
}

function authCode(error: unknown) {
  return typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
}

export async function POST(request: Request) {
  const auth = localAuth();
  if (!auth) {
    return NextResponse.json(
      { error: 'Create account saves to local Firebase. Start the emulators, then try again.' },
      { status: 403 },
    );
  }
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Enter your name, email and a password of at least 6 characters.' },
      { status: 400 },
    );
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter your name, a valid email and a password of at least 6 characters.' },
      { status: 400 },
    );
  }
  try {
    const user = await auth.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      displayName: parsed.data.displayName,
      emailVerified: true,
    });
    try {
      await auth.setCustomUserClaims(user.uid, { admin: true });
    } catch (error) {
      await auth.deleteUser(user.uid).catch(() => undefined);
      throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = authCode(error);
    if (code === 'auth/email-already-exists') {
      return NextResponse.json(
        { error: 'An account with this email already exists. Sign in instead.' },
        { status: 409 },
      );
    }
    if (code === 'auth/invalid-password' || code === 'auth/weak-password') {
      return NextResponse.json(
        { error: 'Use a password of at least 6 characters.' },
        { status: 400 },
      );
    }
    if (code === 'auth/invalid-email') {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : '';
    if (/ECONNREFUSED|ENOTFOUND|fetch failed|emulator/i.test(message)) {
      return NextResponse.json(
        {
          error:
            'Firebase Auth emulator is not reachable on this server. It must be listening on 127.0.0.1:9099.',
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: 'Could not save the account in local Firebase. Try again.' },
      { status: 500 },
    );
  }
}
