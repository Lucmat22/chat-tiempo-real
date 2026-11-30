const test = require('node:test');
const assert = require('node:assert/strict');
const { ChatRooms } = require('../src/rooms');

test('alta de usuario y entrada a una sala', () => {
  const store = new ChatRooms();
  store.addUser(1, 'Ana');
  store.joinRoom(1, 'general');
  assert.deepEqual(store.usersInRoom('general'), ['Ana']);
  assert.equal(store.getUser(1).room, 'general');
});

test('baja de usuario lo saca de la sala', () => {
  const store = new ChatRooms();
  store.addUser(1, 'Ana');
  store.joinRoom(1, 'general');
  store.removeUser(1);
  assert.deepEqual(store.usersInRoom('general'), []);
  assert.equal(store.getUser(1), null);
});

test('los mensajes no se cruzan entre salas', () => {
  const store = new ChatRooms();
  store.addUser(1, 'Ana');
  store.addUser(2, 'Beto');
  store.joinRoom(1, 'general');
  store.joinRoom(2, 'juegos');
  store.addMessage('general', 'Ana', 'hola general');
  store.addMessage('juegos', 'Beto', 'hola juegos');
  assert.deepEqual(store.history('general').map((m) => m.text), ['hola general']);
  assert.deepEqual(store.history('juegos').map((m) => m.text), ['hola juegos']);
});

test('el historial por sala queda acotado', () => {
  const store = new ChatRooms({ maxHistory: 3 });
  for (let i = 0; i < 5; i++) store.addMessage('general', 'Ana', `m${i}`);
  assert.deepEqual(store.history('general').map((m) => m.text), ['m2', 'm3', 'm4']);
});

test('cambiar de sala actualiza la pertenencia', () => {
  const store = new ChatRooms();
  store.addUser(1, 'Ana');
  store.joinRoom(1, 'general');
  store.joinRoom(1, 'juegos');
  assert.deepEqual(store.usersInRoom('general'), []);
  assert.deepEqual(store.usersInRoom('juegos'), ['Ana']);
});

test('nickname vacio es rechazado', () => {
  const store = new ChatRooms();
  assert.throws(() => store.addUser(1, '   '));
});
