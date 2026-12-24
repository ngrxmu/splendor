const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { WebSocket } = require('ws');
const { createServer, extractProxyAuth } = require('../server/index');
const { WinStats } = require('../server/winStats');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectWs(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const inbox = [];
    ws.on('message', (raw) => {
      inbox.push(JSON.parse(raw.toString('utf8')));
    });
    ws.on('open', () => resolve({ ws, inbox }));
    ws.on('error', reject);
  });
}

async function run() {
  console.log('=== 1. 校验 OpenPlayYard 代理鉴权头解析与确定性 clientId ===');
  const nick = '南宫小瑞_OpenPlayYard_璀璨宝石';
  const authHeaders = {
    'X-OPY-User-Id': '42',
    'X-OPY-Username': 'ngr',
    'X-OPY-Nickname': encodeURIComponent(nick),
    'X-OPY-Role': 'admin'
  };
  const expectedClientId = crypto
    .createHash('sha256')
    .update('opy:42')
    .digest('hex')
    .slice(0, 32);

  const parsed = extractProxyAuth({
    headers: {
      'x-opy-user-id': '42',
      'x-opy-username': 'ngr',
      'x-opy-nickname': encodeURIComponent(nick),
      'x-opy-role': 'admin'
    }
  });
  assert.ok(parsed);
  assert.strictEqual(parsed.provider, 'openplayyard');
  assert.strictEqual(parsed.userId, '42');
  assert.strictEqual(parsed.username, 'ngr');
  assert.strictEqual(parsed.nickname, nick);
  assert.strictEqual(parsed.role, 'admin');
  assert.strictEqual(parsed.clientId, expectedClientId);
  assert.strictEqual(parsed.clientId.length, 32);
  assert.strictEqual(extractProxyAuth({ headers: {} }), null);

  console.log('=== 2. 校验 TRUST_PROXY_AUTH=1 下 /api/me、WS 身份绑定、昵称强制同步与跨设备重连 ===');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'splendor-auth-test-'));
  const statsPath = path.join(tmpDir, 'win-stats.json');
  const srv = createServer({
    trustProxyAuth: true,
    heartbeatIntervalMs: 0,
    statsFilePath: statsPath,
    roomManagerOptions: { cleanupIntervalMs: 600000, botThinkMs: 20 }
  });

  try {
    const addr = await srv.start(0, '127.0.0.1');
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    // /api/me returns OpenPlayYard identity
    const meRes = await fetch(`${baseUrl}/api/me`, { headers: authHeaders });
    assert.strictEqual(meRes.status, 200);
    const meJson = await meRes.json();
    assert.deepStrictEqual(meJson, {
      ok: true,
      authenticated: true,
      provider: 'openplayyard',
      user: {
        id: '42',
        username: 'ngr',
        nickname: nick,
        role: 'admin',
        clientId: parsed.clientId
      }
    });

    // /api/me without headers returns unauthenticated
    const anonRes = await fetch(`${baseUrl}/api/me`);
    assert.strictEqual(anonRes.status, 200);
    assert.deepStrictEqual(await anonRes.json(), {
      ok: true,
      authenticated: false,
      user: null
    });

    // WS ignores client-forged clientId and name, binds to OpenPlayYard identity
    const c1 = await connectWs(wsUrl, authHeaders);
    c1.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-client-1' }));
    await sleep(40);

    assert.strictEqual(c1.inbox[0].type, 'WELCOME');
    assert.strictEqual(c1.inbox[0].clientId, parsed.clientId);
    assert.strictEqual(c1.inbox[0].authProvider, 'openplayyard');
    assert.strictEqual(c1.inbox[0].username, 'ngr');
    assert.strictEqual(c1.inbox[0].nickname, nick);
    assert.strictEqual(c1.inbox[0].role, 'admin');
    assert.strictEqual(c1.inbox[1].type, 'LOBBY_LIST');

    c1.ws.send(JSON.stringify({ type: 'CREATE_ROOM', name: '伪造昵称' }));
    await sleep(40);
    const roomMsg = c1.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(roomMsg, 'Expected ROOM_STATE after CREATE_ROOM');
    assert.strictEqual(roomMsg.room.hostId, parsed.clientId);
    assert.strictEqual(roomMsg.room.players[0].name, nick);
    assert.strictEqual(roomMsg.room.players[0].opyUsername, 'ngr');
    assert.strictEqual('userId' in roomMsg.room.players[0], false, 'Private userId must not leak in room broadcasts');
    const roomCode = roomMsg.room.code;

    // Second player joins with forged name -> server enforces OpenPlayYard nickname
    const p2Headers = {
      'X-OPY-User-Id': '99',
      'X-OPY-Username': 'venice',
      'X-OPY-Nickname': encodeURIComponent('威尼斯宝石大商'),
      'X-OPY-Role': 'player'
    };
    const p2 = await connectWs(wsUrl, p2Headers);
    p2.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-p2' }));
    await sleep(40);
    p2.ws.send(JSON.stringify({ type: 'JOIN_ROOM', name: '伪造对手昵称', code: roomCode }));
    await sleep(40);
    const p2Room = p2.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(p2Room, 'Expected ROOM_STATE after JOIN_ROOM');
    assert.strictEqual(p2Room.room.players.length, 2);
    assert.strictEqual(p2Room.room.players[1].name, '威尼斯宝石大商');
    assert.strictEqual(p2Room.room.players[1].opyUsername, 'venice');
    assert.strictEqual('userId' in p2Room.room.players[1], false, 'Private userId must not leak in room broadcasts');

    // Second device with same OpenPlayYard account (different forged clientId) reclaims seat
    const c2 = await connectWs(wsUrl, authHeaders);
    c2.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-client-2' }));
    await sleep(50);

    assert.strictEqual(c2.inbox[0].type, 'WELCOME');
    assert.strictEqual(c2.inbox[0].clientId, parsed.clientId);
    const rejoinedRoom = c2.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(rejoinedRoom, 'Second connection with same OPY user should rejoin room');
    assert.strictEqual(rejoinedRoom.room.code, roomCode);
    assert.ok(c1.inbox.some((m) => m.type === 'REPLACED'), 'Old connection should receive REPLACED');

    c2.ws.close();
    p2.ws.close();
    await sleep(20);
  } finally {
    await srv.close();
  }

  console.log('=== 3. 校验未启用 TRUST_PROXY_AUTH 时忽略代理鉴权头 ===');
  const unauthSrv = createServer({
    trustProxyAuth: false,
    heartbeatIntervalMs: 0,
    statsFilePath: statsPath,
    roomManagerOptions: { cleanupIntervalMs: 600000 }
  });
  try {
    const addr = await unauthSrv.start(0, '127.0.0.1');
    const meRes = await fetch(`http://127.0.0.1:${addr.port}/api/me`, { headers: authHeaders });
    assert.strictEqual(meRes.status, 200);
    assert.deepStrictEqual(await meRes.json(), {
      ok: true,
      authenticated: false,
      user: null
    });
  } finally {
    await unauthSrv.close();
  }

  console.log('=== 4. 校验 WinStats 按 OpenPlayYard 账号聚合且不泄露私密 userId ===');
  const wsStats = new WinStats(statsPath);
  const ok1 = wsStats.record(
    [
      { id: 'c1', name: '旧昵称', accountKey: 'opy:42', username: 'ngr' },
      { id: 'c2', name: '威尼斯商人', accountKey: 'opy:99', username: 'venice' }
    ],
    [
      { id: 'c1', isWinner: true },
      { id: 'c2', isWinner: false }
    ]
  );
  assert.strictEqual(ok1, true);

  const ok2 = wsStats.record(
    [
      { id: 'c1', name: '新昵称', accountKey: 'opy:42', username: 'ngr' },
      { id: 'c2', name: '威尼斯商人', accountKey: 'opy:99', username: 'venice' }
    ],
    [
      { id: 'c1', isWinner: false },
      { id: 'c2', isWinner: true }
    ]
  );
  assert.strictEqual(ok2, true);

  const rows = wsStats.read();
  assert.strictEqual(rows.length, 2);
  const ngrRow = rows.find((r) => r.username === 'ngr');
  assert.deepStrictEqual(ngrRow, {
    name: '新昵称',
    games: 2,
    wins: 1,
    username: 'ngr'
  });
  assert.strictEqual('accountKey' in ngrRow, false, 'accountKey must not leak in public stats');
  assert.strictEqual('userId' in ngrRow, false, 'userId must not leak in public stats');

  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('🎉 ALL SPLENDOR OPENPLAYYARD AUTH TESTS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
