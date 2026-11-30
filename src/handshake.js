const crypto = require('node:crypto');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function computeAccept(key) {
  return crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
}

function isValidUpgrade(req) {
  const upgrade = (req.headers.upgrade || '').toLowerCase();
  const connection = (req.headers.connection || '').toLowerCase();
  const key = req.headers['sec-websocket-key'];
  return upgrade === 'websocket' && connection.includes('upgrade') && typeof key === 'string' && key.length > 0;
}

function buildHandshakeResponse(key) {
  return [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${computeAccept(key)}`,
    '',
    ''
  ].join('\r\n');
}

module.exports = { WS_GUID, computeAccept, isValidUpgrade, buildHandshakeResponse };
