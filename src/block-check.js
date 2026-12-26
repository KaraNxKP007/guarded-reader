// [3] Block check: when a site says no, we stop. We never try to get around it.
const statusReasons = {
  401: 'the site asks for a login (401)',
  402: 'the site asks for payment (402)',
  403: 'the site refused access (403)',
  429: 'the site says there were too many requests (429)',
};

const captcha = [
  '.g-recaptcha', '.h-captcha', '.cf-turnstile', '#challenge-form',
  'iframe[src*="captcha" i]', 'iframe[src*="challenges.cloudflare.com"]', 'script[src*="challenges.cloudflare.com"]',
].join(',');

export const statusBlock = (status) => statusReasons[status];

export async function pageBlock(page) {
  if (await page.locator(captcha).count()) return 'the page shows a CAPTCHA';
  if (await page.locator('input[type="password"]:visible').count()) return 'the page asks for a login';
  if (/\/(log-?in|sign-?in)\/?$/i.test(new URL(page.url()).pathname)) return 'the page asks for a login';
  // News sites mark paid articles for search engines with this field.
  const facts = await page.locator('script[type="application/ld+json"]').allTextContents();
  if (facts.some((f) => /"isAccessibleForFree"\s*:\s*"?false/i.test(f))) return 'the page is behind a paywall';
}
