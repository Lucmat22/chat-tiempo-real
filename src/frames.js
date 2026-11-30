const OPCODES = { CONTINUATION: 0x0, TEXT: 0x1, BINARY: 0x2, CLOSE: 0x8, PING: 0x9, PONG: 0xa };

function encodeFrame(payload, opcode = OPCODES.TEXT, options = {}) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
  const fin = options.fin === false ? 0 : 0x80;
  const mask = Boolean(options.mask);
  const maskKey = mask ? (options.maskKey || require('node:crypto').randomBytes(4)) : null;
  let headerLength = 2;
  if (data.length >= 126 && data.length <= 65535) headerLength += 2;
  else if (data.length > 65535) headerLength += 8;
  if (mask) headerLength += 4;
  const frame = Buffer.alloc(headerLength + data.length);
  frame[0] = fin | opcode;
  let offset = 2;
  const maskBit = mask ? 0x80 : 0;
  if (data.length < 126) {
    frame[1] = maskBit | data.length;
  } else if (data.length <= 65535) {
    frame[1] = maskBit | 126;
    frame.writeUInt16BE(data.length, 2);
    offset = 4;
  } else {
    frame[1] = maskBit | 127;
    frame.writeBigUInt64BE(BigInt(data.length), 2);
    offset = 10;
  }
  if (mask) {
    maskKey.copy(frame, offset);
    offset += 4;
    for (let i = 0; i < data.length; i++) frame[offset + i] = data[i] ^ maskKey[i % 4];
  } else {
    data.copy(frame, offset);
  }
  return frame;
}

function decodeFrame(buffer, offset = 0) {
  if (buffer.length - offset < 2) return null;
  const first = buffer[offset];
  const second = buffer[offset + 1];
  const fin = (first & 0x80) !== 0;
  const opcode = first & 0x0f;
  const masked = (second & 0x80) !== 0;
  let payloadLength = second & 0x7f;
  let pos = offset + 2;
  if (payloadLength === 126) {
    if (buffer.length - pos < 2) return null;
    payloadLength = buffer.readUInt16BE(pos);
    pos += 2;
  } else if (payloadLength === 127) {
    if (buffer.length - pos < 8) return null;
    payloadLength = Number(buffer.readBigUInt64BE(pos));
    pos += 8;
  }
  let maskKey = null;
  if (masked) {
    if (buffer.length - pos < 4) return null;
    maskKey = buffer.subarray(pos, pos + 4);
    pos += 4;
  }
  if (buffer.length - pos < payloadLength) return null;
  const raw = buffer.subarray(pos, pos + payloadLength);
  let payload;
  if (masked) {
    payload = Buffer.alloc(payloadLength);
    for (let i = 0; i < payloadLength; i++) payload[i] = raw[i] ^ maskKey[i % 4];
  } else {
    payload = Buffer.from(raw);
  }
  return { fin, opcode, masked, payload, totalLength: pos - offset + payloadLength };
}

function createFrameParser(onFrame) {
  let buffer = Buffer.alloc(0);
  return {
    push(chunk) {
      buffer = Buffer.concat([buffer, chunk]);
      let offset = 0;
      while (true) {
        const frame = decodeFrame(buffer, offset);
        if (!frame) break;
        offset += frame.totalLength;
        onFrame(frame);
      }
      buffer = buffer.subarray(offset);
    },
    bufferedLength() { return buffer.length; }
  };
}

module.exports = { OPCODES, encodeFrame, decodeFrame, createFrameParser };
