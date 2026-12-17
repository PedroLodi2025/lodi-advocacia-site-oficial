import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { createEditorialAiConfig, type EditorialAiConfig } from './config';
import { EditorialAiManager, readEditorialAiRuntimeRecord, readEditorialAiRuntimeState } from './manager';

const parseArgs = (args: string[]): { command: string; configPath?: string } => {
  const command = args[0] && !args[0].startsWith('-') ? args[0] : 'start';
  const configIndex = args.indexOf('--config');
  return { command, configPath: configIndex >= 0 ? args[configIndex + 1] : process.env.EDITORIAL_AI_CONFIG };
};

const loadConfigFile = (configPath: string | undefined): void => {
  if (!configPath || !existsSync(configPath)) return;
  for (const line of readFileSync(configPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || match[1].startsWith('#')) continue;
    const value = match[2].replace(/^['"]|['"]$/g, '');
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
};

const createManager = (): { manager: EditorialAiManager; config: EditorialAiConfig } => {
  const config = createEditorialAiConfig();
  return { manager: new EditorialAiManager(config), config };
};

const stopSupervisor = async (manager: EditorialAiManager, signal: string): Promise<void> => {
  process.stderr.write(`editorial-ai: encerrando por ${signal}.\n`);
  await manager.stop();
};

const main = async (): Promise<void> => {
  const { command, configPath } = parseArgs(process.argv.slice(2));
  loadConfigFile(configPath);
  const { manager, config } = createManager();

  if (command === 'check') {
    const result = await manager.checkAvailability();
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.available) process.exitCode = 1;
    return;
  }

  if (command === 'status') {
    const status = await readEditorialAiRuntimeState(config.statePath);
    process.stdout.write(`${JSON.stringify(status || { state: 'stopped', pid: null, host: config.host, port: config.port })}\n`);
    return;
  }

  if (command === 'stop') {
    const runtime = await readEditorialAiRuntimeRecord(config.statePath);
    if (!runtime?.supervisorPid) {
      process.stdout.write('editorial-ai: nenhum processo gerenciado encontrado.\n');
      return;
    }
    let commandLine = '';
    try { commandLine = readFileSync(`/proc/${runtime.supervisorPid}/cmdline`, 'utf8'); } catch { /* stale state */ }
    if (!commandLine.includes('editorial-ai/cli')) {
      throw new Error('O estado não identifica um supervisor editorial ativo; nenhum processo externo foi encerrado.');
    }
    process.kill(runtime.supervisorPid, 'SIGTERM');
    process.stdout.write(`editorial-ai: SIGTERM enviado ao supervisor ${runtime.supervisorPid}.\n`);
    return;
  }

  if (command !== 'start') throw new Error(`Comando desconhecido: ${command}`);

  const onSignal = (signal: NodeJS.Signals) => { void stopSupervisor(manager, signal); };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  const status = await manager.start();
  process.stdout.write(`editorial-ai: ready pid=${status.pid} host=${status.host} port=${status.port}\n`);
  await manager.waitForStop();
  if (manager.getStatus().state === 'error') process.exitCode = 1;
};

main().catch((error: unknown) => {
  process.stderr.write(`editorial-ai: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
