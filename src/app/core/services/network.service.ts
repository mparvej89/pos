import { Injectable, signal, computed } from '@angular/core';
import { disableNetwork, enableNetwork } from 'firebase/firestore';
import { getAppFirestore } from '../firebase/firestore';

@Injectable({
  providedIn: 'root'
})
export class NetworkService {
  private onlineSignal = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  readonly isOnline = computed(() => this.onlineSignal());
  readonly isOffline = computed(() => !this.onlineSignal());

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        console.log('[Network] Internet connection restored. Enabling Firestore network & syncing...');
        this.onlineSignal.set(true);
        try {
          enableNetwork(getAppFirestore()).catch((err) =>
            console.warn('[Network] enableNetwork error:', err)
          );
        } catch {}
      });
      window.addEventListener('offline', () => {
        console.warn('[Network] Internet disconnected. Switched to offline-first mode (disableNetwork).');
        this.onlineSignal.set(false);
        try {
          disableNetwork(getAppFirestore()).catch((err) =>
            console.warn('[Network] disableNetwork error:', err)
          );
        } catch {}
      });
    }
  }

  setSimulatedStatus(isOnline: boolean): void {
    this.onlineSignal.set(isOnline);
    try {
      const db = getAppFirestore();
      if (isOnline) {
        enableNetwork(db).catch(() => {});
      } else {
        disableNetwork(db).catch(() => {});
      }
    } catch {}
  }
}
