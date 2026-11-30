const test = require('node:test');
const assert = require('node:assert/strict');
const { computeAccept } = require('../src/handshake');
const { encodeFrame, decodeFrame, OPCODES } = require('../src/frames');

test('handshake accept con el vector conocido del RFC 6455', () => {
  assert.equal(computeAccept('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});

test('codificar y decodificar un frame de texto con mascara', () => {
  const maskKey = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);
  const frame = encodeFrame('Hola', OPCODES.TEXT, { mask: true, maskKey });
  assert.equal(frame[1] & 0x80, 0x80);
  const decoded = decodeFrame(frame);
  assert.equal(decoded.opcode, OPCODES.TEXT);
  assert.equal(decoded.fin, true);
  assert.equal(decoded.masked, true);
  assert.equal(decoded.payload.toString('utf8'), 'Hola');
});

test('frame sin mascara del servidor se decodifica', () => {
  const frame = encodeFrame('servidor', OPCODES.TEXT);
  const decoded = decodeFrame(frame);
  assert.equal(decoded.masked, false);
  assert.equal(decoded.payload.toString('utf8'), 'servidor');
});

test('payload de 16 bits se codifica y decodifica', () => {
  const text = 'a'.repeat(300);
  const frame = encodeFrame(text, OPCODES.TEXT, { mask: true });
  assert.equal(frame[1] & 0x7f, 126);
  const decoded = decodeFrame(frame);
  assert.equal(decoded.payload.toString('utf8'), text);
});

test('payload de 64 bits se codifica y decodifica', () => {
  const text = 'b'.repeat(70000);
  const frame = encodeFrame(text, OPCODES.TEXT);
  assert.equal(frame[1] & 0x7f, 127);
  const decoded = decodeFrame(frame);
  assert.equal(decoded.payload.length, 70000);
  assert.equal(decoded.payload.toString('utf8'), text);
});

test('decode devuelve null si el frame esta incompleto', () => {
  assert.equal(decodeFrame(Buffer.from([0x81])), null);
  const frame = encodeFrame('hola mundo', OPCODES.TEXT);
  assert.equal(decodeFrame(frame.subarray(0, 4)), null);
});
