// Servidor local para desarrollo: sirve /public y las mismas funciones de /api que usa
// Vercel, sin necesidad de instalar la CLI de Vercel. Uso: npm run dev
const http = require('http');
const fs = require('fs');
const path = require('path');

try {
  require('fs').readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n').forEach((l) => {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
  });
} catch {
  /* sin .env: valores por defecto de desarrollo */
}

const rutas = {
  '/api/login': require('./api/login'),
  '/api/state': require('./api/state'),
  '/api/op': require('./api/op'),
  '/api/sync': require('./api/sync'),
  '/api/consulta': require('./api/consulta'),
};
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PUBLIC = path.join(__dirname, 'public');

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const fn = rutas[url.pathname];
  if (fn) return fn(req, res);
  let file = path.join(PUBLIC, decodeURIComponent(url.pathname));
  if (!file.startsWith(PUBLIC)) {
    res.statusCode = 403;
    return res.end();
  }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(PUBLIC, 'index.html');
  res.setHeader('Content-Type', TIPOS[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Mistura Fish en http://localhost:${PORT}`);
  if (!process.env.LOYVERSE_TOKEN) console.log('Modo demo: sin LOYVERSE_TOKEN se usan ventas de ejemplo.');
  if (!process.env.DATABASE_URL) console.log(`Sin DATABASE_URL: los datos se guardan en ${process.env.DATA_FILE || '.data/estado.json'}`);
});
