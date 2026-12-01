import { Routes } from '@angular/router';
import { authGuard, unauthGuard, verifyEmailGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'invoice-pdf',
    loadComponent: () =>
      import('./features/sales/pages/public-invoice-pdf/public-invoice-pdf.page').then(
        (m) => m.PublicInvoicePdfPage
      )
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/pages/login/login.page').then((m) => m.LoginPage),
    canActivate: [unauthGuard]
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/pages/register/register.page').then((m) => m.RegisterPage),
    canActivate: [unauthGuard]
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./features/auth/pages/forgot-password/forgot-password.page').then((m) => m.ForgotPasswordPage),
    canActivate: [unauthGuard]
  },
  {
    path: 'verify-email',
    loadComponent: () =>
      import('./features/auth/pages/verify-email/verify-email.page').then((m) => m.VerifyEmailPage),
    canActivate: [verifyEmailGuard]
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/pages/dashboard/dashboard.page').then((m) => m.DashboardPage),
    canActivate: [authGuard]
  },
  {
    path: 'business-setup',
    loadComponent: () =>
      import('./features/business/pages/business-setup/business-setup.page').then((m) => m.BusinessSetupPage),
    canActivate: [authGuard]
  },
  // ── Product Management ──────────────────────────────────────────────────────
  {
    path: 'products',
    loadComponent: () =>
      import('./features/products/pages/product-list/product-list.page').then((m) => m.ProductListPage),
    canActivate: [authGuard]
  },
  {
    path: 'products/new',
    loadComponent: () =>
      import('./features/products/pages/product-form/product-form.page').then((m) => m.ProductFormPage),
    canActivate: [authGuard]
  },
  {
    path: 'products/:id/edit',
    loadComponent: () =>
      import('./features/products/pages/product-form/product-form.page').then((m) => m.ProductFormPage),
    canActivate: [authGuard]
  },
  {
    path: 'categories',
    loadComponent: () =>
      import('./features/products/pages/category-list/category-list.page').then((m) => m.CategoryListPage),
    canActivate: [authGuard]
  },
  {
    path: 'brands',
    loadComponent: () =>
      import('./features/products/pages/brand-list/brand-list.page').then((m) => m.BrandListPage),
    canActivate: [authGuard]
  },
  {
    path: 'units',
    loadComponent: () =>
      import('./features/products/pages/unit-list/unit-list.page').then((m) => m.UnitListPage),
    canActivate: [authGuard]
  },
  // ── Suppliers & Purchases ───────────────────────────────────────────────────
  {
    path: 'suppliers',
    loadComponent: () =>
      import('./features/purchases/pages/supplier-list/supplier-list.page').then((m) => m.SupplierListPage),
    canActivate: [authGuard]
  },
  {
    path: 'suppliers/new',
    loadComponent: () =>
      import('./features/purchases/pages/supplier-form/supplier-form.page').then((m) => m.SupplierFormPage),
    canActivate: [authGuard]
  },
  {
    path: 'suppliers/:id/edit',
    loadComponent: () =>
      import('./features/purchases/pages/supplier-form/supplier-form.page').then((m) => m.SupplierFormPage),
    canActivate: [authGuard]
  },
  {
    path: 'purchases',
    loadComponent: () =>
      import('./features/purchases/pages/purchase-list/purchase-list.page').then((m) => m.PurchaseListPage),
    canActivate: [authGuard]
  },
  {
    path: 'purchases/new',
    loadComponent: () =>
      import('./features/purchases/pages/purchase-form/purchase-form.page').then((m) => m.PurchaseFormPage),
    canActivate: [authGuard]
  },
  {
    path: 'purchases/:id/edit',
    loadComponent: () =>
      import('./features/purchases/pages/purchase-form/purchase-form.page').then((m) => m.PurchaseFormPage),
    canActivate: [authGuard]
  },
  {
    path: 'purchases/:id/receive',
    loadComponent: () =>
      import('./features/purchases/pages/purchase-receive/purchase-receive.page').then((m) => m.PurchaseReceivePage),
    canActivate: [authGuard]
  },
  {
    path: 'purchases/:id',
    loadComponent: () =>
      import('./features/purchases/pages/purchase-detail/purchase-detail.page').then((m) => m.PurchaseDetailPage),
    canActivate: [authGuard]
  },
  // ── Customers ──────────────────────────────────────────────────────────────
  {
    path: 'customers',
    loadComponent: () =>
      import('./features/customers/pages/customer-list/customer-list.page').then((m) => m.CustomerListPage),
    canActivate: [authGuard]
  },
  {
    path: 'customers/new',
    loadComponent: () =>
      import('./features/customers/pages/customer-form/customer-form.page').then((m) => m.CustomerFormPage),
    canActivate: [authGuard]
  },
  {
    path: 'customers/:id/edit',
    loadComponent: () =>
      import('./features/customers/pages/customer-form/customer-form.page').then((m) => m.CustomerFormPage),
    canActivate: [authGuard]
  },
  // ── Point of Sale & Sales ──────────────────────────────────────────────────
  {
    path: 'pos',
    loadComponent: () =>
      import('./features/sales/pages/pos/pos.page').then((m) => m.PosPage),
    canActivate: [authGuard]
  },
  {
    path: 'sales',
    loadComponent: () =>
      import('./features/sales/pages/sales-list/sales-list.page').then((m) => m.SalesListPage),
    canActivate: [authGuard]
  },
  {
    path: 'sales/:id',
    loadComponent: () =>
      import('./features/sales/pages/invoice-detail/invoice-detail.page').then((m) => m.InvoiceDetailPage),
    canActivate: [authGuard]
  },
  // ── Catch-all ───────────────────────────────────────────────────────────────
  {
    path: '**',
    redirectTo: 'dashboard'
  }
];
