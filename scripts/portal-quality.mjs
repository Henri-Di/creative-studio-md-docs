import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const DEFAULT_BASE =
  'https://henri-di.github.io/creative-studio-md-docs/';

const escape = (value) =>
  String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

const descriptions = {
  en: 'Official Studio M&D documentation covering software engineering, architecture and technical governance.',
  'pt-BR': 'Documentação oficial do Studio M&D sobre engenharia de software, arquitetura e governança técnica.',
  es: 'Documentación oficial de Studio M&D sobre ingeniería de software, arquitectura y gobernanza técnica.'
};

function publicBase() {
  const url = new URL(
    process.env.PORTAL_PUBLIC_BASE_URL || DEFAULT_BASE
  );

  assert.equal(url.protocol, 'https:');
  assert.ok(!url.username && !url.password);
  assert.ok(!url.search && !url.hash);

  if (!url.pathname.endsWith('/')) {
    url.pathname += '/';
  }

  return url.href;
}

function publicUrl(base, route) {
  return new URL(
    route === 'index.html' ? '' : route,
    base
  ).href;
}

function translationKey(source) {
  if (source.startsWith('README')) {
    return 'README.md';
  }

  return source.replace(
    /^docs\/i18n\/(?:pt-BR|es)\//,
    'docs/'
  );
}

function descriptionFor(page) {
  const text = descriptions[page.locale];

  assert.ok(text, `Unsupported locale: ${page.locale}`);

  return `${page.title}. ${text}`
    .replace(/\s+/g, ' ')
    .trim();
}

function seoMarkup(page, documents, base) {
  const description = escape(descriptionFor(page));

  const common = [
    `<meta name="description" content="${description}">`
  ];

  // Search pages must not compete with actual documents.

  if (page.source === null) {
    return [
      ...common,
      '<meta name="robots" content="noindex,follow">'
    ].join('\n  ');
  }

  const canonical = escape(publicUrl(base, page.route));

  const image = escape(new URL(
    'docs/branding/studio-md/studio-md-logo.png',
    base
  ).href);

  const equivalent = documents.filter((entry) =>
    translationKey(entry.source) ===
      translationKey(page.source)
  );

  const alternate = [];

  if (equivalent.length > 1) {
    for (const entry of equivalent) {
      alternate.push(
        `<link rel="alternate" hreflang="${entry.locale}" href="${escape(publicUrl(base, entry.route))}">`
      );
    }

    const english = equivalent.find(
      (entry) => entry.locale === 'en'
    );

    assert.ok(english, 'Canonical language missing');

    alternate.push(
      `<link rel="alternate" hreflang="x-default" href="${escape(publicUrl(base, english.route))}">`
    );
  }

  const ogLocale = {
    en: 'en_US',
    'pt-BR': 'pt_BR',
    es: 'es_ES'
  }[page.locale];

  return [
    ...common,
    '<meta name="robots" content="index,follow">',
    `<link rel="canonical" href="${canonical}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Studio M&amp;D">',
    `<meta property="og:title" content="${escape(page.title)}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:locale" content="${ogLocale}">`,
    ...alternate
  ].join('\n  ');
}

function ensureDocumentHeading(html, page) {
  const articlePattern =
    /<article class="document">([\s\S]*?)<\/article>/;

  const match = articlePattern.exec(html);

  assert.ok(match, `Document article missing: ${page.route}`);

  if (/<h1(?:\s|>)/i.test(match[1])) {
    return html;
  }

  return html.replace(
    '<article class="document">',
    `<article class="document">\n<h1>${escape(page.title)}</h1>`
  );
}

function assertBudget(file, maximum) {
  const size = fs.statSync(file).size;

  assert.ok(
    size <= maximum,
    `Performance budget exceeded: ${path.basename(file)} (${size} bytes)`
  );

  return size;
}

export function finalizePortal(directory, manifest) {
  const base = publicBase();

  const documents = manifest.pages.filter(
    (entry) => typeof entry.source === 'string'
  );

  const searchPages = manifest.pages.filter(
    (entry) => entry.source === null
  );

  assert.equal(documents.length, 23);
  assert.equal(searchPages.length, 3);

  let htmlBytes = 0;
  let gzipBytes = 0;

  for (const page of manifest.pages) {
    const file = path.join(directory, page.route);

    let html = fs.readFileSync(file, 'utf8');

    assert.equal(
      [...html.matchAll(/<\/head>/g)].length,
      1
    );

    assert.ok(
      !html.includes('rel="canonical"'),
      `Duplicate SEO initialization: ${page.route}`
    );

    html = ensureDocumentHeading(html, page);

    html = html.replace(
      '</head>',
      `  ${seoMarkup(page, documents, base)}\n</head>`
    );

    fs.writeFileSync(file, html, 'utf8');

    const bytes = assertBudget(file, 512 * 1024);

    const compressed = gzipSync(
      Buffer.from(html, 'utf8')
    ).length;

    assert.ok(
      compressed <= 128 * 1024,
      `Compressed HTML budget exceeded: ${page.route}`
    );

    htmlBytes += bytes;
    gzipBytes += compressed;
  }

  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...documents.map((page) =>
      `  <url><loc>${escape(publicUrl(base, page.route))}</loc></url>`
    ),
    '</urlset>',
    ''
  ].join('\n');

  fs.writeFileSync(
    path.join(directory, 'sitemap.xml'),
    sitemap,
    'utf8'
  );

  const cssBytes = assertBudget(
    path.join(directory, 'portal-assets/styles.css'),
    64 * 1024
  );

  const scriptBytes = assertBudget(
    path.join(directory, 'portal-assets/search.mjs'),
    16 * 1024
  );

  manifest.publicBaseUrl = base;

  manifest.files.push('sitemap.xml');

  manifest.quality = {
    indexableDocuments: documents.length,
    nonIndexableSearchPages: searchPages.length,
    htmlBytes,
    gzipBytes,
    cssBytes,
    scriptBytes
  };

  assert.equal(manifest.files.length, 45);
  assert.equal(new Set(manifest.files).size, 45);

  console.log('[PASS] Localized SEO metadata.');
  console.log('[PASS] Self-referencing canonical URLs.');
  console.log('[PASS] Equivalent language alternates.');
  console.log('[PASS] Search pages excluded from indexing.');
  console.log('[PASS] Sitemap generated: 23 documents.');
  console.log('[PASS] Static content performance budgets.');
  console.log(`[INFO] Total HTML: ${htmlBytes} bytes.`);
  console.log(`[INFO] Total HTML gzip estimate: ${gzipBytes} bytes.`);
  console.log(`[INFO] CSS: ${cssBytes} bytes.`);
  console.log(`[INFO] Search JavaScript: ${scriptBytes} bytes.`);
  console.log(`[INFO] Public base URL: ${base}`);
}
