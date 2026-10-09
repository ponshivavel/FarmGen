import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  User,
  onAuthStateChanged,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

export interface FirebaseFarmerProfile {
  userId: string;
  farmerId: string;
  farmerName: string;
  email: string;
  role: 'FARMER' | 'ADMIN';
  language: 'en' | 'ta';
  unitPreference: 'metric' | 'imperial';
  createdAt?: string;
}

/**
 * Register a new farmer account with Firebase Authentication and Firestore.
 */
export async function registerWithFirebase(
  email: string,
  pass: string,
  farmerName: string,
  farmerId: string
): Promise<{ success: boolean; user?: User; profile?: FirebaseFarmerProfile; error?: string }> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    const uid = cred.user.uid;

    const profile: FirebaseFarmerProfile = {
      userId: uid,
      farmerId: farmerId.trim().toUpperCase(),
      farmerName: farmerName.trim(),
      email: email.trim(),
      role: 'FARMER',
      language: 'en',
      unitPreference: 'metric',
      createdAt: new Date().toISOString(),
    };

    // Store in Firestore
    await setDoc(doc(db, 'users', uid), profile);

    // Sync to Python backend
    try {
      await fetch('/api/farmer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmer_id: profile.farmerId,
          farmer_name: profile.farmerName,
          language: profile.language,
          unit_preference: profile.unitPreference,
        }),
      });
    } catch {
      // Non-blocking sync
    }

    return { success: true, user: cred.user, profile };
  } catch (err: any) {
    let msg = err?.message || 'Registration failed';
    if (err?.code === 'auth/email-already-in-use') {
      msg = 'This email is already registered. Please sign in instead.';
    } else if (err?.code === 'auth/weak-password') {
      msg = 'Password should be at least 6 characters long.';
    } else if (err?.code === 'auth/invalid-email') {
      msg = 'Please provide a valid email address.';
    }
    return { success: false, error: msg };
  }
}

/**
 * Sign in using Firebase Authentication.
 */
export async function loginWithFirebaseEmail(
  email: string,
  pass: string
): Promise<{ success: boolean; user?: User; profile?: FirebaseFarmerProfile; error?: string }> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
    const uid = cred.user.uid;

    let profile: FirebaseFarmerProfile | null = null;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        profile = snap.data() as FirebaseFarmerProfile;
      }
    } catch {
      // Fallback
    }

    if (!profile) {
      profile = {
        userId: uid,
        farmerId: cred.user.displayName || `FMR-${uid.slice(0, 6).toUpperCase()}`,
        farmerName: cred.user.displayName || 'Farmer',
        email: cred.user.email || email,
        role: 'FARMER',
        language: 'en',
        unitPreference: 'metric',
      };
    }

    // Sync to backend
    try {
      await fetch('/api/farmer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmer_id: profile.farmerId,
          farmer_name: profile.farmerName,
        }),
      });
    } catch {
      // Non-blocking sync
    }

    return { success: true, user: cred.user, profile };
  } catch (err: any) {
    let msg = err?.message || 'Login failed';
    if (err?.code === 'auth/user-not-found' || err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential') {
      msg = 'Invalid email or password.';
    }
    return { success: false, error: msg };
  }
}

/**
 * Sign in with Google using popup.
 */
export async function loginWithGooglePopup(): Promise<{
  success: boolean;
  user?: User;
  profile?: FirebaseFarmerProfile;
  error?: string;
}> {
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const uid = cred.user.uid;

    const snap = await getDoc(doc(db, 'users', uid));
    let profile: FirebaseFarmerProfile;

    if (snap.exists()) {
      profile = snap.data() as FirebaseFarmerProfile;
    } else {
      profile = {
        userId: uid,
        farmerId: `FMR-${uid.slice(0, 6).toUpperCase()}`,
        farmerName: cred.user.displayName || 'Farmer',
        email: cred.user.email || '',
        role: 'FARMER',
        language: 'en',
        unitPreference: 'metric',
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'users', uid), profile);
    }

    // Sync to backend
    try {
      await fetch('/api/farmer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmer_id: profile.farmerId,
          farmer_name: profile.farmerName,
        }),
      });
    } catch {
      // Non-blocking sync
    }

    return { success: true, user: cred.user, profile };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Google sign-in was cancelled or failed' };
  }
}

/**
 * Sign out of Firebase.
 */
export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore error on sign out
  }
}
