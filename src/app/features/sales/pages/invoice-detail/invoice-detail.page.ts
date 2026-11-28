import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonButtons,
  IonBackButton,
  IonIcon,
  IonProgressBar,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { printOutline, closeCircleOutline, chevronBackOutline } from 'ionicons/icons';
import { SalesService } from '../../../../core/services/sales.service';
import { BusinessService } from '../../../../core/services/business.service';
import { ProductService } from '../../../../core/services/product.service';
import { Sale } from '../../../../core/models/sale.model';
import { MathEngine } from '../../../../core/utils/math-engine';

@Component({
  selector: 'app-invoice-detail',
  templateUrl: './invoice-detail.page.html',
  styleUrls: ['./invoice-detail.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonContent,
    IonButton,
    IonButtons,
    IonIcon,
    IonProgressBar
  ]
})
export class InvoiceDetailPage implements OnInit {
  private salesService = inject(SalesService);
  private businessService = inject(BusinessService);
  private productService = inject(ProductService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  private saleId = '';
  private saleIdSignal = signal('');
  isLoading = signal(true);
  isWorking = signal(false);

  readonly sale = computed<Sale | undefined>(() =>
    this.salesService.sales().find((s) => s.id === this.saleIdSignal())
  );
  readonly currentBusiness = computed(() => this.businessService.currentBusiness());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly canVoid = computed(() => this.sale()?.status === 'CONFIRMED');

  constructor() {
    addIcons({ printOutline, closeCircleOutline, chevronBackOutline });
  }

  goSales(): void {
    this.router.navigate(['/sales']);
  }

  async ngOnInit(): Promise<void> {
    this.saleId = this.route.snapshot.paramMap.get('id') ?? '';
    this.saleIdSignal.set(this.saleId);
    await this.reload();
  }

  private async reload(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    try {
      const s = await this.salesService.getSale(business.id, this.saleId);
      if (!s) {
        await this.toast('Invoice not found.', 'danger');
      }
    } catch {
      await this.toast('Failed to load invoice.', 'danger');
    } finally {
      this.isLoading.set(false);
    }
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  qty(scaled: number): string {
    return MathEngine.scaledToQuantityString(scaled);
  }

  printInvoice(): void {
    window.print();
  }

  async voidInvoice(): Promise<void> {
    const s = this.sale();
    if (!s) return;

    const alert = await this.alertCtrl.create({
      header: 'Void Invoice',
      message: `Void invoice ${s.invoiceNumber}? This will return ${s.lines.length} item(s) back into stock and reverse any recorded customer dues.`,
      inputs: [
        {
          name: 'reason',
          type: 'text',
          placeholder: 'Reason for voiding (required)'
        }
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Confirm Void',
          role: 'destructive',
          handler: (data) => {
            const reason = (data.reason || '').trim();
            if (!reason) {
              this.toast('Reason is required to void an invoice.', 'warning');
              return false;
            }
            this.doVoid(reason);
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  private async doVoid(reason: string): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;

    this.isWorking.set(true);
    try {
      await this.salesService.voidSale(business.id, this.saleId, reason);
      // Refresh product stock cache
      await this.productService.loadProducts(business.id);
      await this.toast('Invoice voided and inventory restored.', 'success');
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to void invoice.', 'danger');
    } finally {
      this.isWorking.set(false);
    }
  }

  private async toast(message: string, color: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, color, duration: 2800 });
    await t.present();
  }
}
