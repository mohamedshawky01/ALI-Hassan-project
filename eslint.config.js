import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const BROWSER_AND_NODE_GLOBALS = {
  window: 'readonly',
  document: 'readonly',
  navigator: 'readonly',
  console: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  DOMException: 'readonly',
  FocusEvent: 'readonly',
  HTMLElement: 'readonly',
  indexedDB: 'readonly',
  IDBDatabase: 'readonly',
  crypto: 'readonly',
  process: 'readonly',
  fetch: 'readonly',
  URL: 'readonly',
};

const FINANCIAL_MATH_SELECTORS = [
  {
    selector: 'Literal[value=0.14]',
    message:
      'VAT rate literal (0.14) is forbidden outside services/api/mock. All tax calculations belong to the BFF.',
  },
  {
    selector: 'Literal[value=1.14]',
    message:
      'VAT multiplier literal (1.14) is forbidden outside services/api/mock. All tax calculations belong to the BFF.',
  },
  {
    selector: 'Literal[value=0.86]',
    message:
      'Financial tax factor (0.86) is forbidden outside services/api/mock. All tax calculations belong to the BFF.',
  },
  {
    selector:
      'BinaryExpression[operator="/"][left.type="Literal"][left.value=14][right.type="Literal"][right.value=100]',
    message:
      'VAT ratio expression (14 / 100) is forbidden outside services/api/mock. All tax calculations belong to the BFF.',
  },
  {
    selector:
      'BinaryExpression[operator="/"][right.type="Literal"][right.value=100] > BinaryExpression[operator="*"][right.type="Literal"][right.value=14]',
    message:
      'VAT ratio expression (* 14 / 100) is forbidden outside services/api/mock. All tax calculations belong to the BFF.',
  },
  {
    selector:
      'BinaryExpression[operator=/^[+-]$/] > Identifier[name=/^(vat|margin|avco|subtotal|grandTotal|balanceDue|totalVat|unitCostAvco)/i]',
    message:
      'Financial arithmetic on VAT, margin, AVCO cost, or balances is forbidden outside services/api/mock. Consume backend DTO values directly.',
  },
  {
    selector:
      'BinaryExpression[operator=/^[+-]$/] > MemberExpression[property.name=/(vatAmountEgp|totalVatEgp|grandTotalInclVatEgp|subtotalExclVatEgp|marginAmountEgp|totalMarginEgp|unitCostAvcoEgp|balanceDueEgp|amountPaidEgp|vatRatePercent)/i]',
    message:
      'Financial arithmetic on backend DTO money fields is forbidden outside services/api/mock. Render backend-computed values directly.',
  },
  {
    selector:
      'BinaryExpression[operator=/^[*/]$/] Identifier[name=/^(vat|margin|avco|balance|subtotal|grandTotal|totalVat|unitCostAvco)/i]',
    message:
      'Multiplication or division involving financial identifiers (vat*, margin*, avco*, balance*, subtotal*, grandTotal*) is forbidden outside services/api/mock.',
  },
  {
    selector:
      'AssignmentExpression[operator=/^(\\*=|\\/=)$/] Identifier[name=/^(vat|margin|avco|balance|subtotal|grandTotal|totalVat|unitCostAvco)/i]',
    message:
      'Compound multiplication or division involving financial identifiers (vat*, margin*, avco*, balance*) is forbidden outside services/api/mock.',
  },
  {
    selector:
      'BinaryExpression[operator=/^[*/]$/] MemberExpression[property.name=/(vatAmountEgp|totalVatEgp|grandTotalInclVatEgp|subtotalExclVatEgp|marginAmountEgp|totalMarginEgp|unitCostAvcoEgp|balanceDueEgp|amountPaidEgp|vatRatePercent)/i]',
    message:
      'Multiplication or division on backend DTO financial fields is forbidden outside services/api/mock.',
  },
];

export default [
  {
    ignores: ['dist/**', 'node_modules/**', '.playwright-cli/**', '**/*.d.ts'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended.map((cfg) => ({
    ...cfg,
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts', 'tests/**/*.tsx'],
  })),
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts', 'tests/**/*.tsx'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: BROWSER_AND_NODE_GLOBALS,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['tests/**/*.{js,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...BROWSER_AND_NODE_GLOBALS,
        Buffer: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  // Financial math guard applies across ALL of src/** except src/services/api/mock/**
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/services/api/mock/**'],
    rules: {
      'no-restricted-syntax': ['error', ...FINANCIAL_MATH_SELECTORS],
    },
  },
  // Mock import guard applies across src/** except mock itself, ApiClientFactory, and apiClient tests
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/services/api/mock/**',
      'src/services/api/ApiClientFactory.ts',
      'src/services/api/apiClient.test.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/services/api/mock',
                '**/services/api/mock/*',
                '**/services/api/mock/**',
                '../services/api/mock*',
                '../../services/api/mock*',
                '../../../services/api/mock*',
                '@/src/services/api/mock*',
              ],
              message:
                'App layers (features, components, utils, hooks, http) must not import services/api/mock/** directly. Use ErpApiService from ApiClientContext.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportDeclaration[source.value=/services\\/api\\/mock/]',
          message:
            'App layers must not import services/api/mock/** (including type imports). Use ErpApiService from ApiClientContext.',
        },
        ...FINANCIAL_MATH_SELECTORS,
      ],
    },
  },
];
