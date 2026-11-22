import { Component, inject, OnInit, computed } from '@angular/core';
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
  settingsOutline,
  addOutline,
  pricetagOutline,
  scaleOutline
} from 'ionicons/icons';
import { AuthService } from '../../../../core/services/auth.service';
import { BusinessService } from '../../../../core/services/business.service';
import { ProductService } from '../../../../core/services/product.service';
import { MathEngine } from '../../../../core/utils/math-engine';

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
  readonly productService = inject(ProductService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  isLoading = true;

  // Computed KPIs from product service
  readonly totalProducts = computed(() =>
    this.productService.products().filter(p => !p.isDeleted && !p.isArchived && p.isActive).length
  );

  readonly lowStockCount = computed(() =>
    this.productService.products().filter(
      p => !p.isDeleted && !p.isArchived && p.minStockAlertScaled > 0 && p.currentStockScaled <= p.minStockAlertScaled
    ).length
  );

  readonly totalStockValuationStr = computed(() => {
    const totalMinor = this.productService.products()
      .filter(p => !p.isDeleted && !p.isArchived)
      .reduce((sum, p) => sum + p.totalValuationMinor, 0);
    return MathEngine.minorToDecimalString(totalMinor);
  });

  readonly currencySymbol = computed(() =>
    this.businessService.currentBusiness()?.currencySymbol ?? '৳'
  );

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
      settingsOutline,
      addOutline,
      pricetagOutline,
      scaleOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const user = this.authService.user();
    if (user) {
      await this.businessService.loadUserBusiness(user.uid);
      const business = this.businessService.currentBusiness();
      if (business) {
        // Load products to populate KPIs
        await this.productService.loadProducts(business.id);
      }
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

  navigateTo(path: string): void {
    this.router.navigate([path]);
  }
}
