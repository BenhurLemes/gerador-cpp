// GET/POST /api/status: diz ao front-end o que está configurado (sem expor chaves).
import { judge0Configured } from './_lib/judge0.js';

export default function status(req, res) {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const aiKey = provider === 'groq' ? process.env.GROQ_API_KEY : process.env.GEMINI_API_KEY;
  res.status(200).json({
    ai: { provider, configured: Boolean(aiKey) },
    judge0: { configured: judge0Configured() },
    passwordRequired: Boolean(process.env.APP_PASSWORD),
  });
}
