import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import { finalizePortal } from './portal-quality.mjs';
import {
  locales,
  searchRoutes,
  ui,
  plainText,
  renderLayout,
  renderSearchBody
} from './portal-navigation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
const output = path.join(dist, 'portal');

const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8');

const readJson = (file) =>
  JSON.parse(read(file));

const allowlist = readJson('config/publication-allowlist.json');
const brands = Object.keys(readJson('config/brand-integrity.json'));

const markdown = allowlist.filter((file) => file.endsWith('.md'));

const routes = new Map([
  ['README.md', 'index.html'],
  ['README.pt-BR.md', 'pt-BR.html'],
  ['README.es.md', 'es.html'],
  ['LICENSE', 'LICENSE.html']
]);

for (const file of markdown) {
  if (!routes.has(file)) {
    routes.set(file, file.replace(/\.md$/, '.html'));
  }
}

assert.equal(markdown.length, 22);
assert.equal(routes.size, 23);
assert.equal(brands.length, 8);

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

function localeFor(file) {
  if (file === 'README.pt-BR.md' || file.includes('/pt-BR/')) {
    return 'pt-BR';
  }

  if (file === 'README.es.md' || file.includes('/es/')) {
    return 'es';
  }

  return 'en';
}

const labels = {
  en: {
    documentation: 'Documentation',
    navigation: 'Language navigation',
    skip: 'Skip to content',
    diagram: 'Engineering diagram',
    source: 'Diagram source'
  },
  'pt-BR': {
    documentation: 'Documentação',
    navigation: 'Navegação de idiomas',
    skip: 'Ir para o conteúdo',
    diagram: 'Diagrama de engenharia',
    source: 'Código do diagrama'
  },
  es: {
    documentation: 'Documentación',
    navigation: 'Navegación de idiomas',
    skip: 'Ir al contenido',
    diagram: 'Diagrama de ingeniería',
    source: 'Código del diagrama'
  }
};

const diagramFiles = [];
const assetRoutes = new Set(brands);

const md = new MarkdownIt({
  html: true,
  linkify: false,
  typographer: false
});

const originalFence = md.renderer.rules.fence;

assert.equal(typeof originalFence, 'function');

md.renderer.rules.fence = (
  tokens,
  index,
  options,
  environment,
  renderer
) => {
  const diagram = environment.diagrams.get(index);

  if (!diagram) {
    return originalFence(
      tokens,
      index,
      options,
      environment,
      renderer
    );
  }

  return [
    '<figure class="engineering-diagram">',
    `<img src="${escape(diagram.url)}" alt="${escape(diagram.label)}">`,
    '<details>',
    `<summary>${escape(environment.labels.source)}</summary>`,
    `<pre><code>${escape(tokens[index].content)}</code></pre>`,
    '</details>',
    '</figure>'
  ].join('\n');
};

function rewriteReference(value, source, destination, image = false) {
  assert.equal(typeof value, 'string');

  const reference = value.trim();

  assert.ok(reference.length > 0, `Empty reference in ${source}`);

  if (reference.startsWith('#') && !image) {
    return reference;
  }

  if (/^https?:\/\//i.test(reference) && !image) {
    return reference;
  }

  if (/^mailto:/i.test(reference) && !image) {
    return reference;
  }

  assert.ok(
    !/^[a-z][a-z0-9+.-]*:/i.test(reference) &&
      !reference.startsWith('/') &&
      !reference.includes('\\'),
    `Unsupported reference in ${source}: ${reference}`
  );

  const match = /^([^?#]*)([?#].*)?$/.exec(reference);

  assert.ok(match, `Malformed reference in ${source}`);

  const decoded = decodeURIComponent(match[1]);

  assert.ok(
    !decoded.startsWith('/') && !decoded.includes('\\'),
    `Invalid local reference in ${source}`
  );

  const target = path.posix.normalize(
    path.posix.join(path.posix.dirname(source), decoded)
  );

  assert.ok(
    target !== '..' && !target.startsWith('../'),
    `Reference escapes publication: ${source}`
  );

  if (image) {
    assert.ok(
      assetRoutes.has(target),
      `Unapproved image: ${source} -> ${target}`
    );

    return relativeUrl(destination, target);
  }

  const route = routes.get(target) ??
    routes.get(path.posix.join(target, 'README.md')) ??
    (assetRoutes.has(target) ? target : undefined);

  assert.ok(
    route,
    `Unresolved portal link: ${source} -> ${target}`
  );

  return relativeUrl(destination, route) + (match[2] ?? '');
}

function sanitizeContent(html, source, destination) {
  return sanitizeHtml(html, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'div', 'p', 'span', 'br', 'hr',
      'a', 'img', 'strong', 'b', 'em', 'i',
      's', 'del', 'sub', 'sup', 'kbd',
      'ul', 'ol', 'li', 'blockquote',
      'pre', 'code', 'table', 'thead', 'tbody',
      'tr', 'th', 'td', 'figure', 'figcaption',
      'details', 'summary'
    ],
    allowedAttributes: {
      '*': ['class', 'id', 'align', 'title'],
      a: ['href', 'title'],
      img: ['src', 'alt', 'width', 'height'],
      ol: ['start'],
      th: ['colspan', 'rowspan', 'align'],
      td: ['colspan', 'rowspan', 'align']
    },
    allowedSchemes: ['https', 'http', 'mailto'],
    allowedSchemesByTag: {
      img: []
    },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.href !== undefined) {
          attribs.href = rewriteReference(
            attribs.href,
            source,
            destination
          );
        }

        return { tagName, attribs };
      },
      img: (tagName, attribs) => {
        assert.ok(attribs.src, `Image without src in ${source}`);

        attribs.src = rewriteReference(
          attribs.src,
          source,
          destination,
          true
        );

        attribs.alt ??= '';
        attribs.loading = 'lazy';
        attribs.decoding = 'async';

        return { tagName, attribs };
      }
    }
  });
}

function writeFile(directory, relativePath, content) {
  const target = path.join(directory, relativePath);

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function copyFile(directory, source, destination = source) {
  const target = path.join(directory, destination);

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, source), target);
}

function assignHeadingIds(tokens) {
  const used = new Set();

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];

    if (token.type !== 'heading_open') continue;

    const heading = tokens[index + 1]?.content ?? '';

    const base = heading
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';

    let id = base;
    let suffix = 1;

    while (used.has(id)) {
      id = `${base}-${suffix++}`;
    }

    used.add(id);
    token.attrSet('id', id);
  }
}

function renderDiagram(directory, scratch, token) {
  const number = diagramFiles.length + 1;

  const relativePath =
    `portal-assets/diagrams/diagram-${number}.svg`;

  const input = path.join(scratch, `diagram-${number}.mmd`);
  const target = path.join(directory, relativePath);

  fs.mkdirSync(path.dirname(target), { recursive: true });

  fs.writeFileSync(input, token.content, 'utf8');

  const packageRoot = path.join(
    root,
    'node_modules',
    '@mermaid-js',
    'mermaid-cli'
  );

  const manifest = JSON.parse(
    fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8')
  );

  const executable = path.resolve(
    packageRoot,
    typeof manifest.bin === 'string'
      ? manifest.bin
      : manifest.bin.mmdc
  );

  execFileSync(process.execPath, [
    executable,
    '-i', input,
    '-o', target
  ], {
    cwd: root,
    stdio: 'inherit',
    timeout: 120_000
  });

  const svg = fs.readFileSync(target, 'utf8');

  assert.ok(svg.includes('<svg'), 'Invalid Mermaid output');

  diagramFiles.push(relativePath);
  assetRoutes.add(relativePath);

  return relativePath;
}

function pageTitle(source, tokens = []) {
  if (source === 'LICENSE') {
    return 'Proprietary Materials Notice';
  }

  if (source.startsWith('README')) {
    return 'Creative Studio M&D';
  }

  if (source.includes('/creative-studio/overview.md')) {
    return 'Creative Studio M&D';
  }

  if (source.endsWith('/creative-studio/visual-system.md')) {
    return 'Visual System & Digital Identity';
  }

  if (source.endsWith('/creative-studio/dex-experience.md')) {
    return 'Dex - Interactive Engineering Experience';
  }

  if (source.includes('/engineering/overview.md')) {
    return {
      en: 'Engineering Standards',
      'pt-BR': 'Padrões de Engenharia',
      es: 'Estándares de Ingeniería'
    }[localeFor(source)];
  }

  const index = tokens.findIndex(
    (token) => token.type === 'heading_open'
  );

  if (index >= 0 && tokens[index + 1]?.content) {
    return tokens[index + 1].content;
  }

  return path.posix.basename(source, '.md');
}

const portalCatalog = [...routes].map(([source, route]) => ({
  source,
  route,
  locale: localeFor(source),
  title: pageTitle(
    source,
    source === 'LICENSE' ? [] : md.parse(read(source), {})
  )
}));

function layout(source, destination, title, body) {
  return renderLayout({
    source,
    destination,
    title,
    body,
    locale: localeFor(source),
    catalog: portalCatalog
  });
}

function build() {
  if (fs.existsSync(dist)) {
    const stat = fs.lstatSync(dist);

    assert.ok(
      stat.isDirectory() && !stat.isSymbolicLink(),
      'Unsafe build output directory'
    );
  } else {
    fs.mkdirSync(dist);
  }

  const staging = fs.mkdtempSync(path.join(dist, '.portal-'));
  const scratch = path.join(staging, '.scratch');

  fs.mkdirSync(scratch);

  try {
    for (const asset of brands) {
      copyFile(staging, asset);
    }

    copyFile(
      staging,
      'portal/styles.css',
      'portal-assets/styles.css'
    );

    copyFile(
      staging,
      'portal/search.mjs',
      'portal-assets/search.mjs'
    );

    const pages = [];
    const searchEntries = [];

    for (const [source, destination] of routes) {
      let content;
      let title;

      if (source === 'LICENSE') {
        title = pageTitle(source);

        content = `<h1>${escape(title)}</h1><pre class="license">${escape(read(source))}</pre>`;
      } else {
        const locale = localeFor(source);

        const environment = {
          labels: labels[locale],
          diagrams: new Map()
        };

        const tokens = md.parse(read(source), environment);

        assignHeadingIds(tokens);

        for (const [index, token] of tokens.entries()) {
          if (
            token.type === 'fence' &&
            token.info.trim() === 'mermaid'
          ) {
            const diagram = renderDiagram(
              staging,
              scratch,
              token
            );

            environment.diagrams.set(index, {
              url: relativeUrl(source, diagram),
              label: `${environment.labels.diagram} ${diagramFiles.length}`
            });
          }
        }

        title = pageTitle(source, tokens);

        const html = md.renderer.render(
          tokens,
          md.options,
          environment
        );

        content = sanitizeContent(
          html,
          source,
          destination
        );
      }

      assert.ok(content.trim(), `Empty page: ${source}`);

      searchEntries.push({
        source,
        route: destination,
        locale: localeFor(source),
        title,
        text: plainText(content)
      });

      writeFile(
        staging,
        destination,
        layout(source, destination, title, content)
      );

      pages.push({
        source,
        route: destination,
        locale: localeFor(source),
        title
      });

      console.log(`[PASS] Portal page: ${destination}`);
    }

    assert.equal(pages.length, 23);
    assert.equal(diagramFiles.length, 8);

    for (const locale of locales) {
      const destination = searchRoutes[locale];
      const title = ui[locale].search;

      const body = renderSearchBody(
        searchEntries,
        locale
      );

      writeFile(
        staging,
        destination,
        renderLayout({
          source: null,
          destination,
          title,
          body,
          locale,
          catalog: portalCatalog,
          isSearch: true
        })
      );

      pages.push({
        source: null,
        route: destination,
        locale,
        title
      });

      console.log(`[PASS] Search page: ${destination}`);
    }

    assert.equal(pages.length, 26);

    fs.rmSync(scratch, { recursive: true, force: true });

    const manifest = {
      kind: 'studio-md-documentation-portal',
      version: '2.0.0-alpha.1',
      pages,
      assets: brands,
      diagrams: diagramFiles,
      files: [
        ...pages.map((page) => page.route),
        ...brands,
        ...diagramFiles,
        'portal-assets/styles.css',
        'portal-assets/search.mjs'
      ]
    };

    finalizePortal(staging, manifest);

    for (const file of manifest.files) {
      const target = path.join(staging, file);

      assert.ok(
        fs.statSync(target).isFile() &&
          fs.statSync(target).size > 0,
        `Missing generated artifact: ${file}`
      );
    }

    writeFile(
      staging,
      'build-manifest.json',
      JSON.stringify(manifest, null, 2) + '\n'
    );

    if (fs.existsSync(output)) {
      const stat = fs.lstatSync(output);

      assert.ok(
        stat.isDirectory() && !stat.isSymbolicLink(),
        'Unsafe existing portal output'
      );

      const previous = JSON.parse(
        fs.readFileSync(
          path.join(output, 'build-manifest.json'),
          'utf8'
        )
      );

      assert.equal(
        previous.kind,
        manifest.kind,
        'Existing output was not generated by this portal'
      );

      fs.rmSync(output, { recursive: true, force: true });
    }

    fs.renameSync(staging, output);

    console.log('[PASS] 22 Markdown pages generated.');
    console.log('[PASS] Proprietary notice page generated.');
    console.log('[PASS] Eight official assets copied.');
    console.log('[PASS] Eight Mermaid diagrams exported.');
    console.log('[PASS] Portal output manifest generated.');
    console.log('[PASS] Static portal build complete.');

  } finally {
    if (fs.existsSync(staging)) {
      fs.rmSync(staging, { recursive: true, force: true });
    }
  }
}

try {
  build();
} catch (error) {
  console.error(`[FAIL] ${error.message}`);
  process.exitCode = 1;
}
