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
  updateProfile
} from 'firebase/auth';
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
    return this.authReadyPromise;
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
            phoneNumber: firebaseUser.phoneNumber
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
        phoneNumber: firebaseUser.phoneNumber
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
      const cred = await signInWithEmailAndPassword(this.auth, email, pass);
      const appUser: AppUser = {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: cred.user.displayName,
        photoURL: cred.user.photoURL,
        phoneNumber: cred.user.phoneNumber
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
      const message = err instanceof Error ? err.message : 'Sign-in failed';
      this.state.update((s) => ({ ...s, isLoading: false, error: message }));
      throw err;
    }
  }

  async registerWithEmail(email: string, pass: string, name?: string): Promise<AppUser> {
    this.state.update((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const cred = await createUserWithEmailAndPassword(this.auth, email, pass);
      if (name && cred.user) {
        await updateProfile(cred.user, { displayName: name });
      }
      const appUser: AppUser = {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: name || cred.user.displayName,
        photoURL: cred.user.photoURL,
        phoneNumber: cred.user.phoneNumber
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
      const message = err instanceof Error ? err.message : 'Registration failed';
      this.state.update((s) => ({ ...s, isLoading: false, error: message }));
      throw err;
    }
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
