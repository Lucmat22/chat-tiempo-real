const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { isValidUpgrade, buildHandshakeResponse } = require('./src/handshake');
const { OPCODES, encodeFrame, createFrameParser } = require('./src/frames');
const { ChatRooms } = require('./src/rooms');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const store = new ChatRooms({ maxHistory: 50 });
const clients = new Map();
let nextId = 1;

function send(socket, obj) {
  if (!socket.destroyed) socket.write(encodeFrame(JSON.stringify(obj), OPCODES.TEXT));
}

function broadcastRoom(roomName, obj, exceptId = null) {
  for (const [id, client] of clients) {
    if (id !== exceptId && client.room === roomName) send(client.socket, obj);
  }
}

function sendRoomUsers(roomName) {
  broadcastRoom(roomName, { type: 'users', room: roomName, users: store.usersInRoom(roomName) });
  for (const [id, client] of clients) {
    if (client.room === roomName) send(client.socket, { type: 'users', room: roomName, users: store.usersInRoom(roomName) });
  }
}

const server = http.createServer((req, res) => {
  const urlPath = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const filePath = path.join(PUBLIC_DIR, path.normalize(urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

server.on('upgrade', (req, socket) => {
  if (!isValidUpgrade(req)) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }
  socket.write(buildHandshakeResponse(req.headers['sec-websocket-key']));
  const id = nextId++;
  const client = { socket, nickname: null, room: null };
  clients.set(id, client);

  const parser = createFrameParser((frame) => {
    if (frame.opcode === OPCODES.PING) {
      socket.write(encodeFrame(frame.payload, OPCODES.PONG));
      return;
    }
    if (frame.opcode === OPCODES.PONG) return;
    if (frame.opcode === OPCODES.CLOSE) {
      socket.write(encodeFrame(Buffer.alloc(0), OPCODES.CLOSE));
      socket.end();
      return;
    }
    if (frame.opcode !== OPCODES.TEXT) return;
    let msg;
    try { msg = JSON.parse(frame.payload.toString('utf8')); } catch { return; }
    handleMessage(id, msg);
  });

  socket.on('data', (chunk) => parser.push(chunk));
  socket.on('close', () => cleanup(id));
  socket.on('error', () => cleanup(id));
});

function handleMessage(id, msg) {
  const client = clients.get(id);
  if (!client) return;
  if (msg.type === 'join') {
    const nickname = String(msg.nickname || 'anon').trim().slice(0, 30) || 'anon';
    const room = String(msg.room || 'general').trim().slice(0, 40) || 'general';
    try { store.addUser(id, nickname); } catch { store.removeUser(id); store.addUser(id, nickname); }
    store.joinRoom(id, room);
    client.nickname = nickname;
    client.room = room;
    send(client.socket, { type: 'joined', room, nickname, users: store.usersInRoom(room), history: store.history(room) });
    broadcastRoom(room, { type: 'system', room, text: `${nickname} entró a la sala`, nickname }, id);
    sendRoomUsers(room);
    return;
  }
  if (msg.type === 'message' && client.room) {
    const text = String(msg.text || '').trim();
    if (!text) return;
    const saved = store.addMessage(client.room, client.nickname, text.slice(0, 1000));
    const out = { type: 'message', room: client.room, nickname: client.nickname, text: saved.text, at: saved.at };
    broadcastRoom(client.room, out);
    send(client.socket, out);
    return;
  }
  if (msg.type === 'ping') {
    send(client.socket, { type: 'pong' });
  }
}

function cleanup(id) {
  const client = clients.get(id);
  if (!client) return;
  clients.delete(id);
  const nickname = client.nickname;
  const room = client.room;
  store.removeUser(id);
  if (room && nickname) {
    broadcastRoom(room, { type: 'system', room, text: `${nickname} salió de la sala`, nickname });
    for (const [, other] of clients) {
      if (other.room === room) send(other.socket, { type: 'users', room, users: store.usersInRoom(room) });
    }
  }
}

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Servidor en http://localhost:${PORT}`);
  });
}

module.exports = { server, store };
