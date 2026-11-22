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

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private app: FirebaseApp;
  private auth: Auth;
  private googleProvider = new GoogleAuthProvider();

  private state = signal<AuthState>({
    user: null,
    isAuthenticated: false,
    isLoading: true,
    error: null
  });

  readonly user = computed(() => this.state().user);
  readonly isAuthenticated = computed(() => this.state().isAuthenticated);
  readonly isLoading = computed(() => this.state().isLoading);
  readonly error = computed(() => this.state().error);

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
          this.state.set({
            user: appUser,
            isAuthenticated: true,
            isLoading: false,
            error: null
          });
        } else {
          this.state.set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
            error: null
          });
        }
      },
      (error) => {
        this.state.update((s) => ({
          ...s,
          isLoading: false,
          error: error.message
        }));
      }
    );
  }

  private async checkRedirectResult(): Promise<void> {
    try {
      const result = await getRedirectResult(this.auth);
      if (result?.user) {
        // Auth state listener handles state propagation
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
      this.state.set({
        user: appUser,
        isAuthenticated: true,
        isLoading: false,
        error: null
      });
      return appUser;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Email sign-in failed';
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
