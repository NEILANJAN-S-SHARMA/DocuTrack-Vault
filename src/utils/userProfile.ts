import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeDisplayName, MAX_EMAIL_LENGTH } from './authValidation';

export type AuthProviderKind = 'password' | 'google';

export interface UserAccountDoc {
  uid: string;
  email: string;
  displayName?: string;
  authProvider: AuthProviderKind;
  keepSignedIn: boolean;
  createdAt?: Timestamp;
  lastLoginAt?: Timestamp;
  updatedAt?: Timestamp;
}

export async function syncUserAccountProfile(params: {
  user: User;
  authProvider: AuthProviderKind;
  keepSignedIn: boolean;
  preferredDisplayName?: string;
}): Promise<UserAccountDoc | null> {
  const { user, authProvider, keepSignedIn, preferredDisplayName } = params;
  if (!user.uid || !user.email) return null;

  const docPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const safeEmail = user.email.trim().slice(0, MAX_EMAIL_LENGTH);
  const safeName = sanitizeDisplayName(preferredDisplayName || user.displayName || '');

  try {
    const snapshot = await getDoc(userRef);

    if (!snapshot.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email: safeEmail,
        authProvider,
        keepSignedIn,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeName) {
        payload.displayName = safeName;
      }
      await setDoc(userRef, payload);
      return {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName || undefined,
        authProvider,
        keepSignedIn,
      };
    }

    const updates: Record<string, unknown> = {
      authProvider,
      keepSignedIn,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeName) {
      updates.displayName = safeName;
    }

    await updateDoc(userRef, updates);
    const existingData = snapshot.data() as UserAccountDoc;
    return {
      ...existingData,
      displayName: safeName || existingData.displayName,
      authProvider,
      keepSignedIn,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchUserAccountProfile(uid: string): Promise<UserAccountDoc | null> {
  if (!uid) return null;
  const docPath = `users/${uid}`;
  try {
    const snapshot = await getDoc(doc(db, 'users', uid));
    if (!snapshot.exists()) return null;
    return snapshot.data() as UserAccountDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}
