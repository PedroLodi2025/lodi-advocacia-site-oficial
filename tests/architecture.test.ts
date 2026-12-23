/**
 * S2-C — Guarda de regressão arquitetural.
 *
 * Valida que a simplificação para aplicação estática (React + Vite + Firebase)
 * não seja desfeita por reintrodução acidental de infraestrutura legada.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

const readJson = (relativePath: string) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));

const packageJson = readJson('package.json');

const LEGACY_PACKAGES = [
  'express',
  'express-session',
  'memorystore',
  'passport',
  'passport-local',
  'multer',
  'sharp',
  'bcrypt',
  'drizzle-orm',
  'drizzle-zod',
  '@neondatabase/serverless',
  'connect-pg-simple',
  'connect-session-file',
  'ws',
  'zod-validation-error',
];

const FORBIDDEN_IMPORT_PREFIXES = [
  'express',
  'express-session',
  'memorystore',
  'passport',
  'multer',
  'sharp',
  'bcrypt',
  'drizzle-orm',
  'drizzle-zod',
  '@neondatabase/serverless',
  'connect-pg-simple',
  'connect-session-file',
];

function walk(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

describe('S2-C — Arquitetura estática consolidada', () => {
  it('A1. Scripts oficiais de desenvolvimento, build e testes estão disponíveis', () => {
    const scripts = packageJson.scripts ?? {};
    for (const name of [
      'dev',
      'build',
      'preview',
      'emulator:start',
      'emulator:restore',
      'check',
      'test',
      'test:deterministic',
      'test:auth',
      'test:rules',
      'check:worker',
      'test:worker',
      'test:media',
      'test:media-security',
      'test:legal',
      'test:navigation',
      'test:editorial-editor',
      'test:editorial-ai',
      'test:editorial-ai-local',
      'test:editorial-preview',
      'test:editorial-media',
      'test:preview',
    ]) {
      assert.strictEqual(typeof scripts[name], 'string', `script ausente: ${name}`);
    }

    assert.strictEqual(scripts.dev, 'vite');
    assert.strictEqual(scripts.build, 'vite build');
    assert.strictEqual(scripts.preview, 'vite preview');
    assert.strictEqual(scripts['emulator:start'], 'bash scripts/start-local-editorial.sh');
    assert.strictEqual(scripts['emulator:restore'], 'node scripts/restore-local-editorial.mjs');
    assert.strictEqual(scripts.check, 'tsc');
    assert.strictEqual(
      scripts.test,
      'npm run test:deterministic && npm run test:auth && npm run test:arch && npm run test:content && npm run test:legal && npm run test:navigation && npm run test:editorial && npm run test:editorial-ai && npm run test:editorial-ai-local && npm run test:editorial-editor && npm run test:editorial-preview && npm run test:editorial-media && npm run test:media && npm run test:media-security && npm run test:worker && npm run test:preview',
    );
  });

  it('A1b. Emuladores manual e automatizado possuem projetos, portas e restauração isolados', () => {
    const testConfig = readJson('firebase.test.json');
    const testScript = fs.readFileSync(path.join(root, 'scripts/test-rules.sh'), 'utf8');
    const restoreScript = fs.readFileSync(path.join(root, 'scripts/restore-local-editorial.mjs'), 'utf8');

    assert.strictEqual(testConfig.emulators.firestore.port, 18085);
    assert.strictEqual(testConfig.emulators.firestore.host, '127.0.0.1');
    assert.match(testScript, /demo-lodi-advocacia-tests/);
    assert.match(testScript, /firebase\.test\.json/);
    assert.match(testScript, /FIRESTORE_RULES_TEST_PORT/);
    assert.match(restoreScript, /demo-lodi-advocacia/);
    assert.match(restoreScript, /127\.0\.0\.1/);
    assert.doesNotMatch(restoreScript, /clearFirestore|deleteAll|deleteCollection/);
  });

  it('A2. Scripts legados de backend foram removidos', () => {
    const scripts = packageJson.scripts ?? {};
    for (const legacy of ['start', 'db:push']) {
      assert.strictEqual(scripts[legacy], undefined, `script legado remanescente: ${legacy}`);
    }
    assert.ok(!String(scripts.build).includes('esbuild'), 'build não deve empacotar backend');
    assert.ok(!String(scripts.build).includes('server/'), 'build não deve referenciar server/');
  });

  it('A3. Nenhuma dependência legada de backend permanece declarada', () => {
    const declared = {
      ...(packageJson.dependencies ?? {}),
      ...(packageJson.devDependencies ?? {}),
      ...(packageJson.optionalDependencies ?? {}),
    };
    for (const legacy of LEGACY_PACKAGES) {
      assert.strictEqual(declared[legacy], undefined, `dependência legada remanescente: ${legacy}`);
    }
  });

  it('A4. Dependências essenciais da arquitetura estática foram preservadas', () => {
    const deps = packageJson.dependencies ?? {};
    for (const required of ['react', 'react-dom', 'wouter', 'firebase']) {
      assert.strictEqual(typeof deps[required], 'string', `dependência ausente: ${required}`);
    }

    const devDeps = packageJson.devDependencies ?? {};
    for (const required of [
      'typescript',
      'vite',
      '@vitejs/plugin-react',
      'tailwindcss',
      'tsx',
      '@firebase/rules-unit-testing',
      'jsdom',
      '@testing-library/react',
      'firebase-tools',
    ]) {
      assert.strictEqual(typeof devDeps[required], 'string', `devDependency ausente: ${required}`);
    }
  });

  it('A5. O frontend não importa módulos do backend legado', () => {
    const files = walk(path.join(root, 'client', 'src'));
    const violations: string[] = [];

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const specifiers = [...source.matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)].map(
        (match) => match[1],
      );
      for (const specifier of specifiers) {
        const isForbidden = FORBIDDEN_IMPORT_PREFIXES.some(
          (prefix) => specifier === prefix || specifier.startsWith(`${prefix}/`),
        );
        if (isForbidden) {
          violations.push(`${path.relative(root, file)} -> ${specifier}`);
        }
      }
    }

    assert.deepStrictEqual(violations, [], `importações legadas encontradas:\n${violations.join('\n')}`);
  });

  it('A6. Fallback SPA está configurado para Cloudflare Pages', () => {
    const redirectsPath = path.join(root, 'client', 'public', '_redirects');
    assert.strictEqual(fs.existsSync(redirectsPath), true, '_redirects deve existir em client/public');

    const content = fs.readFileSync(redirectsPath, 'utf8');
    assert.match(content, /^\/\* \/index\.html 200$/m, 'deve haver fallback /* -> /index.html 200');
  });

  it('A7. Arquitetura de segurança homologada foi preservada', () => {
    for (const relativePath of [
      'firestore.rules',
      'firebase.json',
      '.firebaserc',
      'client/src/hooks/useAuth.tsx',
      'client/src/components/ProtectedRoute.tsx',
      'client/src/lib/authConfig.ts',
      'client/src/lib/firebase.ts',
      'tests/security.test.ts',
      'tests/auth-state.test.ts',
      'tests/firestore-rules.emulator.test.ts',
      'docs/S2-B-FIX-seguranca.md',
    ]) {
      assert.strictEqual(
        fs.existsSync(path.join(root, relativePath)),
        true,
        `artefato de segurança ausente: ${relativePath}`,
      );
    }
  });

  it('A8. Lockfile está consistente com o package.json', () => {
    const lock = readJson('package-lock.json');
    assert.strictEqual(lock.name, packageJson.name);
    assert.deepStrictEqual(lock.packages[''].dependencies, packageJson.dependencies);
    assert.deepStrictEqual(lock.packages[''].devDependencies, packageJson.devDependencies);
  });

  it('A9. Diretórios legados foram removidos do workspace', () => {
    for (const legacyDir of ['server', 'shared', 'static']) {
      assert.strictEqual(
        fs.existsSync(path.join(root, legacyDir)),
        false,
        `diretório legado remanescente: ${legacyDir}`,
      );
    }
  });
});
