import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createConnection } from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { buildEditorialLocalProfileEnv, resolveEditorialLocalProfile } from './editorial-local-profile';

const services = {
  auth: 9099,
  firestore: 8085,
  ai: 12401,
  vite: 5174,
} as const;

const children: ChildProcess[] = [];

const loadLocalConfig = (env: NodeJS.ProcessEnv): void => {
  const configPath = env.EDITORIAL_AI_CONFIG || 'scripts/editorial-ai/config.local.env';
  if (!existsSync(configPath)) return;
  for (const line of readFileSync(configPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || env[match[1]] !== undefined) continue;
    env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
};

const npmInvocation = (args: string[]) => process.env.npm_execpath
  ? { command: process.execPath, args: [process.env.npm_execpath, ...args] }
  : { command: 'npm', args };

const isListening = (port: number): Promise<boolean> => new Promise((resolve) => {
  const socket = createConnection({ host: '127.0.0.1', port });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => { socket.destroy(); resolve(false); });
});

const waitForPort = async (port: number, timeoutMs = 30_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isListening(port)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Serviço local não ficou disponível na porta ${port}.`);
};

const waitForAiReady = async (apiKey: string, timeoutMs = 150_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const headers = { Authorization: `Bearer ${apiKey}` };
      const health = await fetch('http://127.0.0.1:12401/health', { headers, signal: AbortSignal.timeout(1_500) });
      const models = await fetch('http://127.0.0.1:12401/v1/models', { headers, signal: AbortSignal.timeout(1_500) });
      if (health.ok && models.ok && Array.isArray((await models.json() as { data?: unknown[] }).data)) return;
    } catch {
      // O processo ainda pode estar carregando o modelo; a próxima tentativa é segura.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('O supervisor de IA não confirmou disponibilidade do modelo no prazo configurado.');
};

const spawnNpm = (args: string[], env: NodeJS.ProcessEnv): ChildProcess => {
  const invocation = npmInvocation(args);
  const child = spawn(invocation.command, invocation.args, { env, stdio: 'inherit', shell: false });
  children.push(child);
  return child;
};

const runOneShot = (args: string[], env: NodeJS.ProcessEnv): Promise<void> => new Promise((resolve, reject) => {
  const invocation = npmInvocation(args);
  const child = spawn(invocation.command, invocation.args, { env, stdio: 'inherit', shell: false });
  child.once('error', reject);
  child.once('exit', (code) => code === 0 ? resolve() : reject(new Error(`Comando local encerrou com código ${code ?? 'desconhecido'}.`)));
});

const stopOwned = async (): Promise<void> => {
  for (const child of [...children].reverse()) {
    if (child.exitCode !== null) continue;
    child.kill('SIGTERM');
  }
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGKILL');
  }
};

const main = async (): Promise<void> => {
  const profile = resolveEditorialLocalProfile(process.argv.slice(2), process.env);
  const baseEnv = { ...process.env };
  loadLocalConfig(baseEnv);
  const { env, emulator } = buildEditorialLocalProfileEnv(profile, baseEnv);

  if (emulator) {
    for (const port of [services.auth, services.firestore] as const) {
      if (!(await isListening(port))) {
        spawnNpm(['run', 'emulator:start'], env);
        break;
      }
    }
    await Promise.all([waitForPort(services.auth), waitForPort(services.firestore)]);
    await runOneShot(['run', 'emulator:restore'], env);
  }

  const aiAlreadyRunning = await isListening(services.ai);
  if (!aiAlreadyRunning) {
    if (!env.EDITORIAL_AI_API_KEY) env.EDITORIAL_AI_API_KEY = randomBytes(32).toString('base64url');
    spawnNpm(['run', 'editorial:ai'], env);
    await waitForAiReady(env.EDITORIAL_AI_API_KEY, 150_000);
  }
  if (!(await isListening(services.vite))) {
    spawnNpm(['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(services.vite)], env);
    await waitForPort(services.vite);
  }
  process.stdout.write(`editorial-local: perfil ${profile}; ambiente disponível em http://127.0.0.1:5174\n`);
  await new Promise<void>((resolve) => {
    const finish = () => { void stopOwned().finally(resolve); };
    process.once('SIGINT', finish);
    process.once('SIGTERM', finish);
  });
};

main().catch(async (error) => {
  process.stderr.write(`editorial-local: ${error instanceof Error ? error.message : String(error)}\n`);
  await stopOwned();
  process.exitCode = 1;
});
