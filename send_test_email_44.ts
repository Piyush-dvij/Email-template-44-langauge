import * as fs from 'fs';
import * as path from 'path';
import { buildCfAccessHeaders, isProtectedHost } from './cfAccess';
import {
  apiLanguageCode,
  expectedCaptureOrderApiCodes,
  parseLanguageLabels
} from './emailLang';
import { env, envBool, envInt, ENV_PATH } from './env';
import { captureEmailsFromGmail } from './gmailCapture';

const API_URL = env('EMAIL_API_URL', 'https://stageapi.reversly.com/api/admin/send_test_email');
const TOKEN = env('ADMIN_API_TOKEN');
const EMAIL = env('EMAIL_RECIPIENT');
const WEBSITE = env('EMAIL_WEBSITE', 'infochecker.com');
const TEMPLATE = env('EMAIL_TEMPLATE');
const ORIGIN = env('EMAIL_ORIGIN', 'https://stage.infochecker.com');
const DRY_RUN = envBool('EMAIL_DRY_RUN');
const DELAY_MS = envInt('EMAIL_SEND_DELAY_MS', 600);
const EVIDENCE_BASE_PATH = env('EVIDENCE_BASE_PATH', 'D:/Automation attachment');
const CAPTURE_AFTER_SEND = envBool('EMAIL_CAPTURE_AFTER_SEND');
const GMAIL_PROFILE_PATH =
  env('GMAIL_PROFILE_PATH') || path.join(process.cwd(), '.gmail-profile');
const GMAIL_LOGIN_TIMEOUT_MS = envInt('GMAIL_LOGIN_TIMEOUT_MS', 600000);
const GMAIL_CAPTURE_WAIT_MS = envInt('GMAIL_CAPTURE_WAIT_MS', 90000);
const CF_ACCESS_CLIENT_ID = env('CF_ACCESS_CLIENT_ID');
const CF_ACCESS_CLIENT_SECRET = env('CF_ACCESS_CLIENT_SECRET');

type LangResult = {
  language: string;
  ok: boolean;
  status?: number;
  body?: unknown;
  error?: string;
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isCloudflareHtml(text: string): boolean {
  return /just a moment|cf-browser-verification|challenge-platform|cdn-cgi\/challenge/i.test(
    text
  );
}

function parseBody(text: string): unknown {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

function buildPayload(language: string) {
  const apiLang = apiLanguageCode(language);
  return {
    email: EMAIL,
    website: WEBSITE,
    language: apiLang,
    template: TEMPLATE
  };
}

function requestHeaders(language: string, cfHeaders: Record<string, string>) {
  const apiLang = apiLanguageCode(language);
  return {
    accept: 'application/json, text/plain, */*',
    'content-type': 'application/json',
    authorization: `Bearer ${TOKEN}`,
    origin: ORIGIN,
    referer: `${ORIGIN}/`,
    'x-language': apiLang,
    ...cfHeaders
  };
}

async function sendOne(
  language: string,
  cfHeaders: Record<string, string>
): Promise<LangResult> {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: requestHeaders(language, cfHeaders),
      body: JSON.stringify(buildPayload(language))
    });
    const text = await res.text();
    const body = parseBody(text);
    if (!res.ok) {
      const detail = isCloudflareHtml(text) ? 'Cloudflare challenge' : body;
      console.error(`[${language}] HTTP ${res.status}`, detail);
      return {
        language,
        ok: false,
        status: res.status,
        body: detail
      };
    }
    console.log(
      `[${language} → ${apiLanguageCode(language)}] OK ${res.status}`,
      typeof body === 'object' ? JSON.stringify(body) : body
    );
    return { language, ok: true, status: res.status, body };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[${language}] Request failed:`, message);
    return { language, ok: false, error: message };
  }
}

(async () => {
  if (!EMAIL) throw new Error('Missing EMAIL_RECIPIENT in .env');
  if (!TEMPLATE) throw new Error('Missing EMAIL_TEMPLATE in .env');
  if (!DRY_RUN && !TOKEN) {
    throw new Error('Missing ADMIN_API_TOKEN in .env');
  }

  const langs = parseLanguageLabels(env('EMAIL_LANGS'));
  const apiHost = new URL(API_URL).hostname;
  const cfHeaders = buildCfAccessHeaders(CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET);
  const fetchCfHeaders =
    isProtectedHost(apiHost) && Object.keys(cfHeaders).length > 0 ? cfHeaders : {};

  if (isProtectedHost(apiHost) && Object.keys(fetchCfHeaders).length === 0) {
    throw new Error(
      'Protected API host requires CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET in .env'
    );
  }

  console.log(`Loaded .env: ${ENV_PATH}`);
  console.log(`API: ${API_URL}`);
  console.log(`Recipient: ${EMAIL}`);
  console.log(`Template: ${TEMPLATE}`);
  console.log(`Languages (${langs.length})`);
  if (DRY_RUN) console.log('DRY RUN — no requests will be sent.');

  const results: LangResult[] = [];
  for (let i = 0; i < langs.length; i++) {
    if (DRY_RUN) {
      console.log(`[dry-run] ${langs[i]}`, JSON.stringify(buildPayload(langs[i])));
      results.push({ language: langs[i], ok: true, body: { dryRun: true } });
    } else {
      results.push(await sendOne(langs[i], fetchCfHeaders));
    }
    if (i < langs.length - 1 && DELAY_MS > 0) await delay(DELAY_MS);
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  const stamp = new Date().toISOString().replace(/:/g, '-').replace(/\./g, '_');
  const outDir = path.join(EVIDENCE_BASE_PATH, `send-test-email-${stamp}`);
  fs.mkdirSync(outDir, { recursive: true });
  const summaryPath = path.join(outDir, 'summary.json');
  const summary = {
    api: API_URL,
    email: EMAIL,
    website: WEBSITE,
    template: TEMPLATE,
    origin: ORIGIN,
    dryRun: DRY_RUN,
    passed,
    failed: failed.length,
    results
  };
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8');

  const searchQuery = env('GMAIL_SEARCH_QUERY') || `to:${EMAIL} newer_than:1d`;
  if (CAPTURE_AFTER_SEND && !DRY_RUN && passed > 0) {
    if (GMAIL_CAPTURE_WAIT_MS > 0) {
      console.log(`Waiting ${GMAIL_CAPTURE_WAIT_MS}ms before Gmail capture…`);
      await delay(GMAIL_CAPTURE_WAIT_MS);
    }
    const sentLabels = results.filter((r) => r.ok).map((r) => r.language);
    try {
      const captureResult = await captureEmailsFromGmail({
        expectedCount: passed,
        expectedLanguagesNewestFirst: expectedCaptureOrderApiCodes(sentLabels),
        searchQuery,
        evidenceBasePath: EVIDENCE_BASE_PATH,
        profilePath: GMAIL_PROFILE_PATH,
        loginTimeoutMs: GMAIL_LOGIN_TIMEOUT_MS,
        outDir: path.join(outDir, 'gmail-capture')
      });
      fs.writeFileSync(
        summaryPath,
        JSON.stringify(
          { ...summary, gmailCapture: captureResult },
          null,
          2
        ),
        'utf8'
      );
    } catch (captureErr) {
      console.error('Gmail capture failed:', captureErr);
      process.exitCode = 1;
    }
  }

  console.log(`\nDone: ${passed}/${langs.length} succeeded.`);
  if (failed.length) {
    console.log(`Failed: ${failed.map((f) => f.language).join(', ')}`);
    process.exitCode = 1;
  }
  console.log(`Summary: ${summaryPath}`);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});