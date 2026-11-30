const joinForm = document.getElementById('join-form');
const sendForm = document.getElementById('send-form');
const messagesEl = document.getElementById('messages');
const usersEl = document.getElementById('users');
const statusEl = document.getElementById('status');
const textInput = document.getElementById('text');
const sendBtn = document.getElementById('send-btn');
let ws = null;

function addMessage(data) {
  const div = document.createElement('div');
  if (data.type === 'system') {
    div.className = 'msg system';
    div.textContent = data.text;
  } else {
    div.className = 'msg';
    const b = document.createElement('b');
    b.textContent = data.nickname + ': ';
    div.appendChild(b);
    div.appendChild(document.createTextNode(data.text));
  }
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function renderUsers(users) {
  usersEl.innerHTML = '';
  for (const name of users) {
    const li = document.createElement('li');
    li.textContent = name;
    usersEl.appendChild(li);
  }
}

joinForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (ws) ws.close();
  const nickname = document.getElementById('nick').value.trim();
  const room = document.getElementById('room').value.trim() || 'general';
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}`);
  ws.addEventListener('open', () => {
    statusEl.textContent = `Conectado a ${room} como ${nickname}`;
    ws.send(JSON.stringify({ type: 'join', nickname, room }));
    textInput.disabled = false;
    sendBtn.disabled = false;
  });
  ws.addEventListener('message', (ev) => {
    const data = JSON.parse(ev.data);
    if (data.type === 'message' || data.type === 'system') addMessage(data);
    if (data.type === 'users') renderUsers(data.users);
    if (data.type === 'joined') {
      renderUsers(data.users);
      for (const item of data.history) addMessage({ type: 'message', nickname: item.nickname, text: item.text });
    }
  });
  ws.addEventListener('close', () => { statusEl.textContent = 'Desconectado'; });
});

sendForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = textInput.value.trim();
  if (!text || !ws) return;
  ws.send(JSON.stringify({ type: 'message', text }));
  textInput.value = '';
});
