import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import {
  IonHeader,
  IonToolbar,
  IonContent,
  IonButton,
  IonIcon,
  IonSpinner
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { downloadOutline, openOutline, documentTextOutline } from 'ionicons/icons';
import {
  decodeInvoiceSharePayload,
  generateGstInvoicePdf
} from '../../../../core/utils/gst-invoice-pdf';
import { MathEngine } from '../../../../core/utils/math-engine';

@Component({
  selector: 'app-public-invoice-pdf',
  standalone: true,
  imports: [CommonModule, IonHeader, IonToolbar, IonContent, IonButton, IonIcon, IonSpinner],
  template: `
    <ion-header class="ion-no-border pub-header">
      <ion-toolbar class="pub-toolbar">
        <div class="pub-bar-inner">
          <div class="pub-title-group">
            <ion-icon name="document-text-outline" class="pub-icon"></ion-icon>
            <div>
              <h1>{{ storeName() || 'GST Tax Invoice' }}</h1>
              @if (invoiceNumber()) {
                <p>{{ invoiceNumber() }} · Total: {{ totalDisplay() }}</p>
              }
            </div>
          </div>

          @if (pdfBlob()) {
            <div class="pub-actions">
              <ion-button fill="outline" size="small" color="primary" (click)="openInNewTab()">
                <ion-icon name="open-outline" slot="start"></ion-icon>
                Open PDF
              </ion-button>
              <ion-button fill="solid" size="small" color="primary" (click)="download()">
                <ion-icon name="download-outline" slot="start"></ion-icon>
                Download PDF
              </ion-button>
            </div>
          }
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content class="pub-content">
      @if (isLoading()) {
        <div class="pub-state">
          <ion-spinner name="crescent" color="primary"></ion-spinner>
          <p>Preparing your GST Invoice PDF…</p>
        </div>
      } @else if (errorMsg()) {
        <div class="pub-state error">
          <p>{{ errorMsg() }}</p>
        </div>
      } @else {
        <div class="pub-viewer-wrap">
          @if (safePdfUrl()) {
            <iframe [src]="safePdfUrl()" class="pdf-frame" title="GST Invoice PDF"></iframe>
          }
          <div class="mobile-download-card">
            <p class="mob-store">{{ storeName() }}</p>
            <p class="mob-meta">Invoice <strong>{{ invoiceNumber() }}</strong> · Amount: <strong>{{ totalDisplay() }}</strong></p>
            <ion-button expand="block" size="large" color="primary" (click)="download()">
              <ion-icon name="download-outline" slot="start"></ion-icon>
              Download GST Invoice PDF
            </ion-button>
            <ion-button expand="block" fill="outline" color="primary" (click)="openInNewTab()">
              <ion-icon name="open-outline" slot="start"></ion-icon>
              View PDF Fullscreen
            </ion-button>
          </div>
        </div>
      }
    </ion-content>
  `,
  styles: [`
    .pub-header {
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
    }
    .pub-toolbar {
      --background: #ffffff;
      --min-height: 60px;
      padding: 4px 12px;
    }
    .pub-bar-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      max-width: 960px;
      margin: 0 auto;
    }
    .pub-title-group {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      .pub-icon {
        font-size: 26px;
        color: #2563eb;
        flex-shrink: 0;
      }
      h1 {
        margin: 0;
        font-size: 15px;
        font-weight: 700;
        color: #0f172a;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      p {
        margin: 1px 0 0;
        font-size: 12px;
        color: #64748b;
      }
    }
    .pub-actions {
      display: flex;
      gap: 8px;
      flex-shrink: 0;
    }
    .pub-content {
      --background: #f1f5f9;
    }
    .pub-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 60vh;
      gap: 12px;
      color: #475569;
      padding: 24px;
      text-align: center;
      &.error { color: #dc2626; font-weight: 600; }
    }
    .pub-viewer-wrap {
      display: flex;
      flex-direction: column;
      height: 100%;
      max-width: 960px;
      margin: 0 auto;
      padding: 12px;
      gap: 12px;
    }
    .pdf-frame {
      width: 100%;
      flex: 1 1 auto;
      min-height: 78vh;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
    }
    .mobile-download-card {
      display: none;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 20px;
      text-align: center;
      flex-direction: column;
      gap: 10px;
      .mob-store {
        margin: 0;
        font-size: 17px;
        font-weight: 800;
        color: #0f172a;
      }
      .mob-meta {
        margin: 0 0 8px;
        font-size: 14px;
        color: #475569;
      }
    }
    @media (max-width: 640px) {
      .pub-actions { display: none; }
      .pdf-frame { display: none; }
      .mobile-download-card { display: flex; }
    }
  `]
})
export class PublicInvoicePdfPage implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private sanitizer = inject(DomSanitizer);

  isLoading = signal(true);
  errorMsg = signal('');
  storeName = signal('');
  invoiceNumber = signal('');
  totalDisplay = signal('');
  pdfBlob = signal<Blob | null>(null);
  pdfFileName = signal('GST_Invoice.pdf');
  safePdfUrl = signal<SafeResourceUrl | null>(null);

  private rawObjectUrl: string | null = null;

  constructor() {
    addIcons({ downloadOutline, openOutline, documentTextOutline });
  }

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('d');
    if (!token) {
      this.errorMsg.set('Invalid or missing invoice link.');
      this.isLoading.set(false);
      return;
    }

    const decoded = decodeInvoiceSharePayload(token);
    if (!decoded) {
      this.errorMsg.set('Unable to read invoice data from this link.');
      this.isLoading.set(false);
      return;
    }

    this.storeName.set(decoded.business.name);
    this.invoiceNumber.set(decoded.sale.invoiceNumber);
    this.totalDisplay.set(
      `${decoded.business.currencySymbol} ${MathEngine.minorToDecimalString(decoded.sale.totalMinor)}`
    );

    try {
      const pdf = await generateGstInvoicePdf(decoded.sale, decoded.business);
      this.pdfBlob.set(pdf.blob);
      this.pdfFileName.set(pdf.fileName);
      this.rawObjectUrl = URL.createObjectURL(pdf.blob);
      this.safePdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.rawObjectUrl));
    } catch {
      this.errorMsg.set('Failed to generate GST Invoice PDF.');
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    if (this.rawObjectUrl) {
      URL.revokeObjectURL(this.rawObjectUrl);
    }
  }

  download(): void {
    const blob = this.pdfBlob();
    if (!blob) return;
    const url = this.rawObjectUrl || URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.pdfFileName();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  openInNewTab(): void {
    if (this.rawObjectUrl) {
      window.open(this.rawObjectUrl, '_blank', 'noopener,noreferrer');
    }
  }
}
