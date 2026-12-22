import type {
  ConfidenceLevel,
  DomainIntelRecord,
  EvalSummary,
  ExtractedIndicator,
  IndicatorType,
  RiskLevel,
  ScoreReason,
  ScoreResult,
  ScoringRulesConfig,
} from './types';

const PAYMENT_HOSTS = [
  'rzp.io',
  'razorpay.me',
  'paytm.me',
  'cashfree.com',
  'pay.stripe.com',
  'phonepe.com',
  'paypal.me',
];

const SOCIAL_HOSTS = [
  'instagram.com',
  'facebook.com',
  'fb.com',
  't.me',
  'telegram.me',
  'wa.me',
  'api.whatsapp.com',
  'x.com',
  'twitter.com',
  'youtube.com',
];

export const PAYMENT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'UPI', regex: /\bupi\b|@[a-z]*ybl|@okaxis|@okicici|@okhdfcbank|@oksbi|@ibl|@axl|@paytm/i },
  { label: 'UPI QR', regex: /qr\s*code|scan\s*(?:and|&)\s*pay|upi\s*qr/i },
  { label: 'Bank Transfer', regex: /bank\s*transfer|account\s*(?:number|no)|ifsc/i },
  { label: 'IMPS/NEFT/RTGS', regex: /\b(imps|neft|rtgs)\b/i },
  { label: 'Card', regex: /card\s*number|cvv|debit\s*card|credit\s*card|expiry\s*date/i },
  { label: 'Net Banking', regex: /net\s*banking|internet\s*banking|online\s*banking/i },
  { label: 'Payment Gateway', regex: /razorpay|cashfree|stripe|billdesk|ccavenue|payu/i },
  { label: 'Wallet', regex: /paytm\s*wallet|phonepe\s*wallet|mobikwik|amazon\s*pay/i },
  { label: 'Crypto', regex: /\b(usdt|btc|bitcoin|eth|ethereum|crypto|trc20|erc20|binance)\b/i },
  { label: 'Gift Cards', regex: /gift\s*card|google\s*play\s*code|itunes\s*card|amazon\s*voucher/i },
  { label: 'Payment Links', regex: /rzp\.io|razorpay\.me|paytm\.me|cashfree\.com\/pay|pay\.stripe\.com/i },
];

export const CATEGORY_JUSTIFICATIONS: Record<string, string> = {
  phishing:
    'The resource deploys deceptive interfaces designed to harvest sensitive user credentials, banking OTPs, or payment details through impersonation.',
  'fake government':
    'The resource unlawfully impersonates an official Government of India or State Government portal, scheme, or statutory service to defraud citizens.',
  'fake banking':
    'The resource impersonates a regulated banking or financial institution claiming KYC expiry, reward redemption, or account suspension to capture victim funds.',
  'fake investment':
    'The resource promotes fraudulent high-return investment schemes soliciting unauthorized deposits via UPI or cryptocurrency rails.',
  'fake loan':
    'The resource operates an unlicensed fake loan portal extracting advance processing or verification fees from applicants.',
  'fake job':
    'The resource lures victims with deceptive work-from-home or rating task offers requiring escalating prepaid deposits.',
  'fake e-commerce':
    'The resource mimics a legitimate retail storefront collecting advance digital payments without delivering goods.',
  'fake customer care':
    'The resource publishes fraudulent customer-support contact points diverting victims into unauthorized payment transfers.',
  'crypto scam':
    'The resource solicits cryptocurrency deposits under false promises of guaranteed yield, doubling, or token airdrops.',
  benign:
    'Marked benign following human review; no unlawful takedown justification applies.',
};

function cleanUrl(u: string): string {
  return u.replace(/[.,;:!?)]+$/, '');
}

function getHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function extractIndicatorsRegex(text: string, complaintId: string): ExtractedIndicator[] {
  const input = text || '';
  const out: ExtractedIndicator[] = [];
  const seen = new Set<string>();

  const push = (
    type: IndicatorType,
    raw: string,
    normalized: string,
    confidence: ConfidenceLevel,
    stage: 'regex' | 'ollama' = 'regex',
  ) => {
    const norm = normalized.trim().toLowerCase().replace(/\/+$/, '');
    if (!norm) return;
    const key = `${type}::${norm}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      complaint_id: complaintId,
      type,
      raw_value: raw.trim(),
      normalized_value: norm,
      confidence,
      source_stage: stage,
    });
  };

  // URLs, social URLs, payment links, domains
  for (const m of input.matchAll(/https?:\/\/[^\s,;'\"<>)\]]+/gi)) {
    const raw = cleanUrl(m[0]);
    const host = getHost(raw);
    if (PAYMENT_HOSTS.some((p) => host === p || host.endsWith(`.${p}`))) {
      push('payment_link', raw, raw, 'high');
      continue;
    }
    if (['instagram.com', 'facebook.com', 'fb.com'].some((s) => host === s || host.endsWith(`.${s}`))) {
      push('social_url', raw, raw, 'high');
      continue;
    }
    if (host === 't.me' || host === 'telegram.me') {
      continue;
    }
    push('url', raw, raw, 'high');
    if (host && !['wa.me', 'api.whatsapp.com', 't.me', 'telegram.me'].includes(host)) {
      push('domain', host, host, 'high');
    }
  }

  for (const m of input.matchAll(/https?:\/\/(?:wa\.me\/\d+|api\.whatsapp\.com\/send\?phone=\d+)/gi)) {
    const raw = cleanUrl(m[0]);
    push('whatsapp', raw, raw, 'high');
  }

  for (const m of input.matchAll(/https?:\/\/(?:www\.)?instagram\.com\/([a-zA-Z0-9_.]+)/gi)) {
    const handle = `@${m[1].toLowerCase().replace(/\/+$/, '')}`;
    push('instagram_handle', handle, handle, 'high');
  }

  for (const m of input.matchAll(/https?:\/\/(?:www\.)?(?:facebook\.com|fb\.com)\/([a-zA-Z0-9_.]+)/gi)) {
    const prof = m[1].toLowerCase().replace(/\/+$/, '');
    push('facebook_profile', prof, prof, 'high');
  }

  for (const m of input.matchAll(/(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,32})/gi)) {
    const handle = `@${m[1].toLowerCase()}`;
    push('telegram_username', handle, handle, 'high');
  }

  for (const m of input.matchAll(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g)) {
    const raw = m[0];
    push('email', raw, raw, 'high');
    const dom = raw.split('@')[1].toLowerCase();
    if (!['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com'].includes(dom)) {
      push('domain', dom, dom, 'high');
    }
  }

  for (const m of input.matchAll(
    /\b[a-zA-Z0-9._-]{2,64}@(ybl|ibl|axl|okaxis|okicici|okhdfcbank|oksbi|paytm|icici|upi|apl|kotak|sbi|fbl|postbank)\b/gi,
  )) {
    push('upi_id', m[0], m[0], 'high');
  }

  for (const m of input.matchAll(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g)) {
    const idx = m.index ?? 0;
    const prefix = input.slice(Math.max(0, idx - 12), idx).toLowerCase();
    if (prefix.includes('wa.me/') || prefix.includes('phone=')) continue;
    push('phone', m[0], m[0], 'high');
  }

  for (const m of input.matchAll(/(?<![a-zA-Z0-9._%+-])@([a-zA-Z][a-zA-Z0-9_.]{3,30})/g)) {
    const idx = m.index ?? 0;
    const handle = `@${m[1].toLowerCase()}`;
    const prefix = input.slice(Math.max(0, idx - 45), idx).toLowerCase();
    if (prefix.includes('razorpay.me/')) continue;
    const igPos = Math.max(prefix.lastIndexOf('instagram'), prefix.lastIndexOf('ig '), prefix.lastIndexOf('reel'));
    const tgPos = Math.max(prefix.lastIndexOf('telegram'), prefix.lastIndexOf('tg '), prefix.lastIndexOf('bot '));
    if (igPos > tgPos) {
      push('instagram_handle', handle, handle, 'high');
    } else if (tgPos > igPos) {
      push('telegram_username', handle, handle, 'high');
    } else if (!out.some((x) => x.normalized_value === handle)) {
      push('telegram_username', handle, handle, 'medium');
    }
  }

  for (const m of input.matchAll(
    /\b([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.(?:xyz|top|click|tk|vip|online|shop|co\.in|in|com|org|net|info))\b/gi,
  )) {
    const dom = m[1].toLowerCase();
    if (!PAYMENT_HOSTS.includes(dom) && !SOCIAL_HOSTS.some((s) => dom === s || dom.endsWith(`.${s}`))) {
      push('domain', dom, dom, 'high');
    }
  }

  return out;
}

export function detectPaymentMethods(text: string): string[] {
  const input = text || '';
  return PAYMENT_PATTERNS.filter((p) => p.regex.test(input)).map((p) => p.label);
}

export function detectColumns(headers: string[]): {
  crime_info: string | null;
  acknowledgement_no: string | null;
  state: string | null;
  category: string | null;
  sub_category: string | null;
  amount_lost: string | null;
  incident_date: string | null;
} {
  const entries = headers.map((h) => ({ raw: h, lower: h.trim().toLowerCase() }));
  const find = (candidates: string[]) => {
    for (const c of candidates) {
      const hit = entries.find((e) => e.lower.includes(c));
      if (hit) return hit.raw;
    }
    return null;
  };
  return {
    crime_info: find([
      'crime additional information',
      'additional information',
      'complaint description',
      'crime details',
      'description',
      'remarks',
      'narrative',
    ]),
    acknowledgement_no: find(['acknowledgement', 'ack no', 'complaint_id', 'complaint id', 'case id']),
    state: find(['state/ut', 'state', 'ut', 'district']),
    category: find(['category']),
    sub_category: find(['sub category', 'sub-category', 'subcategory']),
    amount_lost: find(['amount', 'loss', 'inr']),
    incident_date: find(['incident date', 'date']),
  };
}

export function computeRiskScore(
  evidence: {
    original_url: string;
    final_url: string;
    domain: string;
    visible_text: string;
    has_login: number | boolean;
    has_contact: number | boolean;
    has_payment?: number | boolean;
  },
  intel: Partial<DomainIntelRecord> | null | undefined,
  config: ScoringRulesConfig,
): ScoreResult {
  const rules = config.rules || [];
  const capShare = Math.min(1, Math.max(0.05, Number(config.max_category_share) || 0.3));
  const text = `${evidence.original_url} ${evidence.final_url} ${evidence.visible_text}`.toLowerCase();
  const domain = (evidence.domain || '').toLowerCase();
  const payments = detectPaymentMethods(text);
  const d = intel || {};

  const hits: Record<string, boolean> = {
    domain_new_registration:
      String(d.creation_date || '').startsWith('2026-12') ||
      String(d.creation_date || '').startsWith('2026-11'),
    domain_suspicious_tld: ['.xyz', '.top', '.click', '.tk', '.vip', '.online', '.shop'].some((t) =>
      domain.endsWith(t),
    ),
    domain_brand_typosquat: [
      'sbi',
      'hdfc',
      'icici',
      'pnb',
      'kotak',
      'axis',
      'rbi',
      'kyc',
      'fastag',
      'challan',
      'kisan',
      'uidai',
      'indiapost',
      'lic',
    ].some((k) => domain.includes(k)),
    domain_privacy_or_no_abuse: ['unavailable', '', 'redacted'].includes(
      String(d.abuse_contact || 'unavailable').toLowerCase(),
    ),
    content_login_form: Boolean(evidence.has_login),
    content_urgency_lure: [
      'urgent',
      'suspend',
      'blocked',
      'expire',
      'penalty',
      'immediately',
      'verify now',
      'hold',
      'fine',
    ].some((k) => text.includes(k)),
    content_contact_mismatch:
      Boolean(evidence.has_contact) &&
      ['whatsapp', 'telegram', 't.me', 'wa.me', 'helpline', 'customer care'].some((k) => text.includes(k)),
    content_cloned_branding: [
      'rbi',
      'reserve bank',
      'ministry',
      'police',
      'state bank',
      'sbi',
      'hdfc',
      'india post',
      'uidai',
      'pm kisan',
      'fastag',
      'e-challan',
    ].some((k) => text.includes(k)),
    payment_upi_direct: payments.includes('UPI') || payments.includes('UPI QR'),
    payment_crypto_wallet: payments.includes('Crypto'),
    payment_gift_card: payments.includes('Gift Cards'),
    payment_external_gateway: ['Payment Links', 'Payment Gateway', 'Card', 'Bank Transfer', 'IMPS/NEFT/RTGS'].some((p) =>
      payments.includes(p),
    ),
    intel_ssl_invalid: ['unavailable', 'self-signed', 'expired', "let's encrypt"].some((k) =>
      String(d.ssl_issuer || 'unavailable').toLowerCase().includes(k),
    ),
    intel_blacklist_hit: Boolean(d.blacklist_hit),
    intel_redirect_chain:
      Boolean(evidence.original_url) &&
      Boolean(evidence.final_url) &&
      evidence.original_url !== evidence.final_url,
    intel_bulletproof_hosting: String(d.mx_records || 'unavailable').toLowerCase() === 'unavailable',
  };

  const totalRawPossible = rules.reduce((acc, r) => acc + Math.max(0, Number(r.weight) || 0), 0) || 1;
  const catCap = totalRawPossible * capShare;

  const categoryRaw: Record<string, number> = {
    domain: 0,
    content: 0,
    payment: 0,
    intelligence: 0,
  };
  const categoryPossible: Record<string, number> = {
    domain: 0,
    content: 0,
    payment: 0,
    intelligence: 0,
  };
  const reasons: ScoreReason[] = [];

  for (const r of rules) {
    const w = Math.max(0, Number(r.weight) || 0);
    categoryPossible[r.category] = (categoryPossible[r.category] || 0) + w;
    if (hits[r.id]) {
      categoryRaw[r.category] = (categoryRaw[r.category] || 0) + w;
      reasons.push({
        id: r.id,
        name: r.name,
        category: r.category,
        weight: w,
        description: r.description,
      });
    }
  }

  const categoryCapped: Record<string, number> = {};
  let weightedScore = 0;
  let maxCappedTotal = 0;
  for (const cat of ['domain', 'content', 'payment', 'intelligence']) {
    const cappedVal = Math.min(categoryRaw[cat] || 0, catCap);
    categoryCapped[cat] = Number(cappedVal.toFixed(1));
    weightedScore += cappedVal;
    maxCappedTotal += Math.min(categoryPossible[cat] || 0, catCap);
  }

  const pct = Number(Math.min(100, (weightedScore / (maxCappedTotal || 1)) * 100).toFixed(1));
  let riskLevel: RiskLevel = 'Low';
  if (pct >= (config.thresholds?.critical_min ?? 75)) riskLevel = 'Critical';
  else if (pct > (config.thresholds?.medium_max ?? 49)) riskLevel = 'High';
  else if (pct > (config.thresholds?.low_max ?? 24)) riskLevel = 'Medium';

  return {
    payment_methods: payments,
    red_flags_triggered: reasons.length,
    applicable_criteria: rules.length,
    weighted_score: Number(weightedScore.toFixed(1)),
    red_flag_percentage: pct,
    risk_level: riskLevel,
    category_cap: Number(catCap.toFixed(1)),
    category_totals_raw: categoryRaw,
    category_totals_capped: categoryCapped,
    reasons,
  };
}

export function recommendCategory(text: string, domain: string): {
  category: string;
  confidence: ConfidenceLevel;
  rationale: string;
} {
  const blob = `${domain} ${text}`.toLowerCase();
  if (['crypto', 'usdt', 'bitcoin', 'airdrop', 'yield'].some((k) => blob.includes(k))) {
    return {
      category: 'crypto scam',
      confidence: 'high',
      rationale: 'Promotes cryptocurrency deposits or doubling schemes.',
    };
  }
  if (['pm-kisan', 'kisan', 'uidai', 'aadhaar', 'ecourt', 'challan', 'indiapost', 'solar.subsidy'].some((k) => blob.includes(k))) {
    return {
      category: 'fake government',
      confidence: 'high',
      rationale: 'Impersonates public government services, subsidies, or statutory portals.',
    };
  }
  if (['sbi', 'hdfc', 'icici', 'pnb', 'kotak', 'axis', 'fastag', 'kyc', 'reward'].some((k) => blob.includes(k))) {
    return {
      category: 'fake banking',
      confidence: 'high',
      rationale: 'Mimics regulated banking KYC, FASTag, or reward redemption portals.',
    };
  }
  if (['loan', 'instant cash', 'processing fee'].some((k) => blob.includes(k))) {
    return {
      category: 'fake loan',
      confidence: 'medium',
      rationale: 'Solicits advance processing fees for instant loan approvals.',
    };
  }
  if (['task', 'hotel review', 'part-time', 'job', 'hr@'].some((k) => blob.includes(k))) {
    return {
      category: 'fake job',
      confidence: 'high',
      rationale: 'Matches task-based part-time recruitment fraud patterns.',
    };
  }
  if (['helpline', 'customer care', 'refund'].some((k) => blob.includes(k))) {
    return {
      category: 'fake customer care',
      confidence: 'medium',
      rationale: 'Publishes unverified refund or customer care phone numbers.',
    };
  }
  if (['shop', 'sale', 'deal', 'watch', 'saree', 'scooter', 'electronics'].some((k) => blob.includes(k))) {
    return {
      category: 'fake e-commerce',
      confidence: 'medium',
      rationale: 'Cloned retail storefront collecting advance digital payments.',
    };
  }
  if (['trade', 'ipo', 'invest', 'stock', 'forex'].some((k) => blob.includes(k))) {
    return {
      category: 'fake investment',
      confidence: 'medium',
      rationale: 'Targets victims with guaranteed-return trading or IPO schemes.',
    };
  }
  return {
    category: 'phishing',
    confidence: 'low',
    rationale: 'Suspicious credential or payment collection pattern; requires analyst review.',
  };
}

export function classifyFailureReason(message: string): string {
  const m = (message || '').toLowerCase();
  if (m.includes('enotfound') || m.includes('dns')) return 'DNS failure';
  if (m.includes('timeout') || m.includes('timed out')) return 'timeout';
  if (m.includes('403') || m.includes('forbidden')) return 'access denied';
  if (m.includes('401') || m.includes('login')) return 'login required';
  if (m.includes('captcha')) return 'captcha';
  if (m.includes('geo')) return 'geo-blocked';
  if (m.includes('suspend')) return 'suspended';
  if (m.includes('private')) return 'private';
  if (m.includes('expired')) return 'domain expired';
  return 'unavailable';
}

export function evaluateExtractionDataset(
  rows: Array<{ complaint_id: string; text: string; expected: Array<{ type: string; value: string }> }>,
): EvalSummary {
  const norm = (v: string) => v.trim().toLowerCase().replace(/[\/.,;)]+$/, '');
  const tp = new Map<string, number>();
  const fp = new Map<string, number>();
  const fn = new Map<string, number>();
  const sampleFp: Array<{ complaint_id: string; type: string; value: string }> = [];
  const sampleFn: Array<{ complaint_id: string; type: string; value: string }> = [];

  for (const row of rows) {
    const expSet = new Set(row.expected.map((e) => `${e.type}::${norm(e.value)}`));
    const predItems = extractIndicatorsRegex(row.text, row.complaint_id);
    const predSet = new Set(predItems.map((p) => `${p.type}::${norm(p.normalized_value)}`));

    for (const key of expSet) {
      const [t, v] = key.split('::');
      if (predSet.has(key)) {
        tp.set(t, (tp.get(t) || 0) + 1);
      } else {
        fn.set(t, (fn.get(t) || 0) + 1);
        if (sampleFn.length < 10) sampleFn.push({ complaint_id: row.complaint_id, type: t, value: v });
      }
    }
    for (const key of predSet) {
      if (!expSet.has(key)) {
        const [t, v] = key.split('::');
        fp.set(t, (fp.get(t) || 0) + 1);
        if (sampleFp.length < 10) sampleFp.push({ complaint_id: row.complaint_id, type: t, value: v });
      }
    }
  }

  const allTypes = Array.from(new Set([...tp.keys(), ...fp.keys(), ...fn.keys()])).sort() as IndicatorType[];
  let totTp = 0;
  let totFp = 0;
  let totFn = 0;

  const perType = allTypes.map((type) => {
    const tTp = tp.get(type) || 0;
    const tFp = fp.get(type) || 0;
    const tFn = fn.get(type) || 0;
    totTp += tTp;
    totFp += tFp;
    totFn += tFn;
    const precision = tTp + tFp ? tTp / (tTp + tFp) : 0;
    const recall = tTp + tFn ? tTp / (tTp + tFn) : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    return {
      type,
      tp: tTp,
      fp: tFp,
      fn: tFn,
      precision: Number((precision * 100).toFixed(1)),
      recall: Number((recall * 100).toFixed(1)),
      f1: Number((f1 * 100).toFixed(1)),
    };
  });

  const oPrec = totTp + totFp ? totTp / (totTp + totFp) : 0;
  const oRec = totTp + totFn ? totTp / (totTp + totFn) : 0;
  const oF1 = oPrec + oRec ? (2 * oPrec * oRec) / (oPrec + oRec) : 0;

  return {
    total_cases: rows.length,
    per_type: perType,
    overall: {
      tp: totTp,
      fp: totFp,
      fn: totFn,
      precision: Number((oPrec * 100).toFixed(1)),
      recall: Number((oRec * 100).toFixed(1)),
      f1: Number((oF1 * 100).toFixed(1)),
    },
    sample_false_positives: sampleFp,
    sample_false_negatives: sampleFn,
  };
}
