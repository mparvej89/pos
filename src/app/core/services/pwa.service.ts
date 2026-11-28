import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

@Injectable({
  providedIn: 'root'
})
export class PwaService {
  private swUpdate = inject(SwUpdate, { optional: true });

  // Deferred prompt event from Chromium browsers
  private deferredPrompt: BeforeInstallPromptEvent | null = null;

  // State signals
  readonly canInstall = signal<boolean>(false);
  readonly isInstalled = signal<boolean>(false);
  readonly isIOS = signal<boolean>(false);
  readonly showIOSPrompt = signal<boolean>(false);
  readonly updateAvailable = signal<boolean>(false);

  constructor() {
    this.detectStandalone();
    this.detectIOS();
    this.registerInstallPromptHandler();
    this.registerUpdateHandler();
  }

  /**
   * Check if app is already running as an installed PWA.
   */
  private detectStandalone(): void {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    this.isInstalled.set(isStandalone);

    window.matchMedia('(display-mode: standalone)').addEventListener('change', (e) => {
      this.isInstalled.set(e.matches);
      if (e.matches) {
        this.canInstall.set(false);
      }
    });

    window.addEventListener('appinstalled', () => {
      this.isInstalled.set(true);
      this.canInstall.set(false);
      this.deferredPrompt = null;
    });
  }

  /**
   * Detect iOS device where "Add to Home Screen" requires manual Share button instructions.
   */
  private detectIOS(): void {
    const ua = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(ua);
    this.isIOS.set(isIosDevice);
  }

  /**
   * Listen for Chromium beforeinstallprompt event.
   */
  private registerInstallPromptHandler(): void {
    window.addEventListener('beforeinstallprompt', (event: Event) => {
      // Prevent automatic mini-infobar on mobile
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      if (!this.isInstalled()) {
        this.canInstall.set(true);
      }
    });
  }

  /**
   * Listen for Service Worker updates.
   */
  private registerUpdateHandler(): void {
    if (this.swUpdate?.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
        .subscribe(() => {
          this.updateAvailable.set(true);
        });
    }
  }

  /**
   * Trigger native browser install prompt dialog.
   */
  async installApp(): Promise<boolean> {
    if (this.isIOS() && !this.isInstalled()) {
      this.showIOSPrompt.set(true);
      return false;
    }

    if (!this.deferredPrompt) {
      return false;
    }

    try {
      await this.deferredPrompt.prompt();
      const choice = await this.deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        this.canInstall.set(false);
        this.deferredPrompt = null;
        return true;
      }
      return false;
    } catch (err) {
      console.warn('PWA install prompt error:', err);
      return false;
    }
  }

  /**
   * Dismiss the iOS installation instructions.
   */
  dismissIOSPrompt(): void {
    this.showIOSPrompt.set(false);
  }

  /**
   * Reload application to activate latest service worker cache.
   */
  async activateUpdate(): Promise<void> {
    if (this.swUpdate?.isEnabled) {
      await this.swUpdate.activateUpdate();
      window.location.reload();
    }
  }
}
