import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import PDFDocument from 'pdfkit';
import nunjucks from 'nunjucks';

export const ROOT_DIR = process.cwd();
export const EVIDENCE_DIR = path.resolve(ROOT_DIR, 'evidence');
export const EXPORTS_DIR = path.resolve(ROOT_DIR, 'data', 'exports');
export const TEMPLATES_DIR = path.resolve(ROOT_DIR, 'templates');

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });

export function safeResolve(baseDir: string, fileName: string): string {
  const safeBase = path.basename(fileName);
  const resolved = path.resolve(baseDir, safeBase);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolved;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function createEvidenceSnapshotSvg(params: {
  evidenceId: string;
  originalUrl: string;
  finalUrl: string;
  domain: string;
  title: string;
  httpStatus: number;
  capturedAt: string;
  failureReason: string;
  hasLogin: boolean;
  hasPayment: boolean;
  hasForm: boolean;
  snippet: string;
}): { relativePath: string; absolutePath: string; sha256: string } {
  const lines = (params.snippet || 'No visible page body captured.')
    .replace(/\s+/g, ' ')
    .match(/.{1,78}/g) || ['No visible page body captured.'];

  const statusColor = params.failureReason
    ? '#B91C1C'
    : params.httpStatus >= 200 && params.httpStatus < 400
      ? '#15803D'
      : '#B45309';

  const statusText = params.failureReason
    ? `CAPTURE STATUS: ${params.failureReason.toUpperCase()}`
    : `HTTP ${params.httpStatus} OK`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <rect width="960" height="540" fill="#F8FAFC"/>
  <rect x="24" y="24" width="912" height="492" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
  <rect x="24" y="24" width="912" height="52" rx="10" fill="#0F172A"/>
  <rect x="24" y="60" width="912" height="16" fill="#0F172A"/>
  <circle cx="50" cy="50" r="5" fill="#475569"/>
  <circle cx="68" cy="50" r="5" fill="#475569"/>
  <circle cx="86" cy="50" r="5" fill="#475569"/>
  <rect x="114" y="36" width="600" height="28" rx="5" fill="#1E293B"/>
  <text x="128" y="55" font-family="monospace" font-size="12" fill="#E2E8F0">${escapeXml(params.finalUrl.slice(0, 74))}</text>
  <text x="734" y="55" font-family="monospace" font-size="11" fill="#94A3B8">EV: ${escapeXml(params.evidenceId)}</text>

  <rect x="52" y="102" width="856" height="62" rx="6" fill="#F1F5F9" stroke="#E2E8F0"/>
  <text x="70" y="126" font-family="sans-serif" font-size="16" font-weight="700" fill="#0F172A">${escapeXml(params.title.slice(0, 62))}</text>
  <text x="70" y="148" font-family="monospace" font-size="12" fill="${statusColor}">${escapeXml(statusText)}</text>
  <text x="480" y="148" font-family="monospace" font-size="11" fill="#475569">DOMAIN: ${escapeXml(params.domain)}</text>

  <text x="52" y="198" font-family="sans-serif" font-size="12" font-weight="600" fill="#64748B">CAPTURED PAGE TEXT EXCERPT</text>
  <rect x="52" y="210" width="856" height="156" rx="6" fill="#FFFFFF" stroke="#E2E8F0"/>
  ${lines
    .slice(0, 6)
    .map(
      (line, idx) =>
        `<text x="70" y="${238 + idx * 22}" font-family="monospace" font-size="12.5" fill="#1E293B">${escapeXml(line)}</text>`,
    )
    .join('\n  ')}

  <text x="52" y="400" font-family="sans-serif" font-size="12" font-weight="600" fill="#64748B">DETECTED INTERACTIVE SURFACES</text>
  <rect x="52" y="412" width="204" height="42" rx="6" fill="${params.hasForm ? '#FEF2F2' : '#F8FAFC'}" stroke="${params.hasForm ? '#FECACA' : '#E2E8F0'}"/>
  <text x="70" y="438" font-family="sans-serif" font-size="13" font-weight="600" fill="${params.hasForm ? '#991B1B' : '#64748B'}">Form Elements: ${params.hasForm ? 'Detected' : 'None'}</text>

  <rect x="270" y="412" width="204" height="42" rx="6" fill="${params.hasLogin ? '#FEF2F2' : '#F8FAFC'}" stroke="${params.hasLogin ? '#FECACA' : '#E2E8F0'}"/>
  <text x="288" y="438" font-family="sans-serif" font-size="13" font-weight="600" fill="${params.hasLogin ? '#991B1B' : '#64748B'}">Login / OTP: ${params.hasLogin ? 'Detected' : 'None'}</text>

  <rect x="488" y="412" width="204" height="42" rx="6" fill="${params.hasPayment ? '#FFFBEB' : '#F8FAFC'}" stroke="${params.hasPayment ? '#FDE68A' : '#E2E8F0'}"/>
  <text x="506" y="438" font-family="sans-serif" font-size="13" font-weight="600" fill="${params.hasPayment ? '#92400E' : '#64748B'}">Payment Flow: ${params.hasPayment ? 'Detected' : 'None'}</text>

  <rect x="706" y="412" width="202" height="42" rx="6" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="724" y="438" font-family="monospace" font-size="11" fill="#475569">${escapeXml(params.capturedAt.slice(0, 19))}Z</text>

  <line x1="52" y1="478" x2="908" y2="478" stroke="#E2E8F0"/>
  <text x="52" y="498" font-family="monospace" font-size="11" fill="#64748B">ORIGINAL URL: ${escapeXml(params.originalUrl.slice(0, 92))}</text>
</svg>`;

  const fileName = `${params.evidenceId}.svg`;
  const absolutePath = safeResolve(EVIDENCE_DIR, fileName);
  const buffer = Buffer.from(svg, 'utf-8');
  fs.writeFileSync(absolutePath, buffer);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    relativePath: `/api/evidence/file/${fileName}`,
    absolutePath,
    sha256,
  };
}

export function renderNoticeTemplate(templateText: string, context: Record<string, unknown>): string {
  const env = new nunjucks.Environment(undefined, { autoescape: false });
  return env.renderString(templateText, context);
}

export function getDefaultNoticeTemplate(): string {
  const tplPath = path.resolve(TEMPLATES_DIR, 'notice_79_3_b.j2');
  if (fs.existsSync(tplPath)) {
    return fs.readFileSync(tplPath, 'utf-8');
  }
  return 'NOTICE UNDER {{ legal_section }}\nDomain: {{ domain }}\nURL: {{ original_url }}\nHash: {{ evidence_hash }}';
}

export function saveDefaultNoticeTemplate(text: string): void {
  fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
  fs.writeFileSync(path.resolve(TEMPLATES_DIR, 'notice_79_3_b.j2'), text, 'utf-8');
}

export async function generateNoticeDocx(noticeId: string, renderedText: string): Promise<string> {
  const fileName = `${noticeId}.docx`;
  const fullPath = safeResolve(EXPORTS_DIR, fileName);
  const lines = renderedText.split(/\r?\n/);

  const children: Paragraph[] = [
    new Paragraph({
      text: 'Section 79(3)(b) Takedown Notice (Draft)',
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 200 },
    }),
  ];

  for (const line of lines) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: line || ' ',
            font: 'Courier New',
            size: 19,
          }),
        ],
        spacing: { after: 60 },
      }),
    );
  }

  const doc = new Document({
    sections: [{ children }],
  });
  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(fullPath, buf);
  return fileName;
}

export async function generateNoticePdf(noticeId: string, renderedText: string): Promise<string> {
  const fileName = `${noticeId}.pdf`;
  const fullPath = safeResolve(EXPORTS_DIR, fileName);

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const stream = fs.createWriteStream(fullPath);
    doc.pipe(stream);

    doc.font('Helvetica-Bold').fontSize(13).text('NOTICE UNDER SECTION 79(3)(b) — INFORMATION TECHNOLOGY ACT, 2000');
    doc.moveDown(0.5);
    doc.font('Courier').fontSize(8.5).fillColor('#111827');

    for (const line of renderedText.split(/\r?\n/)) {
      doc.text(line || ' ', { lineGap: 2 });
    }

    doc.end();
    stream.on('finish', () => resolve());
    stream.on('error', reject);
  });

  return fileName;
}
