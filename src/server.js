import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyzeQuery, getDefaultParams, ROOT_DIR, saveReport } from './analyze.js';

const __filename = fileURLToPath(import.meta.url);
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const PREFERRED_PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
const MAX_PORT_ATTEMPTS = process.env.PORT ? 1 : 10;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/api/defaults') {
      return sendJson(res, 200, getDefaultParams());
    }

    if (req.method === 'POST' && url.pathname === '/api/analyze') {
      return handleAnalyze(req, res);
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(url.pathname, req.method, res);
    }

    sendJson(res, 405, { error: 'Método no permitido.' });
  } catch (error) {
    sendJson(res, 500, { error: error.message || 'Error interno del servidor.' });
  }
});

listenOnAvailablePort(PREFERRED_PORT);

function listenOnAvailablePort(port, attempt = 1) {
  const onError = (error) => {
    server.off('listening', onListening);

    if (error.code === 'EADDRINUSE' && attempt < MAX_PORT_ATTEMPTS) {
      listenOnAvailablePort(port + 1, attempt + 1);
      return;
    }

    throw error;
  };

  const onListening = () => {
    server.off('error', onError);
    console.log(`YT SEO Analyzer disponible en http://localhost:${port}`);
  };

  server.once('error', onError);
  server.once('listening', onListening);
  server.listen(port);
}

async function handleAnalyze(req, res) {
  try {
    const body = await readJsonBody(req);
    const report = await analyzeQuery(body.query, {
      maxResults: body.maxResults,
      regionCode: body.regionCode,
      relevanceLanguage: body.relevanceLanguage,
      model: body.model,
      gender: body.gender,
      chronograph: body.chronograph,
      color: body.color,
    });
    const outputPath = await saveReport(report);

    sendJson(res, 200, {
      ...report,
      outputFile: path.relative(ROOT_DIR, outputPath),
    });
  } catch (error) {
    const status = error.statusCode || 400;
    sendJson(res, status, { error: error.message || 'No se pudo completar el análisis.' });
  }
}

async function serveStatic(pathname, method, res) {
  const relativePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, relativePath));

  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    sendJson(res, 403, { error: 'Ruta no permitida.' });
    return;
  }

  try {
    const content = await readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(method === 'HEAD' ? undefined : content);
  } catch {
    sendJson(res, 404, { error: 'Recurso no encontrado.' });
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 16_384) {
        const error = new Error('El cuerpo de la petición es demasiado grande.');
        error.statusCode = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        const error = new Error('JSON inválido en la petición.');
        error.statusCode = 400;
        reject(error);
      }
    });

    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}
