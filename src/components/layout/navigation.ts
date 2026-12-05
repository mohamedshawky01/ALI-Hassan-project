import type { Permission } from '../../services/api/types';

export interface AppRouteMeta {
  path: string;
  arabicTitle: string;
  shortMobileLabel: string;
  milestoneNumber?: number;
  requiredPermissions?: Permission[];
}

export const APP_ROUTES: AppRouteMeta[] = [
  {
    path: '/',
    arabicTitle: 'لوحة المتابعة التشغيلية',
    shortMobileLabel: 'الرئيسية',
  },
  {
    path: '/cash-sale',
    arabicTitle: 'البيع النقدي بالمعرض',
    shortMobileLabel: 'بيع نقدي',
    milestoneNumber: 2,
    requiredPermissions: ['sale.create'],
  },
  {
    path: '/orders',
    arabicTitle: 'المبيعات وعروض الأسعار',
    shortMobileLabel: 'المبيعات',
    milestoneNumber: 3,
    requiredPermissions: ['order.create', 'order.confirm', 'payment.record'],
  },
  {
    path: '/manufacturing',
    arabicTitle: 'أوامر التصنيع والتجميع',
    shortMobileLabel: 'التصنيع',
    milestoneNumber: 3,
    requiredPermissions: ['mo.create', 'mo.complete'],
  },
  {
    path: '/inventory',
    arabicTitle: 'المخزون والسيريال واللوطات',
    shortMobileLabel: 'المخزون',
    milestoneNumber: 4,
  },
  {
    path: '/purchases',
    arabicTitle: 'المشتريات والاستلام',
    shortMobileLabel: 'المشتريات',
    milestoneNumber: 4,
    requiredPermissions: ['po.create', 'po.receive'],
  },
  {
    path: '/warranty',
    arabicTitle: 'الضمان والصيانة',
    shortMobileLabel: 'الضمان',
    milestoneNumber: 5,
    requiredPermissions: ['repair.create', 'repair.edit', 'repair.close'],
  },
  {
    path: '/eta',
    arabicTitle: 'الفاتورة الإلكترونية (ETA)',
    shortMobileLabel: 'ETA',
    milestoneNumber: 5,
    requiredPermissions: ['eta.view'],
  },
];

export function resolveRouteTitle(pathname: string): string {
  if (pathname === '/') return 'لوحة المتابعة التشغيلية';
  if (pathname === '/login') return 'تسجيل الدخول';
  const match = APP_ROUTES.find((r) => r.path !== '/' && pathname.startsWith(r.path));
  return match?.arabicTitle ?? 'لوحة المتابعة التشغيلية';
}
