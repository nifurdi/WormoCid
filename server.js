/* WormoCid – poslužitelj (Node 18+, bez vanjskih paketa)
   - poslužuje igru iz mape public/
   - spaja dva mobitela u sobu po kodu (WebSocket) i prosljeđuje poteze */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const MAX_CLIENTS = 400;
const ROOM_SIZE = 6;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let url = '/';
  try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, players: clients.size, rooms: rooms.size })); }
  const file = path.normalize(path.join(PUB, url === '/' ? 'index.html' : url));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    // ETag + gzip: ponovno učitavanje bez promjene = 304 (gotovo 0 prometa), inače ~4× manje podataka
    const etag = '"' + crypto.createHash('sha1').update(buf).digest('base64').slice(0, 16) + '"';
    const ext = path.extname(file);
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'ETag': etag, 'Vary': 'Accept-Encoding',
      'Cache-Control': ext === '.png' ? 'public, max-age=604800' : 'no-cache' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end(); }
    if (ext !== '.png' && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let z = GZ.get(file); if (!z || z.etag !== etag) { z = { etag, buf: zlib.gzipSync(buf, { level: 9 }) }; GZ.set(file, z); }
      h['Content-Encoding'] = 'gzip'; res.writeHead(200, h); return res.end(z.buf);
    }
    res.writeHead(200, h); res.end(buf);
  });
});
const GZ = new Map();

/* ---------- minimalni WebSocket (RFC 6455) ---------- */
function wsSend(sock, str) {
  if (sock.destroyed) return;
  const payload = Buffer.from(str), len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x81, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  sock.write(Buffer.concat([head, payload]));
}
function wsParse(c) {
  const out = [];
  for (;;) {
    const b = c.buf;
    if (b.length < 2) break;
    const op = b[0] & 0x0f, masked = b[1] & 0x80;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) break; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) break; len = Number(b.readBigUInt64BE(2)); off = 10; }
    if (len > 1 << 18) { c.sock.destroy(); break; }
    const mOff = off; if (masked) off += 4;
    if (b.length < off + len) break;
    const data = Buffer.from(b.subarray(off, off + len));
    if (masked) for (let i = 0; i < len; i++) data[i] ^= b[mOff + (i & 3)];
    c.buf = b.subarray(off + len);
    if (op === 1) out.push(data.toString('utf8'));
    else if (op === 8) { try { c.sock.end(Buffer.from([0x88, 0])); } catch (e) { /* */ } break; }
    else if (op === 9) { const h = Buffer.from([0x8a, data.length]); c.sock.write(Buffer.concat([h, data])); }
  }
  return out;
}

/* ---------- sobe ---------- */
const clients = new Set();
const rooms = new Map(); // ime -> Set klijenata
let nextId = 1;

server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || clients.size >= MAX_CLIENTS) { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  const c = { id: nextId++, sock, buf: Buffer.alloc(0), room: null, pres: null, last: Date.now() };
  clients.add(c);
  sock.on('data', (d) => {
    c.buf = c.buf.length ? Buffer.concat([c.buf, d]) : d;
    if (c.buf.length > 1 << 19) { sock.destroy(); return; }
    for (const msg of wsParse(c)) onMsg(c, msg);
  });
  const bye = () => {
    if (!clients.has(c)) return;
    clients.delete(c);
    leaveRoom(c);
  };
  sock.on('close', bye); sock.on('error', bye); sock.on('end', bye);
});

function leaveRoom(c) {
  const r = c.room && rooms.get(c.room);
  if (!r) return;
  r.delete(c);
  for (const o of r) wsSend(o.sock, JSON.stringify({ t: 'left', id: c.id }));
  if (!r.size) rooms.delete(c.room);
  c.room = null;
}

function onMsg(c, raw) {
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  c.last = Date.now();
  if (m.t === 'join' && typeof m.room === 'string' && !c.room) {
    const name = m.room.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
    if (!name) return;
    let r = rooms.get(name);
    if (!r) { r = new Set(); rooms.set(name, r); }
    if (r.size >= ROOM_SIZE) { wsSend(c.sock, JSON.stringify({ t: 'full' })); return; }
    r.add(c); c.room = name;
    wsSend(c.sock, JSON.stringify({ t: 'joined', id: c.id }));
    for (const o of r) if (o !== c && o.pres) wsSend(c.sock, JSON.stringify({ t: 'p', from: o.id, p: o.pres }));
  } else if (m.t === 'p' && c.room && m.p && typeof m.p === 'object') {
    c.pres = m.p;
    const r = rooms.get(c.room); if (!r) return;
    const s = JSON.stringify({ t: 'p', from: c.id, p: m.p });
    for (const o of r) if (o !== c) wsSend(o.sock, s);
  }
}

/* izbaci mrtve veze */
setInterval(() => {
  const now = Date.now();
  for (const c of clients) if (now - c.last > 90000) { try { c.sock.destroy(); } catch (e) { /* */ } }
}, 30000);

server.listen(PORT, () => console.log('WormoCid radi na portu ' + PORT));
