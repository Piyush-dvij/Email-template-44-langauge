/** Hosts that expect Cloudflare Access service-token headers on API requests. */

const CF_PROTECTED_HOST_SUFFIXES = [
  'uatapi.infochecker.com',
  'stageapi.infochecker.com',
  'stageapi.reversly.com'
];

export function buildCfAccessHeaders(
  clientId: string,
  clientSecret: string
): Record<string, string> {
  if (!clientId || !clientSecret) return {};
  return {
    'CF-Access-Client-Id': clientId,
    'CF-Access-Client-Secret': clientSecret
  };
}

export function isProtectedHost(hostname: string): boolean {
  return CF_PROTECTED_HOST_SUFFIXES.some(
    (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`)
  );
}