import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { BusinessService } from '../services/business.service';

export const authGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const businessService = inject(BusinessService, { optional: true });

  await authService.waitForAuthReady();

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }

  if (businessService) {
    await businessService.getOrLoadCurrentBusiness();
  }

  return true;
};

export const unauthGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.waitForAuthReady();

  if (!authService.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/dashboard']);
};
