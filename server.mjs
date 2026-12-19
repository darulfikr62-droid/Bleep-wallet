import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number.parseInt(process.env.PORT || '4173', 10);
const HOST = '0.0.0.0';
const MAX_PROXY_TIMEOUT_MS = 8_000;

function configuredOrigin(raw, label) {
  if (!raw?.trim()) return '';
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error(`${label} must be an absolute URL.`);
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error(`${label} must not include credentials, a query string or a fragment.`);
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase());
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new Error(`${label} must use HTTPS, except for a loopback development endpoint.`);
  }
  if (url.pathname !== '/') {
    throw new Error(`${label} must be an origin only, without an API or RPC path.`);
  }
  return url.origin;
}

const explorerOrigin = configuredOrigin(process.env.BLEEPSCAN_API_ORIGIN, 'BLEEPSCAN_API_ORIGIN');
const explorerSiteUrl = configuredOrigin(process.env.BLEEPSCAN_SITE_URL || explorerOrigin, 'BLEEPSCAN_SITE_URL');
const nodeOrigin = configuredOrigin(process.env.BLEEP_NODE_RPC_ORIGIN, 'BLEEP_NODE_RPC_ORIGIN');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function sendJson(response, status, payload, extraHeaders = {}) {
  if (response.destroyed || response.writableEnded) return;
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extraHeaders,
  });
  response.end(body);
}

function decodedPath(url, prefix) {
  if (!url.pathname.startsWith(`${prefix}/`)) return null;
  let path;
  try {
    path = decodeURIComponent(url.pathname.slice(prefix.length));
  } catch {
    return null;
  }
  if (path.includes('..') || path.includes('\\') || path.includes('\0')) return null;
  return path;
}

function queryAllowed(url, allowedKeys, addressPattern = /^BLEEP1[0-9a-fA-F]{40}$/) {
  for (const [key, value] of url.searchParams) {
    if (!allowedKeys.has(key)) return false;
    if (key === 'limit' && (!/^\d{1,3}$/.test(value) || Number(value) < 1 || Number(value) > 100)) return false;
    if (key === 'cursor' && (value.length > 512 || /[\r\n\0]/.test(value))) return false;
    if (key === 'before' && !/^\d{1,20}$/.test(value)) return false;
    if (key === 'address' && !addressPattern.test(value)) return false;
    if (key === 'status' && !/^(submitted|pending|confirmed|verified|relayed|completed|failed|expired)$/.test(value)) return false;
    if (key === 'q' && (!value.trim() || value.length > 256 || /\0/.test(value))) return false;
  }
  return true;
}

function apiPathAllowed(url) {
  const path = decodedPath(url, '/api');
  if (path === null) return false;
  const exactRoutes = new Set([
    '/network', '/health', '/stats', '/blocks', '/transactions', '/validators',
    '/tokens', '/interchain', '/contracts', '/search', '/stream',
  ]);
  const accountRoute = /^\/accounts\/BLEEP1[0-9a-fA-F]{40}$/;
  const accountHistoryRoute = /^\/accounts\/BLEEP1[0-9a-fA-F]{40}\/transactions$/;
  const transactionRoute = /^\/transactions\/[0-9a-fA-F]{64}$/;
  const blockRoute = /^\/blocks\/[0-9]+$/;
  const interchainRoute = /^\/interchain\/[0-9a-fA-F]{64}$/;
  if (!(exactRoutes.has(path) || accountRoute.test(path) || accountHistoryRoute.test(path)
    || transactionRoute.test(path) || blockRoute.test(path) || interchainRoute.test(path))) return false;

  const queryKeys = path === '/search' ? new Set(['q'])
    : path === '/interchain' ? new Set(['limit', 'cursor', 'status'])
      : path === '/transactions' ? new Set(['limit', 'cursor', 'address'])
        : path === '/blocks' || accountRoute.test(path) || accountHistoryRoute.test(path) ? new Set(['limit', 'cursor'])
          : path === '/stream' ? new Set()
            : new Set();
  return queryAllowed(url, queryKeys);
}

function nodePathAllowed(url) {
  const path = decodedPath(url, '/node');
  if (path === null) return false;
  const exactRoutes = new Set([
    '/rpc/health', '/rpc/telemetry', '/rpc/explorer/validators', '/rpc/validator/list',
    '/rpc/economics/supply', '/rpc/economics/fee', '/rpc/pat/list', '/rpc/connect/intents/pending',
  ]);
  const blockList = path === '/rpc/explorer/blocks';
  const transactionList = path === '/rpc/explorer/transactions';
  const blockDetail = /^\/rpc\/explorer\/block\/(?:[0-9]+|[0-9a-fA-F]{64})$/.test(path);
  const transactionDetail = /^\/rpc\/explorer\/transaction\/[0-9a-fA-F]{64}$/.test(path);
  const receipt = /^\/rpc\/tx\/receipt\/[0-9a-fA-F]{64}$/.test(path);
  const transactionStatus = /^\/rpc\/tx\/status\/[0-9a-fA-F]{64}$/.test(path);
  const epoch = /^\/rpc\/economics\/epoch\/[0-9]{1,20}$/.test(path);
  const address = /^\/rpc\/explorer\/address\/(?:BLEEP1|BLEEP2)[0-9a-fA-F]{40}$/.test(path);
  const patInfo = /^\/rpc\/pat\/info\/[A-Za-z0-9._-]{1,32}$/.test(path);
  const patBalance = /^\/rpc\/pat\/balance\/[A-Za-z0-9._-]{1,32}\/(?:BLEEP1[0-9a-fA-F]{40}|(?:0x)?[0-9a-fA-F]{64})$/.test(path);
  const intent = /^\/rpc\/connect\/intent\/[0-9a-fA-F]{64}$/.test(path);
  if (!(exactRoutes.has(path) || blockList || transactionList || blockDetail || transactionDetail
    || receipt || transactionStatus || epoch || address || patInfo || patBalance || intent)) return false;
  const keys = blockList ? new Set(['limit', 'before'])
    : transactionList ? new Set(['limit', 'address'])
      : new Set();
  return queryAllowed(url, keys, transactionList ? /^(?:BLEEP1|BLEEP2)[0-9a-fA-F]{40}$/ : undefined);
}

async function parseUpstreamJson(upstream, sourceName, response) {
  const text = await upstream.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    sendJson(response, 502, { error: { code: 'invalid_upstream_response', message: `${sourceName} returned a non-JSON response.` } });
    return null;
  }
  const headers = {};
  const retryAfter = upstream.headers.get('retry-after');
  if (retryAfter && /^\d{1,6}$/.test(retryAfter)) headers['retry-after'] = retryAfter;
  sendJson(response, upstream.status, payload, headers);
  return payload;
}

async function handleApiStream(response, url) {
  const controller = new AbortController();
  const onClose = () => controller.abort();
  response.on('close', onClose);
  const firstResponseTimer = setTimeout(() => controller.abort(), MAX_PROXY_TIMEOUT_MS);
  try {
    const upstreamUrl = new URL(`${url.pathname}${url.search}`, explorerOrigin);
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { accept: 'text/event-stream' },
      redirect: 'error',
      signal: controller.signal,
    });
    clearTimeout(firstResponseTimer);
    if (!upstream.ok || !upstream.body) {
      await parseUpstreamJson(upstream, 'BLEEPScan', response);
      return;
    }
    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-content-type-options': 'nosniff',
    });
    for await (const chunk of upstream.body) {
      if (response.destroyed) break;
      if (!response.write(Buffer.from(chunk))) {
        await new Promise((resolve) => response.once('drain', resolve));
      }
    }
    if (!response.destroyed && !response.writableEnded) response.end();
  } catch (error) {
    if (!response.headersSent) {
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      sendJson(response, 502, {
        error: {
          code: timedOut ? 'upstream_timeout' : 'upstream_unavailable',
          message: timedOut ? 'BLEEPScan did not respond within 8 seconds.' : 'The configured BLEEPScan stream could not be reached.',
        },
      });
    }
  } finally {
    clearTimeout(firstResponseTimer);
    response.off('close', onClose);
  }
}

async function handleApiProxy(request, response, url) {
  if (!explorerOrigin) {
    sendJson(response, 503, { error: { code: 'proxy_not_configured', message: 'No BLEEPScan origin is configured on this app host.' } });
    return;
  }
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: { code: 'method_not_allowed', message: 'The wallet proxy accepts GET requests only.' } }, { allow: 'GET' });
    return;
  }
  if (!apiPathAllowed(url)) {
    sendJson(response, 404, { error: { code: 'route_not_allowed', message: 'This read-only API route is not enabled by the wallet proxy.' } });
    return;
  }
  if (url.pathname === '/api/stream') {
    await handleApiStream(response, url);
    return;
  }

  try {
    const upstreamUrl = new URL(`${url.pathname}${url.search}`, explorerOrigin);
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(MAX_PROXY_TIMEOUT_MS),
    });
    await parseUpstreamJson(upstream, 'BLEEPScan', response);
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    sendJson(response, 502, {
      error: {
        code: timedOut ? 'upstream_timeout' : 'upstream_unavailable',
        message: timedOut ? 'BLEEPScan did not respond within 8 seconds.' : 'The configured BLEEPScan source could not be reached.',
      },
    });
  }
}

async function handleNodeProxy(request, response, url) {
  if (!nodeOrigin) {
    sendJson(response, 503, { error: { code: 'node_proxy_not_configured', message: 'No BLEEP-v1 node RPC origin is configured on this app host.' } });
    return;
  }
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: { code: 'method_not_allowed', message: 'The node proxy accepts GET requests only.' } }, { allow: 'GET' });
    return;
  }
  if (!nodePathAllowed(url)) {
    sendJson(response, 404, { error: { code: 'route_not_allowed', message: 'This BLEEP-v1 read route is not enabled by the wallet proxy.' } });
    return;
  }
  try {
    const path = url.pathname.slice('/node'.length);
    const upstreamUrl = new URL(`${path}${url.search}`, nodeOrigin);
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(MAX_PROXY_TIMEOUT_MS),
    });
    await parseUpstreamJson(upstream, 'BLEEP node', response);
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    sendJson(response, 502, {
      error: {
        code: timedOut ? 'upstream_timeout' : 'upstream_unavailable',
        message: timedOut ? 'The BLEEP node did not respond within 8 seconds.' : 'The configured BLEEP node could not be reached.',
      },
    });
  }
}

async function handleStatic(request, response, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: { code: 'method_not_allowed', message: 'This prototype serves read-only web assets.' } }, { allow: 'GET, HEAD' });
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendJson(response, 400, { error: { code: 'bad_path', message: 'The requested path is malformed.' } });
    return;
  }
  if (pathname.includes('\0') || pathname.split('/').some((part) => part.startsWith('.'))) {
    sendJson(response, 404, { error: { code: 'not_found', message: 'Not found.' } });
    return;
  }
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = resolve(ROOT, relative);
  if (!filePath.startsWith(`${ROOT}${sep}`) && filePath !== ROOT) {
    sendJson(response, 404, { error: { code: 'not_found', message: 'Not found.' } });
    return;
  }
  try {
    const content = await readFile(filePath);
    const contentType = MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
    response.writeHead(200, {
      'content-type': contentType,
      'content-length': content.length,
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; base-uri 'self'; form-action 'self'",
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'EISDIR') {
      sendJson(response, 404, { error: { code: 'not_found', message: 'Not found.' } });
      return;
    }
    sendJson(response, 500, { error: { code: 'asset_error', message: 'The requested asset could not be read.' } });
  }
}

const server = http.createServer(async (request, response) => {
  let url;
  try {
    url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  } catch {
    sendJson(response, 400, { error: { code: 'bad_request', message: 'Invalid request URL.' } });
    return;
  }
  if (url.pathname === '/runtime-config.json') {
    sendJson(response, 200, {
      proxyConfigured: Boolean(explorerOrigin),
      explorerSiteUrl,
      nodeProxyConfigured: Boolean(nodeOrigin),
      proxyRoutes: {
        bleepscan: explorerOrigin ? [
          'GET /api/network', 'GET /api/stats', 'GET /api/blocks', 'GET /api/transactions',
          'GET /api/accounts/:BLEEP1-address', 'GET /api/accounts/:BLEEP1-address/transactions',
          'GET /api/validators', 'GET /api/tokens', 'GET /api/interchain', 'GET /api/contracts',
          'GET /api/search', 'GET /api/health', 'GET /api/stream',
        ] : [],
        node: nodeOrigin ? [
          'GET /node/rpc/health', 'GET /node/rpc/telemetry', 'GET /node/rpc/explorer/*',
          'GET /node/rpc/tx/receipt/:hash', 'GET /node/rpc/validator/list',
          'GET /node/rpc/economics/*', 'GET /node/rpc/pat/* (read routes only)',
          'GET /node/rpc/tx/status/:hash',
          'GET /node/rpc/connect/intent* (read routes only)',
        ] : [],
      },
    });
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    await handleApiProxy(request, response, url);
    return;
  }
  if (url.pathname.startsWith('/node/')) {
    await handleNodeProxy(request, response, url);
    return;
  }
  await handleStatic(request, response, url);
});

server.listen(PORT, HOST, () => {
  console.log(`BLEEP Wallet preview listening on http://${HOST}:${PORT}`);
  console.log(explorerOrigin ? `Read-only BLEEPScan proxy configured for ${new URL(explorerOrigin).host}` : 'No BLEEPScan origin configured.');
  console.log(nodeOrigin ? `Read-only BLEEP-v1 node proxy configured for ${new URL(nodeOrigin).host}` : 'No BLEEP-v1 node RPC origin configured.');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
