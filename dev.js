/**
 * Hot Reload Dev Server
 * Zero dependencies — только встроенные модули Node.js
 * Запуск: node dev.js
 */

const http = require('http');
const fs   = require('fs');
const path = require('path');

const PORT    = 3000;
const DIR     = __dirname;
const WATCH   = ['.html', '.css', '.js'];   // отслеживаемые расширения
const IGNORE  = ['dev.js'];                  // игнорировать этот файл

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.woff2':'font/woff2',
};

// SSE-клиенты (открытые соединения браузера)
let clients = [];

// ─── INJECT: скрипт горячей перезагрузки ──────────────────
const HOT_SCRIPT = `
<script>
(function() {
  const es = new EventSource('/__hot');
  es.onmessage = () => location.reload();
  es.onerror   = () => setTimeout(() => location.reload(), 1000);
  console.log('%c[HotReload] подключён', 'color:#E8552B;font-weight:bold');
})();
</script>`;

// ─── SERVER ────────────────────────────────────────────────
const server = http.createServer((req, res) => {

  // SSE endpoint
  if (req.url === '/__hot') {
    res.writeHead(200, {
      'Content-Type':  'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection':    'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });
    res.write('retry: 1000\n\n');   // авто-реконнект
    clients.push(res);
    req.on('close', () => {
      clients = clients.filter(c => c !== res);
    });
    return;
  }

  // Статические файлы
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/') urlPath = '/index.html';

  const filePath = path.join(DIR, urlPath);
  const ext      = path.extname(filePath).toLowerCase();

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('404 Not Found');
      return;
    }

    const mime = MIME[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });

    // Инжектим hot-reload скрипт только в HTML
    if (ext === '.html') {
      const html = data.toString().replace('</body>', HOT_SCRIPT + '\n</body>');
      res.end(html);
    } else {
      res.end(data);
    }
  });
});

// ─── NOTIFY: рассылаем событие всем клиентам ──────────────
function notifyClients(file) {
  if (clients.length === 0) return;
  clients.forEach(c => c.write('data: reload\n\n'));
  console.log(`  ↻  ${file}  →  перезагрузка (${clients.length} вкладок)`);
}

// ─── WATCHER ──────────────────────────────────────────────
let debounceTimer = null;

function watch(dir) {
  fs.readdirSync(dir).forEach(name => {
    const full = path.join(dir, name);
    if (IGNORE.includes(name)) return;

    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      watch(full);   // рекурсивно
      return;
    }

    const ext = path.extname(name).toLowerCase();
    if (!WATCH.includes(ext)) return;

    fs.watch(full, () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => notifyClients(name), 80);
    });
  });
}

watch(DIR);

// ─── START ─────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log('\n┌─────────────────────────────────────────┐');
  console.log(`│  🔥  Hot Reload Dev Server               │`);
  console.log(`│                                         │`);
  console.log(`│  Открой: http://localhost:${PORT}           │`);
  console.log(`│  Ctrl+C — остановить                    │`);
  console.log('└─────────────────────────────────────────┘\n');
  console.log('  Отслеживаю:', WATCH.join(', '));
  console.log('  Папка:     ', DIR, '\n');
});
