import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { BusinessService } from '../services/business.service';

/**
 * Route guard enforcing that the user is authenticated AND has verified their email address.
 * Unauthenticated users are redirected to /login.
 * Authenticated users with emailVerified === false are redirected to /verify-email.
 */
export const authGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const businessService = inject(BusinessService, { optional: true });

  await authService.waitForAuthReady();

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }

  const user = authService.user();
  // Security requirement: emailVerified === false MUST NOT access POS, sales, inventory, dashboard
  if (user && !user.emailVerified) {
    return router.createUrlTree(['/verify-email']);
  }

  if (businessService) {
    await businessService.getOrLoadCurrentBusiness();
  }

  return true;
};

/**
 * Route guard for public-only routes (login, register, forgot-password).
 * If user is already authenticated and emailVerified, redirects to /dashboard.
 * If user is authenticated but not verified, redirects to /verify-email.
 */
export const unauthGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.waitForAuthReady();

  if (!authService.isAuthenticated()) {
    return true;
  }

  const user = authService.user();
  if (user && !user.emailVerified) {
    return router.createUrlTree(['/verify-email']);
  }

  return router.createUrlTree(['/dashboard']);
};

/**
 * Route guard dedicated to the /verify-email pending screen.
 * Only authenticated users with unverified emails can access this page.
 * Unauthenticated users are redirected to /login.
 * Already verified users are redirected to /dashboard.
 */
export const verifyEmailGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.waitForAuthReady();

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }

  const user = authService.user();
  if (user && user.emailVerified) {
    return router.createUrlTree(['/dashboard']);
  }

  return true;
};
