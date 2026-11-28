import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
  IonCardContent,
  IonButton,
  IonIcon,
  IonItem,
  IonInput,
  IonText,
  IonSpinner,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { logoGoogle, mailOutline, lockClosedOutline, logInOutline, eyeOutline, eyeOffOutline } from 'ionicons/icons';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonButton,
    IonIcon,
    IonItem,
    IonInput,
    IonText,
    IonSpinner
  ]
})
export class LoginPage {
  private authService = inject(AuthService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  email = '';
  password = '';
  showPassword = signal(false);
  isSubmitting = signal(false);

  emailError = signal('');
  passwordError = signal('');
  formError = signal('');

  constructor() {
    addIcons({ logoGoogle, mailOutline, lockClosedOutline, logInOutline, eyeOutline, eyeOffOutline });
  }

  togglePassword(): void {
    this.showPassword.update((v) => !v);
  }

  validateEmail(): boolean {
    const trimmed = this.email.trim();
    if (!trimmed) {
      this.emailError.set('Email is required');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      this.emailError.set('Please enter a valid email address');
      return false;
    }
    this.emailError.set('');
    return true;
  }

  validatePassword(): boolean {
    if (!this.password) {
      this.passwordError.set('Password is required');
      return false;
    }
    this.passwordError.set('');
    return true;
  }

  async signInWithGoogle(): Promise<void> {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.formError.set('');
    try {
      const user = await this.authService.signInWithGoogle();
      if (user) {
        if (user.emailVerified) {
          await this.showToast(`Welcome back, ${user.displayName || user.email}!`, 'success');
          this.router.navigate(['/dashboard']);
        } else {
          await this.showToast('Please verify your email address to access your POS account.', 'warning');
          this.router.navigate(['/verify-email']);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed';
      this.formError.set(msg);
      await this.showToast(msg, 'danger');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async signInWithEmail(): Promise<void> {
    if (this.isSubmitting()) return;

    this.formError.set('');
    const isEmailValid = this.validateEmail();
    const isPassValid = this.validatePassword();

    if (!isEmailValid || !isPassValid) {
      return;
    }

    this.isSubmitting.set(true);
    const normalizedEmail = this.email.trim().toLowerCase();

    try {
      const user = await this.authService.signInWithEmail(normalizedEmail, this.password);

      // SECURITY ENFORCEMENT FOR UNVERIFIED ACCOUNTS
      if (!user.emailVerified) {
        await this.showToast('Please verify your email address to access your POS account.', 'warning');
        this.router.navigate(['/verify-email']);
        return;
      }

      await this.showToast(`Welcome back, ${user.displayName || user.email}!`, 'success');
      this.router.navigate(['/dashboard']);
    } catch (err: any) {
      console.warn('[Login] Sign-in error:', err);
      let errorMsg = 'Sign-in failed. Please check your credentials.';

      if (
        err?.code === 'auth/invalid-credential' ||
        err?.code === 'auth/user-not-found' ||
        err?.code === 'auth/wrong-password'
      ) {
        errorMsg = 'Incorrect email or password.';
      } else if (err?.code === 'auth/user-disabled') {
        errorMsg = 'This account has been disabled. Please contact support.';
      } else if (err?.code === 'auth/too-many-requests') {
        errorMsg = 'Too many failed login attempts. Please reset your password or try again later.';
      } else if (err?.code === 'auth/network-request-failed') {
        errorMsg = 'Network unavailable. Please check your internet connection.';
      } else if (err?.code === 'auth/invalid-email') {
        errorMsg = 'Please enter a valid email address.';
        this.emailError.set(errorMsg);
      } else if (err?.message) {
        errorMsg = err.message;
      }

      this.formError.set(errorMsg);
      await this.showToast(errorMsg, 'danger');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private async showToast(message: string, color: 'success' | 'danger' | 'warning'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 3500,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}
