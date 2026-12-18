import { research } from './index';

// O tema inteiro só é usado localmente para selecionar termos autorizados.
const topic = process.argv.slice(2).join(' ');
try {
  const result = await research(topic);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} catch (error) {
  process.stderr.write((error instanceof Error ? error.message : 'Falha na pesquisa.') + '\n');
  process.exitCode = 1;
}
