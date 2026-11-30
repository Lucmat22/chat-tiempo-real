# Chat en tiempo real

Chat con salas y mensajes en tiempo real usando WebSockets implementados a mano en Node.js puro, sin librerías externas. Nada de `ws` ni de Socket.IO: el protocolo está escrito desde cero sobre `node:http`, `node:net` y `node:crypto`.

Es el mismo tipo de problema que resolví para mis alertas de stream como Lucmat22: eventos que tienen que llegar al instante, a varios clientes a la vez, sin recargar nada. Aquí esa idea está llevada a un chat completo y entendible de principio a fin.

## Qué demuestra

- Implementación del protocolo WebSocket (RFC 6455) desde cero: handshake, frames, máscaras, ping/pong y cierre.
- Concurrencia y estado compartido en el servidor: salas, usuarios conectados e historial por sala.
- Separación entre protocolo y lógica: las salas y los mensajes viven en un módulo propio, testeable sin sockets.
- Un cliente WebSocket también escrito a mano en Node, para probar el servidor sin navegador.
- Tests automáticos con el runner nativo de Node (`node:test`).

## Cómo funciona el WebSocket a mano

### Handshake

Cuando llega una petición con `Upgrade: websocket`, el servidor toma el `Sec-WebSocket-Key` del cliente, le concatena el GUID fijo del protocolo (`258EAFA5-E914-47DA-95CA-C5AB0DC85B11`), calcula el SHA-1 con `crypto` y lo devuelve en base64 como `Sec-WebSocket-Accept`, respondiendo `101 Switching Protocols`.

Vector de prueba del RFC 6455, cubierto por un test:

- Clave: `dGhlIHNhbXBsZSBub25jZQ==`
- Accept esperado: `s3pPLMBiTxaQ9kYGzzhZRbK+xOo=`

### Frames

Cada mensaje viaja en frames con este formato:

- Primer byte: bit FIN + opcode (`0x1` texto, `0x8` cierre, `0x9` ping, `0xA` pong).
- Segundo byte: bit de máscara + longitud del payload.
- Longitud: directa si es menor a 126, en 16 bits si el marcador es `126`, y en 64 bits si es `127`.
- Los clientes deben enmascarar sus frames con una clave de 4 bytes; cada byte del payload se combina con XOR contra esa clave. El servidor desenmascara al leer y envía sin máscara, como marca el RFC.
- Ante un `ping` el servidor responde `pong` con el mismo payload, y ante un `close` responde el cierre y termina el socket de forma limpia.

El parseo es incremental: los chunks de TCP se acumulan en un buffer y se van extrayendo frames completos, porque un frame puede llegar partido en varios chunks o varios frames en uno solo.

### Salas y mensajes

Sobre el transporte, el chat intercambia JSON:

- Cliente → servidor: `{ "type": "join", "nickname": "...", "room": "..." }` y `{ "type": "message", "text": "..." }`.
- Servidor → cliente: `joined` (con usuarios e historial de la sala), `message`, `system` (avisos de entrada y salida) y `users` (lista actualizada de la sala).

## Cómo correrlo

Requiere Node.js 18 o superior. No hay dependencias que instalar.

```bash
npm start
```

Abre http://localhost:3000, elige nickname y sala, y entra. Abre otra pestaña con otro nick en la misma sala para chatear.

Puerto alternativo:

```bash
PORT=4000 npm start
```

## Tests

```bash
npm test
```

12 tests: el vector de handshake del RFC 6455, codificar/decodificar frames de texto con máscara, payloads de 7, 16 y 64 bits, frames incompletos, y la lógica de salas (alta/baja de usuarios, pertenencia, historial acotado y separación entre salas).

## Verificación de integración

Hay un cliente WebSocket de prueba escrito también en Node puro (`net` + `crypto`, handshake y frames manuales) en `scripts/ws-test-client.js`, y una demo que lo usa con dos clientes:

```bash
PORT=3456 npm start
PORT=3456 npm run demo
```

Lo que pasa en la demo, verificado en local:

1. Ana se conecta y entra a la sala `general`.
2. Beto se conecta y entra a la misma sala.
3. Ana recibe el aviso `Beto entró a la sala`.
4. Beto envía `Hola desde Beto` y Ana lo recibe como mensaje de Beto.

## Estructura

```
server.js                  Servidor HTTP, upgrade y difusión por salas
src/handshake.js           Sec-WebSocket-Accept y validación del upgrade
src/frames.js              Codificación, decodificación y parser incremental de frames
src/rooms.js               Lógica de salas, usuarios e historial (sin sockets)
public/                    Página del chat en HTML, CSS y JS vanilla
scripts/ws-test-client.js  Cliente WebSocket en Node puro para pruebas
scripts/demo-dos-clientes.js  Demo de integración con dos clientes
test/                      Tests de frames, handshake y salas
```

## Alcance real

- Funciona: handshake, frames de texto con payloads de 7/16/64 bits, máscaras del cliente, ping/pong, cierre limpio, salas, nicknames, avisos de entrada/salida, lista de usuarios e historial acotado (últimos 50 mensajes por sala, solo en memoria).
- No implementa fragmentación de mensajes (frames de continuación): los mensajes se tratan como frames completos, que es lo que envían el navegador y el cliente de prueba de este proyecto.
- Sin persistencia, sin autenticación y sin TLS: para producción iría detrás de un proxy con `wss://`.
- No hay reconexión automática en la página; si el servidor se cae, hay que volver a entrar.

## Licencia

MIT
