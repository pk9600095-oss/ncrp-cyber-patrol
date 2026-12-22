import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  extractIndicatorsRegex,
  detectPaymentMethods,
  detectColumns,
  computeRiskScore,
  evaluateExtractionDataset,
} from './engine';
import type { ScoringRulesConfig } from './types';

test('extractIndicatorsRegex extracts all core cybercrime indicator types', () => {
  const sample =
    'Contact https://wa.me/919876543210 or Telegram @alpha_scam. Paid sbihelp@ybl at https://sbi-kyc-update.xyz/login and https://rzp.io/l/pay99, mail help@sbi-kyc-update.xyz, phone +91-9811223344.';
  const items = extractIndicatorsRegex(sample, 'CMP-1');
  const types = new Set(items.map((i) => i.type));
  assert.ok(types.has('whatsapp'));
  assert.ok(types.has('telegram_username'));
  assert.ok(types.has('upi_id'));
  assert.ok(types.has('url'));
  assert.ok(types.has('domain'));
  assert.ok(types.has('payment_link'));
  assert.ok(types.has('email'));
  assert.ok(types.has('phone'));
});

test('detectColumns auto-detects Crime Additional Information and metadata columns', () => {
  const detected = detectColumns([
    'Acknowledgement No',
    'State/UT',
    'Category',
    'Sub Category',
    'Incident Date',
    'Amount Lost (INR)',
    'Crime Additional Information',
  ]);
  assert.equal(detected.crime_info, 'Crime Additional Information');
  assert.equal(detected.acknowledgement_no, 'Acknowledgement No');
  assert.equal(detected.state, 'State/UT');
});

test('detectPaymentMethods identifies UPI, Crypto, Gift Cards, and Payment Links', () => {
  const methods = detectPaymentMethods('Scan UPI QR code or pay via USDT TRC20, Amazon gift card, or https://rzp.io/l/test');
  assert.ok(methods.includes('UPI'));
  assert.ok(methods.includes('UPI QR'));
  assert.ok(methods.includes('Crypto'));
  assert.ok(methods.includes('Gift Cards'));
  assert.ok(methods.includes('Payment Links'));
});

test('computeRiskScore enforces 30% single-category cap', () => {
  const rules: ScoringRulesConfig = {
    max_category_share: 0.3,
    thresholds: { low_max: 24, medium_max: 49, high_max: 74, critical_min: 75 },
    rules: [
      { id: 'domain_suspicious_tld', name: 'TLD', category: 'domain', weight: 60, description: 'test' },
      { id: 'domain_brand_typosquat', name: 'Brand', category: 'domain', weight: 60, description: 'test' },
      { id: 'content_login_form', name: 'Login', category: 'content', weight: 10, description: 'test' },
      { id: 'payment_upi_direct', name: 'UPI', category: 'payment', weight: 10, description: 'test' },
      { id: 'intel_blacklist_hit', name: 'BL', category: 'intelligence', weight: 10, description: 'test' },
    ],
  };
  const score = computeRiskScore(
    {
      original_url: 'https://sbi-kyc.xyz',
      final_url: 'https://sbi-kyc.xyz',
      domain: 'sbi-kyc.xyz',
      visible_text: 'clean page',
      has_login: 0,
      has_contact: 0,
    },
    { blacklist_hit: 0 },
    rules,
  );
  // Total raw weight = 150, 30% cap = 45
  assert.equal(score.category_cap, 45);
  assert.equal(score.category_totals_raw.domain, 120);
  assert.equal(score.category_totals_capped.domain, 45);
  assert.equal(score.weighted_score, 45);
});

test('evaluateExtractionDataset runs across all 50 labeled complaints with >= 95% F1', () => {
  const raw = JSON.parse(fs.readFileSync('tests/labeled_complaints.json', 'utf-8'));
  assert.equal(raw.length, 50);
  const summary = evaluateExtractionDataset(raw);
  assert.ok(summary.overall.precision >= 95, `Precision too low: ${summary.overall.precision}`);
  assert.ok(summary.overall.recall >= 95, `Recall too low: ${summary.overall.recall}`);
  assert.ok(summary.overall.f1 >= 95, `F1 too low: ${summary.overall.f1}`);
});
