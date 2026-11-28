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
import {
  logoGoogle,
  personOutline,
  mailOutline,
  lockClosedOutline,
  checkmarkCircleOutline,
  eyeOutline,
  eyeOffOutline
} from 'ionicons/icons';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-register',
  templateUrl: './register.page.html',
  styleUrls: ['./register.page.scss'],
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
export class RegisterPage {
  private authService = inject(AuthService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  fullName = '';
  email = '';
  password = '';
  confirmPassword = '';

  showPassword = signal(false);
  showConfirmPassword = signal(false);
  isSubmitting = signal(false);

  nameError = signal('');
  emailError = signal('');
  passwordError = signal('');
  confirmPasswordError = signal('');
  formError = signal('');

  constructor() {
    addIcons({
      logoGoogle,
      personOutline,
      mailOutline,
      lockClosedOutline,
      checkmarkCircleOutline,
      eyeOutline,
      eyeOffOutline
    });
  }

  togglePassword(): void {
    this.showPassword.update((v) => !v);
  }

  toggleConfirmPassword(): void {
    this.showConfirmPassword.update((v) => !v);
  }

  validateName(): boolean {
    const trimmed = this.fullName.trim();
    if (!trimmed) {
      this.nameError.set('Full name is required');
      return false;
    }
    if (trimmed.length < 2) {
      this.nameError.set('Name must be at least 2 characters');
      return false;
    }
    this.nameError.set('');
    return true;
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
    if (this.password.length < 8) {
      this.passwordError.set('Password must be at least 8 characters');
      return false;
    }
    this.passwordError.set('');
    return true;
  }

  validateConfirmPassword(): boolean {
    if (!this.confirmPassword) {
      this.confirmPasswordError.set('Please confirm your password');
      return false;
    }
    if (this.password !== this.confirmPassword) {
      this.confirmPasswordError.set('Passwords do not match');
      return false;
    }
    this.confirmPasswordError.set('');
    return true;
  }

  async registerWithGoogle(): Promise<void> {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.formError.set('');
    try {
      const user = await this.authService.signInWithGoogle();
      if (user) {
        if (user.emailVerified) {
          await this.showToast(`Account verified! Welcome, ${user.displayName || user.email}!`, 'success');
          this.router.navigate(['/dashboard']);
        } else {
          this.router.navigate(['/verify-email']);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google registration failed';
      this.formError.set(msg);
      await this.showToast(msg, 'danger');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async registerWithEmail(): Promise<void> {
    if (this.isSubmitting()) return;

    this.formError.set('');
    const isNameValid = this.validateName();
    const isEmailValid = this.validateEmail();
    const isPassValid = this.validatePassword();
    const isConfirmValid = this.validateConfirmPassword();

    if (!isNameValid || !isEmailValid || !isPassValid || !isConfirmValid) {
      return;
    }

    this.isSubmitting.set(true);
    const normalizedEmail = this.email.trim().toLowerCase();

    try {
      const user = await this.authService.registerWithEmail(
        normalizedEmail,
        this.password,
        this.fullName.trim()
      );

      await this.showToast('Account created! Please verify your email to activate your account.', 'success');
      this.router.navigate(['/verify-email']);
    } catch (err: any) {
      console.warn('[Register] Error:', err);
      let errorMsg = 'Registration failed. Please check your details.';
      if (err?.code === 'auth/email-already-in-use') {
        errorMsg = 'This email is already registered. Please sign in instead.';
        this.emailError.set(errorMsg);
      } else if (err?.code === 'auth/weak-password') {
        errorMsg = 'Password is too weak. Please use at least 8 characters with letters & numbers.';
        this.passwordError.set(errorMsg);
      } else if (err?.code === 'auth/invalid-email') {
        errorMsg = 'Please enter a valid email address.';
        this.emailError.set(errorMsg);
      } else if (err?.code === 'auth/network-request-failed') {
        errorMsg = 'Network unavailable. Please check your internet connection.';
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
