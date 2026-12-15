import * as fs from 'fs';
import * as path from 'path';
import { chromium, Page } from '@playwright/test';

export type GmailCaptureOptions = {
  expectedCount: number;
  /** API locale codes, index 0 = newest message in search results. */
  expectedLanguagesNewestFirst: string[];
  searchQuery: string;
  evidenceBasePath: string;
  profilePath: string;
  loginTimeoutMs: number;
  /** If set, write screenshots/pdf/summary here; otherwise creates a stamped folder. */
  outDir?: string;
  /** When outDir is omitted, folder name prefix (default email-template-capture). */
  outDirPrefix?: string;
};

export type GmailCaptureResult = {
  outDir: string;
  summaryPath: string;
  count: number;
};

function safeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'email';
}

async function waitForImages(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const images = Array.from(document.images);
    await Promise.all(
      images.map((image) => {
        if (image.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          image.addEventListener('load', () => resolve(), { once: true });
          image.addEventListener('error', () => resolve(), { once: true });
          setTimeout(resolve, 10000);
        });
      })
    );
  });
}

async function openSearch(page: Page, searchQuery: string): Promise<number> {
  await page.goto('https://mail.google.com/mail/u/0/#inbox', {
    waitUntil: 'domcontentloaded'
  });

  const search = page.locator('input[name="q"]');
  await search.waitFor({ state: 'visible', timeout: 60000 });
  await search.fill(searchQuery);
  await search.press('Enter');

  const rows = page.locator('tr.zA');
  await rows.first().waitFor({ state: 'visible', timeout: 60000 });
  return rows.count();
}

/**
 * Open Gmail (Chrome profile), search, and save PNG + PDF for each message.
 */
export async function captureEmailsFromGmail(
  options: GmailCaptureOptions
): Promise<GmailCaptureResult> {
  const {
    expectedCount,
    expectedLanguagesNewestFirst,
    searchQuery,
    evidenceBasePath,
    profilePath,
    loginTimeoutMs,
    outDirPrefix = 'email-template-capture'
  } = options;

  if (!Number.isFinite(expectedCount) || expectedCount < 1) {
    throw new Error('expectedCount must be a positive number.');
  }

  fs.mkdirSync(profilePath, { recursive: true });

  console.log('\n--- Gmail capture ---');
  console.log('Opening Gmail. Sign in manually if requested.');
  console.log(`Search query: ${searchQuery}`);
  console.log(`Expected messages: ${expectedCount}`);

  const loginContext = await chromium.launchPersistentContext(profilePath, {
    channel: 'chrome',
    headless: false,
    viewport: { width: 1440, height: 1000 }
  });
  const loginPage = loginContext.pages()[0] || (await loginContext.newPage());
  await loginPage.goto('https://mail.google.com/', {
    waitUntil: 'domcontentloaded'
  });
  await loginPage.locator('input[name="q"]').waitFor({
    state: 'visible',
    timeout: loginTimeoutMs
  });
  console.log('Gmail login detected. Starting capture.');
  await loginContext.close();

  const stamp = new Date().toISOString().replace(/:/g, '-').replace(/\./g, '_');
  const outDir =
    options.outDir ||
    path.join(evidenceBasePath, `${outDirPrefix}-${stamp}`);
  const screenshotDir = path.join(outDir, 'screenshots');
  const pdfDir = path.join(outDir, 'pdf');
  fs.mkdirSync(screenshotDir, { recursive: true });
  fs.mkdirSync(pdfDir, { recursive: true });

  const context = await chromium.launchPersistentContext(profilePath, {
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 1000 }
  });
  const page = context.pages()[0] || (await context.newPage());
  const resultCount = await openSearch(page, searchQuery);

  if (resultCount < expectedCount) {
    await context.close();
    throw new Error(
      `Gmail search found only ${resultCount} rows; expected ${expectedCount}. ` +
        'Wait longer (GMAIL_CAPTURE_WAIT_MS), tighten GMAIL_SEARCH_QUERY, or resend.'
    );
  }

  const results: Array<{
    index: number;
    expectedLanguage: string;
    subject: string;
    screenshot: string;
    pdf: string;
  }> = [];

  for (let index = 0; index < expectedCount; index++) {
    const rows = page.locator('tr.zA');
    await rows.nth(index).click();

    const subjectLocator = page.locator('h2.hP').first();
    await subjectLocator.waitFor({ state: 'visible', timeout: 30000 });
    const subject = (await subjectLocator.innerText()).trim();

    const body = page.locator('.a3s.aiL, .a3s').last();
    await body.waitFor({ state: 'visible', timeout: 30000 });
    const bodyHtml = await body.innerHTML();

    const language =
      expectedLanguagesNewestFirst[index] || `email-${index + 1}`;
    const baseName = `${String(index + 1).padStart(2, '0')}-${language}-${safeName(subject)}`;
    const screenshotPath = path.join(screenshotDir, `${baseName}.png`);
    const pdfPath = path.join(pdfDir, `${baseName}.pdf`);

    const capturePage = await context.newPage();
    await capturePage.setViewportSize({ width: 1440, height: 1000 });
    await capturePage.setContent(
      `<!doctype html><html><head><meta charset="utf-8">` +
        `<style>html,body{margin:0;padding:0;background:#fff}</style>` +
        `</head><body>${bodyHtml}</body></html>`,
      { waitUntil: 'domcontentloaded' }
    );
    await waitForImages(capturePage);
    await capturePage.screenshot({ path: screenshotPath, fullPage: true });
    await capturePage.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' }
    });
    await capturePage.close();

    results.push({
      index: index + 1,
      expectedLanguage: language,
      subject,
      screenshot: screenshotPath,
      pdf: pdfPath
    });
    console.log(`[${index + 1}/${expectedCount}] Captured ${language}: ${subject}`);

    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.locator('tr.zA').first().waitFor({
      state: 'visible',
      timeout: 30000
    });
  }

  const summaryPath = path.join(outDir, 'capture-summary.json');
  fs.writeFileSync(
    summaryPath,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        searchQuery,
        count: results.length,
        note:
          'Language labels assume Gmail newest-first order matches reverse send order.',
        results
      },
      null,
      2
    ),
    'utf8'
  );

  await context.close();
  console.log(`Capture done: ${results.length}/${expectedCount} emails.`);
  console.log(`Capture output: ${outDir}`);

  return { outDir, summaryPath, count: results.length };
}
