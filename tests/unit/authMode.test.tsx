import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../src/features/auth/AuthProvider';
import { LoginPage } from '../../src/features/auth/LoginPage';
import { CheckoutSummaryPanel } from '../../src/features/cash-sale/components/CheckoutSummaryPanel';
import { ApiClientProvider } from '../../src/services/api/ApiClientContext';
import { ApiClientFactory, resolveApiClientMode } from '../../src/services/api/ApiClientFactory';
import { HttpOdooBffClient } from '../../src/services/api/http/HttpOdooBffClient';
import { INITIAL_CASH_SALES } from '../../src/services/api/mock/fixtures';

test('resolveApiClientMode defaults to mock in dev and requires explicit VITE_API_MODE in PROD', () => {
  assert.equal(resolveApiClientMode({ PROD: false }), 'mock');
  assert.equal(resolveApiClientMode({ PROD: false, VITE_API_MODE: 'http' }), 'http');
  assert.equal(resolveApiClientMode({ PROD: true, VITE_API_MODE: 'http' }), 'http');
  assert.equal(resolveApiClientMode({ PROD: true, VITE_API_MODE: 'mock' }), 'mock');

  assert.throws(
    () => resolveApiClientMode({ PROD: true }),
    /Missing VITE_API_MODE in production build/,
  );
  assert.throws(
    () => resolveApiClientMode({ PROD: true, VITE_API_MODE: 'staging' }),
    /Invalid VITE_API_MODE/,
  );
});

test('ApiClientFactory in http mode does not attach __ERP_MOCK__ or auto-login', async () => {
  const bundle = ApiClientFactory.create('http');
  assert.equal(bundle.mode, 'http');
  assert.equal(bundle.mockControls, undefined);
  assert.ok(bundle.client instanceof HttpOdooBffClient);

  await assert.rejects(() => bundle.client.getSession(), /not implemented/);
});

test('LoginPage in http mode renders no role presets, no pre-filled credentials, and no 123 hint', () => {
  const httpBundle = ApiClientFactory.create('http');
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <ApiClientProvider bundleOverride={httpBundle}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </ApiClientProvider>
    </MemoryRouter>,
  );

  assert.equal(html.includes('حسابات الأدوار التشغيلية'), false);
  assert.equal(html.includes('أحمد المنشاوي'), false);
  assert.equal(html.includes('سارة محمود'), false);
  assert.equal(html.includes('value="owner"'), false);
  assert.equal(html.includes('value="123"'), false);
  assert.equal(html.includes('>123<'), false);
});

test('LoginPage in mock mode renders role presets and mock defaults', () => {
  const mockBundle = ApiClientFactory.create('mock');
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <ApiClientProvider bundleOverride={mockBundle}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </ApiClientProvider>
    </MemoryRouter>,
  );

  assert.equal(html.includes('حسابات الأدوار التشغيلية'), true);
  assert.equal(html.includes('أحمد المنشاوي'), true);
  assert.equal(html.includes('سارة محمود'), true);
  assert.equal(html.includes('value="owner"'), true);
});

test('CheckoutSummaryPanel shows MGR-123 hint only in mock mode, never in http mode', () => {
  const totalsNeedingApproval = {
    ...INITIAL_CASH_SALES[0].totals,
    discountStatus: 'NEEDS_APPROVAL' as const,
    discountMessageAr: 'الخصم يتطلب اعتماد المدير.',
  };
  const noop = () => {};
  const blankBuyer = {
    customerNameAr: '',
    customerPhone: '',
    customerTaxId: '',
    customerNationalId: '',
  };

  const renderForMode = (mode: 'http' | 'mock') => {
    const bundle = ApiClientFactory.create(mode);
    return renderToStaticMarkup(
      <MemoryRouter>
        <ApiClientProvider bundleOverride={bundle}>
          <AuthProvider>
            <CheckoutSummaryPanel
              totals={totalsNeedingApproval}
              isCalculating={false}
              calcErrorAr={null}
              customers={[]}
              buyer={blankBuyer}
              paymentMethod="CASH"
              amountPaidCustomText=""
              approvalToken=""
              isFinalizing={false}
              hasUnresolvedOperation={false}
              submitErrorAr={null}
              onBuyerChange={noop}
              onSelectCustomer={noop}
              onPaymentMethodChange={noop}
              onAmountPaidChange={noop}
              onApprovalTokenChange={noop}
              onFinalize={noop}
            />
          </AuthProvider>
        </ApiClientProvider>
      </MemoryRouter>,
    );
  };

  const httpHtml = renderForMode('http');
  assert.equal(httpHtml.includes('أدخل رمز اعتماد المدير'), true);
  assert.equal(httpHtml.includes('MGR-123'), false);

  const mockHtml = renderForMode('mock');
  assert.equal(mockHtml.includes('MGR-123'), true);
});
