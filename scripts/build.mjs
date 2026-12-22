// Assembles dist/index.html from src/index.html, site.config.json and the
// generated doodle SVGs, then copies public/ into dist/.
//   {{key}}      config value, HTML-escaped
//   {{{key}}}    config value, raw
//   {{> name}}   inline src/doodles/name.svg
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'fs';

const root = new URL('../', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(root + 'site.config.json', 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = n => '$' + Number(n).toLocaleString('en-US');

// derived values
const underlineSvg = readFileSync(root + 'src/doodles/underline.svg', 'utf8');
const headlineHtml = h => esc(h).replace(/\[([^\]]+)\]/, (_, w) => `<span class="u">${w}${underlineSvg}</span>`);
// Until a real Stripe Payment Link is configured, the buy buttons become an honest
// "Get launch updates" link to the signup form, so the site can be live without a dead checkout.
const stripeReady = !/REPLACE_ME/.test(cfg.stripeLink);
// Launch-updates signup: hidden until signupUrl is set. Works with Kit (free mailing list)
// or Formspree; both accept posts straight from the page.
const signupUrl = (cfg.signupUrl || '').trim();
const signupService = /kit\.com|convertkit\.com/.test(signupUrl) ? 'Kit' : /formspree\.io/.test(signupUrl) ? 'Formspree' : '';
const signupField = signupService === 'Kit' ? 'email_address' : 'email';
const signupBlock = signupUrl ? `<hr class="my-6 border-0 border-t border-black/15">
      <p class="font-bold">Not ready? Get launch updates.</p>
      <form id="signup" action="${esc(signupUrl)}" method="POST" novalidate${signupService === 'Kit' ? ' data-confirm' : ''}>
        <label for="email" class="fine mt-3 block font-bold">Email</label>
        <input id="email" class="input mt-1" type="email" name="${signupField}" required autocomplete="email" inputmode="email" spellcheck="false" aria-describedby="signup-note signup-fine">
        <button class="btn btn-secondary mt-3 w-full" type="submit" data-label="Get launch updates">Get launch updates</button>
        <p id="signup-note" class="form-note fine mt-3" role="status" aria-live="polite" hidden></p>
        <p id="signup-fine" class="fine mt-3">A few emails about the launch, nothing else. Unsubscribe anytime. See the <a class="underline" href="/privacy#updates">Privacy Policy</a>.</p>
      </form>` : '';
const signupPrivacy = signupUrl ? `<h3 id="updates">When you sign up for launch updates</h3>
<dl>
  <dt>Email address</dt>
  <dd>If you enter your email to get launch updates, we store it with ${signupService || 'our email provider'} and use it only to send you news about boootie's launch. Every email has an unsubscribe link, and you can ask us to delete your address at any time.</dd>
</dl>` : '';
const signupProvider = signupUrl ? `<li><strong>${signupService || 'Our email provider'}</strong> stores the email addresses of people who sign up for launch updates and sends those emails, as our processor.</li>
  ` : '';
const signupKeep = signupUrl ? `<li>Launch-update email addresses: until you unsubscribe or ask us to delete them.</li>
  ` : '';
const v = {
  ...cfg,
  signupBlock, signupPrivacy, signupProvider, signupKeep,
  cta: stripeReady ? cfg.cta : 'Get launch updates',
  stripeLink: stripeReady ? cfg.stripeLink : (signupUrl ? '#signup' : '#preorder'),
  holdLine: stripeReady ? `hold one for ${money(cfg.depositUsd)}` : 'deposits open soon',
  price: money(cfg.priceUsd),
  retail: money(cfg.retailUsd),
  deposit: money(cfg.depositUsd),
  rest: money(cfg.priceUsd - cfg.depositUsd),
  headline: headlineHtml(cfg.headlines[cfg.headlineIndex] ?? cfg.headlines[0]),
  headlinesJson: esc(JSON.stringify(cfg.headlines.map(h => headlineHtml(h)))),
  year: new Date().getFullYear(),
  ogImage: `${cfg.siteUrl}/img/og.png`,
  variant: 'control',
  // contact details for the legal pages; blanks render as visible placeholders
  legalName: cfg.legalName || '[name to be added]',
  legalAddressHtml: (cfg.legalAddress || '[postal address to be added]').split('\n').map(esc).join('<br>'),
  contactEmail: cfg.contactEmail || 'contact-email-to-be-added',
};

const render = (tpl, extra = {}) => {
  const vals = { ...v, ...extra };
  tpl = tpl.replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, name) => {
    const p = `${root}src/doodles/${name}.svg`;
    if (!existsSync(p)) throw new Error(`missing doodle partial: ${name}`);
    return readFileSync(p, 'utf8');
  });
  tpl = tpl.replace(/\{\{\{(\w+)\}\}\}/g, (_, k) => { if (!(k in vals)) throw new Error(`unknown key ${k}`); return String(vals[k]); });
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in vals)) throw new Error(`unknown key ${k}`); return k === 'headline' || k === 'headlinesJson' ? String(vals[k]) : esc(vals[k]); });
};
const html = render(readFileSync(root + 'src/index.html', 'utf8'));
const layout = readFileSync(root + 'src/legal-layout.html', 'utf8');
const legalPages = [
  { slug: 'privacy', title: 'Privacy Policy', description: 'How the boootie app, device and website handle your data.' },
  { slug: 'support', title: 'Support', description: 'Get help with boootie, the app or your pre-order.' },
  { slug: 'returns', title: 'Returns & Refunds', description: '30-day returns on boootie, no questions asked.' },
];
mkdirSync(root + 'dist', { recursive: true });
cpSync(root + 'public', root + 'dist', { recursive: true });
writeFileSync(root + 'dist/index.html', html);
// Price A/B test: a copy of the home page with the test price, served by middleware.js
const pt = cfg.priceTest || {};
if (pt.enabled && pt.testPriceUsd) {
  const testHtml = render(readFileSync(root + 'src/index.html', 'utf8'), {
    price: money(pt.testPriceUsd),
    rest: money(pt.testPriceUsd - cfg.depositUsd),
    variant: 'test',
  }).replace('<head>', '<head>\n<meta name="robots" content="noindex">');
  writeFileSync(root + 'dist/price-test.html', testHtml);
  console.log(`built dist/price-test.html (price ${money(pt.testPriceUsd)})`);
}
for (const pg of legalPages) {
  const body = render(readFileSync(`${root}src/${pg.slug}.body.html`, 'utf8'));
  writeFileSync(`${root}dist/${pg.slug}.html`, render(layout, { pageTitle: pg.title, pageDescription: pg.description, pageSlug: pg.slug, pageBody: body }));
}
{
  // light minification: strip comments and leading indentation (no tooling needed)
  const js = readFileSync(root + 'src/js/main.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.trim()).filter(Boolean).join('\n');
  writeFileSync(root + 'dist/main.js', js);
}
writeFileSync(root + 'dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`);
writeFileSync(root + 'dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${cfg.siteUrl}/</loc></url>${legalPages.map(pg => `<url><loc>${cfg.siteUrl}/${pg.slug}</loc></url>`).join('')}</urlset>\n`);
console.log(`built dist/index.html (${(html.length / 1024).toFixed(0)} KB)`);
if (!cfg.legalName || !cfg.legalAddress || !cfg.contactEmail) console.warn('warning: legalName, legalAddress or contactEmail is empty; the privacy and support pages show placeholders');
if (cfg.stripeLink.includes('REPLACE_ME')) console.warn('warning: placeholder Stripe link in site.config.json');
if (!signupUrl) console.warn('note: signupUrl is empty, so the launch-updates form is hidden');
