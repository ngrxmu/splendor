/**
 * 《璀璨宝石》多人房间管理器（参考《爆珠发明》高可靠生命周期设计）：
 * - 2-4 人联机、4位邀请码加入、AI 补位、聊天互动
 * - 等待室断连 45s 宽限期：超时自动离房、房主自动移交、空房即刻销毁
 * - 对局中单人断连 60s 自动临时 AI 托管，重连瞬间恢复真人控制权
 * - 对局中/结算页全员离线 3 分钟自动销毁房间（期间暂停 AI 空转）
 * - 兜底 1 分钟定时扫描 + 最大活跃房间上限保护 + 大厅列表实时同步
 */

const http = require('http');
const { createGameState, handleAction, buildClientView, decideBotAction } = require('./engine');

function reportOpenPlayYardMatch(payload) {
  const endpoint = process.env.OPY_INTERNAL_URL || 'http://127.0.0.1:8080/api/internal/match-result';
  if (!endpoint || process.env.OPY_DISABLE_REPORT === '1') return;
  try {
    const url = new URL(endpoint);
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 2500
      },
      (res) => {
        if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
          console.warn('[splendor-opy] match report HTTP', res.statusCode);
        }
        res.resume();
      }
    );
    req.on('error', (err) => {
      console.warn('[splendor-opy] match report failed:', err?.message || err);
    });
    req.on('timeout', () => req.destroy());
    req.write(body);
    req.end();
  } catch {
    // Non-blocking best-effort stats report
  }
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AVATAR_COLORS = ['#f59e0b', '#38bdf8', '#ec4899', '#34d399'];
const BOT_NAMES = ['美第奇 Bot', '威尼斯商 Bot', '佛罗伦萨 Bot', '安特卫普 Bot'];

class RoomManager {
  constructor(options = {}) {
    this.stats = options.stats;
    this.waitingGraceMs = options.waitingGraceMs ?? 45 * 1000;
    this.playingAutoBotMs = options.playingAutoBotMs ?? 60 * 1000;
    this.allOfflineDestroyMs = options.allOfflineDestroyMs ?? 3 * 60 * 1000;
    this.maxIdleMs = options.maxIdleMs ?? 4 * 60 * 60 * 1000;
    this.cleanupIntervalMs = options.cleanupIntervalMs ?? 60 * 1000;
    this.maxRooms = options.maxRooms ?? 100;
    this.botThinkMs = options.botThinkMs ?? 900;

    this.rooms = new Map();      // code -> room
    this.clientRoom = new Map(); // clientId -> roomCode
    this.sockets = new Map();    // clientId -> ws

    this.cleanupTimer = setInterval(() => this.cleanupStaleRooms(), this.cleanupIntervalMs);
    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  shutdown() {
    clearInterval(this.cleanupTimer);
    for (const code of [...this.rooms.keys()]) {
      this.destroyRoom(code, { broadcastLobby: false });
    }
  }

  generateCode() {
    for (let tries = 0; tries < 50; tries++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `S${Date.now().toString().slice(-4)}`;
  }

  // ==================== 连接与断线生命周期 ====================
  resumeHumanMember(room, member, fallbackName) {
    this.clearMemberDisconnectTimer(room, member.id);
    this.clearAllOfflineTimer(room);

    const wasOffline = !member.online;
    member.online = true;
    room.lastActiveAt = Date.now();

    if (member.autoBot) {
      member.autoBot = false;
      member.name = member.baseName || member.name.replace(/\(AI托管中\)$/, '') || fallbackName;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === member.id);
        if (gp) {
          gp.isBot = false;
          gp.name = member.name;
        }
        const active = room.game.players[room.game.currentPlayerIndex];
        if (active && active.id === member.id) {
          this.clearBotTimer(room);
        }
      }
      this.pushChat(room, '系统', `${member.name} 已重连并接管控制权`);
    } else if (wasOffline) {
      this.pushChat(room, '系统', `${member.name} 已重新连接`);
    }
  }

  registerSocket(clientId, ws, identity = null) {
    const oldWs = this.sockets.get(clientId);
    if (oldWs && oldWs !== ws) {
      try {
        if (oldWs.readyState === 1) {
          oldWs.send(JSON.stringify({
            type: 'REPLACED',
            message: '你在其他标签页打开了游戏，当前连接已切换至新页面'
          }));
        }
        oldWs.close(4001, 'Replaced by newer connection');
      } catch {
        // ignore
      }
    }

    this.sockets.set(clientId, ws);
    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) {
      if (code) this.clientRoom.delete(clientId);
      return false;
    }

    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId && !p.isBot);
    if (!member) {
      this.clientRoom.delete(clientId);
      return false;
    }

    const syncedName = identity && identity.nickname ? sanitizeName(identity.nickname) : '';
    if (syncedName) {
      member.baseName = syncedName;
      if (!member.autoBot) {
        member.name = syncedName;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === member.id);
          if (gp) gp.name = syncedName;
        }
      }
    }
    if (identity && identity.userId) member.userId = identity.userId;
    if (identity && identity.username) {
      member.username = identity.username;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === member.id);
        if (gp) gp.opyUsername = identity.username;
      }
    }

    this.resumeHumanMember(room, member, syncedName || undefined);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();

    if (room.status === 'playing') {
      this.scheduleBotIfNeeded(room);
    }
    return true;
  }

  handleDisconnect(clientId, ws) {
    if (this.sockets.get(clientId) !== ws) return;
    this.sockets.delete(clientId);

    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) return;

    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId && !p.isBot);
    if (!member) return;

    member.online = false;
    room.lastActiveAt = Date.now();
    this.clearMemberDisconnectTimer(room, clientId);

    if (room.status === 'waiting') {
      const timer = setTimeout(() => {
        room.disconnectTimers.delete(clientId);
        if (!this.rooms.has(code) || room.status !== 'waiting') return;
        const m = room.players.find((p) => p.id === clientId && !p.isBot);
        if (!m || m.online) return;
        this.leaveRoom(clientId, { reason: '断线超时已自动离房' });
      }, this.waitingGraceMs);
      room.disconnectTimers.set(clientId, timer);
    } else if (room.status === 'playing') {
      const timer = setTimeout(() => {
        room.disconnectTimers.delete(clientId);
        if (!this.rooms.has(code) || room.status !== 'playing') return;
        const m = room.players.find((p) => p.id === clientId && !p.isBot);
        if (!m || m.online || m.autoBot) return;

        m.autoBot = true;
        room.aiParticipated = true;
        m.baseName = m.baseName || m.name;
        m.name = `${m.baseName}(AI托管中)`;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === clientId);
          if (gp) {
            gp.isBot = true;
            gp.name = m.name;
          }
        }
        if (room.hostId === clientId) {
          const onlineHuman = room.players.find((p) => !p.isBot && p.online && p.id !== clientId);
          if (onlineHuman) room.hostId = onlineHuman.id;
        }
        this.pushChat(room, '系统', `${m.baseName} 离线超时，已由 AI 临时托管（重连可随时接回）`);
        this.broadcastRoom(room);
        this.scheduleBotIfNeeded(room);
      }, this.playingAutoBotMs);
      room.disconnectTimers.set(clientId, timer);
    }

    const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
    if (!anyOnlineHuman) {
      if (room.status === 'playing' || room.status === 'finished') {
        this.clearBotTimer(room);
        this.startAllOfflineDestroyTimer(room);
      }
    }

    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
  }

  startAllOfflineDestroyTimer(room) {
    this.clearAllOfflineTimer(room);
    const code = room.code;
    room.allOfflineTimer = setTimeout(() => {
      room.allOfflineTimer = null;
      if (!this.rooms.has(code)) return;
      const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
      if (!anyOnlineHuman) {
        this.destroyRoom(code, { broadcastLobby: true });
      }
    }, this.allOfflineDestroyMs);
  }

  clearAllOfflineTimer(room) {
    if (room.allOfflineTimer) {
      clearTimeout(room.allOfflineTimer);
      room.allOfflineTimer = null;
    }
  }

  clearMemberDisconnectTimer(room, clientId) {
    const t = room.disconnectTimers.get(clientId);
    if (t) {
      clearTimeout(t);
      room.disconnectTimers.delete(clientId);
    }
  }

  // ==================== 通信与大厅列表 ====================
  sendTo(clientId, payload) {
    const ws = this.sockets.get(clientId);
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  getPublicRoomList() {
    const list = [];
    for (const room of this.rooms.values()) {
      const humans = room.players.filter((p) => !p.isBot);
      const onlineHumans = humans.filter((p) => p.online).length;
      if (humans.length === 0) continue;
      if (room.status === 'waiting' && onlineHumans === 0) continue;
      list.push({
        code: room.code,
        hostName: room.players.find((p) => p.id === room.hostId)?.name || humans[0].name,
        status: room.status,
        playerCount: room.players.length,
        maxPlayers: 4,
        onlineHumans
      });
    }
    return list;
  }

  broadcastLobbyToAllFreeClients() {
    const rooms = this.getPublicRoomList();
    for (const [clientId, ws] of this.sockets.entries()) {
      if (!this.clientRoom.has(clientId) && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'LOBBY_LIST', rooms }));
      }
    }
  }

  // ==================== 房间创建、加入与离开 ====================
  createRoom(clientId, rawName, identity = null) {
    this.leaveRoom(clientId);

    if (this.rooms.size >= this.maxRooms) {
      this.cleanupStaleRooms();
      if (this.rooms.size >= this.maxRooms) {
        return { ok: false, error: '当前服务器房间数已达上限，请稍后再试' };
      }
    }

    const name = sanitizeName(identity?.nickname || rawName) || '宝石商人';
    const code = this.generateCode();

    const room = {
      code,
      hostId: clientId,
      status: 'waiting', // 'waiting' | 'playing' | 'finished'
      players: [
        {
          id: clientId,
          name,
          baseName: name,
          userId: identity?.userId || '',
          username: identity?.username || '',
          isBot: false,
          autoBot: false,
          online: true,
          avatarColor: AVATAR_COLORS[0]
        }
      ],
      game: null,
      chat: [],
      botTimer: null,
      allOfflineTimer: null,
      disconnectTimers: new Map(),
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
      aiParticipated: false,
      matchStartedAt: null,
      opyReported: false
    };

    this.rooms.set(code, room);
    this.clientRoom.set(clientId, code);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true, code };
  }

  quickPractice(clientId, rawName, botCount = 1, identity = null) {
    const cr = this.createRoom(clientId, rawName, identity);
    if (!cr.ok) return cr;
    const bots = Math.max(1, Math.min(3, Number(botCount) || 1));
    for (let i = 0; i < bots; i++) {
      this.addBot(clientId);
    }
    return this.startGame(clientId);
  }

  joinRoom(clientId, rawName, rawCode, identity = null) {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `房间 ${code} 不存在或已解散` };
    }

    const effectiveName = sanitizeName(identity?.nickname || rawName);
    const name = effectiveName || '宝石商人';
    const existing = room.players.find((p) => p.id === clientId && !p.isBot);
    if (existing) {
      if (effectiveName && (identity?.nickname || (rawName && room.status === 'waiting'))) {
        existing.baseName = effectiveName;
        if (!existing.autoBot) {
          existing.name = effectiveName;
          if (room.game) {
            const gp = room.game.players.find((p) => p.id === existing.id);
            if (gp) gp.name = effectiveName;
          }
        }
      }
      if (identity?.userId) existing.userId = identity.userId;
      if (identity?.username) {
        existing.username = identity.username;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === existing.id);
          if (gp) gp.opyUsername = identity.username;
        }
      }
      this.resumeHumanMember(room, existing, name);
      this.clientRoom.set(clientId, code);
      this.broadcastRoom(room);
      this.broadcastLobbyToAllFreeClients();
      if (room.status === 'playing') {
        this.scheduleBotIfNeeded(room);
      }
      return { ok: true, code };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: '该房间对局已经开始，无法中途加入' };
    }
    if (room.players.length >= 4) {
      return { ok: false, error: '该房间已满（最多 4 人）' };
    }

    this.leaveRoom(clientId);

    const usedColors = new Set(room.players.map((p) => p.avatarColor));
    const color = AVATAR_COLORS.find((c) => !usedColors.has(c)) || AVATAR_COLORS[room.players.length % 4];

    room.players.push({
      id: clientId,
      name,
      baseName: name,
      userId: identity?.userId || '',
      username: identity?.username || '',
      isBot: false,
      autoBot: false,
      online: true,
      avatarColor: color
    });
    this.clientRoom.set(clientId, code);
    room.lastActiveAt = Date.now();
    this.pushChat(room, '系统', `${name} 加入了宝石沙龙`);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true, code };
  }

  leaveRoom(clientId, opts = {}) {
    const code = this.clientRoom.get(clientId);
    if (!code) return;
    this.clientRoom.delete(clientId);

    const room = this.rooms.get(code);
    if (!room) return;

    this.clearMemberDisconnectTimer(room, clientId);

    const member = room.players.find((p) => p.id === clientId);
    if (!member) return;

    const leaveMsg = opts.reason || '离开了房间';

    if (room.status === 'waiting') {
      room.players = room.players.filter((p) => p.id !== clientId);
      const remainingHumans = room.players.filter((p) => !p.isBot);
      const onlineHumans = remainingHumans.filter((p) => p.online);

      if (remainingHumans.length === 0) {
        this.destroyRoom(code, { broadcastLobby: true });
        return;
      }
      if (room.hostId === clientId) {
        room.hostId = (onlineHumans[0] || remainingHumans[0]).id;
      }
      this.pushChat(room, '系统', `${member.baseName || member.name} ${leaveMsg}`);
      this.broadcastRoom(room);
    } else {
      member.online = false;
      member.autoBot = false;
      const otherHumans = room.players.filter((p) => !p.isBot && p.id !== clientId);
      const otherOnlineHumans = otherHumans.filter(
        (p) => p.online && this.clientRoom.get(p.id) === code
      );

      if (otherOnlineHumans.length === 0) {
        this.destroyRoom(code, { broadcastLobby: true });
        return;
      }

      if (room.hostId === clientId) {
        room.hostId = otherOnlineHumans[0].id;
      }

      member.isBot = true;
      room.aiParticipated = true;
      member.name = `${member.baseName || member.name}(托管)`;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === clientId);
        if (gp) {
          gp.isBot = true;
          gp.name = member.name;
        }
      }
      this.pushChat(room, '系统', `${member.name} 已退出，由 AI 接管继续对局`);
      this.broadcastRoom(room);
      this.scheduleBotIfNeeded(room);
    }

    this.broadcastLobbyToAllFreeClients();
  }

  // ==================== 房主操作 ====================
  addBot(clientId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以添加 AI 机器人' };
    if (room.status !== 'waiting') return { ok: false, error: '游戏已开始' };
    if (room.players.length >= 4) return { ok: false, error: '房间已满（最多 4 人）' };

    const usedNames = new Set(room.players.map((p) => p.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) || `宝石商 Bot ${room.players.length + 1}`;
    const usedColors = new Set(room.players.map((p) => p.avatarColor));
    const color = AVATAR_COLORS.find((c) => !usedColors.has(c)) || AVATAR_COLORS[room.players.length % 4];

    room.players.push({
      id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: botName,
      baseName: botName,
      isBot: true,
      autoBot: false,
      online: true,
      avatarColor: color
    });
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  removePlayer(clientId, targetId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以移除成员' };
    if (room.status !== 'waiting') return { ok: false, error: '对局进行中无法踢人' };
    if (targetId === clientId) return { ok: false, error: '不能移除自己' };

    const target = room.players.find((p) => p.id === targetId);
    if (!target) return { ok: false, error: '未找到该成员' };

    this.clearMemberDisconnectTimer(room, targetId);
    room.players = room.players.filter((p) => p.id !== targetId);
    if (!target.isBot) {
      this.clientRoom.delete(targetId);
      this.sendTo(targetId, {
        type: 'KICKED',
        message: '你已被房主移出房间',
        rooms: this.getPublicRoomList()
      });
    }
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  startGame(clientId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以开始游戏' };
    if (room.status !== 'waiting') return { ok: false, error: '游戏已经开始' };
    if (room.players.length < 2) return { ok: false, error: '至少需要 2 名玩家（可添加 AI 补位）' };
    if (room.players.length > 4) return { ok: false, error: '最多支持 4 名玩家' };

    // 清理等待室可能残留的离线超时定时器，但保留仍在断线中的玩家
    for (const [pid, timer] of [...room.disconnectTimers.entries()]) {
      clearTimeout(timer);
      room.disconnectTimers.delete(pid);
    }

    room.status = 'playing';
    room.game = createGameState(room.players);
    room.aiParticipated = room.players.some((p) => p.isBot || p.autoBot);
    room.matchStartedAt = Date.now();
    room.opyReported = false;
    // 托管、离线和主动退出都会修改座位信息，统计以每局开局的真人为准。
    room.humansAtStart = room.players.filter(p => !p.isBot)
      .map(p => ({
        id: p.id,
        name: p.baseName || p.name,
        accountKey: p.userId ? `opy:${p.userId}` : '',
        username: p.username || ''
      }));
    room.statsStatus = null;
    room.lastActiveAt = Date.now();

    this.pushChat(room, '系统', `对局开始！率先获得 15 声望分触发最后一轮`);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    this.scheduleBotIfNeeded(room);
    return { ok: true };
  }

  returnToWaiting(clientId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以返回等待室重开' };
    if (room.status !== 'finished') return { ok: false, error: '当前对局尚未结束' };

    this.clearBotTimer(room);
    room.status = 'waiting';
    room.game = null;
    room.humansAtStart = null;
    room.statsStatus = null;
    room.aiParticipated = false;
    room.matchStartedAt = null;
    room.opyReported = false;
    room.lastActiveAt = Date.now();

    // 清理上一局中途主动退出转托管的幽灵座位，恢复临时托管玩家名字
    room.players = room.players.filter((p) => {
      if (p.isBot && !p.id.startsWith('bot-')) return false;
      if (!p.isBot && !p.online) {
        this.clientRoom.delete(p.id);
        return false;
      }
      return true;
    });
    for (const p of room.players) {
      if (!p.isBot && p.autoBot) {
        p.autoBot = false;
        p.name = p.baseName || p.name;
      }
    }

    this.pushChat(room, '系统', '已返回等待室，准备开启新一局璀璨对决');
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  // ==================== 游戏动作与聊天 ====================
  handleGameAction(clientId, action) {
    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) return { ok: false, error: '你当前不在房间内' };
    const room = this.rooms.get(code);
    if (room.status !== 'playing' || !room.game) {
      return { ok: false, error: '对局未在进行中' };
    }

    const res = handleAction(room.game, clientId, action);
    if (!res.ok) return res;

    room.lastActiveAt = Date.now();
    this.afterAction(room);
    return { ok: true };
  }

  // 真人和机器人都可能走完最后一步。只有首次进入结算时才记账。
  afterAction(room) {
    if (room.status !== 'playing') return;
    if (room.game.status === 'finished') {
      room.status = 'finished';
      this.clearBotTimer(room);
      if (this.stats) {
        try {
          room.statsStatus = this.stats.record(room.humansAtStart, room.game.rankings)
            ? 'recorded' : 'solo';
        } catch (err) {
          room.statsStatus = 'error';
          console.error('[Splendor] Failed to save win stats:', err.message);
        }
      }
      if (!room.opyReported) {
        room.opyReported = true;
        const memberById = new Map(room.players.map((m) => [m.id, m]));
        const hasAi = Boolean(room.aiParticipated) || room.players.some((p) => p.isBot || p.autoBot);

        // 只要开局有 >=2 名已登录真人玩家，无论是否有 AI 补位或中途 AI 接管均按原真人账号记账
        if (Array.isArray(room.game.rankings) && room.game.rankings.length >= 2) {
          const opyPlayers = [];
          for (const r of room.game.rankings) {
            const member = memberById.get(r.id);
            const uid = member?.userId ? String(member.userId).trim() : '';
            if (/^\d+$/.test(uid)) {
              opyPlayers.push({
                user_id: uid,
                is_winner: Boolean(r.isWinner),
                score: Number(r.points) || 0,
                is_bot: false
              });
            }
          }
          if (opyPlayers.length >= 2) {
            reportOpenPlayYardMatch({
              match_id: `splendor:${room.code}:${room.matchStartedAt || Date.now()}`,
              game_slug: 'splendor',
              has_ai: hasAi,
              players: opyPlayers
            });
          }
        }
      }
    }
    this.broadcastRoom(room);
    if (room.status === 'playing') {
      this.scheduleBotIfNeeded(room);
    } else {
      this.broadcastLobbyToAllFreeClients();
    }
  }

  handleChat(clientId, rawText) {
    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) return;
    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId);
    if (!member) return;
    const text = String(rawText || '').trim().slice(0, 120);
    if (!text) return;
    room.lastActiveAt = Date.now();
    this.pushChat(room, member.baseName || member.name, text);
    this.broadcastRoom(room);
  }

  pushChat(room, sender, text) {
    room.chat.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender,
      text,
      ts: Date.now()
    });
    if (room.chat.length > 40) room.chat.shift();
  }

  // ==================== AI 调度 ====================
  scheduleBotIfNeeded(room) {
    this.clearBotTimer(room);
    if (!room.game || room.game.status !== 'playing') return;
    if (!room.players.some((p) => !p.isBot && p.online)) return;

    const cur = room.game.players[room.game.currentPlayerIndex];
    if (!cur || !cur.isBot) return;

    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      if (!room.game || room.game.status !== 'playing') return;
      if (!room.players.some((p) => !p.isBot && p.online)) return;

      const active = room.game.players[room.game.currentPlayerIndex];
      if (!active || !active.isBot) return;

      const botAct = decideBotAction(room.game);
      if (botAct) {
        const res = handleAction(room.game, active.id, botAct);
        if (!res.ok) {
          handleAction(room.game, active.id, { type: 'PASS' });
        }
      }
      this.afterAction(room);
    }, this.botThinkMs);
  }

  clearBotTimer(room) {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
  }

  getRoomByHost(clientId) {
    const code = this.clientRoom.get(clientId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room || room.hostId !== clientId) return null;
    return room;
  }

  broadcastRoom(room) {
    for (const member of room.players) {
      if (member.isBot) continue;
      this.sendTo(member.id, {
        type: 'ROOM_STATE',
        room: {
          code: room.code,
          hostId: room.hostId,
          status: room.status,
          statsStatus: room.statsStatus,
          players: room.players.map((p) => ({
            id: p.id,
            name: p.name,
            opyUsername: p.isBot ? '' : (p.username || ''),
            isBot: p.isBot,
            autoBot: !!p.autoBot,
            online: p.online,
            avatarColor: p.avatarColor
          })),
          chat: room.chat.slice(-20)
        },
        game: room.game ? buildClientView(room.game, member.id) : null
      });
    }
  }

  // ==================== 房间彻底销毁与兜底清理 ====================
  destroyRoom(code, opts = { broadcastLobby: true }) {
    const room = this.rooms.get(code);
    if (!room) return;

    this.clearBotTimer(room);
    this.clearAllOfflineTimer(room);
    for (const t of room.disconnectTimers.values()) {
      clearTimeout(t);
    }
    room.disconnectTimers.clear();

    for (const p of room.players) {
      if (this.clientRoom.get(p.id) === code) {
        this.clientRoom.delete(p.id);
      }
    }
    this.rooms.delete(code);

    if (opts.broadcastLobby !== false) {
      this.broadcastLobbyToAllFreeClients();
    }
  }

  cleanupStaleRooms() {
    const now = Date.now();
    let destroyedAny = false;

    for (const [code, room] of [...this.rooms.entries()]) {
      const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
      const idleMs = now - room.lastActiveAt;
      const offlineLimit = room.status === 'waiting' ? this.waitingGraceMs * 2 : this.allOfflineDestroyMs;

      if ((!anyOnlineHuman && idleMs > offlineLimit) || idleMs > this.maxIdleMs) {
        this.destroyRoom(code, { broadcastLobby: false });
        destroyedAny = true;
      }
    }

    if (destroyedAny) {
      this.broadcastLobbyToAllFreeClients();
    }
  }
}

function sanitizeName(name) {
  return String(name || '')
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 32);
}

module.exports = { RoomManager, reportOpenPlayYardMatch };
