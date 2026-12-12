// Escolhe o serviço que compila e executa o C++.
// Padrão: Wandbox (gratuito, sem chave). Judge0 só se você configurar uma instância própria.
// Para forçar um deles: RUNNER=wandbox ou RUNNER=judge0.

import * as wandbox from './wandbox.js';
import * as judge0 from './judge0.js';

export function runnerName() {
  const forced = (process.env.RUNNER || '').toLowerCase();
  if (forced === 'judge0' || forced === 'wandbox') return forced;
  return judge0.judge0Configured() ? 'judge0' : 'wandbox';
}

export function runJobs(jobs) {
  return runnerName() === 'judge0' ? judge0.runJobs(jobs) : wandbox.runJobs(jobs);
}

export { outputsMatch, normalizeOutput } from './judge0.js';
