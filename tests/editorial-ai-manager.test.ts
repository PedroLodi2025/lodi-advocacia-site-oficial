import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn as realSpawn, type ChildProcess } from 'node:child_process';
import { createEditorialAiConfig, validateEditorialAiConfig, validateEditorialAiPaths, buildLlamaServerArgs } from '../scripts/editorial-ai/config';
import { EditorialAiManager } from '../scripts/editorial-ai/manager';

class FakeChild extends EventEmitter {
  pid = 40_001;
  signals: string[] = [];
  exitOnTerm = true;

  kill(signal = 'SIGTERM'): boolean {
    this.signals.push(signal);
    if (this.exitOnTerm) queueMicrotask(() => this.emit('exit', 0, signal));
    return true;
  }
}

const fixture = () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'editorial-ai-test-'));
  const executable = path.join(directory, 'llama-server-simulado');
  const model = path.join(directory, 'gemma-4-12B-it-QAT-Q4_0.gguf');
  writeFileSync(executable, '#!/bin/sh\n');
  chmodSync(executable, 0o755);
  writeFileSync(model, 'GGUF synthetic fixture');
  const config = createEditorialAiConfig({
    EDITORIAL_AI_EXECUTABLE: executable,
    EDITORIAL_AI_MODEL: model,
    EDITORIAL_AI_PORT: '12491',
    EDITORIAL_AI_RUNTIME_DIR: directory,
    EDITORIAL_AI_STARTUP_TIMEOUT_MS: '1000',
    EDITORIAL_AI_HEALTH_INTERVAL_MS: '50',
    EDITORIAL_AI_SHUTDOWN_TIMEOUT_MS: '200',
  });
  return { directory, config };
};

const readyFetch = async (): Promise<Response> => ({
  ok: true,
  status: 200,
  json: async () => ({ data: [{ id: 'synthetic-model' }] }),
} as Response);

const notReadyFetch = async (): Promise<Response> => ({ ok: false, status: 503 } as Response);

const dependencies = (child: FakeChild, fetchImpl = readyFetch, portAvailable = async () => true) => ({
  spawnProcess: () => child,
  fetchImpl,
  portAvailable,
  sleep: async (milliseconds: number) => { await new Promise((resolve) => setTimeout(resolve, Math.min(milliseconds, 1))); },
});

describe('S6-D-F1-C — gerenciador local do ciclo de vida da IA', () => {
  it('valida a configuração homologada sem aceitar rede externa ou projetor multimodal', async () => {
    const { directory, config } = fixture();
    try {
      validateEditorialAiConfig(config);
      await validateEditorialAiPaths(config);
      assert.deepEqual(buildLlamaServerArgs(config), [
        '--model', config.modelPath, '--host', '127.0.0.1', '--port', '12491',
        '--ctx-size', '4096', '--parallel', '1', '--n-gpu-layers', '999',
        '--no-webui', '--jinja', '--reasoning', 'off', '--log-disable',
      ]);
      assert.throws(() => validateEditorialAiConfig({ ...config, host: '0.0.0.0' as '127.0.0.1' }), /loopback IPv4/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('inicia somente após health e models, e encerra apenas o filho próprio', async () => {
    const { directory, config } = fixture();
    const child = new FakeChild();
    const manager = new EditorialAiManager(config, dependencies(child));
    try {
      assert.equal((await manager.start()).state, 'ready');
      assert.equal(await manager.isReady(), true);
      assert.equal(manager.getStatus().pid, child.pid);
      await manager.stop();
      assert.deepEqual(child.signals, ['SIGTERM']);
      assert.equal(manager.getStatus().state, 'stopped');
    } finally {
      await manager.stop();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('rejeita executável/modelo inexistentes e porta ocupada sem assumir processo externo', async () => {
    const { directory, config } = fixture();
    try {
      const missing = { ...config, executablePath: path.join(directory, 'missing') };
      const missingManager = new EditorialAiManager(missing, { portAvailable: async () => true });
      assert.equal((await missingManager.checkAvailability()).available, false);

      let spawned = false;
      const busy = new EditorialAiManager(config, {
        spawnProcess: () => { spawned = true; return new FakeChild(); },
        portAvailable: async () => false,
      });
      await assert.rejects(busy.start(), /porta 12491 já está ocupada/);
      assert.equal(spawned, false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('impede instâncias duplicadas pelo lock, inclusive com gerenciadores concorrentes', async () => {
    const { directory, config } = fixture();
    const first = new FakeChild();
    const second = new FakeChild();
    const managerA = new EditorialAiManager(config, dependencies(first));
    const managerB = new EditorialAiManager(config, dependencies(second));
    try {
      await managerA.start();
      await assert.rejects(managerB.start(), /outra instância/);
      assert.equal(second.signals.length, 0);
      await managerA.stop();
    } finally {
      await managerA.stop();
      await managerB.stop();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('trata timeout, falha do filho e encerramento durante a inicialização', async () => {
    const firstFixture = fixture();
    const timeoutChild = new FakeChild();
    timeoutChild.exitOnTerm = false;
    const timeoutManager = new EditorialAiManager(firstFixture.config, dependencies(timeoutChild, notReadyFetch));
    try {
      await assert.rejects(timeoutManager.start(), /Timeout de inicialização/);
      assert.deepEqual(timeoutChild.signals, ['SIGTERM', 'SIGKILL']);
    } finally {
      await timeoutManager.stop();
      rmSync(firstFixture.directory, { recursive: true, force: true });
    }

    const secondFixture = fixture();
    const failedChild = new FakeChild();
    const failedManager = new EditorialAiManager(secondFixture.config, {
      ...dependencies(failedChild, notReadyFetch),
      sleep: async () => { queueMicrotask(() => failedChild.emit('exit', 1, null)); },
    });
    try {
      await assert.rejects(failedManager.start(), /encerrou antes de ficar pronto/);
    } finally {
      await failedManager.stop();
      rmSync(secondFixture.directory, { recursive: true, force: true });
    }

    const thirdFixture = fixture();
    const stoppingChild = new FakeChild();
    const stoppingManager = new EditorialAiManager(thirdFixture.config, dependencies(stoppingChild, notReadyFetch));
    try {
      const start = stoppingManager.start();
      const stoppedStart = assert.rejects(start, /interrompida pelo operador/);
      await new Promise((resolve) => setTimeout(resolve, 2));
      await stoppingManager.stop();
      await stoppedStart;
    } finally {
      await stoppingManager.stop();
      rmSync(thirdFixture.directory, { recursive: true, force: true });
    }
  });

  it('não encerra um processo externo ao supervisionar o filho experimental', async () => {
    const { directory, config } = fixture();
    const external = realSpawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { stdio: 'ignore' });
    const child = new FakeChild();
    const manager = new EditorialAiManager(config, dependencies(child));
    try {
      await manager.start();
      await manager.stop();
      assert.doesNotThrow(() => process.kill(external.pid!, 0));
    } finally {
      external.kill('SIGTERM');
      await manager.stop();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

test('S6-D-F1-C — testes não dependem da GPU, do modelo ou de endpoints externos', () => {
  assert.equal(typeof EditorialAiManager, 'function');
  assert.equal(typeof realSpawn, 'function');
  assert.equal(process.env.EDITORIAL_AI_EXECUTABLE, undefined);
});
