import { Injectable, signal, computed } from '@angular/core';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  connectAuthEmulator,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { getAppFirestore } from '../firebase/firestore';
import { environment } from '../../../environments/environment';
import { AppUser, AuthState } from '../models/user.model';

const AUTH_USER_STORAGE_KEY = 'ubm_auth_user';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private app: FirebaseApp;
  private auth: Auth;
  private googleProvider = new GoogleAuthProvider();

  // Initialize with cached user from localStorage if available for instant restore
  private initialCachedUser: AppUser | null = this.getCachedUser();

  private state = signal<AuthState>({
    user: this.initialCachedUser,
    isAuthenticated: !!this.initialCachedUser,
    isLoading: true,
    error: null
  });

  readonly user = computed(() => this.state().user);
  readonly isAuthenticated = computed(() => this.state().isAuthenticated);
  readonly isLoading = computed(() => this.state().isLoading);
  readonly error = computed(() => this.state().error);

  private authReadyResolve!: (isAuthed: boolean) => void;
  readonly authReadyPromise: Promise<boolean> = new Promise((resolve) => {
    this.authReadyResolve = resolve;
  });
  private isAuthReadySettled = false;

  constructor() {
    this.app = getApps().length === 0 ? initializeApp(environment.firebaseConfig) : getApp();
    this.auth = getAuth(this.app);

    if (environment.useEmulators && environment.emulatorConfig?.authHost) {
      try {
        connectAuthEmulator(this.auth, environment.emulatorConfig.authHost, { disableWarnings: true });
      } catch {
        // Emulator already connected
      }
    }

    this.googleProvider.setCustomParameters({ prompt: 'select_account' });
    this.initAuthStateListener();
    this.checkRedirectResult();
  }

  /**
   * Returns a promise that resolves once Firebase Auth has restored credentials from storage.
   */
  async waitForAuthReady(): Promise<boolean> {
    if (this.isAuthReadySettled) {
      return this.state().isAuthenticated;
    }
    // Safeguard for offline / slow network: don't freeze the UI waiting for network ping
    return Promise.race([
      this.authReadyPromise,
      new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(this.state().isAuthenticated), 1200)
      )
    ]);
  }

  private getCachedUser(): AppUser | null {
    try {
      const raw = localStorage.getItem(AUTH_USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private initAuthStateListener(): void {
    onAuthStateChanged(
      this.auth,
      (firebaseUser: User | null) => {
        if (firebaseUser) {
          const appUser: AppUser = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            phoneNumber: firebaseUser.phoneNumber,
            emailVerified: firebaseUser.emailVerified
          };

          try {
            localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(appUser));
          } catch {
            // Storage quota handled
          }

          this.state.set({
            user: appUser,
            isAuthenticated: true,
            isLoading: false,
            error: null
          });

          this.settleAuthReady(true);
        } else {
          try {
            localStorage.removeItem(AUTH_USER_STORAGE_KEY);
          } catch {
            // Ignore
          }

          this.state.set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
            error: null
          });

          this.settleAuthReady(false);
        }
      },
      (error) => {
        this.state.update((s) => ({
          ...s,
          isLoading: false,
          error: error.message
        }));
        this.settleAuthReady(false);
      }
    );
  }

  private settleAuthReady(isAuthed: boolean): void {
    if (!this.isAuthReadySettled) {
      this.isAuthReadySettled = true;
      this.authReadyResolve(isAuthed);
    }
  }

  private async checkRedirectResult(): Promise<void> {
    try {
      const result = await getRedirectResult(this.auth);
      if (result?.user) {
        // Auth listener handles user propagation
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Google sign-in redirect failed';
      this.state.update((s) => ({ ...s, error: message }));
    }
  }

  async signInWithGoogle(): Promise<AppUser> {
    this.state.update((s) => ({ ...s, isLoading: true, error: null }));
    try {
      let firebaseUser: User;
      try {
        const result = await signInWithPopup(this.auth, this.googleProvider);
        firebaseUser = result.user;
      } catch (popupErr: unknown) {
        const popupError = popupErr as { code?: string };
        if (
          popupError.code === 'auth/popup-blocked' ||
          popupError.code === 'auth/cancelled-popup-request' ||
          popupError.code === 'auth/operation-not-supported-in-this-environment'
        ) {
          await signInWithRedirect(this.auth, this.googleProvider);
          return null as unknown as AppUser;
        }
        throw popupErr;
      }

      const appUser: AppUser = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        photoURL: firebaseUser.photoURL,
        phoneNumber: firebaseUser.phoneNumber,
        emailVerified: firebaseUser.emailVerified
      };

      try {
        localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(appUser));
      } catch {
        // Ignore
      }

      this.state.set({
        user: appUser,
        isAuthenticated: true,
        isLoading: false,
        error: null
      });

      return appUser;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed';
      this.state.set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: message
      });
      throw err;
    }
  }

  async signInWithEmail(email: string, pass: string): Promise<AppUser> {
    this.state.update((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const cred = await signInWithEmailAndPassword(this.auth, normalizedEmail, pass);
      const appUser: AppUser = {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: cred.user.displayName,
        photoURL: cred.user.photoURL,
        phoneNumber: cred.user.phoneNumber,
        emailVerified: cred.user.emailVerified
      };

      try {
        localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(appUser));
      } catch {
        // Ignore
      }

      this.state.set({
        user: appUser,
        isAuthenticated: true,
        isLoading: false,
        error: null
      });

      // Update lastLoginAt and emailVerified in Firestore
      try {
        const db = getAppFirestore();
        await setDoc(
          doc(db, 'users', cred.user.uid),
          {
            lastLoginAt: new Date().toISOString(),
            emailVerified: cred.user.emailVerified,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      } catch (e) {
        console.warn('[Auth] Failed to update user login timestamp in Firestore:', e);
      }

      return appUser;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Sign-in failed';
      this.state.update((s) => ({ ...s, isLoading: false, error: message }));
      throw err;
    }
  }

  async registerWithEmail(email: string, pass: string, name?: string): Promise<AppUser> {
    this.state.update((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const cred = await createUserWithEmailAndPassword(this.auth, normalizedEmail, pass);
      const trimmedName = name?.trim() || null;
      if (trimmedName && cred.user) {
        await updateProfile(cred.user, { displayName: trimmedName });
      }

      // Mandatory Email Verification
      try {
        await sendEmailVerification(cred.user);
        console.log(`[Auth] Verification email dispatched to ${normalizedEmail}`);
      } catch (emailErr) {
        console.warn('[Auth] Failed to send initial verification email:', emailErr);
      }

      const now = new Date().toISOString();
      const appUser: AppUser = {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: trimmedName || cred.user.displayName,
        photoURL: cred.user.photoURL,
        phoneNumber: cred.user.phoneNumber,
        emailVerified: false,
        createdAt: now
      };

      // Create persistent user profile in Firestore
      try {
        const db = getAppFirestore();
        await setDoc(
          doc(db, 'users', cred.user.uid),
          {
            uid: cred.user.uid,
            email: normalizedEmail,
            displayName: trimmedName || cred.user.displayName,
            photoURL: cred.user.photoURL,
            phoneNumber: cred.user.phoneNumber,
            emailVerified: false,
            createdAt: now,
            updatedAt: now
          },
          { merge: true }
        );
      } catch (dbErr) {
        console.warn('[Auth] Failed to create initial user profile in Firestore:', dbErr);
      }

      try {
        localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(appUser));
      } catch {
        // Ignore
      }

      this.state.set({
        user: appUser,
        isAuthenticated: true,
        isLoading: false,
        error: null
      });
      return appUser;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      this.state.update((s) => ({ ...s, isLoading: false, error: message }));
      throw err;
    }
  }

  /**
   * Reloads the Firebase user from backend and updates local signals/storage with the fresh emailVerified status.
   */
  async reloadUser(): Promise<AppUser | null> {
    const currentUser = this.auth.currentUser;
    if (!currentUser) return null;

    await reload(currentUser);
    const appUser: AppUser = {
      uid: currentUser.uid,
      email: currentUser.email,
      displayName: currentUser.displayName,
      photoURL: currentUser.photoURL,
      phoneNumber: currentUser.phoneNumber,
      emailVerified: currentUser.emailVerified
    };

    try {
      localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(appUser));
    } catch {}

    this.state.set({
      user: appUser,
      isAuthenticated: true,
      isLoading: false,
      error: null
    });

    if (currentUser.emailVerified) {
      try {
        const db = getAppFirestore();
        await setDoc(
          doc(db, 'users', currentUser.uid),
          { emailVerified: true, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      } catch (err) {
        console.warn('[Auth] Failed to update emailVerified in Firestore:', err);
      }
    }

    return appUser;
  }

  /**
   * Dispatches a verification email to the currently logged in user.
   */
  async sendVerificationEmail(): Promise<void> {
    const currentUser = this.auth.currentUser;
    if (!currentUser) throw new Error('No user is currently signed in.');
    await sendEmailVerification(currentUser);
  }

  /**
   * Dispatches a password reset link to the specified email address.
   */
  async sendPasswordReset(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    await sendPasswordResetEmail(this.auth, normalizedEmail);
  }

  getCurrentFirebaseUser(): User | null {
    return this.auth.currentUser;
  }

  async signOut(): Promise<void> {
    this.state.update((s) => ({ ...s, isLoading: true }));
    try {
      localStorage.removeItem(AUTH_USER_STORAGE_KEY);
      await firebaseSignOut(this.auth);
      this.state.set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: null
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Sign out failed';
      this.state.update((s) => ({ ...s, isLoading: false, error: message }));
      throw err;
    }
  }
}
