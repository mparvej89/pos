import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AuthService]
    });
    service = TestBed.inject(AuthService);
  });

  it('should be created and initialized with loading or unauthenticated state', () => {
    expect(service).toBeTruthy();
    expect(service.user()).toBeNull();
    expect(service.isAuthenticated()).toBeFalse();
  });
});
