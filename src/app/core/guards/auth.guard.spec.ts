import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { authGuard, unauthGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';

describe('AuthGuards', () => {
  let routerSpy: jasmine.SpyObj<Router>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    routerSpy = jasmine.createSpyObj('Router', ['createUrlTree']);
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'waitForAuthReady', 'user']);
    authServiceSpy.waitForAuthReady.and.resolveTo(true);
    authServiceSpy.user.and.returnValue({ uid: 'test', email: 'test@example.com', emailVerified: true } as any);

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: AuthService, useValue: authServiceSpy }
      ]
    });
  });

  it('authGuard allows access when user is authenticated', async () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    const result = await TestBed.runInInjectionContext(() => authGuard({} as any, {} as any));
    expect(result).toBeTrue();
  });

  it('authGuard redirects to login when user is unauthenticated', async () => {
    authServiceSpy.isAuthenticated.and.returnValue(false);
    await TestBed.runInInjectionContext(() => authGuard({} as any, {} as any));
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login']);
  });

  it('unauthGuard allows access when user is not authenticated', async () => {
    authServiceSpy.isAuthenticated.and.returnValue(false);
    const result = await TestBed.runInInjectionContext(() => unauthGuard({} as any, {} as any));
    expect(result).toBeTrue();
  });
});
