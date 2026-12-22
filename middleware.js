// Price A/B test on the home page.
// Each new visitor is put in a variant at random and keeps it via a cookie, so
// they always see the same price. The test variant is served from /price-test (a copy of
// the page built with the test price); the URL in the browser stays boootie.com.
// To end the test, set "priceTest.enabled" to false in site.config.json.
import { rewrite, next } from '@vercel/functions';
import site from './site.config.json' with { type: 'json' };

export const config = { matcher: '/' };

const COOKIE = 'boootie_price';
const test = site.priceTest || {};
const variants = ['control', 'test'];

export default function middleware(request) {
  if (!test.enabled) return next();
  const url = new URL(request.url);
  const cookies = Object.fromEntries((request.headers.get('cookie') || '').split(/;\s*/).filter(Boolean).map(c => {
    const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))];
  }));

  // ?price=test or ?price=control forces a variant (for previewing); otherwise keep the visitor's cookie or pick at random
  const forced = url.searchParams.get('price');
  let variant = variants.includes(forced) ? forced : cookies[COOKIE];
  const isNew = !variants.includes(variant) || forced;
  if (!variants.includes(variant)) variant = Math.random() < 0.5 ? 'control' : 'test';

  const headers = isNew ? { 'set-cookie': `${COOKIE}=${variant}; Path=/; Max-Age=${60 * 60 * 24 * 60}; SameSite=Lax; Secure` } : {};
  if (variant === 'test') return rewrite(new URL('/price-test', request.url), { headers });
  return next({ headers });
}
