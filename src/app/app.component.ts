import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonApp, IonRouterOutlet, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  downloadOutline,
  shareOutline,
  addCircleOutline,
  closeOutline,
  refreshOutline,
  phonePortraitOutline
} from 'ionicons/icons';
import { NetworkService } from './core/services/network.service';
import { SalesService } from './core/services/sales.service';
import { PwaService } from './core/services/pwa.service';

@Component({
  selector: 'app-root',
  template: `
    <ion-app>
      <!-- Offline Banner -->
      @if (network.isOffline()) {
        <div class="offline-status-banner">
          <span class="offline-pulse-dot"></span>
          <span>Offline Mode — Operating with local database.{{ salesService.pendingCount() > 0 ? ' (' + salesService.pendingCount() + ' queued)' : '' }} All actions sync when reconnected.</span>
        </div>
      }

      <!-- App Update Available Banner -->
      @if (pwa.updateAvailable()) {
        <div class="pwa-update-banner">
          <span>A new version of UBM POS is available.</span>
          <button class="pwa-update-btn" (click)="pwa.activateUpdate()">
            <ion-icon name="refresh-outline"></ion-icon>
            Reload to Update
          </button>
        </div>
      }

      <!-- PWA Install Prompt Banner (Chromium / Desktop / Android) -->
      @if (showInstallBanner()) {
        <aside class="pwa-install-banner" aria-label="Install App">
          <div class="pwa-brand-icon">
            <img src="icons/icon-96x96.png" alt="UBM POS" />
          </div>
          <div class="pwa-info">
            <div class="pwa-title">Install UBM POS</div>
            <div class="pwa-desc">Add to home screen or desktop for fast, offline terminal operations</div>
          </div>
          <div class="pwa-actions">
            <button class="pwa-install-btn" (click)="onInstallClicked()">
              <ion-icon name="download-outline"></ion-icon>
              Install
            </button>
            <button class="pwa-dismiss-btn" (click)="dismissBanner()" aria-label="Dismiss install banner">
              <ion-icon name="close-outline"></ion-icon>
            </button>
          </div>
        </aside>
      }

      <!-- iOS Safari Add to Home Screen Instructions Modal -->
      @if (pwa.showIOSPrompt()) {
        <div class="pwa-ios-modal-backdrop" (click)="pwa.dismissIOSPrompt()">
          <div class="pwa-ios-modal" (click)="$event.stopPropagation()">
            <div class="pwa-ios-header">
              <img src="icons/icon-96x96.png" class="pwa-ios-icon" alt="UBM POS" />
              <div class="pwa-ios-title-wrap">
                <h3>Install on iPhone / iPad</h3>
                <p>Run full-screen with offline support</p>
              </div>
            </div>
            <div class="pwa-ios-steps">
              <div class="pwa-step">
                <span class="step-num">1</span>
                <p>Tap the <strong>Share</strong> button in the Safari toolbar <ion-icon name="share-outline"></ion-icon></p>
              </div>
              <div class="pwa-step">
                <span class="step-num">2</span>
                <p>Scroll down and select <strong>Add to Home Screen</strong> <ion-icon name="add-circle-outline"></ion-icon></p>
              </div>
              <div class="pwa-step">
                <span class="step-num">3</span>
                <p>Tap <strong>Add</strong> in the top right to launch anytime</p>
              </div>
            </div>
            <button class="pwa-ios-close-btn" (click)="pwa.dismissIOSPrompt()">Got It</button>
          </div>
        </div>
      }

      <ion-router-outlet></ion-router-outlet>
    </ion-app>
  `,
  styles: [`
    .offline-status-banner {
      background: #ea580c;
      color: #ffffff;
      padding: 6px 16px;
      font-size: 12.5px;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      position: sticky;
      top: 0;
      left: 0;
      right: 0;
      z-index: 999999;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      letter-spacing: 0.01em;

      .offline-pulse-dot {
        width: 8px;
        height: 8px;
        background: #ffffff;
        border-radius: 50%;
        display: inline-block;
        animation: offlinePulse 1.5s infinite;
      }
    }

    .pwa-update-banner {
      background: #1e3a8a;
      color: #ffffff;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 500;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      position: sticky;
      top: 0;
      left: 0;
      right: 0;
      z-index: 999998;

      .pwa-update-btn {
        background: #3b82f6;
        color: #ffffff;
        border: none;
        border-radius: 6px;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;

        &:hover {
          background: #2563eb;
        }
      }
    }

    .pwa-install-banner {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      width: calc(100% - 32px);
      max-width: 520px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 12px 14px;
      display: flex;
      align-items: center;
      gap: 12px;
      z-index: 99999;
      box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.1);
      animation: slideUpFade 0.3s cubic-bezier(0.16, 1, 0.3, 1);

      .pwa-brand-icon {
        width: 44px;
        height: 44px;
        flex-shrink: 0;
        border-radius: 10px;
        overflow: hidden;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.2);

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
      }

      .pwa-info {
        flex: 1;
        min-width: 0;

        .pwa-title {
          font-size: 14px;
          font-weight: 700;
          color: #0f172a;
          line-height: 1.2;
        }

        .pwa-desc {
          font-size: 12px;
          color: #64748b;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-top: 2px;
        }
      }

      .pwa-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;

        .pwa-install-btn {
          background: #2563eb;
          color: #ffffff;
          border: none;
          border-radius: 8px;
          padding: 8px 14px;
          font-size: 13px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: background 0.15s ease, transform 0.1s ease;

          &:hover {
            background: #1d4ed8;
          }

          &:active {
            transform: scale(0.97);
          }

          ion-icon {
            font-size: 15px;
          }
        }

        .pwa-dismiss-btn {
          background: transparent;
          color: #94a3b8;
          border: none;
          width: 28px;
          height: 28px;
          border-radius: 6px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;

          &:hover {
            background: #f1f5f9;
            color: #475569;
          }

          ion-icon {
            font-size: 18px;
          }
        }
      }
    }

    .pwa-ios-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.6);
      backdrop-filter: blur(4px);
      z-index: 1000000;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding: 0;
      animation: fadeIn 0.2s ease;

      @media (min-width: 640px) {
        align-items: center;
        padding: 24px;
      }

      .pwa-ios-modal {
        background: #ffffff;
        width: 100%;
        max-width: 440px;
        border-radius: 20px 20px 0 0;
        padding: 24px;
        box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.25);
        animation: slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);

        @media (min-width: 640px) {
          border-radius: 20px;
        }

        .pwa-ios-header {
          display: flex;
          align-items: center;
          gap: 14px;
          margin-bottom: 20px;

          .pwa-ios-icon {
            width: 52px;
            height: 52px;
            border-radius: 12px;
            box-shadow: 0 4px 10px rgba(37, 99, 235, 0.2);
          }

          .pwa-ios-title-wrap {
            h3 {
              margin: 0;
              font-size: 17px;
              font-weight: 700;
              color: #0f172a;
            }

            p {
              margin: 2px 0 0;
              font-size: 12.5px;
              color: #64748b;
            }
          }
        }

        .pwa-ios-steps {
          display: flex;
          flex-direction: column;
          gap: 14px;
          margin-bottom: 24px;

          .pwa-step {
            display: flex;
            align-items: center;
            gap: 12px;

            .step-num {
              width: 26px;
              height: 26px;
              border-radius: 50%;
              background: #eff6ff;
              color: #2563eb;
              font-weight: 700;
              font-size: 13px;
              display: flex;
              align-items: center;
              justify-content: center;
              flex-shrink: 0;
            }

            p {
              margin: 0;
              font-size: 13.5px;
              color: #334155;
              display: flex;
              align-items: center;
              gap: 6px;
              flex-wrap: wrap;

              ion-icon {
                font-size: 18px;
                color: #2563eb;
                vertical-align: middle;
              }
            }
          }
        }

        .pwa-ios-close-btn {
          width: 100%;
          background: #2563eb;
          color: #ffffff;
          border: none;
          border-radius: 12px;
          padding: 12px;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s ease;

          &:hover {
            background: #1d4ed8;
          }
        }
      }
    }

    @keyframes offlinePulse {
      0% { opacity: 0.4; transform: scale(0.9); }
      50% { opacity: 1; transform: scale(1.15); }
      100% { opacity: 0.4; transform: scale(0.9); }
    }

    @keyframes slideUpFade {
      from {
        opacity: 0;
        transform: translate(-50%, 20px);
      }
      to {
        opacity: 1;
        transform: translate(-50%, 0);
      }
    }

    @keyframes slideUp {
      from {
        transform: translateY(100%);
      }
      to {
        transform: translateY(0);
      }
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
  `],
  standalone: true,
  imports: [CommonModule, IonApp, IonRouterOutlet, IonIcon]
})
export class AppComponent {
  readonly network = inject(NetworkService);
  readonly salesService = inject(SalesService);
  readonly pwa = inject(PwaService);

  private bannerDismissed = signal<boolean>(false);

  readonly showInstallBanner = computed(() => {
    return this.pwa.canInstall() && !this.pwa.isInstalled() && !this.bannerDismissed();
  });

  constructor() {
    addIcons({
      downloadOutline,
      shareOutline,
      addCircleOutline,
      closeOutline,
      refreshOutline,
      phonePortraitOutline
    });
  }

  async onInstallClicked(): Promise<void> {
    await this.pwa.installApp();
  }

  dismissBanner(): void {
    this.bannerDismissed.set(true);
  }
}
