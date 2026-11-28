import { Component, inject, OnInit, OnDestroy, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
  IonCardContent,
  IonButton,
  IonIcon,
  IonText,
  IonSpinner,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { mailUnreadOutline, refreshOutline, sendOutline, logOutOutline, checkmarkCircleOutline } from 'ionicons/icons';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-verify-email',
  templateUrl: './verify-email.page.html',
  styleUrls: ['./verify-email.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonButton,
    IonIcon,
    IonText,
    IonSpinner
  ]
})
export class VerifyEmailPage implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  readonly user = this.authService.user;
  readonly userEmail = computed(() => this.user()?.email || 'your registered email');

  isChecking = signal(false);
  isResending = signal(false);
  cooldownSeconds = signal(0);
  private timerRef: any = null;

  constructor() {
    addIcons({ mailUnreadOutline, refreshOutline, sendOutline, logOutOutline, checkmarkCircleOutline });
  }

  ngOnInit(): void {
    // If user is already verified when landing here, immediately direct to dashboard
    if (this.user()?.emailVerified) {
      this.router.navigate(['/dashboard']);
    }
  }

  ngOnDestroy(): void {
    if (this.timerRef) {
      clearInterval(this.timerRef);
    }
  }

  async checkStatus(): Promise<void> {
    this.isChecking.set(true);
    try {
      const refreshedUser = await this.authService.reloadUser();
      if (refreshedUser?.emailVerified) {
        await this.showToast('Email verified successfully! Welcome to Universal POS.', 'success');
        this.router.navigate(['/dashboard']);
      } else {
        await this.showToast('Email not verified yet. Please click the verification link in your email.', 'warning');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to refresh verification status';
      await this.showToast(msg, 'danger');
    } finally {
      this.isChecking.set(false);
    }
  }

  async resendVerification(): Promise<void> {
    if (this.cooldownSeconds() > 0 || this.isResending()) return;

    this.isResending.set(true);
    try {
      await this.authService.sendVerificationEmail();
      await this.showToast(`Verification link sent to ${this.userEmail()}!`, 'success');
      this.startCooldown(60);
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') {
        await this.showToast('Too many requests. Please wait before requesting another email.', 'warning');
        this.startCooldown(60);
      } else {
        const msg = err instanceof Error ? err.message : 'Failed to resend verification email';
        await this.showToast(msg, 'danger');
      }
    } finally {
      this.isResending.set(false);
    }
  }

  private startCooldown(seconds: number): void {
    this.cooldownSeconds.set(seconds);
    if (this.timerRef) clearInterval(this.timerRef);

    this.timerRef = setInterval(() => {
      const current = this.cooldownSeconds();
      if (current <= 1) {
        this.cooldownSeconds.set(0);
        clearInterval(this.timerRef);
        this.timerRef = null;
      } else {
        this.cooldownSeconds.set(current - 1);
      }
    }, 1000);
  }

  async signOut(): Promise<void> {
    try {
      await this.authService.signOut();
      this.router.navigate(['/login']);
    } catch {
      this.router.navigate(['/login']);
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
