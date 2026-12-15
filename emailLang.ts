export const ALL_44_API_LANGUAGE_CODES = [
  'ar', 'bg', 'bn', 'bs', 'cs', 'da', 'de', 'el', 'en', 'es', 'et',
  'fi', 'fil', 'fr', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'ko',
  'lt', 'lv', 'ms', 'nl', 'no', 'pl', 'pt', 'pt-br', 'ro', 'ru', 'sk',
  'sl', 'sr', 'sv', 'th', 'tk', 'tr', 'uk', 'vi', 'yue', 'zh', 'zu'
];

export function apiLanguageCode(language: string): string {
  return language.trim().toLowerCase().replace(/_/g, '-');
}

export function parseLanguageLabels(langsEnv: string | undefined): string[] {
  if (langsEnv?.trim()) {
    return langsEnv.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [...ALL_44_API_LANGUAGE_CODES];
}

export function expectedCaptureOrderApiCodes(sendOrderLabels: string[]): string[] {
  return [...sendOrderLabels].reverse().map(apiLanguageCode);
}