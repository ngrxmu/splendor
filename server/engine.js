/**
 * 《璀璨宝石》Splendor 标准版核心规则引擎 + 策略 AI
 * 严格遵循官方 2-4 人标准版规则：
 * - 筹码数量：2人各4枚 / 3人各5枚 / 4人各7枚，黄金固定5枚
 * - 贵族数量：玩家人数 + 1
 * - 行动4选1：拿3异色 / 拿2同色(堆≥4) / 预留卡牌+1黄金(最多3张) / 购买卡牌
 * - 筹码上限：回合末超过10枚须弃至10枚
 * - 贵族来访：满足条件自动来访；同时满足多位贵族时由玩家任选1位（每回合最多1位）
 * - 终局判定：有人达15分触发最后一轮，补齐本轮后声望最高者胜；平分则买卡张数更少者胜
 */

const { GEM_COLORS, ALL_TOKENS, GEM_META, createDecks, pickNobles } = require('./cards');

const WIN_POINTS = 15;
const MAX_TOKENS = 10;
const MAX_RESERVED = 3;

function createEmptyTokens() {
  return { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
}

function createEmptyBonuses() {
  return { white: 0, blue: 0, green: 0, red: 0, black: 0 };
}

function totalTokens(tokens) {
  let sum = 0;
  for (const t of ALL_TOKENS) sum += tokens[t] || 0;
  return sum;
}

function createGameState(roomPlayers) {
  const count = roomPlayers.length;
  const gemSupply = count === 2 ? 4 : count === 3 ? 5 : 7;

  const bank = {
    white: gemSupply,
    blue: gemSupply,
    green: gemSupply,
    red: gemSupply,
    black: gemSupply,
    gold: 5
  };

  const decks = createDecks();
  const board = {
    1: [decks[1].pop() || null, decks[1].pop() || null, decks[1].pop() || null, decks[1].pop() || null],
    2: [decks[2].pop() || null, decks[2].pop() || null, decks[2].pop() || null, decks[2].pop() || null],
    3: [decks[3].pop() || null, decks[3].pop() || null, decks[3].pop() || null, decks[3].pop() || null]
  };

  const nobles = pickNobles(count);

  // 随机起始顺序或保留入座顺序（为了公平且清晰，随机决定起始玩家后按顺时针排列）
  const startOffset = Math.floor(Math.random() * count);
  const ordered = [];
  for (let i = 0; i < count; i++) {
    const p = roomPlayers[(startOffset + i) % count];
    ordered.push({
      id: p.id,
      name: p.name,
      opyUsername: p.isBot ? '' : (p.username || p.opyUsername || ''),
      isBot: !!p.isBot,
      avatarColor: p.avatarColor,
      seatIndex: i,
      points: 0,
      tokens: createEmptyTokens(),
      bonuses: createEmptyBonuses(),
      cards: [],
      reserved: [],
      nobles: []
    });
  }

  const game = {
    status: 'playing', // 'playing' | 'finished'
    round: 1,
    turnSeq: 1,
    currentPlayerIndex: 0,
    finalRound: false,
    finalRoundTriggerBy: null,
    bank,
    decks,
    board,
    nobles,
    players: ordered,
    pendingAction: null, // null | { type: 'DISCARD_GEMS', count } | { type: 'CHOOSE_NOBLE', nobleIds: [] }
    consecutivePasses: 0,
    lastAction: null,
    rankings: null,
    log: []
  };

  pushLog(game, `宝石交易会开幕！共 ${count} 位商人，${ordered[0].name} 为起始玩家。`, 'system');
  return game;
}

function pushLog(game, text, kind = 'action') {
  game.log.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    round: game.round,
    text,
    kind,
    ts: Date.now()
  });
  if (game.log.length > 60) game.log.shift();
}

function computePayment(player, card) {
  const pay = createEmptyTokens();
  let goldNeeded = 0;

  for (const c of GEM_COLORS) {
    const cost = card.cost[c] || 0;
    const discount = player.bonuses[c] || 0;
    const required = Math.max(0, cost - discount);
    const have = player.tokens[c] || 0;
    const useColor = Math.min(have, required);
    pay[c] = useColor;
    goldNeeded += required - useColor;
  }

  pay.gold = goldNeeded;
  const affordable = (player.tokens.gold || 0) >= goldNeeded;
  return { affordable, pay, goldNeeded };
}

function resolvePayment(player, card, customPayment) {
  if (!customPayment || typeof customPayment !== 'object') {
    const base = computePayment(player, card);
    return { ok: base.affordable, ...base, error: base.affordable ? null : '你的宝石与黄金不足以购买此发展卡' };
  }

  const pay = createEmptyTokens();
  let goldNeeded = 0;

  for (const c of ALL_TOKENS) {
    const n = Number(customPayment[c] || 0);
    if (!Number.isInteger(n) || n < 0) {
      return { ok: false, affordable: false, error: '支付筹码数量无效' };
    }
    if (n > (player.tokens[c] || 0)) {
      return { ok: false, affordable: false, error: `${GEM_META[c].name}筹码不足` };
    }
    pay[c] = n;
  }

  for (const c of GEM_COLORS) {
    const cost = card.cost[c] || 0;
    const discount = player.bonuses[c] || 0;
    const required = Math.max(0, cost - discount);
    if (pay[c] > required) {
      return { ok: false, affordable: false, error: `支付的${GEM_META[c].name}超过了卡牌实际所需数量` };
    }
    goldNeeded += required - pay[c];
  }

  if (pay.gold !== goldNeeded) {
    return { ok: false, affordable: false, error: `需恰好支付 ${goldNeeded} 枚黄金来补足差额` };
  }

  return { ok: true, affordable: true, pay, goldNeeded };
}

function getEligibleNobles(game, player) {
  return game.nobles.filter((noble) =>
    GEM_COLORS.every((c) => (player.bonuses[c] || 0) >= (noble.requirements[c] || 0))
  );
}

function formatGemsSummary(gemsMap) {
  const parts = [];
  for (const c of ALL_TOKENS) {
    const n = gemsMap[c] || 0;
    if (n > 0) parts.push(`${GEM_META[c].name}×${n}`);
  }
  return parts.join('、');
}

function hasAnyLegalMove(game, player) {
  // 1. 能否拿筹码
  const availColors = GEM_COLORS.filter((c) => game.bank[c] > 0);
  if (availColors.length > 0) return true;
  // 2. 能否预留
  if (player.reserved.length < MAX_RESERVED) {
    for (const lvl of [1, 2, 3]) {
      if (game.board[lvl].some(Boolean) || game.decks[lvl].length > 0) return true;
    }
  }
  // 3. 能否买牌
  for (const lvl of [1, 2, 3]) {
    for (const card of game.board[lvl]) {
      if (card && computePayment(player, card).affordable) return true;
    }
  }
  for (const card of player.reserved) {
    if (computePayment(player, card).affordable) return true;
  }
  return false;
}

function handleAction(game, playerId, action) {
  if (!game || game.status !== 'playing') {
    return { ok: false, error: '当前对局未在进行中' };
  }

  const player = game.players[game.currentPlayerIndex];
  if (!player || player.id !== playerId) {
    return { ok: false, error: '还没轮到你的回合' };
  }

  const type = action && action.type;

  // ==================== 待处理阶段：弃置多余筹码 ====================
  if (game.pendingAction && game.pendingAction.type === 'DISCARD_GEMS') {
    if (type !== 'DISCARD_GEMS') {
      return { ok: false, error: `你的筹码超过 10 枚，请先弃置 ${game.pendingAction.count} 枚筹码` };
    }
    const discard = action.gems || {};
    const cleanDiscard = createEmptyTokens();
    let sum = 0;
    for (const c of ALL_TOKENS) {
      const n = Number(discard[c] || 0);
      if (!Number.isInteger(n) || n < 0) {
        return { ok: false, error: '弃置筹码数量无效' };
      }
      if (n > (player.tokens[c] || 0)) {
        return { ok: false, error: `${GEM_META[c].name}数量不足，无法弃置` };
      }
      cleanDiscard[c] = n;
      sum += n;
    }
    if (sum !== game.pendingAction.count) {
      return { ok: false, error: `需要恰好弃置 ${game.pendingAction.count} 枚筹码` };
    }

    for (const c of ALL_TOKENS) {
      const n = cleanDiscard[c];
      if (n > 0) {
        player.tokens[c] -= n;
        game.bank[c] += n;
      }
    }

    game.pendingAction = null;
    pushLog(game, `${player.name} 弃置了 ${formatGemsSummary(cleanDiscard)}`, 'discard');
    game.lastAction = {
      seq: ++game.turnSeq,
      playerId: player.id,
      playerName: player.name,
      type: 'DISCARD_GEMS',
      discard: cleanDiscard
    };

    return proceedAfterMainAction(game, player);
  }

  // ==================== 待处理阶段：多贵族二选一 ====================
  if (game.pendingAction && game.pendingAction.type === 'CHOOSE_NOBLE') {
    if (type !== 'CHOOSE_NOBLE') {
      return { ok: false, error: '有多位贵族同时青睐你，请先选择 1 位贵族来访' };
    }
    const nobleId = action.nobleId;
    if (!game.pendingAction.nobleIds.includes(nobleId)) {
      return { ok: false, error: '所选贵族不符合来访条件' };
    }
    const idx = game.nobles.findIndex((n) => n.id === nobleId);
    if (idx === -1) {
      return { ok: false, error: '该贵族已被邀请' };
    }
    const [noble] = game.nobles.splice(idx, 1);
    player.nobles.push(noble);
    player.points += noble.points;
    game.pendingAction = null;

    pushLog(game, `👑 贵族「${noble.name}」拜访了 ${player.name}（+${noble.points} 声望）！`, 'noble');
    game.lastAction = {
      seq: ++game.turnSeq,
      playerId: player.id,
      playerName: player.name,
      type: 'CHOOSE_NOBLE',
      nobleVisited: noble
    };

    return finishTurn(game, player);
  }

  // ==================== 正常主行动（4 选 1）====================
  if (type === 'TAKE_GEMS') {
    const gems = Array.isArray(action.gems) ? action.gems : [];
    if (gems.length < 1 || gems.length > 3) {
      return { ok: false, error: '请选择 3 枚不同颜色的宝石，或 2 枚同色宝石' };
    }
    for (const c of gems) {
      if (!GEM_COLORS.includes(c)) {
        return { ok: false, error: '不能直接拿取黄金筹码（仅可通过预留发展卡获得）' };
      }
    }

    const availColors = GEM_COLORS.filter((c) => game.bank[c] > 0);
    const counts = {};
    for (const c of gems) counts[c] = (counts[c] || 0) + 1;
    const distinct = Object.keys(counts);

    if (distinct.length === 1 && gems.length === 2) {
      // 拿取 2 枚同色宝石：要求银行剩余 >= 4
      const color = distinct[0];
      if (game.bank[color] < 4) {
        return { ok: false, error: `拿取 2 枚同色${GEM_META[color].name}时，银行该色剩余至少需 4 枚` };
      }
      game.bank[color] -= 2;
      player.tokens[color] += 2;
    } else if (distinct.length === gems.length) {
      // 拿取不同颜色宝石（通常 3 枚；银行可用颜色不足 3 种时允许拿取全部可用颜色）
      const requiredMax = Math.min(3, availColors.length);
      if (requiredMax === 0) {
        return { ok: false, error: '银行已无宝石筹码可拿' };
      }
      if (gems.length !== requiredMax) {
        return { ok: false, error: `请选择 ${requiredMax} 枚不同颜色的宝石` };
      }
      for (const c of distinct) {
        if (game.bank[c] < 1) {
          return { ok: false, error: `银行中已无${GEM_META[c].name}` };
        }
      }
      for (const c of distinct) {
        game.bank[c] -= 1;
        player.tokens[c] += 1;
      }
    } else {
      return { ok: false, error: '拿取筹码组合无效：仅允许拿 3 枚异色或 2 枚同色' };
    }

    game.consecutivePasses = 0;
    pushLog(game, `${player.name} 拿取了 ${formatGemsSummary(counts)}`, 'gems');
    game.lastAction = {
      seq: ++game.turnSeq,
      playerId: player.id,
      playerName: player.name,
      type: 'TAKE_GEMS',
      gems: counts
    };

    const excess = totalTokens(player.tokens) - MAX_TOKENS;
    if (excess > 0) {
      game.pendingAction = { type: 'DISCARD_GEMS', count: excess };
      return { ok: true };
    }

    return proceedAfterMainAction(game, player);
  }

  if (type === 'RESERVE_CARD') {
    if (player.reserved.length >= MAX_RESERVED) {
      return { ok: false, error: '最多只能同时预留 3 张发展卡' };
    }

    const level = Number(action.level);
    if (![1, 2, 3].includes(level)) {
      return { ok: false, error: '卡牌等级无效' };
    }

    let card = null;
    let fromDeck = false;

    if (action.source === 'deck') {
      if (game.decks[level].length === 0) {
        return { ok: false, error: `${level} 级牌库已空，无法盲留` };
      }
      card = game.decks[level].pop();
      fromDeck = true;
    } else if (action.source === 'board') {
      const idx = Number(action.index);
      if (!Number.isInteger(idx) || idx < 0 || idx > 3 || !game.board[level][idx]) {
        return { ok: false, error: '场上该位置没有发展卡' };
      }
      card = game.board[level][idx];
      game.board[level][idx] = game.decks[level].pop() || null;
    } else {
      return { ok: false, error: '预留来源无效' };
    }

    const reservedCard = { ...card, fromDeck };
    player.reserved.push(reservedCard);

    let gotGold = false;
    if (game.bank.gold > 0) {
      game.bank.gold -= 1;
      player.tokens.gold += 1;
      gotGold = true;
    }

    game.consecutivePasses = 0;
    const desc = fromDeck
      ? `从 ${level} 级牌库盲留了 1 张发展卡`
      : `预留了 1 张 ${level} 级${GEM_META[card.bonus].name}卡${card.points > 0 ? `(${card.points}分)` : ''}`;
    pushLog(game, `${player.name} ${desc}${gotGold ? '，并获得 1 枚黄金' : '（黄金已空）'}`, 'reserve');

    game.lastAction = {
      seq: ++game.turnSeq,
      playerId: player.id,
      playerName: player.name,
      type: 'RESERVE_CARD',
      level,
      fromDeck,
      gotGold,
      cardId: card.id
    };

    const excess = totalTokens(player.tokens) - MAX_TOKENS;
    if (excess > 0) {
      game.pendingAction = { type: 'DISCARD_GEMS', count: excess };
      return { ok: true };
    }

    return proceedAfterMainAction(game, player);
  }

  if (type === 'BUY_CARD') {
    let card = null;
    let fromReserved = false;
    let boardLevel = null;
    let boardIdx = null;
    let reservedIdx = -1;

    if (action.source === 'board') {
      boardLevel = Number(action.level);
      boardIdx = Number(action.index);
      if (![1, 2, 3].includes(boardLevel) || !Number.isInteger(boardIdx) || boardIdx < 0 || boardIdx > 3) {
        return { ok: false, error: '卡牌位置无效' };
      }
      card = game.board[boardLevel][boardIdx];
      if (!card) return { ok: false, error: '该位置已无卡牌' };
    } else if (action.source === 'reserved') {
      fromReserved = true;
      reservedIdx = player.reserved.findIndex((c) => c.id === action.cardId);
      if (reservedIdx === -1) {
        return { ok: false, error: '未在你的预留区找到该卡牌' };
      }
      card = player.reserved[reservedIdx];
    } else {
      return { ok: false, error: '购买来源无效' };
    }

    const payResult = resolvePayment(player, card, action.payment);
    if (!payResult.ok || !payResult.affordable) {
      return { ok: false, error: payResult.error || '你的宝石与黄金不足以购买此发展卡' };
    }
    const { pay } = payResult;

    game.consecutivePasses = 0;

    // 扣除筹码并返还银行
    for (const c of ALL_TOKENS) {
      if (pay[c] > 0) {
        player.tokens[c] -= pay[c];
        game.bank[c] += pay[c];
      }
    }

    // 从来源移除并补牌
    if (fromReserved) {
      player.reserved.splice(reservedIdx, 1);
    } else {
      game.board[boardLevel][boardIdx] = game.decks[boardLevel].pop() || null;
    }

    const boughtCard = {
      id: card.id,
      level: card.level,
      bonus: card.bonus,
      points: card.points,
      cost: { ...card.cost }
    };
    player.cards.push(boughtCard);
    player.bonuses[boughtCard.bonus] += 1;
    player.points += boughtCard.points;

    const payText = formatGemsSummary(pay);
    const viaRes = fromReserved ? '（从预留区）' : '';
    pushLog(
      game,
      `${player.name} 购买了 ${boughtCard.level} 级${GEM_META[boughtCard.bonus].name}卡${boughtCard.points > 0 ? ` (+${boughtCard.points}★)` : ''}${viaRes}${payText ? `，支付 ${payText}` : '（免费白嫖！）'}`,
      'buy'
    );

    game.lastAction = {
      seq: ++game.turnSeq,
      playerId: player.id,
      playerName: player.name,
      type: 'BUY_CARD',
      card: boughtCard,
      fromReserved,
      pay
    };

    return proceedAfterMainAction(game, player);
  }

  if (type === 'PASS') {
    if (hasAnyLegalMove(game, player) && !player.isBot) {
      return { ok: false, error: '当前仍有可执行的操作，不能跳过回合' };
    }
    game.consecutivePasses = (game.consecutivePasses || 0) + 1;
    pushLog(game, `${player.name} 无可用操作，跳过本回合`, 'system');
    game.lastAction = {
      seq: ++game.turnSeq,
      playerId: player.id,
      playerName: player.name,
      type: 'PASS'
    };
    return proceedAfterMainAction(game, player);
  }

  return { ok: false, error: '未知操作类型' };
}

function proceedAfterMainAction(game, player) {
  const eligible = getEligibleNobles(game, player);
  if (eligible.length === 1) {
    const noble = eligible[0];
    const idx = game.nobles.findIndex((n) => n.id === noble.id);
    if (idx !== -1) {
      game.nobles.splice(idx, 1);
      player.nobles.push(noble);
      player.points += noble.points;
      pushLog(game, `👑 贵族「${noble.name}」自动拜访了 ${player.name}（+${noble.points} 声望）！`, 'noble');
      if (game.lastAction) {
        game.lastAction.nobleVisited = noble;
      }
    }
  } else if (eligible.length > 1) {
    game.pendingAction = {
      type: 'CHOOSE_NOBLE',
      nobleIds: eligible.map((n) => n.id)
    };
    return { ok: true };
  }

  return finishTurn(game, player);
}

function finishTurn(game, player) {
  const nextIdx = (game.currentPlayerIndex + 1) % game.players.length;

  if (!game.finalRound && player.points >= WIN_POINTS) {
    game.finalRound = true;
    game.finalRoundTriggerBy = player.name;
    pushLog(
      game,
      nextIdx === 0
        ? `🔔 ${player.name} 已达到 ${player.points} 声望分！本轮所有玩家均已行动，立即进入终局结算。`
        : `🔔 ${player.name} 已达到 ${player.points} 声望分！触发最后一轮，本轮剩余玩家行动后结算。`,
      'alert'
    );
  }

  // 极端死锁保护：若全员连续无合法操作，直接终局计分避免无限循环
  if (game.consecutivePasses >= game.players.length) {
    game.status = 'finished';
    game.pendingAction = null;
    game.rankings = computeRankings(game);
    const winners = game.rankings.filter((r) => r.isWinner).map((r) => r.name).join(' & ');
    pushLog(game, `⚖️ 场上全员均无可执行操作，对局提前结算！恭喜 ${winners} 获胜！`, 'win');
    return { ok: true };
  }

  if (nextIdx === 0) {
    if (game.finalRound) {
      game.status = 'finished';
      game.pendingAction = null;
      game.rankings = computeRankings(game);
      const winners = game.rankings.filter((r) => r.isWinner).map((r) => r.name).join(' & ');
      pushLog(game, `🏆 对局结束！恭喜 ${winners} 荣膺最璀璨的宝石大师！`, 'win');
      return { ok: true };
    }
    game.round += 1;
    game.currentPlayerIndex = 0;
  } else {
    game.currentPlayerIndex = nextIdx;
  }

  return { ok: true };
}

function computeRankings(game) {
  const sorted = game.players
    .map((p) => ({
      id: p.id,
      name: p.name,
      opyUsername: p.opyUsername || '',
      isBot: !!p.isBot,
      avatarColor: p.avatarColor,
      points: p.points,
      cardCount: p.cards.length,
      nobleCount: p.nobles.length,
      bonuses: { ...p.bonuses },
      tokenCount: totalTokens(p.tokens),
      isWinner: false
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return a.cardCount - b.cardCount; // 平分时买卡更少者胜
    });

  if (sorted.length > 0) {
    const best = sorted[0];
    let rank = 1;
    for (let i = 0; i < sorted.length; i++) {
      const r = sorted[i];
      if (i > 0) {
        const prev = sorted[i - 1];
        if (r.points !== prev.points || r.cardCount !== prev.cardCount) {
          rank = i + 1;
        }
      }
      r.rank = rank;
      if (r.points === best.points && r.cardCount === best.cardCount) {
        r.isWinner = true;
      }
    }
  }

  return sorted;
}

function buildClientView(game, viewerId) {
  const activePlayer = game.players[game.currentPlayerIndex];
  const isMyTurn = game.status === 'playing' && activePlayer && activePlayer.id === viewerId;
  const me = game.players.find((p) => p.id === viewerId);

  return {
    status: game.status,
    round: game.round,
    currentPlayerIndex: game.currentPlayerIndex,
    currentPlayerId: activePlayer ? activePlayer.id : null,
    currentPlayerName: activePlayer ? activePlayer.name : '',
    isMyTurn,
    finalRound: game.finalRound,
    finalRoundTriggerBy: game.finalRoundTriggerBy,
    bank: { ...game.bank },
    deckCounts: {
      1: game.decks[1].length,
      2: game.decks[2].length,
      3: game.decks[3].length
    },
    board: {
      1: game.board[1].map((c) => (c ? { ...c, cost: { ...c.cost } } : null)),
      2: game.board[2].map((c) => (c ? { ...c, cost: { ...c.cost } } : null)),
      3: game.board[3].map((c) => (c ? { ...c, cost: { ...c.cost } } : null))
    },
    nobles: game.nobles.map((n) => ({ ...n, requirements: { ...n.requirements } })),
    pendingAction: isMyTurn && game.pendingAction ? { ...game.pendingAction } : null,
    waitingPendingType: game.pendingAction ? game.pendingAction.type : null,
    canPass: isMyTurn && !game.pendingAction && me ? !hasAnyLegalMove(game, me) : false,
    players: game.players.map((p) => ({
      id: p.id,
      name: p.name,
      opyUsername: p.opyUsername || '',
      isBot: p.isBot,
      avatarColor: p.avatarColor,
      seatIndex: p.seatIndex,
      points: p.points,
      tokens: { ...p.tokens },
      tokenCount: totalTokens(p.tokens),
      bonuses: { ...p.bonuses },
      cardCount: p.cards.length,
      nobles: p.nobles.map((n) => ({ ...n, requirements: { ...n.requirements } })),
      reserved: p.reserved.map((c, idx) => {
        if (c.fromDeck && p.id !== viewerId && game.status !== 'finished') {
          return { id: `hidden-${p.seatIndex}-${idx}`, level: c.level, fromDeck: true, hidden: true };
        }
        return { ...c, cost: { ...c.cost }, hidden: false };
      })
    })),
    lastAction: game.lastAction
      ? (game.lastAction.type === 'RESERVE_CARD' &&
          game.lastAction.fromDeck &&
          game.lastAction.playerId !== viewerId &&
          game.status !== 'finished'
        ? {
            seq: game.lastAction.seq,
            playerId: game.lastAction.playerId,
            playerName: game.lastAction.playerName,
            type: game.lastAction.type,
            level: game.lastAction.level,
            fromDeck: true,
            gotGold: game.lastAction.gotGold
          }
        : { ...game.lastAction })
      : null,
    rankings: game.rankings,
    log: game.log.slice(-30)
  };
}

// ==================== 智能策略 AI ====================
function decideBotAction(game) {
  const player = game.players[game.currentPlayerIndex];
  if (!player) return null;

  // 1. 弃置多余筹码：优先保留目标卡最需要的颜色，最后才弃黄金
  if (game.pendingAction && game.pendingAction.type === 'DISCARD_GEMS') {
    const needToDiscard = game.pendingAction.count;
    const discard = createEmptyTokens();
    const target = pickBestTargetCard(game, player);
    const wanted = {};
    for (const c of GEM_COLORS) {
      wanted[c] = target ? Math.max(0, (target.cost[c] || 0) - (player.bonuses[c] || 0)) : 0;
    }

    const pool = [];
    for (const c of GEM_COLORS) {
      const n = player.tokens[c] || 0;
      for (let i = 0; i < n; i++) {
        // 超出目标需求的优先弃，其次按权重排序
        const surplus = i >= wanted[c] ? 1 : 0;
        pool.push({ color: c, priority: surplus * 10 - (wanted[c] || 0) });
      }
    }
    for (let i = 0; i < (player.tokens.gold || 0); i++) {
      pool.push({ color: 'gold', priority: -100 });
    }
    pool.sort((a, b) => b.priority - a.priority);
    for (let i = 0; i < needToDiscard && i < pool.length; i++) {
      discard[pool[i].color] += 1;
    }
    return { type: 'DISCARD_GEMS', gems: discard };
  }

  // 2. 多贵族来访选择：优先选择对手最接近达标的贵族以阻断对手
  if (game.pendingAction && game.pendingAction.type === 'CHOOSE_NOBLE') {
    const candidates = game.pendingAction.nobleIds
      .map((id) => game.nobles.find((n) => n.id === id))
      .filter(Boolean);
    if (candidates.length > 1) {
      let bestId = candidates[0].id;
      let highestThreat = -1;
      for (const noble of candidates) {
        let threat = 0;
        for (const opp of game.players) {
          if (opp.id === player.id) continue;
          let missing = 0;
          for (const c of GEM_COLORS) {
            missing += Math.max(0, (noble.requirements[c] || 0) - (opp.bonuses[c] || 0));
          }
          threat = Math.max(threat, 20 - missing);
        }
        if (threat > highestThreat) {
          highestThreat = threat;
          bestId = noble.id;
        }
      }
      return { type: 'CHOOSE_NOBLE', nobleId: bestId };
    }
    return { type: 'CHOOSE_NOBLE', nobleId: game.pendingAction.nobleIds[0] };
  }

  // 3. 评估所有可购买的卡牌（场上 + 预留区）
  const buyCandidates = [];
  for (const card of player.reserved) {
    const payInfo = computePayment(player, card);
    if (payInfo.affordable) {
      buyCandidates.push({
        source: 'reserved',
        cardId: card.id,
        card,
        score: scoreCardForBuy(game, player, card, payInfo, true)
      });
    }
  }
  for (const level of [3, 2, 1]) {
    game.board[level].forEach((card, index) => {
      if (!card) return;
      const payInfo = computePayment(player, card);
      if (payInfo.affordable) {
        buyCandidates.push({
          source: 'board',
          level,
          index,
          card,
          score: scoreCardForBuy(game, player, card, payInfo, false)
        });
      }
    });
  }

  if (buyCandidates.length > 0) {
    buyCandidates.sort((a, b) => b.score - a.score);
    const best = buyCandidates[0];
    if (best.source === 'reserved') {
      return { type: 'BUY_CARD', source: 'reserved', cardId: best.cardId };
    }
    return { type: 'BUY_CARD', source: 'board', level: best.level, index: best.index };
  }

  // 4. 寻找最佳目标卡，决定拿筹码还是预留
  const targetInfo = pickBestTargetCardWithMeta(game, player);

  // 若有一张高分卡差很少就能买，且自己预留未满、银行有黄金（或者对手快赢了需要卡牌）
  if (
    targetInfo &&
    targetInfo.source === 'board' &&
    player.reserved.length < MAX_RESERVED &&
    game.bank.gold > 0 &&
    ((targetInfo.card.points >= 3 && targetInfo.missing <= 3) ||
      (targetInfo.card.points >= 2 && totalTokens(player.tokens) >= 8 && targetInfo.missing <= 2))
  ) {
    return {
      type: 'RESERVE_CARD',
      source: 'board',
      level: targetInfo.level,
      index: targetInfo.index
    };
  }

  // 5. 拿取宝石筹码
  const availColors = GEM_COLORS.filter((c) => game.bank[c] > 0);
  if (availColors.length > 0) {
    // 计算每种颜色对目标卡和整体场面的需求分
    const colorNeed = {};
    for (const c of GEM_COLORS) colorNeed[c] = 0;

    if (targetInfo) {
      for (const c of GEM_COLORS) {
        const deficit = Math.max(0, (targetInfo.card.cost[c] || 0) - (player.bonuses[c] || 0) - (player.tokens[c] || 0));
        colorNeed[c] += deficit * 5;
      }
    }
    // 兼顾场上其他容易够到的 I/II 级卡
    for (const lvl of [1, 2]) {
      for (const card of game.board[lvl]) {
        if (!card) continue;
        const missing = calcMissingTokens(player, card);
        if (missing <= 4) {
          for (const c of GEM_COLORS) {
            const deficit = Math.max(0, (card.cost[c] || 0) - (player.bonuses[c] || 0) - (player.tokens[c] || 0));
            if (deficit > 0) colorNeed[c] += (card.points + 1) * (5 - missing) * 0.4;
          }
        }
      }
    }

    // 检查是否应该拿 2 枚同色（目标卡单色缺口 >= 2 且银行 >= 4）
    const doubleCandidates = GEM_COLORS.filter(
      (c) =>
        game.bank[c] >= 4 &&
        targetInfo &&
        (targetInfo.card.cost[c] || 0) - (player.bonuses[c] || 0) - (player.tokens[c] || 0) >= 2
    );
    if (doubleCandidates.length > 0 && (availColors.length < 3 || totalTokens(player.tokens) >= 8 || doubleCandidates.length === 1)) {
      doubleCandidates.sort((a, b) => colorNeed[b] - colorNeed[a]);
      const bestDouble = doubleCandidates[0];
      if (colorNeed[bestDouble] >= 10) {
        return { type: 'TAKE_GEMS', gems: [bestDouble, bestDouble] };
      }
    }

    // 否则拿最多 3 枚不同颜色
    const sortedColors = availColors.slice().sort((a, b) => {
      if (colorNeed[b] !== colorNeed[a]) return colorNeed[b] - colorNeed[a];
      return game.bank[b] - game.bank[a];
    });
    const takeCount = Math.min(3, sortedColors.length);
    return { type: 'TAKE_GEMS', gems: sortedColors.slice(0, takeCount) };
  }

  // 6. 实在无宝石可拿时尝试预留
  if (player.reserved.length < MAX_RESERVED) {
    for (const lvl of [3, 2, 1]) {
      const idx = game.board[lvl].findIndex(Boolean);
      if (idx !== -1) {
        return { type: 'RESERVE_CARD', source: 'board', level: lvl, index: idx };
      }
      if (game.decks[lvl].length > 0) {
        return { type: 'RESERVE_CARD', source: 'deck', level: lvl };
      }
    }
  }

  return { type: 'PASS' };
}

function calcMissingTokens(player, card) {
  let missing = 0;
  for (const c of GEM_COLORS) {
    const req = Math.max(0, (card.cost[c] || 0) - (player.bonuses[c] || 0));
    const have = player.tokens[c] || 0;
    if (req > have) missing += req - have;
  }
  return Math.max(0, missing - (player.tokens.gold || 0));
}

function nobleSynergyScore(game, player, bonusColor) {
  let score = 0;
  for (const noble of game.nobles) {
    const req = noble.requirements[bonusColor] || 0;
    if (req > (player.bonuses[bonusColor] || 0)) {
      let totalRem = 0;
      for (const c of GEM_COLORS) {
        totalRem += Math.max(0, (noble.requirements[c] || 0) - (player.bonuses[c] || 0));
      }
      score += 4 / Math.max(1, totalRem);
    }
  }
  return score;
}

function scoreCardForBuy(game, player, card, payInfo, fromReserved) {
  const paidCount = totalTokens(payInfo.pay);
  let score = 0;
  // 能直接达 15 分甚至反超的卡优先级最高
  if (player.points + card.points >= WIN_POINTS) score += 100;
  // 贵族立即来访加分
  const nextBonuses = { ...player.bonuses, [card.bonus]: (player.bonuses[card.bonus] || 0) + 1 };
  const triggersNoble = game.nobles.some((n) =>
    GEM_COLORS.every((c) => (nextBonuses[c] || 0) >= (n.requirements[c] || 0))
  );
  if (triggersNoble) {
    score += 35;
    if (player.points + card.points + 3 >= WIN_POINTS) score += 100;
  }

  score += card.points * 12;
  score += nobleSynergyScore(game, player, card.bonus) * 4;
  // 前期偏好低价永久折扣卡，后期偏好高分卡
  if (player.cards.length < 6) {
    score += (card.level === 1 ? 6 : 2) - paidCount * 0.8;
  } else {
    score += card.points * 4 - paidCount * 0.4;
  }
  if (fromReserved) score += 2.5;
  score -= payInfo.goldNeeded * 0.6;
  return score;
}

function pickBestTargetCardWithMeta(game, player) {
  let best = null;
  let bestScore = -Infinity;

  const evaluate = (card, meta) => {
    const missing = calcMissingTokens(player, card);
    if (missing > 6) return;
    let s = card.points * 9 + nobleSynergyScore(game, player, card.bonus) * 3.5 - missing * 4.2;
    if (player.cards.length < 5 && card.level === 1) s += 6;
    if (meta.source === 'reserved') s += 4;
    if (player.points + card.points >= WIN_POINTS && missing <= 3) s += 30;
    if (s > bestScore) {
      bestScore = s;
      best = { ...meta, card, missing };
    }
  };

  for (const card of player.reserved) {
    evaluate(card, { source: 'reserved', cardId: card.id });
  }
  for (const level of [1, 2, 3]) {
    game.board[level].forEach((card, index) => {
      if (card) evaluate(card, { source: 'board', level, index });
    });
  }
  return best;
}

function pickBestTargetCard(game, player) {
  const res = pickBestTargetCardWithMeta(game, player);
  return res ? res.card : null;
}

module.exports = {
  GEM_COLORS,
  ALL_TOKENS,
  GEM_META,
  WIN_POINTS,
  MAX_TOKENS,
  MAX_RESERVED,
  createGameState,
  handleAction,
  buildClientView,
  decideBotAction,
  computePayment,
  resolvePayment
};
