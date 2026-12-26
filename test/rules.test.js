const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { setTimeout: pause } = require('node:timers/promises');

const { ALL_CARDS, ALL_NOBLES, GEM_COLORS } = require('../server/cards');
const {
  createGameState,
  handleAction,
  buildClientView,
  computePayment,
  decideBotAction
} = require('../server/engine');
const { RoomManager } = require('../server/roomManager');

function makePlayers(count, opts = {}) {
  const colors = ['#f59e0b', '#38bdf8', '#ec4899', '#34d399'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `商人${i + 1}`,
    username: opts.withOpy ? `merchant_${i + 1}` : '',
    userId: opts.withOpy ? String(100 + i) : '',
    isBot: Boolean(opts.botIndices && opts.botIndices.includes(i)),
    avatarColor: colors[i % colors.length]
  }));
}

function makeFixedOrderGame(players) {
  const game = createGameState(players);
  game.players.sort((a, b) => a.id.localeCompare(b.id));
  game.players.forEach((p, idx) => { p.seatIndex = idx; });
  game.currentPlayerIndex = 0;
  return game;
}

test('官方卡库完整性：90 张发展卡（40/30/20）与 10 位贵族卡', () => {
  assert.equal(ALL_CARDS.length, 90);
  assert.equal(ALL_CARDS.filter((c) => c.level === 1).length, 40);
  assert.equal(ALL_CARDS.filter((c) => c.level === 2).length, 30);
  assert.equal(ALL_CARDS.filter((c) => c.level === 3).length, 20);

  for (const lvl of [1, 2, 3]) {
    const expectedPerColor = lvl === 1 ? 8 : lvl === 2 ? 6 : 4;
    for (const color of GEM_COLORS) {
      assert.equal(
        ALL_CARDS.filter((c) => c.level === lvl && c.bonus === color).length,
        expectedPerColor
      );
    }
  }

  assert.equal(ALL_NOBLES.length, 10);
  assert.ok(ALL_NOBLES.every((n) => n.points === 3));
  const twoColorNobles = ALL_NOBLES.filter((n) =>
    GEM_COLORS.filter((c) => n.requirements[c] === 4).length === 2
  );
  const threeColorNobles = ALL_NOBLES.filter((n) =>
    GEM_COLORS.filter((c) => n.requirements[c] === 3).length === 3
  );
  assert.equal(twoColorNobles.length, 5);
  assert.equal(threeColorNobles.length, 5);
});

test('不同人数开局配置：2P=4筹码+3贵族 / 3P=5筹码+4贵族 / 4P=7筹码+5贵族 / 黄金恒为5', () => {
  const cases = [
    { count: 2, gems: 4, nobles: 3 },
    { count: 3, gems: 5, nobles: 4 },
    { count: 4, gems: 7, nobles: 5 }
  ];
  for (const tc of cases) {
    const g = createGameState(makePlayers(tc.count));
    for (const c of GEM_COLORS) {
      assert.equal(g.bank[c], tc.gems);
    }
    assert.equal(g.bank.gold, 5);
    assert.equal(g.nobles.length, tc.nobles);
    assert.equal(g.board[1].filter(Boolean).length, 4);
    assert.equal(g.board[2].filter(Boolean).length, 4);
    assert.equal(g.board[3].filter(Boolean).length, 4);
    assert.equal(g.decks[1].length, 36);
    assert.equal(g.decks[2].length, 26);
    assert.equal(g.decks[3].length, 16);
  }
});

test('拿取筹码规则：2同色须银行≥4；禁止直拿黄金；银行仅剩1或2色时允许少拿', () => {
  const g = makeFixedOrderGame(makePlayers(2));
  const p0 = g.players[0];

  // 不能直接拿黄金
  assert.equal(handleAction(g, p0.id, { type: 'TAKE_GEMS', gems: ['gold'] }).ok, false);
  assert.equal(handleAction(g, p0.id, { type: 'TAKE_GEMS', gems: ['white', 'blue', 'gold'] }).ok, false);

  // 2P 银行初始为 4，拿 2 枚同色合法
  assert.equal(handleAction(g, p0.id, { type: 'TAKE_GEMS', gems: ['white', 'white'] }).ok, true);
  assert.equal(g.bank.white, 2);
  assert.equal(p0.tokens.white, 2);

  // 轮到 p1：银行 white 只剩 2（<4），拿 2 枚同色必须被拒绝
  const p1 = g.players[1];
  assert.equal(handleAction(g, p1.id, { type: 'TAKE_GEMS', gems: ['white', 'white'] }).ok, false);

  // 银行设为 3 枚也拒绝拿 2 同色
  g.bank.blue = 3;
  assert.equal(handleAction(g, p1.id, { type: 'TAKE_GEMS', gems: ['blue', 'blue'] }).ok, false);

  // 银行仅剩 2 种颜色时允许拿 2 枚异色
  g.bank = { white: 0, blue: 2, green: 1, red: 0, black: 0, gold: 5 };
  assert.equal(handleAction(g, p1.id, { type: 'TAKE_GEMS', gems: ['blue'] }).ok, false);
  assert.equal(handleAction(g, p1.id, { type: 'TAKE_GEMS', gems: ['blue', 'green'] }).ok, true);
  assert.equal(g.bank.blue, 1);
  assert.equal(g.bank.green, 0);

  // 银行仅剩 1 种颜色时允许拿 1 枚
  assert.equal(handleAction(g, p0.id, { type: 'TAKE_GEMS', gems: ['blue'] }).ok, true);
  assert.equal(g.bank.blue, 0);
});

test('预留规则：最多3张、可明留或盲留、银行无黄金仍可预留且不获得黄金', () => {
  const g = makeFixedOrderGame(makePlayers(2));
  const p0 = g.players[0];
  const p1 = g.players[1];

  // 明留 1 张（有黄金）
  const origBoardCard = g.board[1][0];
  assert.equal(handleAction(g, p0.id, { type: 'RESERVE_CARD', source: 'board', level: 1, index: 0 }).ok, true);
  assert.equal(p0.reserved.length, 1);
  assert.equal(p0.reserved[0].id, origBoardCard.id);
  assert.equal(p0.tokens.gold, 1);
  assert.equal(g.bank.gold, 4);
  assert.ok(g.board[1][0] && g.board[1][0].id !== origBoardCard.id, 'Board slot refills from deck');

  // 跳过 p1
  assert.equal(handleAction(g, p1.id, { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);

  // 银行黄金为 0 时，盲留仍可成功且不发黄金
  g.bank.gold = 0;
  assert.equal(handleAction(g, p0.id, { type: 'RESERVE_CARD', source: 'deck', level: 2 }).ok, true);
  assert.equal(p0.reserved.length, 2);
  assert.equal(p0.reserved[1].fromDeck, true);
  assert.equal(p0.tokens.gold, 1, 'No gold awarded when gold bank is 0');

  // 对手视角下盲留卡隐藏，自己视角可见
  const oppView = buildClientView(g, p1.id);
  const p0InOpp = oppView.players.find((p) => p.id === p0.id);
  assert.equal(p0InOpp.reserved[1].hidden, true);
  assert.equal(p0InOpp.reserved[1].cost, undefined);
  const selfView = buildClientView(g, p0.id);
  const p0InSelf = selfView.players.find((p) => p.id === p0.id);
  assert.equal(p0InSelf.reserved[1].hidden, false);

  // 再预留 1 张达到 3 张上限
  assert.equal(handleAction(g, p1.id, { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  assert.equal(handleAction(g, p0.id, { type: 'RESERVE_CARD', source: 'board', level: 1, index: 1 }).ok, true);
  assert.equal(p0.reserved.length, 3);

  // 第 4 张预留必须被拒绝
  assert.equal(handleAction(g, p1.id, { type: 'TAKE_GEMS', gems: ['red', 'black', 'white'] }).ok, true);
  assert.equal(handleAction(g, p0.id, { type: 'RESERVE_CARD', source: 'board', level: 1, index: 2 }).ok, false);
});

test('10筹码上限与贵族来访时机：超10枚须先弃置至10枚，弃置后才触发贵族来访', () => {
  const g = makeFixedOrderGame(makePlayers(2));
  const p0 = g.players[0];

  // 设置 p0 已有 9 枚筹码，且已满足某位贵族的永久折扣（模拟上一轮双贵族遗留）
  p0.tokens = { white: 2, blue: 2, green: 2, red: 2, black: 1, gold: 0 };
  g.nobles = [
    {
      id: 'n-test-1',
      name: '测试贵族',
      title: '伯爵',
      points: 3,
      requirements: { white: 3, blue: 3, green: 0, red: 0, black: 0 }
    }
  ];
  p0.bonuses = { white: 3, blue: 3, green: 0, red: 0, black: 0 };

  // 拿 3 枚异色 -> 12 枚 -> 进入 DISCARD_GEMS(2)，此时贵族尚未发放
  assert.equal(handleAction(g, p0.id, { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  assert.deepEqual(g.pendingAction, { type: 'DISCARD_GEMS', count: 2 });
  assert.equal(p0.nobles.length, 0, 'Noble must NOT visit before discarding down to 10');
  assert.equal(g.currentPlayerIndex, 0, 'Turn must not advance before discard');

  // 弃置 2 枚筹码回银行 -> 降到 10 枚 -> 贵族自动来访 + 回合结束
  assert.equal(handleAction(g, p0.id, { type: 'DISCARD_GEMS', gems: { white: 1, blue: 1 } }).ok, true);
  assert.equal(g.pendingAction, null);
  assert.equal(p0.nobles.length, 1, 'Noble visits after discard completes');
  assert.equal(p0.points, 3);
  assert.equal(g.currentPlayerIndex, 1);
});

test('购买卡牌：永久折扣先抵扣，黄金补足差额，消耗筹码返还银行', () => {
  const g = makeFixedOrderGame(makePlayers(2));
  const p0 = g.players[0];
  const card = {
    id: 'test-buy-1',
    level: 2,
    bonus: 'red',
    points: 2,
    cost: { white: 3, blue: 2, green: 0, red: 0, black: 1 }
  };
  g.board[2][0] = card;
  g.bank = { white: 2, blue: 2, green: 4, red: 4, black: 3, gold: 3 };
  p0.bonuses = { white: 1, blue: 0, green: 0, red: 0, black: 1 }; // 需要 2W + 2B
  p0.tokens = { white: 1, blue: 2, green: 0, red: 0, black: 0, gold: 2 }; // 差 1W，用 1 黄金补足

  const preview = computePayment(p0, card);
  assert.equal(preview.affordable, true);
  assert.equal(preview.goldNeeded, 1);
  assert.deepEqual(preview.pay, { white: 1, blue: 2, green: 0, red: 0, black: 0, gold: 1 });

  assert.equal(handleAction(g, p0.id, { type: 'BUY_CARD', source: 'board', level: 2, index: 0 }).ok, true);
  assert.equal(p0.points, 2);
  assert.equal(p0.bonuses.red, 1);
  assert.equal(p0.cards.length, 1);
  assert.deepEqual(p0.tokens, { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 1 });
  assert.equal(g.bank.white, 3);
  assert.equal(g.bank.blue, 4);
  assert.equal(g.bank.gold, 4);
});

test('每回合最多迎接 1 位贵族：同时满足 2 位贵族时由玩家择一，另一位留在场上', () => {
  const g = makeFixedOrderGame(makePlayers(2));
  const p0 = g.players[0];
  g.nobles = [
    { id: 'n-a', name: '贵族A', title: '公爵', points: 3, requirements: { white: 4, blue: 4, green: 0, red: 0, black: 0 } },
    { id: 'n-b', name: '贵族B', title: '女伯爵', points: 3, requirements: { white: 3, blue: 3, green: 3, red: 0, black: 0 } }
  ];
  p0.bonuses = { white: 3, blue: 4, green: 3, red: 0, black: 0 };
  g.board[1][0] = { id: 'free-white', level: 1, bonus: 'white', points: 0, cost: { white: 0, blue: 0, green: 0, red: 0, black: 0 } };

  // 买下白卡后 white=4, blue=4, green=3，同时满足 n-a 与 n-b
  assert.equal(handleAction(g, p0.id, { type: 'BUY_CARD', source: 'board', level: 1, index: 0 }).ok, true);
  assert.deepEqual(g.pendingAction, { type: 'CHOOSE_NOBLE', nobleIds: ['n-a', 'n-b'] });
  assert.equal(p0.nobles.length, 0);

  // 未选贵族前不能执行其他行动
  assert.equal(handleAction(g, p0.id, { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, false);

  // 选择 n-b
  assert.equal(handleAction(g, p0.id, { type: 'CHOOSE_NOBLE', nobleId: 'n-b' }).ok, true);
  assert.equal(g.pendingAction, null);
  assert.equal(p0.nobles.length, 1);
  assert.equal(p0.nobles[0].id, 'n-b');
  assert.equal(p0.points, 3);
  assert.equal(g.nobles.length, 1);
  assert.equal(g.nobles[0].id, 'n-a');
  assert.equal(g.currentPlayerIndex, 1);

  // AI 择贵族阻断测试：也应返回有效 CHOOSE_NOBLE
  g.pendingAction = { type: 'CHOOSE_NOBLE', nobleIds: ['n-a'] };
  const botChoice = decideBotAction(g);
  assert.deepEqual(botChoice, { type: 'CHOOSE_NOBLE', nobleId: 'n-a' });
});

test('终局补齐本轮与官方平分决胜：购买发展卡更少者胜，卡数也相同则共享胜利', () => {
  // 场景 1：先手达 15 分，必须补完本轮，且同分时买卡更少者胜
  const g1 = makeFixedOrderGame(makePlayers(2));
  const [p0, p1] = g1.players;
  p0.points = 12;
  p0.cards = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }, { id: 'a4' }, { id: 'a5' }]; // 5 张
  p1.points = 15;
  p1.cards = [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }]; // 3 张
  p1.reserved = [{ id: 'r1' }, { id: 'r2' }, { id: 'r3' }]; // 预留卡不计入决胜张数
  g1.board[3][0] = { id: 'win-3pt', level: 3, bonus: 'blue', points: 3, cost: { white: 0, blue: 0, green: 0, red: 0, black: 0 } };

  assert.equal(handleAction(g1, p0.id, { type: 'BUY_CARD', source: 'board', level: 3, index: 0 }).ok, true);
  assert.equal(g1.finalRound, true);
  assert.equal(g1.status, 'playing', 'Must let remaining players finish the round');
  assert.equal(g1.currentPlayerIndex, 1);

  // p1 完成本轮行动（拿 3 异色），同为 15 分，p1 仅买 3 张 vs p0 买 6 张 -> p1 独胜
  assert.equal(handleAction(g1, p1.id, { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  assert.equal(g1.status, 'finished');
  assert.equal(g1.rankings[0].id, p1.id);
  assert.equal(g1.rankings[0].isWinner, true);
  assert.equal(g1.rankings[0].rank, 1);
  assert.equal(g1.rankings[1].id, p0.id);
  assert.equal(g1.rankings[1].isWinner, false);
  assert.equal(g1.rankings[1].rank, 2);

  // 场景 2：分数与已购发展卡数完全一致 -> 共享胜利
  const g2 = makeFixedOrderGame(makePlayers(2));
  g2.players[0].points = 16;
  g2.players[0].cards = [{ id: 'c1' }, { id: 'c2' }];
  g2.players[1].points = 16;
  g2.players[1].cards = [{ id: 'd1' }, { id: 'd2' }];
  g2.currentPlayerIndex = 1;
  g2.finalRound = true;
  assert.equal(handleAction(g2, g2.players[1].id, { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  assert.equal(g2.status, 'finished');
  assert.equal(g2.rankings[0].isWinner, true);
  assert.equal(g2.rankings[1].isWinner, true);
  assert.equal(g2.rankings[0].rank, 1);
  assert.equal(g2.rankings[1].rank, 1);
});

test('OpenPlayYard 纯真人上报：仅纯真人实名对局上报；含 AI / 中途托管 / 禁用开关不上报；且暴露 opyUsername 不泄露 userId', async (t) => {
  const received = [];
  const mockServer = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      received.push(JSON.parse(raw));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const port = mockServer.address().port;
  const prevUrl = process.env.OPY_INTERNAL_URL;
  const prevDisable = process.env.OPY_DISABLE_REPORT;
  process.env.OPY_INTERNAL_URL = `http://127.0.0.1:${port}/api/internal/match-result`;
  delete process.env.OPY_DISABLE_REPORT;

  const rm = new RoomManager({ botThinkMs: 10 });
  t.after(async () => {
    rm.shutdown();
    if (prevUrl === undefined) delete process.env.OPY_INTERNAL_URL;
    else process.env.OPY_INTERNAL_URL = prevUrl;
    if (prevDisable === undefined) delete process.env.OPY_DISABLE_REPORT;
    else process.env.OPY_DISABLE_REPORT = prevDisable;
    await new Promise((resolve) => mockServer.close(resolve));
  });

  // 1) 纯真人实名对局：校验 broadcastRoom / buildClientView / rankings 暴露 opyUsername 不泄露 userId，并上报 OPY
  const idA = { userId: '101', username: 'alice_opy', nickname: '爱丽丝' };
  const idB = { userId: '202', username: 'bob_opy', nickname: '鲍勃' };
  const sentMessages = [];
  const fakeWs = { readyState: 1, send: (raw) => sentMessages.push(JSON.parse(raw)) };
  rm.registerSocket('cA', fakeWs, idA);
  const { code } = rm.createRoom('cA', '爱丽丝', idA);
  rm.joinRoom('cB', '鲍勃', code, idB);
  assert.equal(rm.startGame('cA').ok, true);

  const room = rm.rooms.get(code);
  assert.equal(room.aiParticipated, false);

  const view = buildClientView(room.game, 'cA');
  assert.ok(view.players.some((p) => p.opyUsername === 'alice_opy'));
  assert.ok(view.players.some((p) => p.opyUsername === 'bob_opy'));
  assert.ok(view.players.every((p) => !('userId' in p)), 'buildClientView must not leak userId');

  const lastRoomMsg = sentMessages.filter((m) => m.type === 'ROOM_STATE').pop();
  assert.equal(lastRoomMsg.room.players[0].opyUsername, 'alice_opy');
  assert.equal(lastRoomMsg.room.players[1].opyUsername, 'bob_opy');
  assert.ok(lastRoomMsg.room.players.every((p) => !('userId' in p)), 'broadcastRoom must not leak userId');

  // 触发正常终局
  room.game.players.sort((a, b) => a.id.localeCompare(b.id));
  room.game.currentPlayerIndex = 1;
  room.game.finalRound = true;
  room.game.players[0].points = 16;
  room.game.players[1].points = 12;
  assert.equal(rm.handleGameAction('cB', { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  assert.equal(room.game.rankings[0].opyUsername, 'alice_opy');
  assert.equal(room.game.rankings[1].opyUsername, 'bob_opy');
  assert.ok(room.game.rankings.every((r) => !('userId' in r)), 'rankings must not leak userId');

  await pause(80);
  assert.equal(received.length, 1, 'Pure human OPY match must be reported once');
  assert.equal(received[0].game_slug, 'splendor');
  assert.equal(received[0].has_ai, false);
  assert.equal(received[0].players.length, 2);
  assert.deepEqual(
    received[0].players.find((p) => p.user_id === '101'),
    { user_id: '101', is_winner: true, score: 16, is_bot: false }
  );

  // 2) 2 真人 + AI 补位开局的对局：仍应为 2 名真人上报 OPY
  const { code: codeAi } = rm.createRoom('cC', '卡罗尔', { userId: '303', username: 'carol', nickname: '卡罗尔' });
  rm.joinRoom('cD', '大卫', codeAi, { userId: '404', username: 'dave', nickname: '大卫' });
  rm.addBot('cC');
  assert.equal(rm.startGame('cC').ok, true);
  const roomAi = rm.rooms.get(codeAi);
  rm.clearBotTimer(roomAi);
  assert.equal(roomAi.aiParticipated, true);
  roomAi.game.players.sort((a, b) => Number(a.id === 'cC') - Number(b.id === 'cC'));
  roomAi.game.currentPlayerIndex = roomAi.game.players.length - 1;
  roomAi.game.finalRound = true;
  roomAi.game.players[roomAi.game.currentPlayerIndex].points = 15;
  assert.equal(rm.handleGameAction('cC', { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  await pause(60);
  assert.equal(received.length, 2, 'Match with >=2 humans + AI bot MUST report human accounts to OPY');
  assert.equal(received[1].has_ai, true);
  assert.equal(received[1].players.length, 2);

  // 3) 中途有玩家离开触发 AI 托管：仍按原 2 名真人账号上报 OPY
  const { code: codeAuto } = rm.createRoom('cE', '伊娃', { userId: '505', username: 'eva', nickname: '伊娃' });
  rm.joinRoom('cF', '弗兰克', codeAuto, { userId: '606', username: 'frank', nickname: '弗兰克' });
  assert.equal(rm.startGame('cE').ok, true);
  const roomAuto = rm.rooms.get(codeAuto);
  rm.clearBotTimer(roomAuto);
  rm.leaveRoom('cF'); // 中途离房触发 AI 托管
  assert.equal(roomAuto.aiParticipated, true);
  rm.clearBotTimer(roomAuto);
  roomAuto.game.players.sort((a, b) => Number(a.id === 'cE') - Number(b.id === 'cE'));
  roomAuto.game.currentPlayerIndex = 1;
  roomAuto.game.finalRound = true;
  roomAuto.game.players[1].points = 15;
  assert.equal(rm.handleGameAction('cE', { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  await pause(60);
  assert.equal(received.length, 3, 'Match with >=2 humans and mid-game AI takeover MUST still report to OPY');
  assert.equal(received[2].players.length, 2);

  // 4) 单人 + AI 练手局（仅 1 名真人）：不上报 OPY
  const { code: codeSolo } = rm.createRoom('cS', '独行侠', { userId: '808', username: 'solo_s', nickname: '独行侠' });
  rm.addBot('cS');
  assert.equal(rm.startGame('cS').ok, true);
  const roomSolo = rm.rooms.get(codeSolo);
  rm.clearBotTimer(roomSolo);
  roomSolo.game.players.sort((a, b) => Number(a.id === 'cS') - Number(b.id === 'cS'));
  roomSolo.game.currentPlayerIndex = 1;
  roomSolo.game.finalRound = true;
  roomSolo.game.players[1].points = 15;
  assert.equal(rm.handleGameAction('cS', { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  await pause(60);
  assert.equal(received.length, 3, 'Solo 1-human + AI match must NOT be reported to OPY');

  // 5) OPY_DISABLE_REPORT=1 时禁止上报
  process.env.OPY_DISABLE_REPORT = '1';
  const { code: codeDis } = rm.createRoom('cG', '格蕾丝', { userId: '707', username: 'grace', nickname: '格蕾丝' });
  rm.joinRoom('cH', '海伦', codeDis, { userId: '909', username: 'helen', nickname: '海伦' });
  assert.equal(rm.startGame('cG').ok, true);
  const roomDis = rm.rooms.get(codeDis);
  roomDis.game.players.sort((a, b) => a.id.localeCompare(b.id));
  roomDis.game.currentPlayerIndex = 1;
  roomDis.game.finalRound = true;
  roomDis.game.players[0].points = 15;
  assert.equal(rm.handleGameAction('cH', { type: 'TAKE_GEMS', gems: ['white', 'blue', 'green'] }).ok, true);
  await pause(60);
  assert.equal(received.length, 3, 'OPY_DISABLE_REPORT=1 must suppress reporting');
});
