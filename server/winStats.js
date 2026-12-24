const fs = require('node:fs');
const path = require('node:path');

function resolveDefaultStatsPath() {
  const dataDir =
    process.env.SPLENDOR_DATA_DIR ||
    process.env.STATE_DIRECTORY ||
    path.join(__dirname, '..', 'data');
  return path.join(dataDir, 'win-stats.json');
}

// 单进程房间服务。只保存昵称/OpenPlayYard 聚合键和汇总数字，不保存连接标识或对局明细。
class WinStats {
  constructor(filename) {
    this.filename = filename || resolveDefaultStatsPath();
  }

  readRawRows() {
    let data;
    try {
      data = fs.readFileSync(this.filename, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    const rows = JSON.parse(data);
    if (
      !Array.isArray(rows) ||
      !rows.every(
        (r) =>
          r &&
          typeof r === 'object' &&
          typeof r.name === 'string' &&
          Number.isSafeInteger(r.games) &&
          r.games > 0 &&
          Number.isSafeInteger(r.wins) &&
          r.wins >= 0 &&
          r.wins <= r.games &&
          (r.accountKey === undefined || typeof r.accountKey === 'string') &&
          (r.username === undefined || typeof r.username === 'string')
      )
    ) {
      throw new Error('Invalid win stats file');
    }
    return rows;
  }

  read() {
    return this.readRawRows().map((r) => {
      const out = { name: r.name, games: r.games, wins: r.wins };
      if (typeof r.username === 'string' && r.username) {
        out.username = r.username;
      }
      return out;
    });
  }

  record(humans, rankings) {
    if (!Array.isArray(humans) || humans.length < 2) return false;
    const results = new Map(rankings.map((r) => [r.id, r.isWinner]));
    const byKey = new Map();
    for (const r of this.readRawRows()) {
      const existingKey =
        typeof r.accountKey === 'string' && r.accountKey.trim()
          ? r.accountKey.trim()
          : r.name;
      byKey.set(existingKey, { ...r });
    }

    for (const { id, name, accountKey, username } of humans) {
      if (!results.has(id)) throw new Error('Incomplete rankings');
      const cleanAccountKey = typeof accountKey === 'string' ? accountKey.trim() : '';
      const cleanUsername = typeof username === 'string' ? username.trim() : '';
      const key = cleanAccountKey || name;
      let row = byKey.get(key);
      if (!row) {
        row = { name, games: 0, wins: 0 };
      } else {
        row.name = name;
      }
      if (cleanAccountKey) row.accountKey = cleanAccountKey;
      if (cleanUsername) row.username = cleanUsername;
      row.games++;
      if (results.get(id)) row.wins++;
      byKey.set(key, row);
    }

    // 先在同一目录写完，整局一起替换，避免中断后只记录了部分玩家。
    fs.mkdirSync(path.dirname(this.filename), { recursive: true, mode: 0o750 });
    const tmp = this.filename + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify([...byKey.values()]), { mode: 0o600, flush: true });
    fs.renameSync(tmp, this.filename);
    return true;
  }
}

module.exports = { WinStats, resolveDefaultStatsPath };
