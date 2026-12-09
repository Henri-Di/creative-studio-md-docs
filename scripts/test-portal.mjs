import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist', 'portal');

const manifest = JSON.parse(
  fs.readFileSync(
    path.join(output, 'build-manifest.json'),
    'utf8'
  )
);

assert.equal(manifest.pages.length, 26);
assert.equal(manifest.assets.length, 8);
assert.equal(manifest.diagrams.length, 8);
assert.equal(manifest.files.length, 45);

const allowed = new Set(manifest.files);

assert.equal(allowed.size, 45);

const requireFromMermaid = createRequire(
  path.join(
    root,
    'node_modules',
    '@mermaid-js',
    'mermaid-cli',
    'package.json'
  )
);

const imported = await import(
  pathToFileURL(
    requireFromMermaid.resolve('puppeteer')
  ).href
);

const puppeteer = typeof imported.launch === 'function'
  ? imported
  : imported.default;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((request, response) => {
  try {
    const url = new URL(
      request.url,
      'http://127.0.0.1'
    );

    const file = url.pathname === '/'
      ? 'index.html'
      : decodeURIComponent(url.pathname.slice(1));

    if (!allowed.has(file)) {
      response.writeHead(404);
      response.end();
      return;
    }

    const content = fs.readFileSync(
      path.join(output, file)
    );

    response.writeHead(200, {
      'Content-Type': mime[path.extname(file)] ??
        'application/octet-stream',
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff'
    });

    response.end(content);
  } catch {
    response.writeHead(404);
    response.end();
  }
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});

const origin =
  `http://127.0.0.1:${server.address().port}`;

let browser;

try {
  browser = await puppeteer.launch({
    headless: true
  });

  const page = await browser.newPage();

  await page.setRequestInterception(true);

  page.on('request', (request) => {
    if (request.url().startsWith(origin + '/')) {
      void request.continue();
    } else {
      void request.abort();
    }
  });

  const errors = [];

  page.on('pageerror', (error) => {
    errors.push(error.message);
  });

  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /content security policy/i.test(message.text())
    ) {
      errors.push(message.text());
    }
  });

  await page.setViewport({
    width: 1440,
    height: 1000
  });

  let referenceCount = 0;
  let anchorCount = 0;
  const pageAudits = new Map();

  const documents = manifest.pages.filter(
    (entry) => typeof entry.source === 'string'
  );

  assert.equal(documents.length, 23);

  const publicUrl = (route) =>
    new URL(
      route === 'index.html' ? '' : route,
      manifest.publicBaseUrl
    ).href;

  const translationKey = (source) => {
    if (source.startsWith('README')) return 'README.md';

    return source.replace(
      /^docs\/i18n\/(?:pt-BR|es)\//,
      'docs/'
    );
  };

  for (const entry of manifest.pages) {

    const response = await page.goto(
      `${origin}/${entry.route}`,
      {
        waitUntil: 'load',
        timeout: 30000
      }
    );

    assert.equal(response.status(), 200);

    const state = await page.evaluate(() => ({
      locale: document.documentElement.lang,
      design: document.body.dataset.design,
      navigation: Boolean(
        document.querySelector('.desktop-sidebar nav')
      ),
      searchLink: Boolean(
        document.querySelector('.header-search')
      ),
      scripts: document.scripts.length,
      images: [...document.images].map(
        (image) => image.complete && image.naturalWidth > 0
      ),
      references: [
        ...document.querySelectorAll(
          'a[href], img[src], link[href], script[src]'
        )
      ].map((element) => element.href || element.src),
      anchors: [
        ...document.querySelectorAll(
          '.desktop-toc a[href], .mobile-toc a[href], .skip-link'
        )
      ].map((link) =>
        Boolean(document.getElementById(
          decodeURIComponent(link.hash.slice(1))
        ))
      )
    }));

    assert.equal(state.locale, entry.locale);

    const quality = await page.evaluate(() => ({
      title: document.title,
      description: document.querySelector(
        'meta[name="description"]'
      )?.content,
      canonical: document.querySelector(
        'link[rel="canonical"]'
      )?.href ?? null,
      robots: document.querySelector(
        'meta[name="robots"]'
      )?.content,
      ogUrl: document.querySelector(
        'meta[property="og:url"]'
      )?.content ?? null,
      alternate: [
        ...document.querySelectorAll(
          'link[rel="alternate"][hreflang]'
        )
      ].map((link) =>
        link.hreflang + '|' + link.href
      ).sort(),
      mainCount: document.querySelectorAll('main').length,
      headingCount: document.querySelectorAll(
        'article.document h1'
      ).length,
      imageAlt: [...document.images].every(
        (image) => image.hasAttribute('alt')
      ),
      ids: [...document.querySelectorAll('[id]')]
        .map((element) => element.id)
    }));

    assert.ok(quality.title.trim());
    assert.ok(quality.description?.trim());
    assert.equal(quality.mainCount, 1);
    assert.ok(quality.headingCount >= 1);
    assert.ok(quality.imageAlt);

    if (entry.source === null) {
      assert.equal(quality.robots, 'noindex,follow');
      assert.equal(quality.canonical, null);
      assert.equal(quality.alternate.length, 0);
    } else {
      const canonical = publicUrl(entry.route);

      assert.equal(quality.canonical, canonical);
      assert.equal(quality.ogUrl, canonical);
      assert.equal(quality.robots, 'index,follow');

      const equivalent = documents.filter(
        (document) =>
          translationKey(document.source) ===
            translationKey(entry.source)
      );

      const expected = equivalent.length > 1
        ? [
            ...equivalent.map((document) =>
              document.locale + '|' +
                publicUrl(document.route)
            ),
            'x-default|' + publicUrl(
              equivalent.find(
                (document) => document.locale === 'en'
              ).route
            )
          ].sort()
        : [];

      assert.deepEqual(quality.alternate, expected);
    }

    pageAudits.set(entry.route, {
      ids: new Set(quality.ids),
      references: state.references
    });
    assert.equal(state.design, '2.0-c');
    assert.ok(state.navigation);
    assert.ok(state.searchLink);
    assert.ok(state.images.every(Boolean));

    assert.equal(
      state.scripts,
      entry.route.startsWith('search') ? 1 : 0
    );

    assert.ok(
      state.anchors.every(Boolean),
      `Broken generated anchor: ${entry.route}`
    );

    anchorCount += state.anchors.length;

    for (const reference of state.references) {
      const url = new URL(reference, origin);

      if (url.origin !== origin) continue;

      const route =
        decodeURIComponent(url.pathname.slice(1));

      assert.ok(
        allowed.has(route),
        `Broken local reference: ${entry.route} -> ${route}`
      );

      referenceCount++;
    }

    console.log(`[PASS] Portal page: ${entry.route}`);
  }

  console.log(`[PASS] ${referenceCount} local references.`);
  console.log(`[PASS] ${anchorCount} navigation and TOC anchors.`);

  // STUDIO_MD_PORTAL_QUALITY_V1

  let fragmentCount = 0;

  for (const [route, audit] of pageAudits) {
    for (const reference of audit.references) {
      const url = new URL(reference, origin);

      if (url.origin !== origin || !url.hash) continue;

      const target = url.pathname === '/'
        ? 'index.html'
        : decodeURIComponent(url.pathname.slice(1));

      const targetAudit = pageAudits.get(target);

      if (!targetAudit) continue;

      const fragment = decodeURIComponent(
        url.hash.slice(1)
      );

      assert.ok(
        targetAudit.ids.has(fragment),
        'Broken HTML fragment: ' + route +
          ' -> ' + target + '#' + fragment
      );

      fragmentCount++;
    }
  }

  const sitemap = fs.readFileSync(
    path.join(output, 'sitemap.xml'),
    'utf8'
  );

  const sitemapUrls = await page.evaluate((xml) => {
    const parsed = new DOMParser().parseFromString(
      xml,
      'application/xml'
    );

    if (parsed.querySelector('parsererror')) {
      throw new Error('Invalid sitemap XML');
    }

    return [...parsed.getElementsByTagName('loc')]
      .map((element) => element.textContent)
      .sort();
  }, sitemap);

  assert.deepEqual(
    sitemapUrls,
    documents.map(
      (entry) => publicUrl(entry.route)
    ).sort()
  );

  console.log('[PASS] SEO metadata: 26 pages.');
  console.log('[PASS] Sitemap: 23 indexable documents.');
  console.log('[PASS] Search indexing directives.');
  console.log('[PASS] Heading, landmark and image-alt checks.');
  console.log('[PASS] HTML fragments: ' + fragmentCount);

  // Validate actual translation equivalents.

  await page.goto(
    `${origin}/docs/engineering/overview.html`
  );

  const portuguese = await page.$eval(
    '.language-nav a[hreflang="pt-BR"]',
    (element) => element.getAttribute('href')
  );

  assert.equal(
    new URL(portuguese, page.url()).pathname,
    '/docs/i18n/pt-BR/engineering/overview.html'
  );

  console.log('[PASS] Equivalent translation navigation.');

  // Validate each localized search page.

  // STUDIO_MD_SEARCH_CATALOG_CONTRACT_V1

  const canonicalDocuments = manifest.pages.filter(
    (entry) =>
      typeof entry.source === 'string' &&
      entry.locale === 'en'
  );

  assert.equal(
    canonicalDocuments.length,
    17,
    'Unexpected canonical document baseline'
  );

  function expectedSearchCatalog(locale) {
    return canonicalDocuments.map((canonical) => {
      if (locale === 'en') {
        return canonical;
      }

      const localizedSource = canonical.source === 'README.md'
        ? `README.${locale}.md`
        : canonical.source.startsWith('docs/')
          ? `docs/i18n/${locale}/${canonical.source.slice(5)}`
          : null;

      const localized = localizedSource
        ? manifest.pages.find(
            (entry) =>
              entry.source === localizedSource &&
              entry.locale === locale
          )
        : undefined;

      return localized ?? canonical;
    });
  }

  async function assertSearchCatalog(locale) {
    const expected = expectedSearchCatalog(locale)
      .map((entry) => `${entry.route}|${entry.locale}`)
      .sort();

    const actual = await page.$$eval(
      '#search-results .search-result',
      (elements) => elements.map((element) => {
        const link = element.querySelector('a[href]');

        if (!link) {
          throw new Error('Search result has no document link');
        }

        const url = new URL(link.href);

        const route = decodeURIComponent(
          url.pathname.slice(1)
        );

        return `${route}|${link.lang}`;
      }).sort()
    );

    assert.equal(
      new Set(actual).size,
      actual.length,
      `Duplicate search results: ${locale}`
    );

    assert.deepEqual(
      actual,
      expected,
      `Incorrect localized search catalog: ${locale}`
    );

    return expected.length;
  }

  const searchPages = [
    'search.html',
    'search.pt-BR.html',
    'search.es.html'
  ];

  for (const route of searchPages) {
    await page.goto(`${origin}/${route}`, {
      waitUntil: 'load'
    });

    const count = () => page.$$eval(
      '.search-result:not([hidden])',
      (elements) => elements.length
    );

    const initial = await count();

    const locale = {
      'search.html': 'en',
      'search.pt-BR.html': 'pt-BR',
      'search.es.html': 'es'
    }[route];

    assert.ok(locale, `Unknown search locale: ${route}`);

    const expected = await assertSearchCatalog(locale);

    assert.equal(
      initial,
      expected,
      `Unexpected initial search result count: ${route}`
    );

    console.log(
      `[PASS] ${locale} catalog: ${expected} distinct documents.`
    );

    console.log(
      `[PASS] ${locale} translation selection and fallback.`
    );

    await page.type(
      '#documentation-search',
      'observability'
    );

    const filtered = await count();

    assert.ok(filtered > 0);
    assert.ok(filtered < initial);

    await page.$eval(
      '#documentation-search',
      (element) => {
        element.value = 'studio_no_matching_document_92831';
        element.dispatchEvent(
          new Event('input', { bubbles: true })
        );
      }
    );

    assert.equal(await count(), 0);

    await page.$eval(
      '#documentation-search',
      (element) => {
        element.value = '';
        element.dispatchEvent(
          new Event('input', { bubbles: true })
        );
      }
    );

    assert.equal(await count(), initial);

    if (route === 'search.es.html') {
      const matches = [];

      for (const query of ['ingeniería', 'ingenieria']) {
        await page.$eval(
          '#documentation-search',
          (element, value) => {
            element.value = value;
            element.dispatchEvent(
              new Event('input', { bubbles: true })
            );
          },
          query
        );

        matches.push(await count());
      }

      assert.ok(matches[0] > 0);
      assert.equal(matches[0], matches[1]);

      console.log('[PASS] Accent-insensitive search.');
    }

    console.log(`[PASS] Search integration: ${route}`);
  }

  const samples = [
    'index.html',
    'pt-BR.html',
    'es.html',
    'search.pt-BR.html',
    'docs/engineering/architecture.html',
    'docs/engineering/observability.html',
    'docs/products/creative-studio/dex-experience.html',
    'LICENSE.html'
  ];

  for (const width of [320, 390, 768, 1440]) {

    await page.setViewport({
      width,
      height: 1000
    });

    for (const route of samples) {
      await page.goto(`${origin}/${route}`);

      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        width: document.documentElement.scrollWidth
      }));

      assert.ok(
        dimensions.width <= dimensions.viewport + 2,
        `Horizontal overflow: ${route} at ${width}px`
      );
    }

    console.log(`[PASS] Responsive viewport: ${width}px`);
  }

  await page.setViewport({
    width: 390,
    height: 844
  });

  await page.goto(`${origin}/pt-BR.html`);

  await page.click('.mobile-navigation summary');

  assert.ok(
    await page.$eval(
      '.mobile-navigation',
      (element) => element.open
    )
  );

  console.log('[PASS] Native mobile navigation.');

  // Essential content must remain usable without JavaScript.

  await page.goto(origin + '/index.html');

  await page.focus('.skip-link');
  await page.keyboard.press('Enter');

  await page.waitForFunction(
    () => document.activeElement?.id === 'main',
    { timeout: 5000 }
  );

  console.log('[PASS] Keyboard skip-to-content navigation.');

  await page.setJavaScriptEnabled(false);

  await page.goto(
    `${origin}/docs/engineering/architecture.html`
  );

  assert.ok(await page.$('.document h1'));

  await page.goto(`${origin}/search.html`);

  assert.equal(
    (await page.$$('.search-result')).length,
    expectedSearchCatalog('en').length
  );

  await assertSearchCatalog('en');

  console.log('[PASS] Progressive enhancement.');

  assert.deepEqual(errors, []);

  console.log('[PASS] No browser JavaScript errors detected.');
  console.log('[PASS] Portal integration tests complete.');

} finally {
  try {
    if (browser) await browser.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
