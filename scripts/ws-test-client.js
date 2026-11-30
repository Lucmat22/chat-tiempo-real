const net = require('node:net');
const crypto = require('node:crypto');
const { encodeFrame, createFrameParser, OPCODES } = require('../src/frames');
const { computeAccept } = require('../src/handshake');

class WsTestClient {
  constructor(port, host = '127.0.0.1') {
    this.port = port;
    this.host = host;
    this.messages = [];
    this.waiters = [];
    this.connected = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      this.expectedAccept = computeAccept(key);
      this.socket = net.connect(this.port, this.host);
      let handshakeBuffer = Buffer.alloc(0);
      let upgraded = false;
      const parser = createFrameParser((frame) => {
        if (frame.opcode === OPCODES.TEXT) {
          let obj;
          try { obj = JSON.parse(frame.payload.toString('utf8')); } catch { obj = { raw: frame.payload.toString('utf8') }; }
          this.messages.push(obj);
          this.waiters = this.waiters.filter((w) => !w(obj));
        } else if (frame.opcode === OPCODES.PING) {
          this.socket.write(encodeFrame(frame.payload, OPCODES.PONG, { mask: true }));
        } else if (frame.opcode === OPCODES.CLOSE) {
          this.socket.end();
        }
      });
      this.socket.on('connect', () => {
        const req = [
          'GET / HTTP/1.1',
          `Host: ${this.host}:${this.port}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '',
          ''
        ].join('\r\n');
        this.socket.write(req);
      });
      this.socket.on('data', (chunk) => {
        if (!upgraded) {
          handshakeBuffer = Buffer.concat([handshakeBuffer, chunk]);
          const idx = handshakeBuffer.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const head = handshakeBuffer.subarray(0, idx).toString('utf8');
          if (!head.includes('101')) return reject(new Error(`Handshake rechazado: ${head.split('\r\n')[0]}`));
          if (!head.toLowerCase().includes(`sec-websocket-accept: ${this.expectedAccept.toLowerCase()}`)) {
            return reject(new Error('Sec-WebSocket-Accept no coincide'));
          }
          upgraded = true;
          this.connected = true;
          const rest = handshakeBuffer.subarray(idx + 4);
          if (rest.length) parser.push(rest);
          resolve(this);
          return;
        }
        parser.push(chunk);
      });
      this.socket.on('error', reject);
    });
  }

  send(obj) {
    this.socket.write(encodeFrame(JSON.stringify(obj), OPCODES.TEXT, { mask: true }));
  }

  waitFor(predicate, timeoutMs = 3000) {
    const found = this.messages.find(predicate);
    if (found) return Promise.resolve(found);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout esperando mensaje')), timeoutMs);
      this.waiters.push((obj) => {
        if (predicate(obj)) { clearTimeout(timer); resolve(obj); return true; }
        return false;
      });
    });
  }

  close() {
    if (this.socket && !this.socket.destroyed) {
      try { this.socket.write(encodeFrame(Buffer.alloc(0), OPCODES.CLOSE, { mask: true })); } catch {}
      this.socket.end();
    }
  }
}

module.exports = { WsTestClient };
