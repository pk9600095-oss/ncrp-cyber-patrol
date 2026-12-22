export interface SeedComplaint {
  complaint_id: string;
  state: string;
  category: string;
  sub_category: string;
  incident_date: string;
  amount_lost: string;
  crime_info: string;
}

export const SEED_COMPLAINTS: SeedComplaint[] = [
  {
    complaint_id: 'NCRP-2026-1001',
    state: 'Maharashtra',
    category: 'Online Financial Fraud',
    sub_category: 'UPI Fraud',
    incident_date: '2026-12-10',
    amount_lost: '45000',
    crime_info:
      'Received SMS warning SBI account block. Clicked https://sbi-kyc-update.xyz/login and entered OTP; also paid verification fee to sbihelp@ybl. Caller number +91-9876543210.',
  },
  {
    complaint_id: 'NCRP-2026-1002',
    state: 'Karnataka',
    category: 'Online Financial Fraud',
    sub_category: 'Investment Scam',
    incident_date: '2026-12-11',
    amount_lost: '185000',
    crime_info:
      'Lured by Telegram channel @crypto_alpha_vip (t.me/crypto_alpha_vip) to deposit USDT on https://crypto-double.vip/deposit. Support email care@crypto-double.vip.',
  },
  {
    complaint_id: 'NCRP-2026-1003',
    state: 'Delhi',
    category: 'Online Job Fraud',
    sub_category: 'Task Scam',
    incident_date: '2026-12-12',
    amount_lost: '62000',
    crime_info:
      'WhatsApp message https://wa.me/919811223344 offered hotel rating tasks via @hotel_review_tasks. Paid deposit to hotelwork@ibl and link https://rzp.io/l/taskpay22.',
  },
  {
    complaint_id: 'NCRP-2026-1004',
    state: 'Tamil Nadu',
    category: 'Cyber Crime Against Public',
    sub_category: 'Fake Government Site',
    incident_date: '2026-12-13',
    amount_lost: '8500',
    crime_info:
      'Saw Facebook ad https://facebook.com/solar.subsidy.in linking to https://pm-kisan-bonus.top demanding subsidy release fee on solar.gov@ybl.',
  },
  {
    complaint_id: 'NCRP-2026-1005',
    state: 'Telangana',
    category: 'Online Financial Fraud',
    sub_category: 'Fake Loan App',
    incident_date: '2026-12-14',
    amount_lost: '24000',
    crime_info:
      'Applied for instant loan on https://instantloan-india.top emailed from docs@instantloan-india.top; agent demanded processing fee via payloan24@axl.',
  },
  {
    complaint_id: 'NCRP-2026-1006',
    state: 'Gujarat',
    category: 'E-Commerce Fraud',
    sub_category: 'Fake Shopping Site',
    incident_date: '2026-12-15',
    amount_lost: '19500',
    crime_info:
      'Instagram page @luxewatch_in (https://instagram.com/luxewatch_in) sold luxury watch via https://megadeal-electronics.shop and https://cashfree.com/pay/mega123.',
  },
  {
    complaint_id: 'NCRP-2026-1007',
    state: 'West Bengal',
    category: 'Online Financial Fraud',
    sub_category: 'Fake Customer Care',
    incident_date: '2026-12-16',
    amount_lost: '31000',
    crime_info:
      'Searched courier refund helpline and called 8800112233 listed on https://courier-refund-help.online. Forced transfer to refund99@okhdfcbank.',
  },
  {
    complaint_id: 'NCRP-2026-1008',
    state: 'Uttar Pradesh',
    category: 'Phishing',
    sub_category: 'Banking Reward Phishing',
    incident_date: '2026-12-17',
    amount_lost: '54000',
    crime_info:
      'Received email security@hdfc-reward-claim.xyz pointing to https://hdfc-reward-claim.xyz/redeem. Lost money via card capture form.',
  },
  {
    complaint_id: 'NCRP-2026-1009',
    state: 'Rajasthan',
    category: 'Online Financial Fraud',
    sub_category: 'FASTag Scam',
    incident_date: '2026-12-18',
    amount_lost: '12400',
    crime_info:
      'SMS claimed FASTag blacklisted; visited https://fastag-block-fix.tk and transferred Rs 12400 to fastagdesk@ibl. Helpline 9444555666.',
  },
  {
    complaint_id: 'NCRP-2026-1010',
    state: 'Kerala',
    category: 'Online Financial Fraud',
    sub_category: 'Challan Scam',
    incident_date: '2026-12-19',
    amount_lost: '4500',
    crime_info:
      'Traffic e-challan alert redirected to https://challan-pay-online.xyz/fine and https://paytm.me/challan45 with mobile 9123456789.',
  },
  {
    complaint_id: 'NCRP-2026-1012',
    state: 'Punjab',
    category: 'Phishing',
    sub_category: 'Postal Scam',
    incident_date: '2026-12-21',
    amount_lost: '1800',
    crime_info:
      'Fake India Post delivery hold at https://indiapost-track.shop/address?id=44 asking Rs 1800 via gift card or https://paytm.me/indpost44.',
  },
];

export interface SeedSiteMeta {
  complaint_id: string;
  original_url: string;
  final_url: string;
  domain: string;
  http_status: number;
  title: string;
  visible_text: string;
  has_form: number;
  has_login: number;
  has_payment: number;
  has_contact: number;
  failure_reason: string;
  verification_status: 'pending' | 'accepted' | 'modified' | 'rejected' | 'requires_examination' | 'benign';
  verified_category?: string;
  verified_by?: string;
  verified_at?: string;
  verification_remarks?: string;
  supporting_evidence?: string;
  intel: {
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
  };
}

export const SEED_SITES: SeedSiteMeta[] = [
  {
    complaint_id: 'NCRP-2026-1001',
    original_url: 'https://sbi-kyc-update.xyz/login',
    final_url: 'https://auth-node.sbi-kyc-update.xyz/verify-otp',
    domain: 'sbi-kyc-update.xyz',
    http_status: 200,
    title: 'SBI YONO KYC Verification Portal',
    visible_text:
      'URGENT: Your State Bank of India account will be suspended today. Complete KYC verification now by entering username, password, OTP and card number. Alternate payment via UPI sbihelp@ybl or WhatsApp +91-9876543210.',
    has_form: 1,
    has_login: 1,
    has_payment: 1,
    has_contact: 1,
    failure_reason: '',
    verification_status: 'accepted',
    verified_category: 'fake banking',
    verified_by: 'Insp. R. Kulkarni',
    verified_at: '2026-12-21T09:15:00.000Z',
    verification_remarks: 'Confirmed cloned banking login page capturing OTP and card CVV. Matches 4 linked NCRP complaints.',
    supporting_evidence: 'Screenshot EV-1001A, SMS headers from +91-9876543210, UPI VPA sbihelp@ybl trail.',
    intel: {
      registrar: 'NameCheap, Inc.',
      creation_date: '2026-12-06',
      expiry_date: '2027-12-06',
      domain_status: 'clientTransferProhibited',
      abuse_contact: 'abuse@namecheap.com',
      nameservers: 'ns1.dns-parking.com, ns2.dns-parking.com',
      mx_records: 'unavailable',
      resolved_ip: '185.220.101.44',
      hosting_org: 'Offshore VPS Host GmbH',
      asn: 'AS205100',
      ssl_issuer: "Let's Encrypt (R11)",
      ssl_validity: '2026-12-07 -> 2027-03-07',
      blacklist_hit: 1,
    },
  },
  {
    complaint_id: 'NCRP-2026-1002',
    original_url: 'https://crypto-double.vip/deposit',
    final_url: 'https://crypto-double.vip/deposit',
    domain: 'crypto-double.vip',
    http_status: 200,
    title: 'CryptoAlpha VIP — Guaranteed 2X USDT Yield',
    visible_text:
      'Deposit USDT TRC20 or BTC now and double funds in 6 hours. Join Telegram t.me/crypto_alpha_vip immediately before pool closes. Binance transfer and wallet deposit supported.',
    has_form: 1,
    has_login: 0,
    has_payment: 1,
    has_contact: 1,
    failure_reason: '',
    verification_status: 'pending',
    intel: {
      registrar: 'Porkbun LLC',
      creation_date: '2026-12-02',
      expiry_date: '2027-12-02',
      domain_status: 'active',
      abuse_contact: 'unavailable',
      nameservers: 'curitiba.ns.cloudflare.com, wally.ns.cloudflare.com',
      mx_records: 'mail.crypto-double.vip',
      resolved_ip: '104.21.48.19',
      hosting_org: 'Cloudflare, Inc.',
      asn: 'AS13335',
      ssl_issuer: "Let's Encrypt (E5)",
      ssl_validity: '2026-12-03 -> 2027-03-03',
      blacklist_hit: 1,
    },
  },
  {
    complaint_id: 'NCRP-2026-1004',
    original_url: 'https://pm-kisan-bonus.top',
    final_url: 'https://pm-kisan-bonus.top/claim',
    domain: 'pm-kisan-bonus.top',
    http_status: 200,
    title: 'PM Kisan Special Bonus Disbursement',
    visible_text:
      'Ministry of Agriculture special Rs 6000 bonus! Enter Aadhaar and pay verification fee via UPI QR code solar.gov@ybl or IMPS/NEFT. Offer expires tonight.',
    has_form: 1,
    has_login: 0,
    has_payment: 1,
    has_contact: 0,
    failure_reason: '',
    verification_status: 'accepted',
    verified_category: 'fake government',
    verified_by: 'SI Meera Nair',
    verified_at: '2026-12-21T11:40:00.000Z',
    verification_remarks: 'Impersonates PM-Kisan government subsidy scheme with unauthorized UPI QR demand.',
    supporting_evidence: 'Facebook ad creative capture, WHOIS registration dated 2026-12-09.',
    intel: {
      registrar: 'NICENIC International Group',
      creation_date: '2026-12-09',
      expiry_date: '2027-12-09',
      domain_status: 'clientHold',
      abuse_contact: 'abuse@nicenic.net',
      nameservers: 'ns1.host-route.net, ns2.host-route.net',
      mx_records: 'unavailable',
      resolved_ip: '91.195.240.117',
      hosting_org: 'BulletHost Network Ltd',
      asn: 'AS49453',
      ssl_issuer: 'Self-Signed Certificate',
      ssl_validity: '2026-12-09 -> 2027-01-09',
      blacklist_hit: 1,
    },
  },
  {
    complaint_id: 'NCRP-2026-1005',
    original_url: 'https://instantloan-india.top',
    final_url: 'https://instantloan-india.top',
    domain: 'instantloan-india.top',
    http_status: 403,
    title: 'Access Denied — Firewall Challenge',
    visible_text: 'Error 403 Forbidden. Captcha verification required to proceed. Contact loan desk for processing fee payment via payloan24@axl.',
    has_form: 0,
    has_login: 0,
    has_payment: 1,
    has_contact: 1,
    failure_reason: 'captcha',
    verification_status: 'requires_examination',
    verified_category: 'fake loan',
    verified_by: 'Analyst A. Verma',
    verified_at: '2026-12-21T14:20:00.000Z',
    verification_remarks: 'Blocked by captcha challenge during automated capture; manual proxy inspection scheduled.',
    supporting_evidence: 'Email header docs@instantloan-india.top.',
    intel: {
      registrar: 'Dominet (HK) Limited',
      creation_date: '2026-11-28',
      expiry_date: '2027-11-28',
      domain_status: 'ok',
      abuse_contact: 'unavailable',
      nameservers: 'ns1.dnspod.net, ns2.dnspod.net',
      mx_records: 'mail.instantloan-india.top',
      resolved_ip: '154.21.88.14',
      hosting_org: 'Asia Cloud Hosting',
      asn: 'AS138915',
      ssl_issuer: 'unavailable',
      ssl_validity: 'unavailable',
      blacklist_hit: 1,
    },
  },
  {
    complaint_id: 'NCRP-2026-1006',
    original_url: 'https://megadeal-electronics.shop',
    final_url: 'https://megadeal-electronics.shop/checkout',
    domain: 'megadeal-electronics.shop',
    http_status: 200,
    title: 'MegaDeal Electronics — 85% Clearance Sale',
    visible_text:
      'Limited stock clearance! Pay advance via Cashfree payment gateway or debit card. No COD available. Support on Instagram @luxewatch_in.',
    has_form: 1,
    has_login: 0,
    has_payment: 1,
    has_contact: 1,
    failure_reason: '',
    verification_status: 'pending',
    intel: {
      registrar: 'Hostinger Operations, UAB',
      creation_date: '2026-11-18',
      expiry_date: '2027-11-18',
      domain_status: 'clientTransferProhibited',
      abuse_contact: 'abuse@hostinger.com',
      nameservers: 'ns1.dns-parking.com, ns2.dns-parking.com',
      mx_records: 'mx1.hostinger.com',
      resolved_ip: '84.32.84.32',
      hosting_org: 'Hostinger International',
      asn: 'AS47583',
      ssl_issuer: "Let's Encrypt (R10)",
      ssl_validity: '2026-11-19 -> 2027-02-17',
      blacklist_hit: 0,
    },
  },
  {
    complaint_id: 'NCRP-2026-1008',
    original_url: 'https://hdfc-reward-claim.xyz/redeem',
    final_url: 'https://hdfc-reward-claim.xyz/card-auth',
    domain: 'hdfc-reward-claim.xyz',
    http_status: 200,
    title: 'HDFC Reward Points Redemption',
    visible_text:
      'Your HDFC reward points expire immediately! Login with customer ID, password, net banking, and enter credit card CVV to redeem Rs 14,500.',
    has_form: 1,
    has_login: 1,
    has_payment: 1,
    has_contact: 0,
    failure_reason: '',
    verification_status: 'pending',
    intel: {
      registrar: 'NameSilo, LLC',
      creation_date: '2026-12-14',
      expiry_date: '2027-12-14',
      domain_status: 'active',
      abuse_contact: 'abuse@namesilo.com',
      nameservers: 'ns1.dnsowl.com, ns2.dnsowl.com',
      mx_records: 'unavailable',
      resolved_ip: '192.64.119.8',
      hosting_org: 'NameCheap Hosting',
      asn: 'AS22612',
      ssl_issuer: "Let's Encrypt (R11)",
      ssl_validity: '2026-12-15 -> 2027-03-15',
      blacklist_hit: 1,
    },
  },
  {
    complaint_id: 'NCRP-2026-1009',
    original_url: 'https://fastag-block-fix.tk',
    final_url: 'https://fastag-block-fix.tk',
    domain: 'fastag-block-fix.tk',
    http_status: 0,
    title: 'Unreachable — DNS Resolution Failed',
    visible_text: '',
    has_form: 0,
    has_login: 0,
    has_payment: 0,
    has_contact: 0,
    failure_reason: 'DNS failure',
    verification_status: 'pending',
    intel: {
      registrar: 'Freenom (unavailable)',
      creation_date: '2026-12-01',
      expiry_date: '2027-12-01',
      domain_status: 'suspended',
      abuse_contact: 'unavailable',
      nameservers: 'unavailable',
      mx_records: 'unavailable',
      resolved_ip: 'unavailable',
      hosting_org: 'unavailable',
      asn: 'unavailable',
      ssl_issuer: 'unavailable',
      ssl_validity: 'unavailable',
      blacklist_hit: 1,
    },
  },
  {
    complaint_id: 'NCRP-2026-1010',
    original_url: 'https://challan-pay-online.xyz/fine',
    final_url: 'https://pay.challan-pay-online.xyz/checkout',
    domain: 'challan-pay-online.xyz',
    http_status: 200,
    title: 'e-Challan Traffic Penalty Payment',
    visible_text:
      'Urgent traffic fine notice. Pay e-Challan immediately via Paytm wallet or payment link https://paytm.me/challan45 to avoid license suspension. Helpline 9123456789.',
    has_form: 1,
    has_login: 0,
    has_payment: 1,
    has_contact: 1,
    failure_reason: '',
    verification_status: 'pending',
    intel: {
      registrar: 'Dynadot Inc.',
      creation_date: '2026-12-16',
      expiry_date: '2027-12-16',
      domain_status: 'clientTransferProhibited',
      abuse_contact: 'abuse@dynadot.com',
      nameservers: 'ns1.dyna-ns.net, ns2.dyna-ns.net',
      mx_records: 'unavailable',
      resolved_ip: '147.185.221.22',
      hosting_org: 'Global Edge VPS',
      asn: 'AS396982',
      ssl_issuer: "Let's Encrypt (R10)",
      ssl_validity: '2026-12-16 -> 2027-03-16',
      blacklist_hit: 1,
    },
  },
  {
    complaint_id: 'NCRP-2026-1012',
    original_url: 'https://indiapost-track.shop/address?id=44',
    final_url: 'https://indiapost-track.shop/address?id=44',
    domain: 'indiapost-track.shop',
    http_status: 200,
    title: 'India Post Parcel Delivery Hold',
    visible_text:
      'Your India Post package is on hold due to incomplete address. Pay Rs 1800 redelivery fee using Amazon gift card or https://paytm.me/indpost44 immediately.',
    has_form: 1,
    has_login: 0,
    has_payment: 1,
    has_contact: 0,
    failure_reason: '',
    verification_status: 'pending',
    intel: {
      registrar: 'GoDaddy.com, LLC',
      creation_date: '2026-12-18',
      expiry_date: '2027-12-18',
      domain_status: 'active',
      abuse_contact: 'abuse@godaddy.com',
      nameservers: 'ns27.domaincontrol.com, ns28.domaincontrol.com',
      mx_records: 'unavailable',
      resolved_ip: '172.67.190.51',
      hosting_org: 'Cloudflare, Inc.',
      asn: 'AS13335',
      ssl_issuer: "Let's Encrypt (R11)",
      ssl_validity: '2026-12-19 -> 2027-03-19',
      blacklist_hit: 1,
    },
  },
];
