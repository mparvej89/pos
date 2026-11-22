import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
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
  IonButtons,
  IonBadge,
  IonGrid,
  IonRow,
  IonCol,
  IonChip,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  logOutOutline,
  businessOutline,
  cubeOutline,
  cartOutline,
  receiptOutline,
  trendingUpOutline,
  walletOutline,
  alertCircleOutline,
  arrowForwardOutline,
  settingsOutline
} from 'ionicons/icons';
import { AuthService } from '../../../../core/services/auth.service';
import { BusinessService } from '../../../../core/services/business.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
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
    IonButtons,
    IonBadge,
    IonGrid,
    IonRow,
    IonCol,
    IonChip
  ]
})
export class DashboardPage implements OnInit {
  readonly authService = inject(AuthService);
  readonly businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  isLoading = true;

  constructor() {
    addIcons({
      logOutOutline,
      businessOutline,
      cubeOutline,
      cartOutline,
      receiptOutline,
      trendingUpOutline,
      walletOutline,
      alertCircleOutline,
      arrowForwardOutline,
      settingsOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const user = this.authService.user();
    if (user) {
      await this.businessService.loadUserBusiness(user.uid);
    }
    this.isLoading = false;
  }

  async signOut(): Promise<void> {
    try {
      this.businessService.clearBusiness();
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
