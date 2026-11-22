import { Component, inject } from '@angular/core';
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
import { logoGoogle, personOutline, mailOutline, lockClosedOutline, checkmarkCircleOutline } from 'ionicons/icons';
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

  businessOwnerName = '';
  email = '';
  password = '';
  confirmPassword = '';
  isSubmitting = false;

  constructor() {
    addIcons({ logoGoogle, personOutline, mailOutline, lockClosedOutline, checkmarkCircleOutline });
  }

  async registerWithGoogle(): Promise<void> {
    this.isSubmitting = true;
    try {
      const user = await this.authService.signInWithGoogle();
      if (user) {
        await this.showToast(`Account created for ${user.displayName || user.email}!`, 'success');
        this.router.navigate(['/dashboard']);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google registration failed';
      await this.showToast(msg, 'danger');
    } finally {
      this.isSubmitting = false;
    }
  }

  async registerWithEmail(): Promise<void> {
    if (!this.email || !this.password) {
      await this.showToast('Email and password are required', 'warning');
      return;
    }

    if (this.password.length < 6) {
      await this.showToast('Password must be at least 6 characters', 'warning');
      return;
    }

    if (this.password !== this.confirmPassword) {
      await this.showToast('Passwords do not match', 'warning');
      return;
    }

    this.isSubmitting = true;
    try {
      const user = await this.authService.registerWithEmail(
        this.email,
        this.password,
        this.businessOwnerName
      );
      await this.showToast(`Welcome to Universal POS, ${user.displayName || user.email}!`, 'success');
      this.router.navigate(['/dashboard']);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      await this.showToast(msg, 'danger');
    } finally {
      this.isSubmitting = false;
    }
  }

  private async showToast(message: string, color: 'success' | 'danger' | 'warning'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 3000,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}
