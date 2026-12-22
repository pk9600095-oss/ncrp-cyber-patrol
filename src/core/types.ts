export type IndicatorType =
  | 'url'
  | 'domain'
  | 'social_url'
  | 'instagram_handle'
  | 'facebook_profile'
  | 'telegram_username'
  | 'whatsapp'
  | 'email'
  | 'phone'
  | 'upi_id'
  | 'payment_link';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type RuleCategory = 'domain' | 'content' | 'payment' | 'intelligence';

export type VerificationDecision =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'modified'
  | 'requires_examination'
  | 'benign';

export interface ExtractedIndicator {
  id?: number;
  complaint_id: string;
  type: IndicatorType;
  raw_value: string;
  normalized_value: string;
  confidence: ConfidenceLevel;
  source_stage: 'regex' | 'ollama';
  created_at?: string;
}

export interface ScoringRule {
  id: string;
  name: string;
  category: RuleCategory;
  weight: number;
  description: string;
}

export interface ScoringRulesConfig {
  max_category_share: number;
  thresholds: {
    low_max: number;
    medium_max: number;
    high_max: number;
    critical_min: number;
  };
  rules: ScoringRule[];
}

export interface DomainIntelRecord {
  domain: string;
  registrar: string;
  creation_date: string;
  expiry_date: string;
  domain_status: string;
  abuse_contact: string;
  nameservers: string;
  mx_records: string;
  resolved_ip: string;
  hosting_org: string;
  asn: string;
  ssl_issuer: string;
  ssl_validity: string;
  blacklist_hit: number;
  lookup_source: string;
  cached_at: string;
}

export interface EvidenceRecord {
  id: string;
  complaint_id: string;
  original_url: string;
  final_url: string;
  domain: string;
  http_status: number;
  captured_at: string;
  screenshot_path: string;
  sha256_hash: string;
  visible_text: string;
  has_form: number;
  has_login: number;
  has_payment: number;
  has_contact: number;
  failure_reason: string;
  payment_methods: string[];
  ai_category: string;
  ai_confidence: ConfidenceLevel;
  ai_rationale: string;
  verification_status: VerificationDecision;
  verified_category: string;
  verified_by: string;
  verified_at: string;
  verification_remarks: string;
  supporting_evidence: string;
  scoring?: ScoreResult;
}

export interface ScoreReason {
  id: string;
  name: string;
  category: RuleCategory;
  weight: number;
  description: string;
}

export interface ScoreResult {
  payment_methods: string[];
  red_flags_triggered: number;
  applicable_criteria: number;
  weighted_score: number;
  red_flag_percentage: number;
  risk_level: RiskLevel;
  category_cap: number;
  category_totals_raw: Record<string, number>;
  category_totals_capped: Record<string, number>;
  reasons: ScoreReason[];
}

export interface ComplaintRecord {
  complaint_id: string;
  acknowledgement_no: string;
  state: string;
  category: string;
  sub_category: string;
  amount_lost: string;
  incident_date: string;
  crime_info: string;
  raw_json: string;
  ingested_at: string;
}

export interface QuarantineRecord {
  id: number;
  source_file: string;
  row_number: number;
  reason: string;
  raw_json: string;
  quarantined_at: string;
}

export interface MonitoringAlert {
  id: string;
  domain: string;
  change_type: string;
  previous_value: string;
  new_value: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  detected_at: string;
}

export interface NoticeRecord {
  notice_id: string;
  evidence_id: string;
  domain: string;
  category: string;
  verified_by: string;
  docx_path: string;
  pdf_path: string;
  rendered_text: string;
  generated_at: string;
}

export interface EvalTypeMetrics {
  type: IndicatorType;
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface EvalSummary {
  total_cases: number;
  per_type: EvalTypeMetrics[];
  overall: Omit<EvalTypeMetrics, 'type'>;
  sample_false_positives: Array<{ complaint_id: string; type: string; value: string }>;
  sample_false_negatives: Array<{ complaint_id: string; type: string; value: string }>;
}

export const SITE_CATEGORIES = [
  'phishing',
  'fake government',
  'fake banking',
  'fake investment',
  'fake loan',
  'fake job',
  'fake e-commerce',
  'fake customer care',
  'crypto scam',
  'benign',
] as const;

export const FAILURE_REASONS = [
  'unavailable',
  'login required',
  'private',
  'suspended',
  'access denied',
  'captcha',
  'geo-blocked',
  'timeout',
  'domain expired',
  'DNS failure',
] as const;

export const INDICATOR_TYPES: IndicatorType[] = [
  'url',
  'domain',
  'social_url',
  'instagram_handle',
  'facebook_profile',
  'telegram_username',
  'whatsapp',
  'email',
  'phone',
  'upi_id',
  'payment_link',
];
