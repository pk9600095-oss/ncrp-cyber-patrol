import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ROOT_DIR = process.cwd();
export const IS_VERCEL = Boolean(process.env.VERCEL);

// On Vercel, process.cwd() is read-only; write mutable runtime artifacts under /tmp.
const RUNTIME_BASE = IS_VERCEL ? path.resolve(os.tmpdir(), 'cyberpatrol') : ROOT_DIR;

export const DATA_DIR = path.resolve(RUNTIME_BASE, 'data');
export const EVIDENCE_DIR = path.resolve(RUNTIME_BASE, 'evidence');
export const EXPORTS_DIR = path.resolve(DATA_DIR, 'exports');
export const WRITABLE_TEMPLATES_DIR = path.resolve(RUNTIME_BASE, 'templates');

export const READONLY_TEMPLATES_DIR = path.resolve(ROOT_DIR, 'templates');
export const READONLY_CONFIG_PATH = path.resolve(ROOT_DIR, 'config.yaml');
export const READONLY_SCORING_PATH = path.resolve(ROOT_DIR, 'scoring_rules.yaml');
export const READONLY_TESTS_DATASET_PATH = path.resolve(ROOT_DIR, 'tests', 'labeled_complaints.json');
export const READONLY_SAMPLE_CSV_PATH = path.resolve(ROOT_DIR, 'data', 'sample_ncrp_complaints.csv');

export const DB_PATH = path.resolve(DATA_DIR, 'cyberpatrol.db');
export const CONFIG_PATH = path.resolve(RUNTIME_BASE, 'config.yaml');
export const SCORING_PATH = path.resolve(RUNTIME_BASE, 'scoring_rules.yaml');
export const NOTICE_TEMPLATE_PATH = path.resolve(WRITABLE_TEMPLATES_DIR, 'notice_79_3_b.j2');

export function ensureRuntimeDirs(): void {
  for (const dir of [DATA_DIR, EVIDENCE_DIR, EXPORTS_DIR, WRITABLE_TEMPLATES_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function resolveReadableFile(writablePath: string, readonlyPath: string): string {
  if (fs.existsSync(writablePath)) return writablePath;
  return readonlyPath;
}
