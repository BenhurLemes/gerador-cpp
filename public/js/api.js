// Chamadas às funções serverless em /api. As chaves de API ficam só no servidor.

import { getPassword, setPassword } from './storage.js';

let askPassword = async () => null;
export function onPasswordNeeded(fn) {
  askPassword = fn;
}

async function post(path, body, retry = true) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-app-password': getPassword() },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Sem conexão com o servidor.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && retry) {
    const pass = await askPassword();
    if (pass) {
      setPassword(pass);
      return post(path, body, false);
    }
  }
  if (!res.ok) {
    if (res.status === 504) throw new Error('O servidor demorou demais. Tente de novo.');
    throw new Error(data.error || `Erro ${res.status}`);
  }
  return data;
}

export const api = {
  status: () => fetch('/api/status').then((r) => r.json()),
  generateThemes: (difficulty, avoidThemes) => post('generate-themes', { difficulty, avoidThemes }),
  generateExercises: (difficulty, themes) => post('generate-exercises', { difficulty, themes }),
  generateProject: (difficulty, avoidThemes) => post('generate-project', { difficulty, avoidThemes }),
  runTests: (payload) => post('run-tests', payload),
  reviewExercise: (payload) => post('review-exercise', payload),
  reviewProject: (payload) => post('review-project', payload),
};
