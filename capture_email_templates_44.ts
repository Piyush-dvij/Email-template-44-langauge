import * as path from 'path';
import { expectedCaptureOrderApiCodes, parseLanguageLabels } from './emailLang';
import { env, envInt, ENV_PATH } from './env';
import { captureEmailsFromGmail } from './gmailCapture';

async function main(): Promise<void> {
  const sendLabels = parseLanguageLabels(env('EMAIL_LANGS'));
  const expectedCount = envInt('GMAIL_CAPTURE_COUNT', sendLabels.length);
  const searchQuery =
    env('GMAIL_SEARCH_QUERY') || `to:${env('EMAIL_RECIPIENT')} newer_than:1d`;

  console.log(`Loaded .env: ${ENV_PATH}`);
  console.log(`Capture count: ${expectedCount}`);

  await captureEmailsFromGmail({
    expectedCount,
    expectedLanguagesNewestFirst: expectedCaptureOrderApiCodes(sendLabels).slice(
      0,
      expectedCount
    ),
    searchQuery,
    evidenceBasePath: env('EVIDENCE_BASE_PATH', 'D:/Automation attachment'),
    profilePath:
      env('GMAIL_PROFILE_PATH') || path.join(process.cwd(), '.gmail-profile'),
    loginTimeoutMs: envInt('GMAIL_LOGIN_TIMEOUT_MS', 600000),
    outDirPrefix: 'email-template-capture'
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});