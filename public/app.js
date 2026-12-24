/**
 * 《璀璨宝石》Splendor 标准版多人联机前端应用
 * - 参考《爆珠发明》的 WebSocket 断线重连、应用层心跳、邀请码直连、多标签页保护
 * - 完整标准版交互：3异色/2同色筹码快捷点选、买卡费用自动折扣分解、明留/盲留、超10枚弃置、多贵族择一
 */
(() => {
  const GEM_COLORS = ['white', 'blue', 'green', 'red', 'black'];
  const ALL_TOKENS = ['white', 'blue', 'green', 'red', 'black', 'gold'];

  const GEM_NAME = {
    white: '钻石',
    blue: '蓝宝石',
    green: '祖母绿',
    red: '红宝石',
    black: '玛瑙',
    gold: '黄金'
  };

  // 6 种高区分度多切面 SVG 宝石（不同轮廓，色弱也一眼可辨）
  // 钻石=平顶倒三角 | 蓝宝石=水滴泪珠 | 祖母绿=竖长阶梯矩形 | 红宝石=切面心形 | 玛瑙=横向棱形条纹 | 黄金=梯形皇冠金锭
  const GEM_SVG = {
    white: `<svg viewBox="0 0 32 32"><polygon points="9,4 23,4 29,12 16,29 3,12" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.3" stroke-linejoin="round"/><polygon points="9,4 23,4 21,12 11,12" fill="#ffffff"/><polygon points="11,12 21,12 16,29" fill="#f8fafc"/><polygon points="3,12 11,12 16,29" fill="#cbd5e1"/><polygon points="21,12 29,12 16,29" fill="#bae6fd"/><line x1="9" y1="4" x2="11" y2="12" stroke="#94a3b8" stroke-width="0.9"/><line x1="23" y1="4" x2="21" y2="12" stroke="#94a3b8" stroke-width="0.9"/></svg>`,
    blue:  `<svg viewBox="0 0 32 32"><path d="M16 2 C16 2 27 13.5 27 20.5 A11 11 0 1 1 5 20.5 C5 13.5 16 2 16 2 Z" fill="#1d4ed8" stroke="#93c5fd" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 6.5 C16 6.5 23 14.5 23 20 A7 7 0 1 1 9 20 C9 14.5 16 6.5 16 6.5 Z" fill="#3b82f6"/><path d="M16 6.5 C13 12 11 15.5 11.5 20 A4.5 4.5 0 0 0 15.5 24.5" fill="none" stroke="#dbeafe" stroke-width="2" stroke-linecap="round" opacity="0.9"/><circle cx="13" cy="17" r="2" fill="#eff6ff" opacity="0.85"/></svg>`,
    green: `<svg viewBox="0 0 32 32"><polygon points="8,2 24,2 27,5 27,27 24,30 8,30 5,27 5,5" fill="#047857" stroke="#6ee7b7" stroke-width="1.3" stroke-linejoin="round"/><polygon points="10,6 22,6 24,8 24,24 22,26 10,26 8,24 8,8" fill="#10b981"/><rect x="11.5" y="9.5" width="9" height="13" rx="1" fill="#34d399" stroke="#a7f3d0" stroke-width="1"/><polygon points="8,2 24,2 22,6 10,6" fill="#6ee7b7" opacity="0.75"/><polygon points="24,8 27,5 27,27 24,24" fill="#064e3b" opacity="0.85"/></svg>`,
    red:   `<svg viewBox="0 0 32 32"><path d="M16 29 L4.5 16.5 C1.5 12.8 2.2 6.5 7.5 4.6 C11.4 3.2 14.5 5.6 16 8.6 C17.5 5.6 20.6 3.2 24.5 4.6 C29.8 6.5 30.5 12.8 27.5 16.5 Z" fill="#b91c1c" stroke="#fca5a5" stroke-width="1.3" stroke-linejoin="round"/><polygon points="16,10 23,8 25,15 16,25 7,15 9,8" fill="#ef4444"/><polygon points="9,8 16,10 13,15 7,15" fill="#fca5a5" opacity="0.82"/><polygon points="16,10 23,8 25,15 19,15" fill="#f87171"/><polygon points="16,25 19,15 25,15" fill="#991b1b"/></svg>`,
    black: `<svg viewBox="0 0 32 32"><polygon points="16,5 30,16 16,27 2,16" fill="#0f172a" stroke="#cbd5e1" stroke-width="1.4" stroke-linejoin="round"/><polygon points="16,9 24.5,16 16,23 7.5,16" fill="#334155"/><path d="M9 12 L20 21 M13 9.5 L23.5 18" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round" opacity="0.78"/><polygon points="16,5 30,16 24.5,16 16,9" fill="#64748b" opacity="0.55"/></svg>`,
    gold:  `<svg viewBox="0 0 32 32"><polygon points="8,8 24,8 29,24 3,24" fill="#d97706" stroke="#fef08a" stroke-width="1.4" stroke-linejoin="round"/><polygon points="10,11 22,11 25.5,21.5 6.5,21.5" fill="#fbbf24"/><polygon points="8,8 24,8 22,11 10,11" fill="#fef08a"/><polygon points="16,12 17.5,15.2 21,15.6 18.4,18 19.1,21.2 16,19.5 12.9,21.2 13.6,18 11,15.6 14.5,15.2" fill="#fffbeb"/></svg>`
  };

  function gemIconHTML(color, size = 'sm', title = '') {
    return `<span class="gem-icon ${size}" title="${esc(title || GEM_NAME[color] || '')}">${GEM_SVG[color] || ''}</span>`;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getOpyStatsBinding(p) {
    if (!p || p.isBot || !p.opyUsername) {
      return { cls: '', attrs: '', hint: '' };
    }
    const cleanName = String(p.name || p.opyUsername).replace(/\(AI托管中\)$/, '');
    return {
      cls: ' opy-ps-clickable',
      attrs: ` data-opy-username="${esc(p.opyUsername)}" data-opy-name="${esc(cleanName)}" title="点击查看 ${esc(cleanName)} 的 OpenPlayYard 各游戏胜率"`,
      hint: ' <span class="opy-stat-hint" aria-hidden="true">📊</span>'
    };
  }

  function getClientId() {
    let id = localStorage.getItem('splendor_client_id');
    if (!id) {
      id = `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('splendor_client_id', id);
    }
    return id;
  }

  const compactTable = window.matchMedia('(max-width: 959px)');

  const state = {
    clientId: getClientId(),
    platformAuth: null,
    nickname: localStorage.getItem('splendor_nickname') || '',
    ws: null,
    connected: false,
    replaced: false,
    reconnectDelay: 1000,
    reconnectTimer: null,
    pingTimer: null,
    pongTimeout: null,
    lobbyRooms: [],
    room: null,
    game: null,
    selectedGems: [], // 本地暂选的筹码数组，例如 ['white', 'blue'] 或 ['red', 'red']
    discardDraft: { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 },
    activeFeedTab: 'log',
    lastActionSeq: 0,
    lastChatId: null,
    unreadChat: false,
    wasMyTurn: false,
    pendingInviteCode: new URLSearchParams(location.search).get('room')?.trim().toUpperCase() || ''
  };

  // ==================== DOM 缓存 ====================
  const $ = (id) => document.getElementById(id);

  // ==================== 工具函数 ====================
  function getWsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const basePath = location.pathname.endsWith('/') ? location.pathname : `${location.pathname}/`;
    return `${proto}//${location.host}${basePath}ws`;
  }

  function getInviteUrl(code) {
    const url = new URL(location.href);
    url.search = `?room=${encodeURIComponent(code)}`;
    return url.toString();
  }

  function copyInviteLink() {
    if (!state.room) return;
    const url = getInviteUrl(state.room.code);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        showToast(`已复制邀请链接（房间码 ${state.room.code}），发给好友即可直接加入！`, 'ok');
      }).catch(() => fallbackCopy(url));
    } else {
      fallbackCopy(url);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('已复制邀请链接！', 'ok');
    } catch {
      showToast(`请手动复制链接：${text}`);
    }
    ta.remove();
  }

  function showToast(message, tone = '') {
    const container = $('toastContainer');
    const div = document.createElement('div');
    div.className = `toast ${tone}`;
    div.textContent = message;
    container.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s ease';
      setTimeout(() => div.remove(), 260);
    }, 3200);
  }

  let bannerTimer = null;
  function showBanner(text) {
    const el = $('bannerOverlay');
    el.innerHTML = `<div class="banner-pill">${esc(text)}</div>`;
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.innerHTML = ''; }, 3000);
  }

  function updateConnBadge(status, text) {
    [$('connBadge'), $('waitingConnBadge')].forEach((badge) => {
      if (!badge) return;
      badge.className = `conn-badge ${status === 'ok' ? 'ok' : status === 'err' ? 'err' : ''}`;
      const t = badge.querySelector('.text');
      if (t) t.textContent = text;
    });
  }

  function send(payload) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify(payload));
      return true;
    }
    showToast('网络连接尚未就绪，正在重连...', 'err');
    return false;
  }

  // ==================== OpenPlayYard 账号同步 ====================
  function syncAccountUI() {
    const input = $('nicknameInput');
    const badge = $('accountSyncBadge');
    const synced = Boolean(state.platformAuth && state.platformAuth.nickname);
    if (input) {
      input.readOnly = synced;
      input.classList.toggle('synced-readonly', synced);
      if (synced) {
        input.value = state.platformAuth.nickname;
      }
    }
    if (badge) {
      if (synced) {
        const suffix = state.platformAuth.username ? ` · @${state.platformAuth.username}` : '';
        badge.textContent = `已同步 OpenPlayYard 账号${suffix}`;
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
      }
    }
  }

  function applyPlatformAuth(auth) {
    if (!auth || !auth.nickname) return;
    const cleanNick = String(auth.nickname).trim().slice(0, 32);
    if (!cleanNick) return;
    state.platformAuth = {
      provider: auth.provider || 'openplayyard',
      id: auth.id || '',
      username: auth.username || '',
      nickname: cleanNick,
      role: auth.role || 'player'
    };
    state.nickname = cleanNick;
    if (auth.clientId) {
      state.clientId = auth.clientId;
    }
    syncAccountUI();
  }

  function getActivePlayerName() {
    if (state.platformAuth && state.platformAuth.nickname) {
      return state.platformAuth.nickname;
    }
    const nickInput = $('nicknameInput');
    const name = (nickInput ? nickInput.value.trim().slice(0, 32) : '') || state.nickname || '宝石商人';
    state.nickname = name;
    localStorage.setItem('splendor_nickname', name);
    return name;
  }

  async function hydratePlatformProfile() {
    try {
      const res = await fetch('api/me', { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 401) {
        const nextUrl = encodeURIComponent(location.pathname + location.search);
        location.href = `/?next=${nextUrl}`;
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.authenticated && data.user) {
        applyPlatformAuth({
          provider: data.provider || 'openplayyard',
          id: data.user.id,
          username: data.user.username,
          nickname: data.user.nickname || data.user.username || '宝石商人',
          role: data.user.role,
          clientId: data.user.clientId
        });
      }
    } catch {
      // Ignore transient network failures; WS WELCOME will also sync identity
    }
  }

  // ==================== WebSocket 生命周期与心跳 ====================
  function clearTimers() {
    if (state.reconnectTimer) { clearTimeout(state.reconnectTimer); state.reconnectTimer = null; }
    if (state.pingTimer) { clearInterval(state.pingTimer); state.pingTimer = null; }
    if (state.pongTimeout) { clearTimeout(state.pongTimeout); state.pongTimeout = null; }
  }

  function probeConnectionAlive() {
    if (state.replaced) return;
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
      connect();
      return;
    }
    try {
      state.ws.send(JSON.stringify({ type: 'PING', ts: Date.now() }));
      if (state.pongTimeout) clearTimeout(state.pongTimeout);
      state.pongTimeout = setTimeout(() => {
        if (state.ws) {
          try { state.ws.close(); } catch {}
        }
      }, 3000);
    } catch {
      connect();
    }
  }

  function connect() {
    clearTimers();
    state.replaced = false;
    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      try { state.ws.close(); } catch {}
    }

    updateConnBadge('connecting', '连接服务器中...');
    const ws = new WebSocket(getWsUrl());
    state.ws = ws;

    ws.addEventListener('open', () => {
      if (state.ws !== ws) return;
      state.connected = true;
      state.reconnectDelay = 1000;
      updateConnBadge('ok', '联机服务在线');
      send({ type: 'HELLO', clientId: state.clientId });

      state.pingTimer = setInterval(() => {
        if (document.visibilityState === 'visible') probeConnectionAlive();
      }, 20000);
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      handleServerMessage(msg);
    });

    ws.addEventListener('close', () => {
      if (state.ws !== ws) return;
      state.connected = false;
      clearTimers();
      if (state.replaced) {
        updateConnBadge('err', '已在新标签页接管');
        return;
      }
      updateConnBadge('err', '连接断开，正在重连...');
      state.reconnectTimer = setTimeout(() => {
        state.reconnectDelay = Math.min(state.reconnectDelay * 1.5, 6000);
        connect();
      }, state.reconnectDelay);
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !state.replaced) {
      probeConnectionAlive();
    }
  });
  window.addEventListener('online', () => {
    if (!state.replaced) probeConnectionAlive();
  });

  // ==================== 处理服务端消息 ====================
  function handleServerMessage(msg) {
    switch (msg.type) {
      case 'PONG':
        if (state.pongTimeout) { clearTimeout(state.pongTimeout); state.pongTimeout = null; }
        break;

      case 'WELCOME':
        if (msg.clientId) {
          state.clientId = msg.clientId;
        }
        if (msg.authProvider && msg.nickname) {
          applyPlatformAuth({
            provider: msg.authProvider,
            username: msg.username || '',
            nickname: msg.nickname,
            role: msg.role || 'player',
            clientId: msg.clientId
          });
        }
        break;

      case 'REPLACED':
        state.replaced = true;
        clearTimers();
        showToast(msg.message || '已在其他标签页打开游戏', 'err');
        break;

      case 'ERROR':
        showToast(msg.message || '操作失败', 'err');
        break;

      case 'LOBBY_LIST':
        state.lobbyRooms = msg.rooms || [];
        if (msg.resetRoom) {
          state.room = null;
          state.game = null;
          state.selectedGems = [];
          closeAllGameModals();
        }
        renderCurrentView();
        if (state.pendingInviteCode && !state.room) {
          $('roomCodeInput').value = state.pendingInviteCode;
          const inviteNick = state.platformAuth?.nickname || state.nickname;
          if (inviteNick) {
            const code = state.pendingInviteCode;
            state.pendingInviteCode = '';
            send({ type: 'JOIN_ROOM', name: inviteNick, code });
          } else {
            showToast(`检测到邀请房间 ${state.pendingInviteCode}，输入昵称后点“加入房间”即可进入！`, 'ok');
            state.pendingInviteCode = '';
          }
        }
        break;

      case 'LEFT_ROOM':
      case 'KICKED':
        state.room = null;
        state.game = null;
        state.selectedGems = [];
        state.lobbyRooms = msg.rooms || [];
        closeAllGameModals();
        if (msg.type === 'KICKED') showToast(msg.message || '已被移出房间', 'err');
        history.replaceState(null, '', location.pathname);
        renderCurrentView();
        break;

      case 'ROOM_STATE':
        onRoomStateUpdate(msg.room, msg.game);
        break;

      default:
        break;
    }
  }

  function onRoomStateUpdate(room, game) {
    const prevGame = state.game;
    state.room = room;
    state.game = game;

    // 同步 URL 邀请码方便直接复制地址栏
    if (room && room.code) {
      const targetSearch = `?room=${encodeURIComponent(room.code)}`;
      if (location.search !== targetSearch) {
        history.replaceState(null, '', `${location.pathname}${targetSearch}`);
      }
    }

    // 聊天未读红点（仅其他真实玩家发言，且聊天区当前未在视野中时提示）
    const chatList = room?.chat || [];
    const latestChat = chatList.length ? chatList[chatList.length - 1] : null;
    if (latestChat && latestChat.id !== state.lastChatId) {
      const hadPrev = state.lastChatId !== null;
      state.lastChatId = latestChat.id;
      const myMember = room.players.find((p) => p.id === state.clientId);
      const myName = myMember ? myMember.name.replace(/\(AI托管中\)$/, '') : state.nickname;
      const isOtherPlayerMsg = latestChat.sender !== '系统' && latestChat.sender !== myName;
      if (hadPrev && isOtherPlayerMsg && game) {
        const chatVisible = state.activeFeedTab === 'chat' &&
          (!compactTable.matches || $('sideFeedPanel').classList.contains('drawer-open'));
        if (!chatVisible) {
          state.unreadChat = true;
        }
      }
    }

    // 音效与特效反馈
    if (game) {
      if (game.lastAction && game.lastAction.seq !== state.lastActionSeq) {
        state.lastActionSeq = game.lastAction.seq;
        triggerActionFeedback(game.lastAction);
      }

      if (game.isMyTurn && !state.wasMyTurn && game.status === 'playing') {
        window.SplendorAudio.playYourTurn();
      }
      state.wasMyTurn = !!game.isMyTurn;

      // 回合切换或进入等待时清空选筹码草稿
      if (!game.isMyTurn || game.pendingAction) {
        state.selectedGems = [];
      }

      if (game.status === 'finished' && (!prevGame || prevGame.status !== 'finished')) {
        $('statsModal').classList.add('hidden');
        window.SplendorAudio.playWin();
        window.SplendorVfx.celebrate();
      }
    } else {
      state.selectedGems = [];
      state.wasMyTurn = false;
      closeAllGameModals();
    }

    renderCurrentView();
  }

  function triggerActionFeedback(act) {
    if (act.nobleVisited) {
      window.SplendorAudio.playNoble();
      showBanner(`👑 贵族「${act.nobleVisited.name}」拜访了 ${act.playerName}（+3★）`);
      if (window.SplendorVfx.nobleArrival) {
        window.SplendorVfx.nobleArrival(window.innerWidth / 2, window.innerHeight * 0.24);
      } else {
        window.SplendorVfx.burst(window.innerWidth / 2, window.innerHeight * 0.25, 'gold', 38);
      }
      return;
    }
    if (act.type === 'BUY_CARD') {
      const pts = act.card?.points || 0;
      const lvl = act.card?.level || 1;
      window.SplendorAudio.playBuyCard(pts);
      if (pts >= 2 || lvl >= 2) {
        window.SplendorVfx.burst(window.innerWidth / 2, window.innerHeight * 0.42, act.card.bonus, 30, true);
      } else {
        window.SplendorVfx.burst(window.innerWidth / 2, window.innerHeight * 0.45, act.card?.bonus || 'gold', 14, false);
      }
    } else if (act.type === 'TAKE_GEMS') {
      window.SplendorAudio.playTakeGems();
    } else if (act.type === 'RESERVE_CARD') {
      window.SplendorAudio.playReserve();
    } else if (act.type === 'DISCARD_GEMS') {
      window.SplendorAudio.playDiscard?.();
    }
  }

  // ==================== 计算卡牌购买力 ====================
  function computeClientPayment(me, card) {
    const pay = { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
    const missing = {};
    let goldNeeded = 0;

    for (const c of GEM_COLORS) {
      const cost = card.cost[c] || 0;
      const discount = me.bonuses[c] || 0;
      const required = Math.max(0, cost - discount);
      const have = me.tokens[c] || 0;
      const useColor = Math.min(have, required);
      pay[c] = useColor;
      const short = required - useColor;
      if (short > 0) {
        goldNeeded += short;
        missing[c] = short;
      }
    }
    pay.gold = goldNeeded;
    const affordable = (me.tokens.gold || 0) >= goldNeeded;
    return { affordable, pay, goldNeeded, missing };
  }

  // ==================== 视图切换与总渲染 ====================
  function renderCurrentView() {
    const lobby = $('lobbyView');
    const waiting = $('waitingView');
    const gameView = $('gameView');
    if ($('guideDialog')?.open && (state.game || $('guideDialog').dataset.room !== (state.room?.code || ''))) {
      $('guideDialog').close();
    }

    if (!state.room) {
      lobby.classList.remove('hidden');
      waiting.classList.add('hidden');
      gameView.classList.add('hidden');
      renderLobbyRooms();
      return;
    }

    if (state.room.status === 'waiting' || !state.game) {
      lobby.classList.add('hidden');
      waiting.classList.remove('hidden');
      gameView.classList.add('hidden');
      renderWaitingRoom();
      return;
    }

    lobby.classList.add('hidden');
    waiting.classList.add('hidden');
    gameView.classList.remove('hidden');
    renderGameBoard();
  }

  function renderLobbyRooms() {
    const box = $('roomListBox');
    if (!state.lobbyRooms.length) {
      box.innerHTML = `<div class="empty-hint">暂无公开房间。创建房间后，可以把邀请链接发给朋友。</div>`;
      return;
    }
    box.innerHTML = state.lobbyRooms.map((r) => {
      const statusText = r.status === 'waiting' ? '等待中' : r.status === 'playing' ? '对局中' : '已结束';
      const canJoin = r.status === 'waiting' && r.playerCount < r.maxPlayers;
      return `
        <div class="room-item">
          <div>
            <div class="room-item-title">
              房间 ${esc(r.code)}
              <span class="room-status-tag ${esc(r.status)}">${statusText}</span>
            </div>
            <div class="room-item-sub">房主：${esc(r.hostName)} · ${r.playerCount}/${r.maxPlayers} 人</div>
          </div>
          <button class="btn ${canJoin ? 'btn-gold' : 'btn-ghost'} btn-sm" data-join-code="${esc(r.code)}" ${canJoin ? '' : 'disabled'}>
            ${canJoin ? '加入' : r.status === 'waiting' ? '已满' : '进行中'}
          </button>
        </div>
      `;
    }).join('');
  }

  function renderWaitingRoom() {
    const room = state.room;
    const isHost = room.hostId === state.clientId;
    $('waitingRoomCode').textContent = room.code;
    $('waitingPlayerCount').textContent = room.players.length;

    const seatsEl = $('waitingSeats');
    const slots = [];
    for (let i = 0; i < 4; i++) {
      const p = room.players[i];
      if (!p) {
        slots.push(`<div class="seat-card empty">等待商人入座（可邀请好友或加 AI）</div>`);
      } else {
        const isMe = p.id === state.clientId;
        const pIsHost = p.id === room.hostId;
        const initial = (p.name || '?').slice(0, 1).toUpperCase();
        const opy = getOpyStatsBinding(p);
        slots.push(`
          <div class="seat-card${opy.cls}"${opy.attrs}>
            <div class="seat-left">
              <div class="avatar-dot" style="background:${esc(p.avatarColor)}">${esc(initial)}</div>
              <div style="min-width:0">
                <div class="seat-name">${esc(p.name)} ${isMe ? '(你)' : ''}${opy.hint}</div>
                <div class="seat-meta">
                  ${pIsHost ? '<span>👑 房主</span>' : ''}
                  ${p.isBot ? '<span>🤖 AI 机器人</span>' : p.online ? '<span style="color:#6ee7b7">● 在线</span>' : '<span style="color:#fca5a5">● 断线中</span>'}
                </div>
              </div>
            </div>
            ${isHost && !isMe ? `<button class="btn btn-danger-ghost btn-sm" data-opy-ignore="1" data-kick-id="${esc(p.id)}">移除</button>` : ''}
          </div>
        `);
      }
    }
    seatsEl.innerHTML = slots.join('');

    $('waitingHostBar').classList.toggle('hidden', !isHost);
    $('waitingGuestHint').classList.toggle('hidden', isHost);
    $('addBotBtn').disabled = room.players.length >= 4;
    $('startGameBtn').disabled = room.players.length < 2;

    renderChatList($('waitingChatList'), room.chat || []);
  }

  function renderChatList(el, chat) {
    if (!chat.length) {
      el.innerHTML = `<div class="empty-hint" style="padding:16px">还没有消息，打个招呼吧~</div>`;
      return;
    }
    el.innerHTML = chat.map((c) => {
      const isSys = c.sender === '系统';
      return `<div class="chat-msg ${isSys ? 'sys' : ''}">
        <span class="chat-sender">${isSys ? '🔔 系统' : esc(c.sender)}</span>${esc(c.text)}
      </div>`;
    }).join('');
    el.scrollTop = el.scrollHeight;
  }

  // ==================== 渲染对局桌面 ====================
  function renderGameBoard() {
    const room = state.room;
    const game = state.game;
    const me = game.players.find((p) => p.id === state.clientId) || game.players[0];

    // 1. 顶栏状态
    $('gameRoomCode').textContent = room.code;
    $('roundBadge').textContent = `第 ${game.round} 轮`;
    $('turnPosition').textContent = `行动 ${game.currentPlayerIndex + 1}/${game.players.length}`;
    if (game.status !== 'playing' || game.pendingAction) {
      $('orderModal').classList.add('hidden');
      if (game.pendingAction) $('statsModal').classList.add('hidden');
    } else if (!$('orderModal').classList.contains('hidden')) {
      renderTurnOrder(game);
    }
    $('finalRoundBadge').classList.toggle('hidden', !game.finalRound);
    updateUnreadDots();

    const turnBar = $('turnStatusBar');
    const turnText = $('turnStatusText');
    turnBar.classList.toggle('my-turn', game.isMyTurn && game.status === 'playing');
    if (game.status === 'finished') {
      turnText.textContent = '🏆 对局已结束';
    } else if (game.isMyTurn) {
      if (game.pendingAction?.type === 'DISCARD_GEMS') {
        turnText.textContent = `⚠️ 筹码超过 10 枚，请弃置 ${game.pendingAction.count} 枚`;
      } else if (game.pendingAction?.type === 'CHOOSE_NOBLE') {
        turnText.textContent = '👑 多位贵族青睐，请选择 1 位接见';
      } else {
        turnText.textContent = '轮到你行动';
      }
    } else {
      const action = game.waitingPendingType === 'DISCARD_GEMS' ? '返还筹码'
        : game.waitingPendingType === 'CHOOSE_NOBLE' ? '选择贵族' : '行动';
      turnText.textContent = `等待 ${game.currentPlayerName} ${action}`;
    }

    $('passTurnBtn').classList.toggle('hidden', !game.canPass);

    // 2. 贵族区
    renderNobles(game, me);

    // 3. 三级发展卡市场
    renderMarket(game, me);

    // 4–5. 先绘制预留卡，再更新银行和选筹码后的购买力预览
    renderMyTableau(game, me);
    renderBank(game);
    renderOpponents(game, room, me);

    // 6. 日志与聊天
    renderLogFeed(game.log || []);
    renderChatList($('gameChatList'), room.chat || []);

    // 7. 强制弹窗（弃置筹码 / 多贵族二选一 / 终局结算）
    syncPendingModals(game, room, me);
  }

  function renderTurnOrder(game) {
    const index = game.currentPlayerIndex;
    const total = game.players.length;
    $('orderSummary').textContent = `第 ${game.round} 轮 · 本轮第 ${index + 1} 位行动 · 全局第 ${(game.round - 1) * total + index + 1} 次行动`;
    $('turnOrder').innerHTML = game.players.map((p, i) => {
      const current = i === index;
      const status = current ? '行动中' : i < index ? '已行动' : '待行动';
      const opy = getOpyStatsBinding(p);
      return `<li class="${current ? 'current' : ''}${opy.cls}"${opy.attrs}>
        <span class="order-position">${i + 1}</span>
        <span class="order-name">${esc(p.name)}${p.id === state.clientId ? '（你）' : p.isBot ? ' · AI' : ''}${opy.hint}</span>
        <span class="order-state">${status}</span>
      </li>`;
    }).join('');
  }

  function renderNobles(game, me) {
    const row = $('noblesRow');
    if (!game.nobles.length) {
      row.innerHTML = `<div class="empty-hint">本局所有贵族均已拜访各位商人！</div>`;
      return;
    }
    row.innerHTML = game.nobles.map((n) => {
      let missingTotal = 0;
      const reqsHtml = GEM_COLORS.map((c) => {
        const req = n.requirements[c] || 0;
        if (req <= 0) return '';
        const have = me.bonuses[c] || 0;
        const met = have >= req;
        if (!met) missingTotal += (req - have);
        return `<span class="req-pill c-${c} ${met ? 'met' : ''}" title="需 ${req} 张${GEM_NAME[c]}折扣卡（当前 ${have}）">${req}</span>`;
      }).join('');
      const close = missingTotal <= 2;
      const artUrl = window.SplendorArt?.getNobleArtUrl(n.id) || '';
      return `
        <button type="button" class="noble-tile has-art ${close ? 'close-match' : ''}" data-noble-id="${esc(n.id)}" title="${esc(n.name)} · ${esc(n.title)}（点击查看贵族详情）">
          ${artUrl ? `<img class="noble-art-img" src="${esc(artUrl)}" alt="${esc(n.name)}" loading="lazy" decoding="async" />` : ''}
          <div class="noble-scrim"></div>
          <div class="noble-top">
            <span class="noble-vp">${n.points}★</span>
            <div class="noble-id-box">
              <div class="noble-name">${esc(n.name)}</div>
              <div class="noble-title">${esc(n.title)}</div>
            </div>
          </div>
          <div class="noble-reqs">${reqsHtml}</div>
        </button>
      `;
    }).join('');
  }

  function renderMarket(game, me) {
    const wrap = $('marketWrap');
    const levels = [3, 2, 1];
    const romans = { 1: 'I', 2: 'II', 3: 'III' };
    const canAct = game.isMyTurn && !game.pendingAction && game.status === 'playing';

    wrap.innerHTML = levels.map((lvl) => {
      const deckCount = game.deckCounts[lvl];
      const dots = Array.from({ length: lvl }, () => `<span class="deck-dot"></span>`).join('');
      const canBlind = canAct && deckCount > 0 && me.reserved.length < 3;

      const deckArt = window.SplendorArt?.getDeckArtUrl(lvl) || '';
      const deckHtml = `
        <button type="button" class="deck-card has-art lvl-${lvl} ${deckCount === 0 ? 'empty' : ''}"
             data-deck-level="${lvl}" ${deckCount === 0 ? 'disabled' : ''}
             title="${deckCount > 0 ? `从 ${romans[lvl]} 级牌库盲留 1 张${game.bank.gold > 0 ? '并获得 1 枚黄金' : '（无黄金）'}` : '牌库已空'}">
          ${deckArt ? `<img class="deck-art-img" src="${esc(deckArt)}" alt="" loading="lazy" decoding="async" />` : ''}
          <div class="deck-scrim"></div>
          <div class="deck-dots">${dots}</div>
          <div class="deck-center-badge">
            <div class="deck-roman">${romans[lvl]} 级</div>
            <div class="deck-count">余 ${deckCount}</div>
          </div>
          ${canBlind ? `<div class="deck-blind-hint">盲留</div>` : `<div class="deck-blind-spacer"></div>`}
        </button>
      `;

      const cardsHtml = game.board[lvl].map((card, index) => {
        if (!card) {
          return `<div class="dev-card-empty">已售罄</div>`;
        }
        return renderDevCardHTML(card, me, { source: 'board', level: lvl, index, showAfford: game.status === 'playing' });
      }).join('');

      return `<div class="market-row">${deckHtml}${cardsHtml}</div>`;
    }).join('');
  }

  function renderDevCardHTML(card, me, opts = {}) {
    const payInfo = computeClientPayment(me, card);
    let affordCls = '';
    let buyStrip = '';
    if (opts.showAfford && payInfo.affordable) {
      affordCls = payInfo.goldNeeded > 0 ? 'affordable-gold' : 'affordable';
      buyStrip = `<div class="card-buy-strip">${payInfo.goldNeeded > 0 ? `需${payInfo.goldNeeded}金` : '可买'}</div>`;
    }

    const costsHtml = GEM_COLORS.map((c) => {
      const cost = card.cost[c] || 0;
      if (cost <= 0) return '';
      const covered = (me.bonuses[c] || 0) >= cost;
      return `<span class="cost-pip c-${c} ${covered ? 'covered' : ''}" title="${GEM_NAME[c]} ×${cost}">${cost}</span>`;
    }).join('');

    const dataAttrs = opts.source === 'board'
      ? `data-card-source="board" data-card-level="${opts.level}" data-card-index="${opts.index}"`
      : opts.source === 'reserved'
        ? `data-card-source="reserved" data-card-id="${esc(card.id)}"`
        : '';

    const artUrl = window.SplendorArt?.getCardArtUrl(card.id) || '';
    const artMeta = window.SplendorArt?.getCardMeta(card.id) || { title: '' };
    const titleAttr = artMeta.title
      ? `title="${esc(artMeta.title)} · ${card.level}级${GEM_NAME[card.bonus]}${card.points > 0 ? ` (${card.points}★)` : ''}"`
      : '';

    return `
      <button type="button" class="dev-card has-art bonus-${card.bonus} lvl-${card.level} ${affordCls}" ${dataAttrs} ${titleAttr}>
        ${artUrl ? `<img class="card-art-img" src="${esc(artUrl)}" alt="${esc(artMeta.title)}" loading="lazy" decoding="async" />` : ''}
        <div class="card-art-scrim"></div>
        <div class="card-shine" aria-hidden="true"></div>
        <div class="card-header-bar">
          <span class="card-vp ${card.points === 0 ? 'zero' : ''}">${card.points > 0 ? card.points : '·'}</span>
          ${gemIconHTML(card.bonus, 'md', `永久折扣：${GEM_NAME[card.bonus]}`)}
        </div>
        <div class="card-bottom-stack">
          ${artMeta.title ? `<div class="card-title-tag">${esc(artMeta.title)}</div>` : ''}
          <div class="card-costs">
            <div class="cost-row-wrap">${costsHtml}</div>
          </div>
          ${buyStrip}
        </div>
      </button>
    `;
  }

  function renderBank(game) {
    const canTake = game.isMyTurn && !game.pendingAction && game.status === 'playing';
    const counts = countDraftGems();
    const row = $('gemBankRow');

    row.innerHTML = '<span class="bank-label">银行</span>' + ALL_TOKENS.map((c) => {
      const bankCount = game.bank[c] || 0;
      if (c === 'gold') {
        return `
          <div class="gem-chip-btn gold-display" title="黄金万能筹码：预留卡牌时自动获得 1 枚">
            <div class="chip-disc c-gold">${gemIconHTML('gold', 'md')}</div>
            <div class="chip-name">黄金(万能)</div>
            <div class="chip-count">× ${bankCount}</div>
          </div>
        `;
      }
      const picked = counts[c] || 0;
      const disabled = !canTake || (bankCount === 0 && picked === 0);
      return `
        <button type="button"
                class="gem-chip-btn ${picked > 0 ? 'selected' : ''}"
                data-bank-gem="${c}" aria-pressed="${picked > 0}"
                aria-label="${GEM_NAME[c]}，银行剩 ${bankCount} 枚，已选 ${picked} 枚"
                ${disabled ? 'disabled' : ''}>
          ${picked > 0 ? `<span class="chip-pick-badge">+${picked}</span>` : ''}
          <div class="chip-disc c-${c}">${gemIconHTML(c, 'md')}</div>
          <div class="chip-name">${GEM_NAME[c]}</div>
          <div class="chip-count">× ${bankCount}</div>
        </button>
      `;
    }).join('');

    renderDraftBar(game, canTake);
    previewDraftCards(game, counts);
  }

  // 仅预览拿取后的购买力，不改变手头筹码、支付方案或回合权限。
  function previewDraftCards(game, counts) {
    const me = game.players.find(p => p.id === state.clientId);
    document.querySelectorAll('#gameView .after-draft').forEach(el => el.classList.remove('after-draft'));
    if (!me || !state.selectedGems.length) return;
    const projected = { ...me, tokens: { ...me.tokens } };
    for (const [color, n] of Object.entries(counts)) projected.tokens[color] += n;
    for (const el of document.querySelectorAll('#gameView [data-card-source]')) {
      const { cardLevel, cardIndex, cardId } = el.dataset;
      const card = cardId ? me.reserved.find(c => c.id === cardId) : game.board[cardLevel][cardIndex];
      if (!card || computeClientPayment(me, card).affordable) continue;
      const next = computeClientPayment(projected, card);
      // 超过上限须先弃置，多余筹码可以弃掉，支付本身不能超过 10 枚。
      if (next.affordable && Object.values(next.pay).reduce((sum, n) => sum + n, 0) <= 10) {
        el.classList.add('after-draft');
      }
    }
  }

  function countDraftGems() {
    const map = {};
    for (const c of state.selectedGems) map[c] = (map[c] || 0) + 1;
    return map;
  }

  function validateGemDraft(game) {
    const gems = state.selectedGems;
    const availColors = GEM_COLORS.filter((c) => (game.bank[c] || 0) > 0);
    if (!gems.length) {
      return { valid: false, hint: availColors.length === 0 ? '银行已无宝石筹码可拿' : '选 3 色，或同色剩 ≥ 4 时连点拿 2 枚' };
    }
    const counts = countDraftGems();
    const distinct = Object.keys(counts);
    if (distinct.length === 1 && gems.length === 2) {
      const c = distinct[0];
      if ((game.bank[c] || 0) >= 4) {
        return { valid: true, hint: `已选 2 枚${GEM_NAME[c]}` };
      }
      return { valid: false, hint: `银行${GEM_NAME[c]}不足 4 枚，不能拿 2 枚同色` };
    }
    if (distinct.length === gems.length) {
      const target = Math.min(3, availColors.length);
      if (gems.length === target) {
        const canStillDouble = target === 1 && (game.bank[gems[0]] || 0) >= 4;
        return {
          valid: true,
          hint: canStillDouble ? `已选 1 枚宝石（再点一次可拿 2 枚同色）` : `已选 ${target} 枚宝石`
        };
      }
      const extraDouble = gems.length === 1 && (game.bank[gems[0]] || 0) >= 4
        ? `，或再点一次拿同色`
        : '';
      return { valid: false, hint: `再选 ${target - gems.length} 色${extraDouble}` };
    }
    return { valid: false, hint: '筹码组合无效' };
  }

  function renderDraftBar(game, canTake) {
    const preview = $('draftPreview');
    const clearBtn = $('clearDraftBtn');
    const confirmBtn = $('confirmGemsBtn');

    if (!canTake) {
      preview.textContent = game.status === 'finished' ? '对局已结束' : '等待你的回合';
      clearBtn.disabled = true;
      confirmBtn.disabled = true;
      return;
    }

    const check = validateGemDraft(game);
    if (!state.selectedGems.length) {
      preview.textContent = game.canPass ? '本回合可跳过' : check.hint;
    } else {
      const counts = countDraftGems();
      const tags = Object.entries(counts).map(([c, n]) =>
        `<span class="draft-chip-tag c-${c}">${GEM_NAME[c]} ×${n}</span>`
      ).join('');
      const me = game.players.find(p => p.id === state.clientId);
      const excess = me.tokenCount + state.selectedGems.length - 10;
      const hint = check.valid && excess > 0 ? `拿取后需返还 ${excess} 枚` : check.hint;
      preview.innerHTML = `${tags}<span class="${excess > 0 ? 'token-warn' : ''}">${esc(hint)}</span>`;
    }
    clearBtn.disabled = state.selectedGems.length === 0;
    confirmBtn.disabled = !check.valid;
  }

  function onBankGemClick(color) {
    const game = state.game;
    if (!game || !game.isMyTurn || game.pendingAction || game.status !== 'playing') return;
    if ((game.bank[color] || 0) <= 0) return;

    const gems = state.selectedGems;
    const counts = countDraftGems();
    const curCount = counts[color] || 0;

    if (curCount === 0) {
      // 如果之前选了 2 枚同色，先清掉再开始异色挑选
      if (gems.length === 2 && gems[0] === gems[1]) {
        state.selectedGems = [color];
      } else if (gems.length >= 3) {
        showToast('最多只能选择 3 枚不同颜色的宝石', 'err');
        return;
      } else {
        gems.push(color);
      }
      window.SplendorAudio.playChipClick(gems.length);
    } else if (curCount === 1) {
      // 仅选了这 1 种颜色且银行 >= 4 时，再点一次切换为「2 枚同色」；否则取消选择
      if (gems.length === 1 && (game.bank[color] || 0) >= 4) {
        state.selectedGems = [color, color];
        window.SplendorAudio.playChipClick(2);
      } else {
        state.selectedGems = gems.filter((c) => c !== color);
        window.SplendorAudio.playChipClick(0);
      }
    } else {
      // 已选 2 枚同色，再点取消
      state.selectedGems = [];
      window.SplendorAudio.playChipClick(0);
    }

    renderBank(game);
  }

  // 银行和持有量共用同一颜色顺序，黄金只计入筹码。
  function assetsHTML(me) {
    const tokens = ALL_TOKENS.map(c => {
      const n = me.tokens[c] || 0;
      return `<span class="asset-token-num ${n ? '' : 'zero'}" aria-label="${GEM_NAME[c]}筹码 ${n}">${n}</span>`;
    }).join('');
    const discounts = GEM_COLORS.map(c => {
      const n = me.bonuses[c] || 0;
      return `<span class="asset-card-num c-${c} ${n ? '' : 'zero'}" aria-label="${GEM_NAME[c]}永久折扣 ${n}">${n}</span>`;
    }).join('');
    return `<span class="asset-label">持有</span>${tokens}
      <span class="asset-label" title="永久折扣">折扣</span>${discounts}<span class="asset-gold">万能</span>`;
  }

  function visitedNoblesHTML(player) {
    if (!player.nobles.length) return '';
    return `<div class="visited-nobles-row">${player.nobles.map(n => {
      const art = window.SplendorArt?.getNobleArtUrl(n.id);
      const label = `${esc(n.name)} (+${n.points}★)`;
      return `<span class="visited-noble-chip" title="${label}">
        ${art ? `<img class="visited-noble-avatar" src="${esc(art)}" alt="${label}" />` : '👑'}
        <span>${label}</span></span>`;
    }).join('')}</div>`;
  }

  function renderMyTableau(game, me) {
    const el = $('myTableau');
    const isMyTurn = game.isMyTurn && game.status === 'playing';
    el.classList.toggle('active-turn', isMyTurn);

    const assets = assetsHTML(me);
    $('handSummary').innerHTML = `
      <strong class="hand-score">★ ${me.points}/15</strong>
      <span>筹码 <b class="${me.tokenCount >= 9 ? 'token-warn' : ''}">${me.tokenCount}/10</b></span>
      <span>预留 <b>${me.reserved.length}/3</b></span>`;
    $('handAssets').innerHTML = assets;

    const reservedSlots = [];
    for (let i = 0; i < 3; i++) {
      const card = me.reserved[i];
      if (!card) {
        reservedSlots.push(`<div class="reserved-empty-slot">预留槽 ${i + 1}</div>`);
      } else {
        const payInfo = computeClientPayment(me, card);
        const isAfford = game.status === 'playing' && payInfo.affordable;
        const affCls = isAfford
          ? (payInfo.goldNeeded > 0 ? 'affordable-gold' : 'affordable')
          : '';
        const affBadge = isAfford
          ? `<span class="reserved-buy-badge ${payInfo.goldNeeded > 0 ? 'gold' : ''}">${payInfo.goldNeeded > 0 ? `需${payInfo.goldNeeded}金` : '可买'}</span>`
          : '';
        const costs = GEM_COLORS.map((c) => {
          const n = card.cost[c] || 0;
          return n > 0 ? `<span class="mini-cost c-${c}">${n}</span>` : '';
        }).join('');
        const resArt = window.SplendorArt?.getCardArtUrl(card.id) || '';
        const resMeta = window.SplendorArt?.getCardMeta(card.id) || { title: '' };
        reservedSlots.push(`
          <button type="button" class="reserved-mini-card has-art bonus-${card.bonus} ${affCls}"
                  data-card-source="reserved" data-card-id="${esc(card.id)}"
                  title="${esc(resMeta.title || '预留发展卡')}">
            ${resArt ? `<img class="reserved-art-img" src="${esc(resArt)}" alt="" loading="lazy" decoding="async" />` : ''}
            <div class="reserved-scrim"></div>
            <div class="reserved-top">
              <strong style="font-size:15px">${card.points > 0 ? `${card.points}★` : '0★'}</strong>
              ${gemIconHTML(card.bonus, 'xs')}
            </div>
            <div class="reserved-costs">${costs}${affBadge}</div>
            ${card.fromDeck ? `<span class="blind-tag">盲留</span>` : ''}
          </button>
        `);
      }
    }

    const myOpy = getOpyStatsBinding(me);
    el.innerHTML = `
      <div class="tableau-head">
        <div class="player-id-group${myOpy.cls}"${myOpy.attrs}>
          <div class="avatar-dot" style="background:${esc(me.avatarColor)}">${esc(me.name.slice(0, 1).toUpperCase())}</div>
          <div class="player-name" title="${esc(me.name)}">${esc(me.name)}${myOpy.hint}</div>
          <span class="me-badge">我的商行</span>
          ${me.seatIndex === 0 ? `<span class="first-player-badge" title="本局起始玩家（最后一轮会在其前一位玩家行动后结束）">🚩 先手</span>` : ''}
        </div>
        <div class="score-pill">★ ${me.points} <span style="font-size:11.5px;opacity:0.75">/ 15</span></div>
      </div>

      <div class="tableau-stats-row">
        <span><span class="stat-prefix">手头</span>筹码：<strong class="${me.tokenCount >= 9 ? 'token-warn' : ''}">${me.tokenCount} / 10</strong></span>
        <span>已购<span class="stat-prefix">发展卡</span>：<strong>${me.cardCount} 张</strong></span>
        <span>贵族：<strong>${me.nobles.length} 位</strong></span>
        ${visitedNoblesHTML(me)}
      </div>

      <div class="asset-grid">
        <span></span>${ALL_TOKENS.map(c => gemIconHTML(c, 'sm')).join('')}
        ${assets}
      </div>

      <div class="reserved-area">
        <div class="reserved-head">
          <span>🔒 我的预留区（${me.reserved.length}/3）</span>
          <span>点击预留卡可查看或购买</span>
        </div>
        <div class="reserved-cards-row">${reservedSlots.join('')}</div>
      </div>
    `;
  }

  // 对手面板与教学共用布局，行名始终可见，黄金没有发展卡。
  function opponentAssetsHTML(player) {
    const columns = ALL_TOKENS.map(c => {
      const cards = c === 'gold' ? null : (player.bonuses[c] || 0);
      const tokens = player.tokens[c] || 0;
      const label = `${GEM_NAME[c]}筹码 ${tokens} 枚` +
        (cards === null ? '' : `，发展卡 ${cards} 张`);
      return `<div class="opp-gem-pill" role="img" aria-label="${label}" title="${label}">
        ${gemIconHTML(c, 'xs')}
        <div class="opp-gem-nums">
          <span class="opp-tokens">${tokens}</span>
          <span class="opp-cards${cards === null ? ' no-cards' : ''}">${cards ?? '—'}</span>
        </div>
      </div>`;
    }).join('');
    return `<div class="opp-assets">
      <div class="opp-labels"><span>筹码</span><span>发展卡</span></div>${columns}
    </div>`;
  }

  function renderOpponents(game, room, me) {
    const list = $('opponentsList');
    const others = game.players.filter((p) => p.id !== me.id);

    list.innerHTML = others.map((p) => {
      const roomMember = room.players.find((rp) => rp.id === p.id);
      const isTurn = game.status === 'playing' && game.currentPlayerId === p.id;
      const statusBadge = p.isBot
        ? '🤖'
        : roomMember && !roomMember.online
          ? '⚠️离线'
          : '';

      const resHtml = p.reserved.length
        ? `<div class="opp-reserved-row">${p.reserved.map((c) => {
            if (c.hidden) {
              return `<span class="opp-res-badge blind">🔒 盲留 ${c.level}级</span>`;
            }
            return `<button type="button" class="opp-res-badge" data-inspect-opp="${esc(p.id)}" data-card-id="${esc(c.id)}"
              aria-label="查看预留的${c.level}级${GEM_NAME[c.bonus]}卡，${c.points}分">🔒 ${c.level}级${gemIconHTML(c.bonus, 'xs')}${c.points > 0 ? `${c.points}★` : ''}</button>`;
          }).join('')}</div>`
        : '';

      const opy = getOpyStatsBinding(p);
      return `
        <div class="opp-card ${isTurn ? 'active-turn' : ''}">
          <div class="opp-head">
            <div class="player-id-group${opy.cls}"${opy.attrs}>
              <div class="avatar-dot" style="background:${esc(p.avatarColor)}">${esc(p.name.slice(0, 1).toUpperCase())}</div>
              <div class="player-name" title="${esc(p.name)}">${esc(p.name)} ${statusBadge}${opy.hint}</div>
              ${p.seatIndex === 0 ? `<span class="first-player-badge" title="本局起始玩家">🚩 先手</span>` : ''}
            </div>
            <div class="opp-meta">
              <span>筹码 ${p.tokenCount}/10</span>
              <span>发展卡 ${p.cardCount}</span>
              <span class="opp-vp">★ ${p.points}</span>
            </div>
          </div>
          ${opponentAssetsHTML(p)}
          ${resHtml || p.nobles.length ? `<div class="opp-extras">${resHtml}${visitedNoblesHTML(p)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  function renderLogFeed(logs) {
    const el = $('logFeedBody');
    if (!logs.length) {
      el.innerHTML = `<div class="empty-hint">暂无战况记录</div>`;
      return;
    }
    el.innerHTML = logs.slice().reverse().map((item) =>
      `<div class="log-item ${esc(item.kind)}">[R${item.round}] ${esc(item.text)}</div>`
    ).join('');
  }

  // ==================== 卡牌点击弹窗（买卡 / 预留） ====================
  function openCardModal(opts) {
    const game = state.game;
    if (!game) return;
    const me = game.players.find((p) => p.id === state.clientId) || game.players[0];
    const canAct = game.isMyTurn && !game.pendingAction && game.status === 'playing';

    if (opts.type === 'noble') {
      const noble = game.nobles.find((n) => n.id === opts.nobleId);
      if (!noble) return;
      const nArt = window.SplendorArt?.getNobleArtUrl(noble.id) || '';
      const nLore = window.SplendorArt?.getNobleLore(noble.id) || '';
      const reqLines = GEM_COLORS.map((c) => {
        const req = noble.requirements[c] || 0;
        if (req <= 0) return '';
        const have = me.bonuses[c] || 0;
        const met = have >= req;
        return `
          <div class="pay-line ${met ? 'ok' : 'short'}">
            <span style="display:inline-flex;align-items:center;gap:6px">${gemIconHTML(c, 'xs')} ${GEM_NAME[c]}永久折扣</span>
            <span>拥有 <strong>${have}</strong> / 需 ${req} ${met ? '✓' : `(还差 ${req - have})`}</span>
          </div>
        `;
      }).join('');

      $('cardModalContent').innerHTML = `
        <div class="modal-noble-preview">
          <div class="modal-noble-portrait-wrap">
            ${nArt ? `<img class="modal-noble-portrait" src="${esc(nArt)}" alt="${esc(noble.name)}" />` : ''}
            <span class="modal-noble-vp-badge">👑 +${noble.points}★</span>
          </div>
          <div class="payment-box">
            <h3>${esc(noble.name)}</h3>
            <div style="font-size:12.5px;color:var(--gold);font-weight:700">${esc(noble.title)}</div>
            ${nLore ? `<p class="card-flavor-quote">${esc(nLore)}</p>` : ''}
            ${reqLines}
          </div>
        </div>
        <div class="modal-card-actions">
          <button class="btn btn-ghost" data-close="cardModal">关闭</button>
        </div>
      `;
      $('cardModal').classList.remove('hidden');
      return;
    }

    if (opts.type === 'deck') {
      const lvl = opts.level;
      const count = game.deckCounts[lvl];
      if (count <= 0) return;
      const canReserve = canAct && me.reserved.length < 3;
      const goldText = game.bank.gold > 0 ? '并获得 1 枚黄金万能筹码' : '（当前银行黄金已空）';
      const deckArt = window.SplendorArt?.getDeckArtUrl(lvl) || '';
      const romans = { 1: 'I', 2: 'II', 3: 'III' };
      $('cardModalContent').innerHTML = `
        <div class="modal-deck-preview">
          ${deckArt ? `
            <div class="modal-deck-thumb lvl-${lvl}">
              <img src="${esc(deckArt)}" alt="" />
              <span class="modal-deck-label">${romans[lvl]} 级</span>
            </div>
          ` : ''}
          <div style="flex:1;min-width:0">
            <h2 style="margin-bottom:8px">🔒 盲留 ${romans[lvl]} 级牌库顶卡牌</h2>
            <p class="modal-sub" style="margin:0">将从 ${romans[lvl]} 级牌库抽取顶部暗牌收入你的预留区（仅你可见），${goldText}。当前牌库剩余 ${count} 张。</p>
          </div>
        </div>
        <div class="modal-card-actions">
          <button id="confirmBlindReserveBtn" class="btn btn-gold" ${canReserve ? '' : 'disabled'}>
            ${canReserve ? '🔒 确认盲留' : !canAct ? '等待你的回合' : '预留区已满 (3/3)'}
          </button>
          <button class="btn btn-ghost" data-close="cardModal">取消</button>
        </div>
      `;
      $('cardModal').classList.remove('hidden');
      const btn = $('confirmBlindReserveBtn');
      if (btn && canReserve) {
        btn.onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'RESERVE_CARD', source: 'deck', level: lvl } });
          $('cardModal').classList.add('hidden');
        };
      }
      return;
    }

    let card = null;
    if (opts.source === 'board') {
      card = game.board[opts.level]?.[opts.index];
    } else if (opts.source === 'reserved') {
      card = me.reserved.find((c) => c.id === opts.cardId);
    } else if (opts.source === 'opp_reserved') {
      const opp = game.players.find((p) => p.id === opts.oppId);
      card = opp?.reserved.find((c) => c.id === opts.cardId);
    }
    if (!card || card.hidden) return;

    const payInfo = computeClientPayment(me, card);
    const isInspectOnly = opts.source === 'opp_reserved';
    const canBuy = !isInspectOnly && canAct && payInfo.affordable;
    const canReserve = opts.source === 'board' && canAct && me.reserved.length < 3;
    const cardMeta = window.SplendorArt?.getCardMeta(card.id) || { title: '', flavor: '' };

    // 支持官方规则：持有富余黄金时，可自愿用黄金替代彩色筹码支付
    const customPay = { ...payInfo.pay };
    const totalColoredPaid = GEM_COLORS.reduce((s, c) => s + (payInfo.pay[c] || 0), 0);
    const canSubGold = canBuy && (me.tokens.gold || 0) > payInfo.goldNeeded && totalColoredPaid > 0;

    function renderBuyModalBody() {
      const spareGold = (me.tokens.gold || 0) - (customPay.gold || 0);
      const breakdownRows = GEM_COLORS.map((c) => {
        const cost = card.cost[c] || 0;
        if (cost <= 0) return '';
        const disc = me.bonuses[c] || 0;
        const net = Math.max(0, cost - disc);
        const maxColorPay = payInfo.pay[c] || 0;
        const useToken = customPay[c] || 0;
        const replacedByGold = Math.max(0, maxColorPay - useToken);
        const short = Math.max(0, net - maxColorPay);
        const subControls = canSubGold && maxColorPay > 0
          ? `<span class="gold-sub-ctrl">
               <button type="button" class="gold-sub-btn" data-gold-sub="more" data-sub-color="${c}" ${useToken <= 0 || spareGold <= 0 ? 'disabled' : ''} title="改用 1 枚黄金替代此色筹码">+金</button>
               <button type="button" class="gold-sub-btn" data-gold-sub="less" data-sub-color="${c}" ${replacedByGold <= 0 ? 'disabled' : ''} title="恢复使用 1 枚彩色筹码">−金</button>
             </span>`
          : '';
        return `
          <div class="pay-line ${short > 0 ? 'short' : 'ok'}">
            <span style="display:inline-flex;align-items:center;gap:6px">${gemIconHTML(c, 'xs')} ${GEM_NAME[c]}</span>
            <span style="display:inline-flex;align-items:center;gap:6px">
              <span>需 ${cost} ${disc > 0 ? `- 折扣${disc}` : ''} → 付 <strong>${useToken}</strong>${replacedByGold > 0 ? ` (+${replacedByGold}金)` : ''}${short > 0 ? ` (缺${short})` : ''}</span>
              ${subControls}
            </span>
          </div>
        `;
      }).join('');

      const goldUsed = customPay.gold || 0;
      const goldLine = (goldUsed > 0 || canSubGold)
        ? `<div class="pay-line ${payInfo.affordable ? 'ok' : 'short'}">
            <span style="display:inline-flex;align-items:center;gap:6px">${gemIconHTML('gold', 'xs')} 黄金支付</span>
            <span>使用 <strong>${goldUsed}</strong>（拥有 ${me.tokens.gold || 0}${canSubGold ? `，可自由替代` : ''}）</span>
          </div>`
        : '';

      const goldTip = canSubGold
        ? `<div class="pay-gold-tip">💡 官方规则允许自愿用万能黄金替代手头彩色筹码支付，点击上方「+金 / −金」即可微调。</div>`
        : '';

      $('cardModalContent').innerHTML = `
        <div class="modal-card-preview">
          ${renderDevCardHTML(card, me, { showAfford: false })}
          <div class="payment-box">
            <h3>${cardMeta.title ? `《${esc(cardMeta.title)}》` : `${card.level} 级${GEM_NAME[card.bonus]}发展卡`}</h3>
            <div style="font-size:12px;color:var(--muted)">
              ${card.level} 级${GEM_NAME[card.bonus]}发展卡${card.points > 0 ? ` · <strong style="color:var(--gold)">${card.points} 声望★</strong>` : ''} · 永久 +1 ${GEM_NAME[card.bonus]}折扣
            </div>
            ${cardMeta.flavor ? `<p class="card-flavor-quote">${esc(cardMeta.flavor)}</p>` : ''}
            ${breakdownRows}
            ${goldLine}
            ${goldTip}
          </div>
        </div>
        ${isInspectOnly
          ? `<div class="modal-card-actions"><button class="btn btn-ghost" data-close="cardModal">关闭预览</button></div>`
          : `<div class="modal-card-actions">
              <button id="modalBuyBtn" class="btn btn-emerald" ${canBuy ? '' : 'disabled'}>
                ${canBuy ? '💎 确认购买此卡' : !canAct ? '非你的回合' : '宝石不足'}
              </button>
              ${opts.source === 'board' ? `
                <button id="modalReserveBtn" class="btn btn-gold" ${canReserve ? '' : 'disabled'}>
                  ${canReserve ? (game.bank.gold > 0 ? '🔒 预留 (+1黄金)' : '🔒 预留(无黄金)') : me.reserved.length >= 3 ? '预留已满(3/3)' : '不可预留'}
                </button>
              ` : ''}
            </div>`
        }
      `;

      const buyBtn = $('modalBuyBtn');
      if (buyBtn && canBuy) {
        buyBtn.onclick = () => {
          const action = opts.source === 'board'
            ? { type: 'BUY_CARD', source: 'board', level: opts.level, index: opts.index, payment: { ...customPay } }
            : { type: 'BUY_CARD', source: 'reserved', cardId: opts.cardId, payment: { ...customPay } };
          send({ type: 'GAME_ACTION', action });
          $('cardModal').classList.add('hidden');
        };
      }

      const resBtn = $('modalReserveBtn');
      if (resBtn && canReserve) {
        resBtn.onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'RESERVE_CARD', source: 'board', level: opts.level, index: opts.index } });
          $('cardModal').classList.add('hidden');
        };
      }

      $('cardModalContent').querySelectorAll('[data-gold-sub]').forEach((btn) => {
        btn.onclick = () => {
          const col = btn.dataset.subColor;
          const dir = btn.dataset.goldSub;
          if (dir === 'more' && customPay[col] > 0 && (me.tokens.gold || 0) > customPay.gold) {
            customPay[col] -= 1;
            customPay.gold += 1;
            renderBuyModalBody();
          } else if (dir === 'less' && customPay[col] < (payInfo.pay[col] || 0) && customPay.gold > payInfo.goldNeeded) {
            customPay[col] += 1;
            customPay.gold -= 1;
            renderBuyModalBody();
          }
        };
      });
    }

    renderBuyModalBody();
    $('cardModal').classList.remove('hidden');
  }

  // ==================== 强制流程弹窗（弃筹码 / 选贵族 / 终局） ====================
  function syncPendingModals(game, room, me) {
    // 1. 弃置筹码弹窗
    const discardModal = $('discardModal');
    if (game.status === 'playing' && game.isMyTurn && game.pendingAction?.type === 'DISCARD_GEMS') {
      const need = game.pendingAction.count;
      if (discardModal.classList.contains('hidden')) {
        state.discardDraft = { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
      }
      renderDiscardPicker(me, need);
      discardModal.classList.remove('hidden');
    } else {
      discardModal.classList.add('hidden');
    }

    // 2. 多贵族择一弹窗
    const nobleModal = $('nobleModal');
    if (game.status === 'playing' && game.isMyTurn && game.pendingAction?.type === 'CHOOSE_NOBLE') {
      const ids = game.pendingAction.nobleIds || [];
      const choices = game.nobles.filter((n) => ids.includes(n.id));
      $('nobleChoiceList').innerHTML = choices.map((n) => {
        const reqs = GEM_COLORS.map((c) => {
          const r = n.requirements[c] || 0;
          return r > 0 ? `<span class="req-pill c-${c}">${r}</span>` : '';
        }).join('');
        const nArt = window.SplendorArt?.getNobleArtUrl(n.id) || '';
        return `
          <button type="button" class="noble-tile has-art noble-choice-btn" data-choose-noble="${esc(n.id)}">
            ${nArt ? `<img class="noble-art-img" src="${esc(nArt)}" alt="${esc(n.name)}" />` : ''}
            <div class="noble-scrim"></div>
            <div class="noble-top">
              <span class="noble-vp">${n.points}★</span>
              <div class="noble-id-box">
                <div class="noble-name">${esc(n.name)}</div>
                <div class="noble-title">${esc(n.title)}</div>
              </div>
            </div>
            <div class="noble-reqs">${reqs}</div>
            <div class="noble-choose-cta">点击迎接来访 →</div>
          </button>
        `;
      }).join('');
      nobleModal.classList.remove('hidden');
    } else {
      nobleModal.classList.add('hidden');
    }

    // 3. 终局结算弹窗
    const settleModal = $('settlementModal');
    if (game.status === 'finished' && game.rankings) {
      const winners = game.rankings.filter((r) => r.isWinner).map((r) => r.name).join(' & ');
      $('settlementTitle').textContent = `恭喜 ${winners} 获胜！`;
      const medals = ['🥇', '🥈', '🥉', '4️⃣'];
      const result = { recorded: '已计入胜率', solo: '仅一名真人，本局不计入胜率', error: '本局战绩保存失败' };
      $('settlementStatsText').textContent = [`共 ${game.round} 轮`, result[room.statsStatus]].filter(Boolean).join(' · ');
      $('rankingsList').innerHTML = game.rankings.map((r) => {
        const opy = getOpyStatsBinding(r);
        return `
        <div class="rank-row ${r.isWinner ? 'winner' : ''}${opy.cls}"${opy.attrs}>
          <div class="rank-left">
            <span class="rank-medal">${medals[r.rank - 1] || `${r.rank}`}</span>
            <div>
              <div class="rank-name">${esc(r.name)} ${r.id === state.clientId ? '(你)' : ''}${opy.hint}</div>
              <div class="rank-detail">发展卡 ${r.cardCount} 张 · 贵族 ${r.nobleCount} 位 · 剩余筹码 ${r.tokenCount} 枚</div>
            </div>
          </div>
          <div class="rank-vp">${r.points} ★</div>
        </div>
      `;
      }).join('');

      const isHost = room.hostId === state.clientId;
      $('rematchBtn').classList.toggle('hidden', !isHost);
      $('rematchGuestHint').classList.toggle('hidden', isHost);
      settleModal.classList.remove('hidden');
    } else {
      settleModal.classList.add('hidden');
    }
  }

  function renderDiscardPicker(me, need) {
    $('discardPromptText').textContent = `你当前持有 ${me.tokenCount} 枚筹码，请返还恰好 ${need} 枚筹码回银行（降至 10 枚）。`;
    const pickedSum = ALL_TOKENS.reduce((s, c) => s + (state.discardDraft[c] || 0), 0);

    $('discardPicker').innerHTML = ALL_TOKENS.map((c) => {
      const own = me.tokens[c] || 0;
      const val = state.discardDraft[c] || 0;
      return `
        <div class="discard-item">
          ${gemIconHTML(c, 'md')}
          <div style="font-size:12px;font-weight:700">${GEM_NAME[c]} (有${own})</div>
          <div class="discard-stepper">
            <button type="button" class="step-btn" data-disc-op="dec" data-disc-gem="${c}" ${val <= 0 ? 'disabled' : ''}>−</button>
            <strong style="min-width:18px;text-align:center">${val}</strong>
            <button type="button" class="step-btn" data-disc-op="inc" data-disc-gem="${c}" ${val >= own || pickedSum >= need ? 'disabled' : ''}>+</button>
          </div>
        </div>
      `;
    }).join('');

    $('discardCounter').textContent = `已选 ${pickedSum} / ${need}`;
    $('confirmDiscardBtn').disabled = pickedSum !== need;
  }

  function updateUnreadDots() {
    $('chatUnreadDot')?.classList.toggle('hidden', !state.unreadChat);
    $('chatTabDot')?.classList.toggle('hidden', !state.unreadChat);
  }

  function switchFeedTab(tabName) {
    state.activeFeedTab = tabName;
    document.querySelectorAll('.feed-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tab === tabName);
    });
    $('logFeedBody').classList.toggle('hidden', tabName !== 'log');
    $('chatFeedBody').classList.toggle('hidden', tabName !== 'chat');
    if (tabName === 'chat') {
      state.unreadChat = false;
      updateUnreadDots();
      const chatList = $('gameChatList');
      if (chatList) chatList.scrollTop = chatList.scrollHeight;
    }
  }

  function setMobileDrawer(open) {
    $('sideFeedPanel').classList.toggle('drawer-open', open);
    $('drawerBackdrop').classList.toggle('hidden', !open);
  }

  function showPlayers(open) {
    $('gameView').classList.toggle('show-players', open);
    $('togglePlayersBtn').setAttribute('aria-expanded', String(open));
    $('togglePlayersBtn').textContent = open ? '▾ 返回牌桌' : '商行与对手 ▴';
  }

  function closeAllGameModals() {
    showPlayers(false);
    ['cardModal', 'discardModal', 'nobleModal', 'settlementModal', 'orderModal', 'statsModal'].forEach((id) => {
      const el = $(id);
      if (el) el.classList.add('hidden');
    });
    setMobileDrawer(false);
  }

  // 只读汇总数据，成绩由服务器结算时写入。
  let statsRows = [];
  function renderStats() {
    const query = $('statsFilter').value.trim().toLowerCase();
    const rows = statsRows.filter(
      r => r.name.toLowerCase().includes(query) || (r.username && r.username.toLowerCase().includes(query))
    );
    const nickname = state.room?.players.find(p => p.id === state.clientId)?.name || state.platformAuth?.nickname || state.nickname;
    const myUsername = state.platformAuth?.username || '';
    $('statsList').classList.toggle('hidden', !rows.length);
    $('statsMessage').textContent = rows.length ? '' : statsRows.length
      ? '没有匹配的昵称' : '暂无战绩，完成首场真人对局后就会在这里显示。';
    $('statsRows').innerHTML = rows.map(r => {
      const pct = (r.wins * 100 / r.games).toFixed(1).replace(/\.0$/, '');
      const isCurrent = (myUsername && r.username && r.username === myUsername) || r.name === nickname;
      return `<tr class="${isCurrent ? 'current' : ''}">
        <th scope="row">${esc(r.name)}</th><td>${r.games}</td><td>${r.wins}</td>
        <td class="win-rate">${pct}%<span><i style="width:${pct}%"></i></span></td>
      </tr>`;
    }).join('');
    $('statsList').scrollTop = 0;
  }

  async function loadStats() {
    if ($('refreshStats').disabled) return;
    $('refreshStats').disabled = true;
    $('statsFilter').disabled = true;
    $('statsMessage').textContent = '正在加载战绩…';
    $('statsList').classList.add('hidden');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('api/stats', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('Failed to fetch stats');
      const { players } = await response.json();
      statsRows = players.sort((a, b) => b.wins / b.games - a.wins / a.games ||
        b.games - a.games || a.name.localeCompare(b.name, 'zh-CN'));
      renderStats();
      $('statsFilter').disabled = false;
    } catch {
      $('statsMessage').textContent = '暂时无法加载战绩，请点刷新重试。';
    } finally {
      clearTimeout(timer);
      $('refreshStats').disabled = false;
    }
  }

  // ==================== 事件绑定 ====================
  function initHeroGems() {
    const box = $('heroGems');
    box.innerHTML = ALL_TOKENS.map((c) =>
      `<div class="hero-gem-badge" title="${GEM_NAME[c]}">${gemIconHTML(c, 'lg')}</div>`
    ).join('');
  }

  function bindEvents() {
    const nickInput = $('nicknameInput');
    nickInput.value = state.platformAuth?.nickname || state.nickname;
    syncAccountUI();

    let isEmbedded = false;
    try {
      isEmbedded = window.self !== window.top;
    } catch {
      isEmbedded = true;
    }
    if (isEmbedded) {
      const backLink = $('backHubLink');
      if (backLink) {
        backLink.addEventListener('click', (ev) => {
          ev.preventDefault();
          try {
            window.parent.postMessage({ type: 'opy:close-arcade' }, window.location.origin);
          } catch {}
        });
      }
    }

    nickInput.addEventListener('input', () => {
      if (state.platformAuth) return;
      state.nickname = nickInput.value.trim().slice(0, 32);
      localStorage.setItem('splendor_nickname', state.nickname);
    });

    $('createRoomBtn').addEventListener('click', () => {
      const name = getActivePlayerName();
      send({ type: 'CREATE_ROOM', name });
    });

    $('joinRoomBtn').addEventListener('click', () => {
      const code = $('roomCodeInput').value.trim().toUpperCase();
      if (!code) { showToast('请输入 4 位房间邀请码', 'err'); return; }
      const name = getActivePlayerName();
      send({ type: 'JOIN_ROOM', name, code });
    });

    $('roomCodeInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('joinRoomBtn').click();
    });

    $('refreshRoomsBtn').addEventListener('click', () => send({ type: 'LIST_ROOMS' }));

    $('roomListBox').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-join-code]');
      if (!btn || btn.disabled) return;
      const code = btn.dataset.joinCode;
      const name = getActivePlayerName();
      send({ type: 'JOIN_ROOM', name, code });
    });

    // 等待室事件
    $('leaveWaitingBtn').addEventListener('click', () => send({ type: 'LEAVE_ROOM' }));
    $('waitingCodePill').addEventListener('click', copyInviteLink);
    $('copyInviteBtn').addEventListener('click', copyInviteLink);
    $('addBotBtn').addEventListener('click', () => send({ type: 'ADD_BOT' }));
    $('startGameBtn').addEventListener('click', () => send({ type: 'START_GAME' }));

    $('waitingSeats').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-kick-id]');
      if (!btn) return;
      send({ type: 'REMOVE_PLAYER', targetId: btn.dataset.kickId });
    });

    $('waitingChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('waitingChatInput');
      const text = input.value.trim();
      if (!text) return;
      send({ type: 'CHAT', text });
      input.value = '';
    });

    $('turnStatusBar').addEventListener('click', () => {
      const game = state.game;
      if (!game || game.status !== 'playing' || game.pendingAction) return;
      renderTurnOrder(game);
      $('orderModal').classList.remove('hidden');
    });
    document.querySelectorAll('[data-open-stats]').forEach(button => {
      button.addEventListener('click', () => {
        $('statsFilter').value = '';
        $('statsModal').classList.remove('hidden');
        loadStats();
      });
    });
    $('statsFilter').addEventListener('input', renderStats);
    $('refreshStats').addEventListener('click', loadStats);

    // 对局顶栏
    $('gameRoomCodeBtn').addEventListener('click', copyInviteLink);
    $('soundToggleBtn').textContent = window.SplendorAudio.enabled ? '🔊' : '🔇';
    $('soundToggleBtn').addEventListener('click', () => {
      const on = window.SplendorAudio.toggle();
      $('soundToggleBtn').textContent = on ? '🔊' : '🔇';
    });

    $('openRulesFromLobby').addEventListener('click', () => $('rulesModal').classList.remove('hidden'));
    $('openRulesBtn').addEventListener('click', () => $('rulesModal').classList.remove('hidden'));

    $('leaveGameBtn').addEventListener('click', () => {
      if (state.game && state.game.status === 'playing') {
        if (!confirm('对局正在进行中，退出后你的座位将由 AI 托管，确定退出吗？')) return;
      }
      send({ type: 'LEAVE_ROOM' });
    });

    $('togglePlayersBtn').addEventListener('click', () => {
      showPlayers(!$('gameView').classList.contains('show-players'));
    });
    compactTable.addEventListener('change', () => {
      setMobileDrawer(false);
      showPlayers(false);
    });

    // 桌面端/移动端 聊天与日志切换
    $('toggleDrawerBtn').addEventListener('click', () => {
      if (compactTable.matches) {
        const panel = $('sideFeedPanel');
        const opening = !panel.classList.contains('drawer-open');
        setMobileDrawer(opening);
        if (opening) {
          if (state.unreadChat) switchFeedTab('chat');
          else if (state.activeFeedTab === 'chat') {
            state.unreadChat = false;
            updateUnreadDots();
          }
        }
      } else {
        switchFeedTab('chat');
        $('sideFeedPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        setTimeout(() => $('gameChatInput')?.focus(), 200);
      }
    });
    $('closeDrawerBtn').addEventListener('click', () => setMobileDrawer(false));
    $('drawerBackdrop').addEventListener('click', () => setMobileDrawer(false));

    document.querySelectorAll('.feed-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchFeedTab(tab.dataset.tab));
    });

    $('gameChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('gameChatInput');
      const text = input.value.trim();
      if (!text) return;
      send({ type: 'CHAT', text });
      input.value = '';
    });

    // 贵族卡点击预览
    $('noblesRow').addEventListener('click', (e) => {
      const tile = e.target.closest('[data-noble-id]');
      if (!tile) return;
      openCardModal({ type: 'noble', nobleId: tile.dataset.nobleId });
    });

    // 发展卡市场 & 牌库点击
    $('marketWrap').addEventListener('click', (e) => {
      const cardBtn = e.target.closest('.dev-card');
      if (cardBtn) {
        openCardModal({
          source: 'board',
          level: Number(cardBtn.dataset.cardLevel),
          index: Number(cardBtn.dataset.cardIndex)
        });
        return;
      }
      const deckEl = e.target.closest('[data-deck-level]');
      if (deckEl && !deckEl.classList.contains('empty') && !deckEl.disabled) {
        openCardModal({ type: 'deck', level: Number(deckEl.dataset.deckLevel) });
      }
    });

    // 我的预留卡点击
    $('myTableau').addEventListener('click', (e) => {
      const btn = e.target.closest('.reserved-mini-card');
      if (!btn) return;
      openCardModal({ source: 'reserved', cardId: btn.dataset.cardId });
    });

    // 对手明留卡预览
    $('opponentsList').addEventListener('click', (e) => {
      const badge = e.target.closest('[data-inspect-opp]');
      if (!badge) return;
      openCardModal({ source: 'opp_reserved', oppId: badge.dataset.inspectOpp, cardId: badge.dataset.cardId });
    });

    // 筹码银行点击与确认
    $('gemBankRow').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bank-gem]');
      if (!btn || btn.disabled) return;
      onBankGemClick(btn.dataset.bankGem);
    });

    $('clearDraftBtn').addEventListener('click', () => {
      state.selectedGems = [];
      if (state.game) renderBank(state.game);
    });

    $('confirmGemsBtn').addEventListener('click', () => {
      if (!state.game) return;
      const check = validateGemDraft(state.game);
      if (!check.valid) { showToast(check.hint, 'err'); return; }
      const gems = state.selectedGems.slice();
      state.selectedGems = [];
      send({ type: 'GAME_ACTION', action: { type: 'TAKE_GEMS', gems } });
    });

    $('passTurnBtn').addEventListener('click', () => {
      send({ type: 'GAME_ACTION', action: { type: 'PASS' } });
    });

    // 弃置筹码弹窗
    $('discardPicker').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-disc-op]');
      if (!btn || btn.disabled || !state.game) return;
      const gem = btn.dataset.discGem;
      const op = btn.dataset.discOp;
      const me = state.game.players.find((p) => p.id === state.clientId);
      if (!me || !state.game.pendingAction) return;
      if (op === 'inc') state.discardDraft[gem] = (state.discardDraft[gem] || 0) + 1;
      if (op === 'dec') state.discardDraft[gem] = Math.max(0, (state.discardDraft[gem] || 0) - 1);
      renderDiscardPicker(me, state.game.pendingAction.count);
    });

    $('confirmDiscardBtn').addEventListener('click', () => {
      send({ type: 'GAME_ACTION', action: { type: 'DISCARD_GEMS', gems: { ...state.discardDraft } } });
    });

    // 贵族选择弹窗
    $('nobleChoiceList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-choose-noble]');
      if (!btn) return;
      send({ type: 'GAME_ACTION', action: { type: 'CHOOSE_NOBLE', nobleId: btn.dataset.chooseNoble } });
    });

    // 终局重开 / 返回大厅
    $('rematchBtn').addEventListener('click', () => send({ type: 'RETURN_TO_WAITING' }));
    $('settlementLeaveBtn').addEventListener('click', () => send({ type: 'LEAVE_ROOM' }));

    // 通用关闭弹窗
    document.addEventListener('click', (e) => {
      const closeTarget = e.target.closest('[data-close]');
      if (closeTarget) {
        const modal = $(closeTarget.dataset.close);
        if (modal) modal.classList.add('hidden');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('statsModal').classList.contains('hidden')) {
          $('statsModal').classList.add('hidden');
          return;
        }
        const closableModals = ['cardModal', 'orderModal', 'rulesModal'];
        let closedAny = false;
        for (const id of closableModals) {
          const el = $(id);
          if (el && !el.classList.contains('hidden')) {
            el.classList.add('hidden');
            closedAny = true;
          }
        }
        if (closedAny) return;
        if ($('sideFeedPanel')?.classList.contains('drawer-open')) {
          setMobileDrawer(false);
          return;
        }
        if (state.selectedGems.length > 0 && state.game) {
          state.selectedGems = [];
          window.SplendorAudio.playChipClick(0);
          renderBank(state.game);
        }
      }
    });
  }

  // ==================== 启动 ====================
  initHeroGems();
  window.SplendorVfx.init();
  bindEvents();
  window.initSplendorTutorial?.({
    colors: ALL_TOKENS, gemNames: GEM_NAME, gemIconHTML, renderDevCardHTML,
    computeClientPayment, assetsHTML, opponentAssetsHTML, getRoom: () => state.room
  });
  hydratePlatformProfile();
  connect();
})();
