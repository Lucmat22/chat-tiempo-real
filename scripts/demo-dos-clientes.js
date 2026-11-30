const { WsTestClient } = require('./ws-test-client');

async function main() {
  const port = Number(process.env.PORT || 3456);
  const ana = new WsTestClient(port);
  const beto = new WsTestClient(port);
  await ana.connect();
  ana.send({ type: 'join', nickname: 'Ana', room: 'general' });
  await ana.waitFor((m) => m.type === 'joined');
  console.log('Ana entro a general');
  await beto.connect();
  beto.send({ type: 'join', nickname: 'Beto', room: 'general' });
  await beto.waitFor((m) => m.type === 'joined');
  const aviso = await ana.waitFor((m) => m.type === 'system' && m.text.includes('Beto'));
  console.log(`Aviso recibido por Ana: ${aviso.text}`);
  beto.send({ type: 'message', text: 'Hola desde Beto' });
  const recibido = await ana.waitFor((m) => m.type === 'message' && m.text === 'Hola desde Beto');
  console.log(`Ana recibio de ${recibido.nickname}: ${recibido.text}`);
  ana.close();
  beto.close();
  console.log('Demo OK');
}

if (require.main === module) {
  main().catch((err) => { console.error(err); process.exit(1); });
}

module.exports = { main };
