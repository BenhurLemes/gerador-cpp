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
    if (res.status === 504) throw new Error(data.error || 'O servidor demorou demais. Tente de novo.');
    throw new Error(data.error || `Erro ${res.status}`);
  }
  return data;
}

export const api = {
  status: () => fetch('/api/status').then((r) => r.json()),
  generateThemes: (difficulty, avoidThemes, topic) => post('generate-themes', { difficulty, avoidThemes, topic }),
  generateExercises: (difficulty, themes, topic) => post('generate-exercises', { difficulty, themes, topic }),
  generateProject: (difficulty, avoidThemes, topic) => post('generate-project', { difficulty, avoidThemes, topic }),
  studyGuide: (topic, difficulty) => post('study-guide', { topic, difficulty }),
  runTests: (payload) => post('run-tests', payload),
  reviewExercise: (payload) => post('review-exercise', payload),
  reviewProject: (payload) => post('review-project', payload),
};
