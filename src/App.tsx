import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './features/auth/AuthProvider';
import { LoginPage } from './features/auth/LoginPage';
import { SessionReauthModal } from './features/auth/SessionReauthModal';
import { CashSalePage } from './features/cash-sale/CashSalePage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ManufacturingPage } from './features/manufacturing/ManufacturingPage';
import { SalesOrdersPage } from './features/orders/SalesOrdersPage';
import { PlaceholderModulePage } from './features/placeholders/PlaceholderModulePage';
import { ApiClientProvider } from './services/api/ApiClientContext';

const AuthenticatedRoutes: React.FC = () => {
  const { session, isLoadingSession } = useAuth();

  if (isLoadingSession && !session) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] p-6">
        <div className="text-sm font-semibold text-[#64748B]">جارٍ التحقق من الجلسة...</div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/cash-sale" element={<CashSalePage />} />
        <Route path="/orders" element={<SalesOrdersPage />} />
        <Route path="/orders/:id" element={<SalesOrdersPage />} />
        <Route path="/manufacturing" element={<ManufacturingPage />} />
        <Route path="/manufacturing/:id" element={<ManufacturingPage />} />
        <Route
          path="/inventory"
          element={
            <PlaceholderModulePage
              titleAr="المخزون والسيريال واللوطات"
              descriptionAr="جرد الثلاجات الجاهزة بالسيريال ومكونات التجميع باللوط، تتبع الاستدعاء، والتسويات المخزنية."
              milestoneNumber={4}
            />
          }
        />
        <Route
          path="/purchases"
          element={
            <PlaceholderModulePage
              titleAr="المشتريات والاستلام"
              descriptionAr="أوامر شراء المكونات واستلام الشحنات مع تسجيل أرقام اللوط."
              milestoneNumber={4}
              requiredPermissions={['po.create', 'po.receive']}
            />
          }
        />
        <Route
          path="/warranty"
          element={
            <PlaceholderModulePage
              titleAr="الضمان والصيانة"
              descriptionAr="فحص ضمان 6 أشهر بالسيريال، أوامر الصيانة، قائمة الاستثناءات، وإغلاق وفوترة الإصلاحات."
              milestoneNumber={5}
              requiredPermissions={['repair.create', 'repair.edit', 'repair.close']}
            />
          }
        />
        <Route
          path="/warranty/repairs/:id"
          element={
            <PlaceholderModulePage
              titleAr="تفاصيل أمر الصيانة"
              descriptionAr="قطع الغيار وبنود الصيانة المجانية والمدفوعة."
              milestoneNumber={5}
              requiredPermissions={['repair.create', 'repair.edit', 'repair.close']}
            />
          }
        />
        <Route
          path="/eta"
          element={
            <PlaceholderModulePage
              titleAr="الفاتورة الإلكترونية (ETA)"
              descriptionAr="سجل الفواتير والإيصالات والإشعارات الدائنة الإلكترونية وإعادة الإرسال."
              milestoneNumber={5}
              requiredPermissions={['eta.view']}
            />
          }
        />
        <Route
          path="/eta/:docType/:id"
          element={
            <PlaceholderModulePage
              titleAr="تفاصيل مستند ETA"
              descriptionAr="تفاصيل حالة الاعتماد والخطأ الضريبي والإجراء المطلوب."
              milestoneNumber={5}
              requiredPermissions={['eta.view']}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
};

export function App() {
  return (
    <ApiClientProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/*" element={<AuthenticatedRoutes />} />
          </Routes>
          <SessionReauthModal />
        </BrowserRouter>
      </AuthProvider>
    </ApiClientProvider>
  );
}

export default App;
