/* Telinha — Firebase: login Google do adulto e Firestore com cache no aparelho. */
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, browserPopupRedirectResolver, connectAuthEmulator, indexedDBLocalPersistence,
  initializeAuth, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut,
} from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';

const EMULADOR = import.meta.env.VITE_EMULADOR === '1';
const config = EMULADOR
  ? { apiKey: 'demo', authDomain: 'demo-telinha.firebaseapp.com', projectId: 'demo-telinha', appId: 'demo' }
  : JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG || 'null');

export const configurado = Boolean(config);
const app = configurado ? initializeApp(config) : null;
export const nativo = Capacitor.isNativePlatform();

export const auth = app && initializeAuth(app, {
  persistence: indexedDBLocalPersistence,
  popupRedirectResolver: nativo ? undefined : browserPopupRedirectResolver,
});
export const db = app && initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (EMULADOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export const usuario = () => auth?.currentUser || null;

/* Espera o Firebase dizer se já há alguém conectado neste aparelho. */
export function quandoPronto() {
  if (!auth) return Promise.resolve(null);
  return new Promise((ok) => { const parar = onAuthStateChanged(auth, (u) => { parar(); ok(u); }); });
}

export async function entrarComGoogle() {
  if (EMULADOR) return entrarDeTeste();   // nos emuladores não existe Google de verdade
  if (nativo) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
    return signInWithCredential(auth, GoogleAuthProvider.credential(r.credential?.idToken));
  }
  const provedor = new GoogleAuthProvider();
  provedor.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provedor);
}

export async function sair() {
  if (nativo) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    await FirebaseAuthentication.signOut().catch(() => {});
  }
  await signOut(auth);
}

/* Só nos emuladores: entra com uma conta Google de mentira, para testes automáticos. */
export async function entrarDeTeste(email = 'adulto@teste.local') {
  if (!EMULADOR) throw new Error('Só nos emuladores.');
  const token = JSON.stringify({ sub: email, email, email_verified: true, name: 'Adulto de teste' });
  return signInWithCredential(auth, GoogleAuthProvider.credential(token));
}
