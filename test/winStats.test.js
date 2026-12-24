const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { WinStats } = require('../server/winStats');
const { RoomManager } = require('../server/roomManager');

function match(t, names, bots = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'splendor-test-'));
  const file = path.join(dir, 'data', 'win-stats.json');
  const stats = new WinStats(file);
  const rm = new RoomManager({ stats, botThinkMs: 5 });
  t.after(() => {
    rm.shutdown();
    fs.rmSync(dir, { force: true, recursive: true });
  });
  const { code } = rm.createRoom('p0', names[0]);
  names.slice(1).forEach((name,i) => rm.joinRoom('p'+(i+1), name, code));
  for (let i = 0; i < bots; ++i) rm.addBot('p0');
  assert.ok(rm.startGame('p0').ok);
  const room = rm.rooms.get(code);
  rm.clearBotTimer(room);
  assert.deepEqual(stats.read(), []);
  return { rm, room, stats, file };
}

// 只构造末轮的起点，仍走真实动作校验、终局排名和房间结算。
function finalTurn(room, lastId, winnerIds) {
  const g = room.game;
  g.players.sort((a, b) => Number(a.id === lastId) - Number(b.id === lastId));
  g.currentPlayerIndex = g.players.length - 1;
  g.finalRound = true;
  g.players.forEach(p => { p.points = winnerIds.includes(p.id) ? 15 : 0; });
}
const take = { type: 'TAKE_GEMS', gems: ['white','blue','green'] };

test('单人加 AI 不上榜', t => {
  const { rm, room, stats } = match(t, ['甲'], 3);
  finalTurn(room, 'p0', ['p0']);
  assert.ok(rm.handleGameAction('p0', take).ok);
  assert.equal(room.statsStatus, 'solo');
  assert.deepEqual(stats.read(), []);
});

test('结算只写一次，重开累加，同分共享，重读保留原战绩', t => {
  const { rm, room, stats, file } = match(t, ['小满', '青山']);
  finalTurn(room, 'p1', ['p0']);
  assert.ok(rm.handleGameAction('p1', take).ok);
  assert.equal(room.statsStatus, 'recorded');
  rm.afterAction(room);
  rm.broadcastRoom(room);
  assert.equal(rm.handleGameAction('p1', take).ok, false);
  assert.deepEqual(stats.read(), [{ name: '小满', games: 1, wins: 1 }, { name: '青山', games: 1, wins: 0 }]);
  assert.ok(rm.returnToWaiting('p0').ok);
  assert.ok(rm.startGame('p0').ok);
  finalTurn(room, 'p1', ['p0', 'p1']);
  assert.ok(rm.handleGameAction('p1', take).ok);
  assert.deepEqual(new WinStats(file).read(), [{ name: '小满', games: 2, wins: 2 }, { name: '青山', games: 2, wins: 1 }]);
});

test('机器人结束混合局且获胜，只给真人增加参赛次数', async t => {
  const { rm, room, stats } = match(t, ['甲','乙'], 1);
  const bot = room.players.find(p => p.isBot);
  finalTurn(room, bot.id, [bot.id]);
  rm.scheduleBotIfNeeded(room);
  await pause(50);
  assert.equal(room.statsStatus, 'recorded');
  assert.deepEqual(stats.read(), [{ name: '甲', games: 1, wins: 0 }, { name: '乙', games: 1, wins: 0 }]);
});

test('以开局身份和昵称为准，托管不产生新昵称', t => {
  const { rm, room, stats } = match(t, ['__proto__', '小鱼'], 1);
  finalTurn(room, 'p0', ['p1']);
  rm.leaveRoom('p1');
  assert.ok(rm.handleGameAction('p0', take).ok);
  assert.deepEqual(stats.read(), [{ name: '__proto__', games: 1, wins: 0 }, { name: '小鱼', games: 1, wins: 1 }]);
});

test('同名按人次累加，未完成的对局不计入', t => {
  const { rm, room, stats } = match(t, ['风', '风']);
  finalTurn(room, 'p0', ['p1']);
  assert.ok(rm.handleGameAction('p0', take).ok);
  assert.ok(rm.returnToWaiting('p0').ok);
  assert.ok(rm.startGame('p0').ok);
  rm.destroyRoom(room.code);
  assert.deepEqual(stats.read(), [{ name: '风', games: 2, wins: 1 }]);
});

test('战绩文件损坏时不覆盖，也不妨碍结算', t => {
  const { rm, room, file } = match(t, ['甲','乙']);
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, '{');
  finalTurn(room, 'p0', ['p0']);
  assert.ok(rm.handleGameAction('p0', take).ok);
  assert.equal(room.status, 'finished');
  assert.equal(room.statsStatus, 'error');
  assert.equal(fs.readFileSync(file,'utf8'), '{');
});
