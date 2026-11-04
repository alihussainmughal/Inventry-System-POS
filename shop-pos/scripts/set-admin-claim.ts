import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
const email = process.argv[2];
if (!email) throw new Error('Usage: npm run set-admin -- owner@example.com');
initializeApp(
  process.env.FIREBASE_AUTH_EMULATOR_HOST
    ? { projectId: process.env.GCLOUD_PROJECT || 'demo-shop-pos' }
    : { credential: applicationDefault() },
);
const user = await getAuth().getUserByEmail(email);
await getAuth().setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
console.log(`Admin access granted to ${email}. Sign out and back in to refresh the token.`);
