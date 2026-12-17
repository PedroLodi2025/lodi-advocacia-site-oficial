import os from 'node:os';
import path from 'node:path';
import { access, constants, stat } from 'node:fs/promises';

export type EditorialAiReasoning = 'off';

export interface EditorialAiConfig {
  executablePath: string;
  modelPath: string;
  host: '127.0.0.1';
  port: number;
  contextSize: number;
  parallel: number;
  gpuLayers: number;
  reasoning: EditorialAiReasoning;
  webUi: false;
  apiKey?: string;
  startupTimeoutMs: number;
  healthIntervalMs: number;
  shutdownTimeoutMs: number;
  lockPath: string;
  statePath: string;
  supervisorPid?: number;
}

export class EditorialAiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EditorialAiConfigError';
  }
}

const readInteger = (env: NodeJS.ProcessEnv, key: string, fallback: number): number => {
  const raw = env[key];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new EditorialAiConfigError(`${key} deve ser um número inteiro.`);
  }
  return value;
};

const runtimePath = (port: number, env: NodeJS.ProcessEnv): string =>
  env.EDITORIAL_AI_RUNTIME_DIR || path.join(os.tmpdir(), `lodi-editorial-ai-${port}`);

export const createEditorialAiConfig = (env: NodeJS.ProcessEnv = process.env): EditorialAiConfig => {
  const port = readInteger(env, 'EDITORIAL_AI_PORT', 12401);
  const runtimeDir = runtimePath(port, env);

  return {
    executablePath: env.EDITORIAL_AI_EXECUTABLE || '',
    modelPath: env.EDITORIAL_AI_MODEL || '',
    host: '127.0.0.1',
    port,
    contextSize: readInteger(env, 'EDITORIAL_AI_CONTEXT', 4096),
    parallel: readInteger(env, 'EDITORIAL_AI_PARALLEL', 1),
    gpuLayers: readInteger(env, 'EDITORIAL_AI_GPU_LAYERS', 999),
    reasoning: 'off',
    webUi: false,
    apiKey: env.EDITORIAL_AI_API_KEY || undefined,
    startupTimeoutMs: readInteger(env, 'EDITORIAL_AI_STARTUP_TIMEOUT_MS', 120_000),
    healthIntervalMs: readInteger(env, 'EDITORIAL_AI_HEALTH_INTERVAL_MS', 500),
    shutdownTimeoutMs: readInteger(env, 'EDITORIAL_AI_SHUTDOWN_TIMEOUT_MS', 10_000),
    lockPath: env.EDITORIAL_AI_LOCK_PATH || path.join(runtimeDir, 'manager.lock'),
    statePath: env.EDITORIAL_AI_STATE_PATH || path.join(runtimeDir, 'state.json'),
  };
};

export const validateEditorialAiConfig = (config: EditorialAiConfig): void => {
  if (config.host !== '127.0.0.1') {
    throw new EditorialAiConfigError('O gerenciador aceita somente o loopback IPv4 127.0.0.1.');
  }
  if (!config.executablePath) {
    throw new EditorialAiConfigError('Defina EDITORIAL_AI_EXECUTABLE com o caminho de llama-server.');
  }
  if (!config.modelPath) {
    throw new EditorialAiConfigError('Defina EDITORIAL_AI_MODEL com o caminho do modelo GGUF.');
  }
  if (!Number.isInteger(config.port) || config.port < 1024 || config.port > 65_535) {
    throw new EditorialAiConfigError('EDITORIAL_AI_PORT deve estar entre 1024 e 65535.');
  }
  if (!Number.isInteger(config.contextSize) || config.contextSize < 512) {
    throw new EditorialAiConfigError('EDITORIAL_AI_CONTEXT deve ser pelo menos 512.');
  }
  if (!Number.isInteger(config.parallel) || config.parallel < 1) {
    throw new EditorialAiConfigError('EDITORIAL_AI_PARALLEL deve ser pelo menos 1.');
  }
  if (!Number.isInteger(config.gpuLayers) || config.gpuLayers < 0) {
    throw new EditorialAiConfigError('EDITORIAL_AI_GPU_LAYERS deve ser um inteiro não negativo.');
  }
  if (config.reasoning !== 'off') {
    throw new EditorialAiConfigError('O gerenciador local deve iniciar com raciocínio desativado.');
  }
  if (config.webUi !== false) {
    throw new EditorialAiConfigError('A WebUI deve permanecer desativada.');
  }
  if (!Number.isInteger(config.startupTimeoutMs) || config.startupTimeoutMs < 1_000) {
    throw new EditorialAiConfigError('O timeout de inicialização deve ser de pelo menos 1000 ms.');
  }
  if (!Number.isInteger(config.healthIntervalMs) || config.healthIntervalMs < 50) {
    throw new EditorialAiConfigError('O intervalo de verificação deve ser de pelo menos 50 ms.');
  }
  if (!Number.isInteger(config.shutdownTimeoutMs) || config.shutdownTimeoutMs < 100) {
    throw new EditorialAiConfigError('O timeout de encerramento deve ser de pelo menos 100 ms.');
  }
};

export const validateEditorialAiPaths = async (config: EditorialAiConfig): Promise<void> => {
  try {
    const executable = await stat(config.executablePath);
    if (!executable.isFile()) throw new Error('o executável não é um arquivo regular');
    await access(config.executablePath, constants.X_OK);
  } catch {
    throw new EditorialAiConfigError(`Executável llama-server inválido ou inacessível: ${config.executablePath}`);
  }
  try {
    const model = await stat(config.modelPath);
    if (!model.isFile()) throw new Error('o modelo não é um arquivo regular');
    await access(config.modelPath, constants.R_OK);
    if (/mmproj/i.test(path.basename(config.modelPath))) {
      throw new Error('projetor multimodal não é aceito nesta etapa');
    }
  } catch {
    throw new EditorialAiConfigError(`Modelo GGUF inválido ou inacessível: ${config.modelPath}`);
  }
};

export const buildLlamaServerArgs = (config: EditorialAiConfig): string[] => [
  '--model', config.modelPath,
  '--host', config.host,
  '--port', String(config.port),
  '--ctx-size', String(config.contextSize),
  '--parallel', String(config.parallel),
  '--n-gpu-layers', String(config.gpuLayers),
  '--no-webui',
  '--jinja',
  '--reasoning', config.reasoning,
  ...(config.apiKey ? ['--api-key', config.apiKey] : []),
  '--log-disable',
];
