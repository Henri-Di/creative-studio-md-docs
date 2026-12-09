import path from 'node:path';

export const locales = ['en', 'pt-BR', 'es'];

export const homeRoutes = {
  en: 'index.html',
  'pt-BR': 'pt-BR.html',
  es: 'es.html'
};

export const searchRoutes = {
  en: 'search.html',
  'pt-BR': 'search.pt-BR.html',
  es: 'search.es.html'
};

export const ui = {
  en: {
    home: 'Documentation home',
    docs: 'Documentation',
    navigation: 'Documentation navigation',
    languages: 'Language navigation',
    institutional: 'Institutional',
    product: 'Creative Studio',
    engineering: 'Engineering',
    governance: 'Governance',
    search: 'Search documentation',
    placeholder: 'Architecture, security, observability...',
    toc: 'On this page',
    breadcrumb: 'Current location',
    skip: 'Skip to content',
    website: 'Official website',
    fallback: 'English technical reference',
    translationFallback: 'Other language links open the localized home page.',
    searchHelp: 'Search titles and document content.',
    results: '{count} documents found',
    empty: 'No matching documents.',
    signature: 'Engineered by Studio M&D'
  },
  'pt-BR': {
    home: 'Início da documentação',
    docs: 'Documentação',
    navigation: 'Navegação da documentação',
    languages: 'Navegação de idiomas',
    institutional: 'Institucional',
    product: 'Creative Studio',
    engineering: 'Engenharia',
    governance: 'Governança',
    search: 'Pesquisar documentação',
    placeholder: 'Arquitetura, segurança, observabilidade...',
    toc: 'Nesta página',
    breadcrumb: 'Localização atual',
    skip: 'Ir para o conteúdo',
    website: 'Site institucional',
    fallback: 'Referência técnica em inglês',
    translationFallback: 'Os outros idiomas abrem a página inicial localizada.',
    searchHelp: 'Pesquise títulos e conteúdo dos documentos.',
    results: '{count} documentos encontrados',
    empty: 'Nenhum documento encontrado.',
    signature: 'Engenharia por Studio M&D'
  },
  es: {
    home: 'Inicio de la documentación',
    docs: 'Documentación',
    navigation: 'Navegación de la documentación',
    languages: 'Navegación de idiomas',
    institutional: 'Institucional',
    product: 'Creative Studio',
    engineering: 'Ingeniería',
    governance: 'Gobernanza',
    search: 'Buscar documentación',
    placeholder: 'Arquitectura, seguridad, observabilidad...',
    toc: 'En esta página',
    breadcrumb: 'Ubicación actual',
    skip: 'Ir al contenido',
    website: 'Sitio institucional',
    fallback: 'Referencia técnica en inglés',
    translationFallback: 'Los otros idiomas abren la página inicial localizada.',
    searchHelp: 'Busque títulos y contenido de los documentos.',
    results: '{count} documentos encontrados',
    empty: 'No se encontraron documentos.',
    signature: 'Ingeniería por Studio M&D'
  }
};

const escape = (value) =>
  String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

function relativeUrl(from, to) {
  return path.posix.relative(
    path.posix.dirname(from),
    to
  ) || path.posix.basename(to);
}

export function plainText(html) {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, (entity) => ({
      '&amp;': '&',
      '&lt;': '<',
      '&gt;': '>',
      '&quot;': '"',
      '&apos;': "'",
      '&#39;': "'",
      '&nbsp;': ' '
    })[entity])
    .replace(/\s+/g, ' ')
    .trim();
}

function groupFor(source) {
  if (source.startsWith('README')) return 'institutional';

  if (source.includes('/creative-studio/')) {
    return 'product';
  }

  if (source.includes('/engineering/')) {
    return 'engineering';
  }

  return 'governance';
}

function translationKey(source) {
  if (source.startsWith('README')) {
    return 'home';
  }

  return source.replace(
    /^docs\/i18n\/(?:pt-BR|es)\//,
    'docs/'
  );
}

function visibleCatalog(catalog, locale) {
  const candidates = catalog.filter(
    (entry) => entry.locale === 'en' ||
      entry.locale === locale
  );

  const selected = new Map();

  for (const entry of candidates) {
    const key = translationKey(entry.source);
    const previous = selected.get(key);

    if (!previous || entry.locale === locale) {
      selected.set(key, entry);
    }
  }

  return [...selected.values()].sort((a, b) =>
    a.source.localeCompare(b.source, 'en')
  );
}

function languageNavigation(
  source,
  destination,
  locale,
  catalog,
  isSearch
) {
  const names = {
    en: 'English',
    'pt-BR': 'Português',
    es: 'Español'
  };

  const shortNames = {
    en: 'EN',
    'pt-BR': 'PT-BR',
    es: 'ES'
  };

  let hasFallback = false;

  const links = locales.map((language) => {
    const equivalent = source
      ? catalog.find((entry) =>
          entry.locale === language &&
          translationKey(entry.source) ===
            translationKey(source)
        )
      : undefined;

    const target = isSearch
      ? searchRoutes[language]
      : equivalent?.route ?? homeRoutes[language];

    const fallback = !isSearch && !equivalent;

    if (fallback && language !== locale) {
      hasFallback = true;
    }

    const label = fallback
      ? `${names[language]} - ${ui[language].home}`
      : names[language];

    const active = language === locale
      ? ' class="active"'
      : '';

    const current = destination === target
      ? ' aria-current="page"'
      : '';

    return `<a href="${escape(relativeUrl(destination, target))}" lang="${language}" hreflang="${language}" aria-label="${escape(label)}"${active}${current}>${shortNames[language]}</a>`;
  }).join('\n');

  return {
    links,
    hasFallback
  };
}

function sidebar(catalog, destination, locale) {
  const text = ui[locale];

  const entries = visibleCatalog(catalog, locale);

  return [
    'institutional',
    'product',
    'engineering',
    'governance'
  ].map((group) => {

    const links = entries
      .filter((entry) => groupFor(entry.source) === group)
      .map((entry) => {

        const active = entry.route === destination
          ? ' aria-current="page" class="current"'
          : '';

        const fallback = entry.locale !== locale
          ? `<span class="language-indicator" title="${escape(text.fallback)}">EN</span>`
          : '';

        return `<li><a href="${escape(relativeUrl(destination, entry.route))}" lang="${entry.locale}"${active}>${escape(entry.title)}${fallback}</a></li>`;
      }).join('\n');

    return `<section class="nav-group">
  <h2>${escape(text[group])}</h2>
  <ul>${links}</ul>
</section>`;
  }).join('\n');
}

function breadcrumbs(source, destination, locale, title, isSearch) {
  const text = ui[locale];

  if (!isSearch && destination === homeRoutes[locale]) {
    return '';
  }

  const parts = [
    `<li><a href="${escape(relativeUrl(destination, homeRoutes[locale]))}">${escape(text.docs)}</a></li>`
  ];

  if (!isSearch && source) {
    parts.push(
      `<li>${escape(text[groupFor(source)])}</li>`
    );
  }

  parts.push(
    `<li aria-current="page">${escape(title)}</li>`
  );

  return `<nav class="breadcrumbs" aria-label="${escape(text.breadcrumb)}"><ol>${parts.join('')}</ol></nav>`;
}

function prepareHeadings(body) {
  const ids = new Set(
    [...body.matchAll(/\bid="([^"]+)"/g)]
      .map((match) => match[1])
  );

  const headings = [];

  const content = body.replace(
    /<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (full, level, attributes, inner) => {
      const title = plainText(inner);

      if (!title) return full;

      let id = /\bid="([^"]+)"/.exec(attributes)?.[1];

      if (!id) {
        const base = title.toLowerCase()
          .replace(/[^\p{L}\p{N}\s_-]/gu, '')
          .trim()
          .replace(/\s+/g, '-') || 'section';

        id = base;
        let suffix = 1;

        while (ids.has(id)) {
          id = `${base}-${suffix++}`;
        }

        ids.add(id);
        attributes += ` id="${escape(id)}"`;
      }

      headings.push({
        id,
        title,
        level: Number(level)
      });

      return `<h${level}${attributes}>${inner}</h${level}>`;
    }
  );

  return { content, headings };
}

function tableOfContents(headings) {
  return headings.map((heading) =>
    `<li class="toc-level-${heading.level}"><a href="#${encodeURIComponent(heading.id)}">${escape(heading.title)}</a></li>`
  ).join('\n');
}

export function renderSearchBody(entries, locale) {
  const text = ui[locale];
  const destination = searchRoutes[locale];

  const visible = visibleCatalog(entries, locale);

  const items = visible.map((entry) => {

    const searchable = `${entry.title} ${entry.text}`;

    return `<li class="search-result" data-search="${escape(searchable)}">
  <a href="${escape(relativeUrl(destination, entry.route))}" lang="${entry.locale}">
    ${escape(entry.title)}
  </a>
  <p>${escape(ui[locale][groupFor(entry.source)])} · ${escape(entry.locale.toUpperCase())}</p>
</li>`;
  }).join('\n');

  return `<h1>${escape(text.search)}</h1>
<p>${escape(text.searchHelp)}</p>
<div class="search-control">
  <label for="documentation-search">${escape(text.search)}</label>
  <input id="documentation-search"
    type="search"
    maxlength="120"
    autocomplete="off"
    placeholder="${escape(text.placeholder)}">
</div>
<p id="search-status"
  class="search-status"
  role="status"
  aria-live="polite"
  data-results="${escape(text.results)}"
  data-empty="${escape(text.empty)}">${escape(text.results.replace('{count}', String(visible.length)))}</p>
<ul id="search-results" class="search-results">
${items}
</ul>`;
}

export function renderLayout({
  source,
  destination,
  title,
  body,
  locale,
  catalog,
  isSearch = false
}) {
  const text = ui[locale];

  const nav = sidebar(catalog, destination, locale);

  const language = languageNavigation(
    source,
    destination,
    locale,
    catalog,
    isSearch
  );

  const prepared = prepareHeadings(body);
  const toc = tableOfContents(prepared.headings);

  const css = relativeUrl(
    destination,
    'portal-assets/styles.css'
  );

  const logo = relativeUrl(
    destination,
    'docs/branding/studio-md/studio-md-logo.png'
  );

  const home = relativeUrl(
    destination,
    homeRoutes[locale]
  );

  const search = relativeUrl(
    destination,
    searchRoutes[locale]
  );

  const brand = body.includes('studio-md-logo.png')
    ? '<strong class="brand-name">Studio M&amp;D</strong>'
    : `<img class="brand-logo" src="${escape(logo)}" alt="Studio M&amp;D" width="148">`;

  const scriptPolicy = isSearch
    ? "; script-src 'self'"
    : '';

  const script = isSearch
    ? `<script type="module" src="${escape(relativeUrl(destination, 'portal-assets/search.mjs'))}"></script>`
    : '';

  const fallbackNote = language.hasFallback
    ? `<p class="translation-note">${escape(text.translationFallback)}</p>`
    : '';

  const mobileToc = toc
    ? `<details class="mobile-toc">
        <summary>${escape(text.toc)}</summary>
        <ul>${toc}</ul>
      </details>`
    : '';

  const desktopToc = toc
    ? `<aside class="desktop-toc" aria-label="${escape(text.toc)}">
        <h2>${escape(text.toc)}</h2>
        <ul>${toc}</ul>
      </aside>`
    : '<aside class="desktop-toc"></aside>';

  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'${scriptPolicy}">
  <meta name="theme-color" content="#10121a">
  <title>${escape(title)} | Studio M&amp;D</title>
  <link rel="stylesheet" href="${escape(css)}">
  ${script}
</head>
<body data-design="2.0-c">
  <a class="skip-link" href="#main">${escape(text.skip)}</a>

  <header class="site-header">
    <div class="header-content">
      <a class="wordmark" href="${escape(home)}">
        ${brand}
        <span class="brand-caption">${escape(text.docs)}</span>
      </a>

      <div class="header-actions">
        <a class="header-search" href="${escape(search)}">
          ${escape(text.search)}
        </a>

        <nav class="language-nav" aria-label="${escape(text.languages)}">
          ${language.links}
        </nav>

        <a class="website-link" href="https://matheusdiamantino.com/">
          ${escape(text.website)}
          <span aria-hidden="true">&#8599;</span>
        </a>
      </div>
    </div>
  </header>

  <main id="main" class="portal-main" tabindex="-1">
    <div class="portal-grid">
      <aside class="desktop-sidebar">
        <nav aria-label="${escape(text.navigation)}">
          ${nav}
        </nav>
      </aside>

      <div class="document-shell">
        <details class="mobile-navigation">
          <summary>${escape(text.navigation)}</summary>
          <nav aria-label="${escape(text.navigation)}">
            ${nav}
          </nav>
        </details>

        ${breadcrumbs(source, destination, locale, title, isSearch)}
        ${fallbackNote}
        ${mobileToc}

        <article class="document">
          ${prepared.content}
        </article>
      </div>

      ${desktopToc}
    </div>
  </main>

  <footer class="site-footer">
    <div class="footer-content">
      <p class="footer-signature">${escape(text.signature)}</p>
      <a href="https://matheusdiamantino.com/">matheusdiamantino.com</a>
      <small>Copyright &copy; 2026 Matheus Henrique Ribeiro Diamantino.</small>
    </div>
  </footer>
</body>
</html>
`;
}
