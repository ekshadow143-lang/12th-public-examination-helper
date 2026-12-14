import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import {
  handleAdminSystemHealth,
  handleBulkGenerateBatch,
  handleEvaluateAnswer,
  handleGenerateFlashcards,
  handleGenerateQuestions,
  handleHealth,
  handleParseDocument,
  handleSignExamSession,
  handleWeaknessAnalysis,
} from './server/handlers.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // API routes (1-to-1 parity with /api/**/*.ts Vercel serverless functions)
  app.get('/api/health', (req, res) => void handleHealth(req, res));
  app.get('/api/admin/system-health', (req, res) => void handleAdminSystemHealth(req, res));
  app.post('/api/exam/sign-session', (req, res) => void handleSignExamSession(req, res));
  app.post('/api/ai/generate-questions', (req, res) => void handleGenerateQuestions(req, res));
  app.post('/api/ai/bulk-generate-batch', (req, res) => void handleBulkGenerateBatch(req, res));
  app.post('/api/ai/generate-flashcards', (req, res) => void handleGenerateFlashcards(req, res));
  app.post('/api/ai/evaluate-answer', (req, res) => void handleEvaluateAnswer(req, res));
  app.post('/api/ai/weakness-analysis', (req, res) => void handleWeaknessAnalysis(req, res));
  app.post('/api/import/parse-document', (req, res) => void handleParseDocument(req, res));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[CBSE Prep Server] Listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[CBSE Prep Server] Fatal startup error:', err);
  process.exit(1);
});
