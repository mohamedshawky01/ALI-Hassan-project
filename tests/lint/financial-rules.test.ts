import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ESLint } from 'eslint';

const eslint = new ESLint({
  overrideConfigFile: path.resolve(process.cwd(), 'eslint.config.js'),
});

async function lintSnippet(code: string, relativePath: string) {
  const results = await eslint.lintText(code, {
    filePath: path.resolve(process.cwd(), relativePath),
  });
  return results[0]?.messages ?? [];
}

const IMPORT_FORBIDDEN_CASES: Array<{ label: string; code: string }> = [
  {
    label: 'value import from services/api/mock',
    code: `import { MockErpApiClient } from '../services/api/mock/MockErpApiClient';\nexport const c = MockErpApiClient;\n`,
  },
  {
    label: 'type import from services/api/mock',
    code: `import type { MockFaultConfig } from '../services/api/mock/MockErpApiClient';\nexport type X = MockFaultConfig;\n`,
  },
];

const MATH_FORBIDDEN_CASES: Array<{ label: string; code: string }> = [
  {
    label: 'literal * 0.14',
    code: `export function calc(price: number) { return price * 0.14; }\n`,
  },
  {
    label: 'multiply by 1.14 (* 1.14)',
    code: `export function calc(price: number) { return price * 1.14; }\n`,
  },
  {
    label: 'divide by 1.14 (/ 1.14)',
    code: `export function calc(total: number) { return total / 1.14; }\n`,
  },
  {
    label: '14 / 100 expression',
    code: `export function calc(price: number) { return price * (14 / 100); }\n`,
  },
  {
    label: 'chained * 14 / 100 expression',
    code: `export function calc(price: number) { return price * 14 / 100; }\n`,
  },
  {
    label: 'vatRatePercent / 100',
    code: `export function calc(vatRatePercent: number) { return vatRatePercent / 100; }\n`,
  },
  {
    label: 'multiplication involving vat* identifier',
    code: `export function calc(price: number, vatRate: number) { return price * vatRate; }\n`,
  },
  {
    label: 'division involving margin* identifier',
    code: `export function calc(marginAmount: number, total: number) { return marginAmount / total; }\n`,
  },
  {
    label: 'multiplication involving avco* identifier',
    code: `export function calc(avcoUnitCost: number, qty: number) { return avcoUnitCost * qty; }\n`,
  },
  {
    label: 'division involving balance* identifier',
    code: `export function calc(balanceDue: number, parts: number) { return balanceDue / parts; }\n`,
  },
];

const PROTECTED_DIRECTORIES = [
  { name: 'src/features/**', path: 'src/features/cash-sale/ForbiddenCheck.ts' },
  { name: 'src/components/**', path: 'src/components/ForbiddenCheck.tsx' },
  { name: 'src/utils/**', path: 'src/utils/ForbiddenCheck.ts' },
  { name: 'src/hooks/**', path: 'src/hooks/ForbiddenCheck.ts' },
  { name: 'src/services/api/http/**', path: 'src/services/api/http/ForbiddenCheck.ts' },
];

for (const tc of [...IMPORT_FORBIDDEN_CASES, ...MATH_FORBIDDEN_CASES]) {
  for (const target of PROTECTED_DIRECTORIES) {
    test(`ESLint rejects "${tc.label}" inside ${target.name}`, async () => {
      const messages = await lintSnippet(tc.code, target.path);
      const errors = messages.filter((m) => m.severity === 2);
      assert.ok(
        errors.length > 0,
        `Expected ESLint error for "${tc.label}" inside ${target.name}, got none`,
      );
    });
  }

  test(`ESLint allows "${tc.label}" inside src/services/api/mock/**`, async () => {
    const mockScopedCode = tc.code.replace('../services/api/mock/', './');
    const messages = await lintSnippet(mockScopedCode, 'src/services/api/mock/AllowedCheck.ts');
    const errors = messages.filter((m) => m.severity === 2);
    assert.equal(
      errors.length,
      0,
      `Expected zero ESLint errors inside src/services/api/mock/** for "${tc.label}", got: ${errors.map((e) => e.message).join('; ')}`,
    );
  });
}
