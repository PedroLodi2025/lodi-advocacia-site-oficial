import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, open, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateEditorialAiConfig, validateEditorialAiPaths, buildLlamaServerArgs, type EditorialAiConfig } from './config';

export type EditorialAiState = 'stopped' | 'starting' | 'ready' | 'stopping' | 'error';

export interface EditorialAiStatus {
  state: EditorialAiState;
  pid: number | null;
  port: number;
  host: string;
  error?: string;
  startedAt?: string;
}

interface ManagedChild {
  pid?: number;
  kill: (signal?: NodeJS.Signals) => boolean;
  on: (event: string, listener: (...args: any[]) => void) => unknown;
}

interface ManagerDependencies {
  spawnProcess?: (command: string, args: string[]) => ManagedChild;
  fetchImpl?: typeof fetch;
  portAvailable?: (host: string, port: number) => Promise<boolean>;
  sleep?: (milliseconds: number) => Promise<void>;
  now?: () => number;
}

interface RuntimeState {
  state: EditorialAiState;
  supervisorPid: number;
  childPid: number | null;
  host: string;
  port: number;
  startedAt?: string;
  error?: string;
}

export interface EditorialAiRuntimeRecord extends RuntimeState {}

const defaultPortAvailable = (host: string, port: number): Promise<boolean> => new Promise((resolve) => {
  const server = createServer();
  server.once('error', () => resolve(false));
  server.listen(port, host, () => server.close(() => resolve(true)));
});

const defaultSpawn = (command: string, args: string[]): ChildProcess => spawn(command, args, {
  shell: false,
  stdio: 'ignore',
});

const defaultSleep = (milliseconds: number): Promise<void> => new Promise((resolve) => {
  setTimeout(resolve, milliseconds);
});

const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);

export class EditorialAiManager {
  private state: EditorialAiState = 'stopped';
  private child: ManagedChild | null = null;
  private childExited = false;
  private childExitCode: number | null = null;
  private childExitSignal: string | null = null;
  private childError: string | undefined;
  private stopRequested = false;
  private lockHandle: Awaited<ReturnType<typeof open>> | null = null;
  private lockToken: string | null = null;
  private lastError: string | undefined;
  private startedAt: string | undefined;
  private readonly dependencies: Required<ManagerDependencies>;
  private readonly stoppedPromise: Promise<void>;
  private resolveStopped!: () => void;

  constructor(private readonly config: EditorialAiConfig, dependencies: ManagerDependencies = {}) {
    this.dependencies = {
      spawnProcess: dependencies.spawnProcess || defaultSpawn,
      fetchImpl: dependencies.fetchImpl || fetch,
      portAvailable: dependencies.portAvailable || defaultPortAvailable,
      sleep: dependencies.sleep || defaultSleep,
      now: dependencies.now || Date.now,
    };
    this.stoppedPromise = new Promise((resolve) => { this.resolveStopped = resolve; });
  }

  getStatus(): EditorialAiStatus {
    return {
      state: this.state,
      pid: this.child?.pid || null,
      port: this.config.port,
      host: this.config.host,
      ...(this.startedAt ? { startedAt: this.startedAt } : {}),
      ...(this.lastError ? { error: this.lastError } : {}),
    };
  }

  async checkAvailability(): Promise<{ available: boolean; reason?: string }> {
    try {
      validateEditorialAiConfig(this.config);
      await validateEditorialAiPaths(this.config);
      const available = await this.dependencies.portAvailable(this.config.host, this.config.port);
      return available ? { available: true } : { available: false, reason: 'A porta local já está ocupada.' };
    } catch (error) {
      return { available: false, reason: errorMessage(error) };
    }
  }

  async isReady(): Promise<boolean> {
    if (this.state !== 'ready') return false;
    return this.checkServerReady();
  }

  async start(): Promise<EditorialAiStatus> {
    if (this.state !== 'stopped' && this.state !== 'error') {
      throw new Error(`O gerenciador já está em estado ${this.state}.`);
    }
    validateEditorialAiConfig(this.config);
    await validateEditorialAiPaths(this.config);
    this.stopRequested = false;
    this.childExited = false;
    this.childExitCode = null;
    this.childExitSignal = null;
    this.childError = undefined;
    this.lastError = undefined;
    this.state = 'starting';
    let lockAcquired = false;
    try {
      await this.acquireLock();
      lockAcquired = true;
      if (!(await this.dependencies.portAvailable(this.config.host, this.config.port))) {
        throw new Error(`A porta ${this.config.port} já está ocupada; nenhum processo foi assumido.`);
      }

      const child = this.dependencies.spawnProcess(this.config.executablePath, buildLlamaServerArgs(this.config));
      this.child = child;
      this.startedAt = new Date(this.dependencies.now()).toISOString();
      child.on('error', (error: Error) => {
        this.childError = errorMessage(error);
        this.childExited = true;
      });
      child.on('exit', (code: number | null, signal: string | null) => {
        this.childExited = true;
        this.childExitCode = code;
        this.childExitSignal = signal;
        if (this.state !== 'stopping' && this.state !== 'stopped') {
          this.state = 'error';
          this.lastError = this.childError || `O processo filho encerrou inesperadamente${signal ? ` com ${signal}` : ''}.`;
          void this.writeRuntimeState();
          void this.releaseLock();
          this.resolveStopped();
        }
      });
      await this.writeRuntimeState();
      await this.waitForReady();
      this.state = 'ready';
      await this.writeRuntimeState();
      return this.getStatus();
    } catch (error) {
      this.lastError = errorMessage(error);
      this.state = this.stopRequested ? 'stopped' : 'error';
      if (lockAcquired) {
        await this.terminateOwnedChild();
        await this.removeRuntimeState();
        await this.releaseLock();
      } else {
        this.state = 'stopped';
      }
      this.resolveStopped();
      throw new Error(this.lastError);
    }
  }

  async stop(): Promise<EditorialAiStatus> {
    if (this.state === 'stopped') return this.getStatus();
    if (!this.lockHandle && !this.child) {
      this.state = 'stopped';
      return this.getStatus();
    }
    this.stopRequested = true;
    this.state = 'stopping';
    await this.writeRuntimeState();
    await this.terminateOwnedChild();
    this.child = null;
    this.state = 'stopped';
    await this.removeRuntimeState();
    await this.releaseLock();
    this.resolveStopped();
    return this.getStatus();
  }

  async waitForStop(): Promise<EditorialAiStatus> {
    await this.stoppedPromise;
    return this.getStatus();
  }

  private async waitForReady(): Promise<void> {
    const deadline = this.dependencies.now() + this.config.startupTimeoutMs;
    while (this.dependencies.now() < deadline) {
      if (this.stopRequested) throw new Error('Inicialização interrompida pelo operador.');
      if (this.childExited) throw new Error(this.childError || 'O processo filho encerrou antes de ficar pronto.');
      if (await this.checkServerReady()) return;
      await this.dependencies.sleep(this.config.healthIntervalMs);
    }
    throw new Error(`Timeout de inicialização após ${this.config.startupTimeoutMs} ms.`);
  }

  private async checkServerReady(): Promise<boolean> {
    try {
      const headers = this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : undefined;
      const health = await this.dependencies.fetchImpl(`http://${this.config.host}:${this.config.port}/health`, { headers, signal: AbortSignal.timeout(1_500) });
      if (!health.ok) return false;
      const models = await this.dependencies.fetchImpl(`http://${this.config.host}:${this.config.port}/v1/models`, { headers, signal: AbortSignal.timeout(1_500) });
      if (!models.ok) return false;
      const payload = await models.json() as { data?: unknown[] };
      return Array.isArray(payload.data) && payload.data.length > 0;
    } catch {
      return false;
    }
  }

  private async acquireLock(): Promise<void> {
    await mkdir(path.dirname(this.config.lockPath), { recursive: true });
    this.lockToken = `${process.pid}-${this.dependencies.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      this.lockHandle = await open(this.config.lockPath, 'wx');
      await this.lockHandle.writeFile(JSON.stringify({ pid: process.pid, token: this.lockToken }));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new Error('Já existe outra instância do gerenciador para esta porta.');
      }
      throw error;
    }
  }

  private async releaseLock(): Promise<void> {
    if (this.lockHandle) await this.lockHandle.close().catch(() => undefined);
    this.lockHandle = null;
    try {
      const content = await readFile(this.config.lockPath, 'utf8');
      if (this.lockToken && content.includes(this.lockToken)) await unlink(this.config.lockPath);
    } catch {
      // O lock pode já ter sido removido por uma recuperação autorizada de stale state.
    }
  }

  private async writeRuntimeState(): Promise<void> {
    const state: RuntimeState = {
      state: this.state,
      supervisorPid: this.config.supervisorPid || process.pid,
      childPid: this.child?.pid || null,
      host: this.config.host,
      port: this.config.port,
      ...(this.startedAt ? { startedAt: this.startedAt } : {}),
      ...(this.lastError ? { error: this.lastError } : {}),
    };
    await mkdir(path.dirname(this.config.statePath), { recursive: true });
    await writeFile(this.config.statePath, JSON.stringify(state, null, 2), { mode: 0o600 });
  }

  private async removeRuntimeState(): Promise<void> {
    await unlink(this.config.statePath).catch(() => undefined);
  }

  private async terminateOwnedChild(): Promise<void> {
    const child = this.child;
    if (!child || this.childExited) return;
    child.kill('SIGTERM');
    const deadline = this.dependencies.now() + this.config.shutdownTimeoutMs;
    while (!this.childExited && this.dependencies.now() < deadline) {
      await this.dependencies.sleep(50);
    }
    if (!this.childExited) child.kill('SIGKILL');
  }
}

export const readEditorialAiRuntimeState = async (statePath: string): Promise<EditorialAiStatus | null> => {
  try {
    const state = JSON.parse(await readFile(statePath, 'utf8')) as RuntimeState;
    return {
      state: state.state,
      pid: state.childPid,
      port: state.port,
      host: state.host,
      ...(state.startedAt ? { startedAt: state.startedAt } : {}),
      ...(state.error ? { error: state.error } : {}),
    };
  } catch {
    return null;
  }
};

export const readEditorialAiRuntimeRecord = async (statePath: string): Promise<EditorialAiRuntimeRecord | null> => {
  try {
    return JSON.parse(await readFile(statePath, 'utf8')) as EditorialAiRuntimeRecord;
  } catch {
    return null;
  }
};
