class ChatRooms {
  constructor(options = {}) {
    this.maxHistory = options.maxHistory || 50;
    this.users = new Map();
    this.rooms = new Map();
  }

  addUser(id, nickname) {
    const nick = String(nickname || '').trim();
    if (!nick) throw new Error('nickname requerido');
    if (this.users.has(id)) throw new Error('usuario duplicado');
    const user = { id, nickname: nick, room: null };
    this.users.set(id, user);
    return user;
  }

  removeUser(id) {
    const user = this.users.get(id);
    if (!user) return null;
    if (user.room) this.leaveRoom(id);
    this.users.delete(id);
    return user;
  }

  getUser(id) {
    return this.users.get(id) || null;
  }

  ensureRoom(name) {
    if (!this.rooms.has(name)) this.rooms.set(name, { name, members: new Set(), history: [] });
    return this.rooms.get(name);
  }

  joinRoom(id, roomName) {
    const user = this.users.get(id);
    if (!user) throw new Error('usuario no existe');
    const name = String(roomName || 'general').trim() || 'general';
    if (user.room === name) return this.ensureRoom(name);
    if (user.room) this.leaveRoom(id);
    const room = this.ensureRoom(name);
    room.members.add(id);
    user.room = name;
    return room;
  }

  leaveRoom(id) {
    const user = this.users.get(id);
    if (!user || !user.room) return null;
    const room = this.rooms.get(user.room);
    if (room) {
      room.members.delete(id);
      if (room.members.size === 0) this.rooms.delete(user.room);
    }
    const previous = user.room;
    user.room = null;
    return previous;
  }

  usersInRoom(roomName) {
    const room = this.rooms.get(roomName);
    if (!room) return [];
    return [...room.members].map((id) => this.users.get(id)).filter(Boolean).map((u) => u.nickname);
  }

  roomNames() {
    return [...this.rooms.keys()];
  }

  addMessage(roomName, nickname, text) {
    const room = this.ensureRoom(roomName);
    const message = { room: roomName, nickname, text: String(text), at: new Date().toISOString() };
    room.history.push(message);
    if (room.history.length > this.maxHistory) room.history.splice(0, room.history.length - this.maxHistory);
    return message;
  }

  history(roomName) {
    const room = this.rooms.get(roomName);
    return room ? [...room.history] : [];
  }
}

module.exports = { ChatRooms };
