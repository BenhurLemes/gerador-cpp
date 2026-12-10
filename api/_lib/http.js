// Utilitários compartilhados pelas funções serverless (/api/*).

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Lê o corpo JSON (a Vercel já entrega req.body; o servidor local também). */
export function readBody(req) {
  const body = req.body;
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      throw new HttpError(400, 'Corpo da requisição não é um JSON válido.');
    }
  }
  return body;
}

/** Envolve um handler: só aceita POST, confere a senha opcional e trata erros. */
export function handler(fn) {
  return async (req, res) => {
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
      const password = process.env.APP_PASSWORD;
      if (password && req.headers['x-app-password'] !== password) {
        throw new HttpError(401, 'Senha do app incorreta ou ausente.');
      }
      const result = await fn(readBody(req), req);
      res.status(200).json(result);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status >= 500) console.error(err);
      res.status(status).json({ error: err.message || 'Erro inesperado.' });
    }
  };
}

export function requireString(value, name, max = 200_000) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `Campo obrigatório ausente: ${name}.`);
  }
  if (value.length > max) throw new HttpError(413, `Campo muito grande: ${name}.`);
  return value;
}

export const DIFFICULTIES = ['facil', 'medio', 'dificil'];
export const DIFFICULTY_LABEL = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' };

export function requireDifficulty(value) {
  if (!DIFFICULTIES.includes(value)) throw new HttpError(400, 'Dificuldade inválida.');
  return value;
}
