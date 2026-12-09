import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  existsSync,
  lstatSync,
  realpathSync,
  mkdirSync,
  mkdtempSync,
  copyFileSync,
  rmSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const rootReal = realpathSync(root);

const readJson = (relativePath) =>
  JSON.parse(readFileSync(path.join(root, relativePath), 'utf8'));

const allowlist = readJson('config/publication-allowlist.json');
const brandManifest = readJson('config/brand-integrity.json');

const allowed = new Set(allowlist);

const pass = (message) => console.log(`[PASS] ${message}`);

function run(command, args) {
  execFileSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    timeout: 600_000
  });
}

function resolveApprovedFile(relativePath) {
  assert(
    typeof relativePath === 'string' &&
      !path.isAbsolute(relativePath) &&
      !relativePath.includes('\\') &&
      !relativePath.split('/').includes('..'),
    `Invalid publication path: ${relativePath}`
  );

  const absolutePath = path.resolve(root, relativePath);

  assert(existsSync(absolutePath), `Missing file: ${relativePath}`);

  const stat = lstatSync(absolutePath);

  assert(
    stat.isFile() && !stat.isSymbolicLink(),
    `Unexpected file type: ${relativePath}`
  );

  const relativeReal = path.relative(
    rootReal,
    realpathSync(absolutePath)
  );

  assert(
    relativeReal !== '..' &&
      !relativeReal.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relativeReal),
    `File escapes repository: ${relativePath}`
  );

  return absolutePath;
}

function gitInventory() {
  const output = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024
    }
  );

  return [...new Set(output.split('\0').filter(Boolean))];
}

function validateInventory() {
  const inventory = gitInventory();
  const actual = new Set(inventory);

  assert.equal(
    allowed.size,
    allowlist.length,
    'Duplicate publication allowlist paths'
  );

  for (const relativePath of inventory) {
    assert(
      allowed.has(relativePath),
      `Unauthorized publication path: ${relativePath}`
    );

    resolveApprovedFile(relativePath);
  }

  for (const relativePath of allowed) {
    assert(
      actual.has(relativePath),
      `Required publication file absent or ignored: ${relativePath}`
    );

    resolveApprovedFile(relativePath);
  }

  pass(`${inventory.length} approved publication files.`);
}

function validateBranding() {
  assert.equal(
    Object.keys(brandManifest).length,
    8,
    'Unexpected brand manifest size'
  );

  for (const [relativePath, expectedHash] of Object.entries(brandManifest)) {
    assert(allowed.has(relativePath), 'Unapproved brand asset');

    const actualHash = createHash('sha256')
      .update(readFileSync(resolveApprovedFile(relativePath)))
      .digest('hex');

    assert.equal(
      actualHash,
      expectedHash,
      `Brand integrity mismatch: ${relativePath}`
    );
  }

  pass('Eight official brand asset hashes verified.');
}

const markdownFiles = allowlist.filter((file) => file.endsWith('.md'));

function validateMarkdownReferences() {
  let referenceCount = 0;

  for (const relativePath of markdownFiles) {
    const buffer = readFileSync(resolveApprovedFile(relativePath));

    assert(
      !(buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf),
      `Unexpected UTF-8 BOM: ${relativePath}`
    );

    const content = new TextDecoder('utf-8', {
      fatal: true
    }).decode(buffer);

    assert(!content.includes('\r'), `Non-LF line endings: ${relativePath}`);

    const references = content.matchAll(
      /(?:src="|href="|\]\()(\.{1,2}\/[^")\s]+)/g
    );

    for (const reference of references) {
      const target = reference[1].split('#')[0];

      const resolved = path.posix.normalize(
        path.posix.join(path.posix.dirname(relativePath), target)
      );

      assert(
        allowed.has(resolved),
        `Broken or unauthorized reference: ${relativePath} -> ${target}`
      );

      resolveApprovedFile(resolved);

      referenceCount++;
    }
  }

  pass(`${markdownFiles.length} Markdown documents validated.`);
  pass(`${referenceCount} supported local references validated.`);
}

function validateLanguages() {
  const required = [
    'README.md',
    'README.pt-BR.md',
    'README.es.md',
    'docs/i18n/pt-BR/engineering/overview.md',
    'docs/i18n/es/engineering/overview.md',
    'docs/i18n/pt-BR/products/creative-studio/overview.md',
    'docs/i18n/es/products/creative-studio/overview.md'
  ];

  for (const relativePath of required) {
    resolveApprovedFile(relativePath);
  }

  const entries = required.slice(0, 3);

  for (const entry of entries) {
    const content = readFileSync(resolveApprovedFile(entry), 'utf8');

    for (const target of entries.filter((item) => item !== entry)) {
      assert(
        content.includes(`./${target}`),
        `Missing language navigation: ${entry} -> ${target}`
      );
    }
  }

  pass('EN, PT-BR and ES language entries verified.');
}

function validateMermaid() {
  const directory = mkdtempSync(path.join(tmpdir(), 'studio-md-mermaid-'));

  let count = 0;

  try {
    const packageRoot = path.join(
      root,
      'node_modules',
      '@mermaid-js',
      'mermaid-cli'
    );

    const manifest = JSON.parse(
      readFileSync(path.join(packageRoot, 'package.json'), 'utf8')
    );

    const executable = path.resolve(
      packageRoot,
      typeof manifest.bin === 'string'
        ? manifest.bin
        : manifest.bin.mmdc
    );

    for (const relativePath of markdownFiles) {
      const content = readFileSync(resolveApprovedFile(relativePath), 'utf8');

      const diagrams = content.matchAll(
        /^```mermaid[ \t]*\n([\s\S]*?)^```[ \t]*$/gm
      );

      for (const diagram of diagrams) {
        count++;

        const input = path.join(directory, `diagram-${count}.mmd`);
        const output = path.join(directory, `diagram-${count}.svg`);

        writeFileSync(input, diagram[1], 'utf8');

        run(process.execPath, [
          executable,
          '-i', input,
          '-o', output
        ]);

        assert(
          existsSync(output) &&
            readFileSync(output, 'utf8').includes('<svg'),
          `Mermaid output unavailable: ${relativePath}`
        );

        pass(`Mermaid diagram ${count}: ${relativePath}`);
      }
    }

    assert(count >= 8, 'Expected diagram baseline not found');

    pass(`${count} Mermaid diagrams rendered successfully.`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function validateSecrets() {
  const snapshot = mkdtempSync(
    path.join(tmpdir(), 'studio-md-publication-')
  );

  const image =
    'ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:b109bc5f8f76a38196a3e413704fc5b9e3c32360bce4e4b603bd6f45b3721dbb';

  try {
    // Scan only explicitly approved publication files.

    for (const relativePath of allowed) {
      const target = path.join(snapshot, relativePath);

      mkdirSync(path.dirname(target), { recursive: true });

      copyFileSync(resolveApprovedFile(relativePath), target);
    }

    run('docker', [
      'run',
      '--rm',
      '--network', 'none',
      '--mount', `type=bind,source=${snapshot},target=/publication,readonly`,
      image,
      'dir',
      '--redact=100',
      '--no-banner',
      '/publication'
    ]);

    pass('Publication snapshot secret scan passed.');

    // Inspect existing Git history independently.

    run('docker', [
      'run',
      '--rm',
      '--network', 'none',
      '--env', 'GIT_CONFIG_COUNT=1',
      '--env', 'GIT_CONFIG_KEY_0=safe.directory',
      '--env', 'GIT_CONFIG_VALUE_0=/repository',
      '--mount', `type=bind,source=${root},target=/repository,readonly`,
      image,
      'git',
      '--redact=100',
      '--no-banner',
      '--log-opts=--all',
      '/repository'
    ]);

    pass('Existing Git history secret scan passed.');
  } finally {
    rmSync(snapshot, { recursive: true, force: true });
  }
}

try {
  validateInventory();
  validateBranding();
  validateMarkdownReferences();
  validateLanguages();

  if (process.argv.includes('--mermaid')) {
    validateMermaid();
  }

  if (process.argv.includes('--secrets')) {
    validateSecrets();
  }

  pass('Documentation integrity validation complete.');
} catch (error) {
  console.error(`[FAIL] ${error.message}`);
  process.exitCode = 1;
}
