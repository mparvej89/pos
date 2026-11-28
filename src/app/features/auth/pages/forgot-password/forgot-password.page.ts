import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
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
import { mailOutline, sendOutline, arrowBackOutline, checkmarkCircleOutline, keyOutline } from 'ionicons/icons';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.page.html',
  styleUrls: ['./forgot-password.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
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
export class ForgotPasswordPage {
  private authService = inject(AuthService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  email = '';
  isSubmitting = signal(false);
  isSuccess = signal(false);
  sentEmail = signal('');
  emailError = signal('');

  constructor() {
    addIcons({ mailOutline, sendOutline, arrowBackOutline, checkmarkCircleOutline, keyOutline });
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

  async sendResetLink(): Promise<void> {
    if (!this.validateEmail()) return;

    this.isSubmitting.set(true);
    const targetEmail = this.email.trim().toLowerCase();

    try {
      await this.authService.sendPasswordReset(targetEmail);
      this.sentEmail.set(targetEmail);
      this.isSuccess.set(true);
      await this.showToast(`Password reset link sent to ${targetEmail}`, 'success');
    } catch (err: any) {
      console.warn('[ForgotPassword] Reset error:', err);
      if (err?.code === 'auth/user-not-found') {
        // Security best practice: don't reveal user existence, but confirm cleanly
        this.sentEmail.set(targetEmail);
        this.isSuccess.set(true);
      } else if (err?.code === 'auth/too-many-requests') {
        await this.showToast('Too many requests. Please wait a moment before trying again.', 'warning');
      } else if (err?.code === 'auth/network-request-failed') {
        await this.showToast('Network unavailable. Please check your internet connection.', 'danger');
      } else {
        const msg = err instanceof Error ? err.message : 'Failed to send reset link';
        await this.showToast(msg, 'danger');
      }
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
