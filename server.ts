import express from 'express';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { apiRouter } from './server/apiRouter';
import { securityHeadersMiddleware } from './server/securityMiddleware';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  // Trust first reverse proxy hop for accurate req.ip extraction
  app.set('trust proxy', 1);

  // Security hardening: Disable Express fingerprinting header
  app.disable('x-powered-by');

  // Security response headers across all routes
  app.use(securityHeadersMiddleware);

  // Compress JSON, HTML, JS, and Lottie assets while bypassing SSE streams so tokens flush immediately
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        const accept = String(req.headers.accept || '');
        const contentType = String(res.getHeader('Content-Type') || '');
        if (accept.includes('text/event-stream') || contentType.includes('text/event-stream') || req.path.includes('stream')) {
          return false;
        }
        return compression.filter(req, res);
      },
    })
  );

  // Body parser with size limits to prevent memory exhaustion
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Mount API endpoints
  app.use('/api', apiRouter);

  const distPath = path.join(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distPath, 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Serve static assets from dist folder with proper cache headers
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );

    // Return 404 for missing static asset files instead of SPA HTML fallback
    app.get(['/assets/*', '*.js', '*.css', '*.map'], (_req, res) => {
      res.status(404).end();
    });

    // SPA fallback to index.html with no-cache header so published updates show immediately
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Quiz Me! server running on http://0.0.0.0:${PORT}`);
  });

  // High-concurrency reverse-proxy socket stability (prevents spurious 502 resets behind Cloud Run / Envoy)
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  // Graceful shutdown handler: close server on SIGTERM/SIGINT to prevent dangling connections
  function gracefulShutdown(signal: string) {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
    setTimeout(() => {
      console.warn('Forcing shutdown after timeout.');
      process.exit(1);
    }, 10_000).unref();
  }

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
