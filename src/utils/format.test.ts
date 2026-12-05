import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, formatDateTime, formatEgp, formatNumber, formatPercent } from './format';

const ARABIC_INDIC_REGEX = /[\u0660-\u0669]/;

test('formatters always emit Western Latin digits and never Arabic-Indic digits', () => {
  const samples = [
    formatNumber(123456),
    formatEgp(36480),
    formatEgp(32500.75),
    formatPercent(24.71),
    formatDate('2026-12-05T10:30:00Z'),
    formatDateTime('2026-12-05T10:30:00Z'),
  ];

  for (const out of samples) {
    assert.equal(ARABIC_INDIC_REGEX.test(out), false, `Expected Latin digits in: ${out}`);
  }
});

test('formatDateTime formats in Africa/Cairo timezone (+02:00)', () => {
  const formatted = formatDateTime('2026-12-05T10:30:00Z');
  assert.ok(formatted.includes('12:30'), `Expected 12:30 Cairo time, got: ${formatted}`);
});

test('formatEgp formats currency with EGP suffix', () => {
  assert.equal(formatEgp(32000), '32,000 ج.م');
  assert.equal(formatEgp(150.5), '150.50 ج.م');
});
