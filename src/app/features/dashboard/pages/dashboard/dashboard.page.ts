import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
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
  IonButtons,
  IonAvatar,
  IonBadge,
  IonGrid,
  IonRow,
  IonCol,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { logOutOutline, businessOutline, cubeOutline, cartOutline, receiptOutline } from 'ionicons/icons';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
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
    IonButtons,
    IonAvatar,
    IonBadge,
    IonGrid,
    IonRow,
    IonCol
  ]
})
export class DashboardPage {
  readonly authService = inject(AuthService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  constructor() {
    addIcons({ logOutOutline, businessOutline, cubeOutline, cartOutline, receiptOutline });
  }

  async signOut(): Promise<void> {
    try {
      await this.authService.signOut();
      const toast = await this.toastCtrl.create({
        message: 'Signed out successfully',
        duration: 2000,
        color: 'medium'
      });
      await toast.present();
      this.router.navigate(['/login']);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign out error';
      const toast = await this.toastCtrl.create({
        message: msg,
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    }
  }
}
