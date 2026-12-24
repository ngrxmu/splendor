/**
 * 《璀璨宝石》Splendor 标准版卡牌与贵族数据库（严格对照 Space Cowboys 官方原版实体卡表）
 * - 90 张官方标准版发展卡（I级 40 张、II级 30 张、III级 20 张）
 *   注：官方原版仅 III 级为严格五色循环对称，I/II 级存在原版特有的非循环配色设计，此处逐张精确录入
 * - 10 张标准版文艺复兴贵族卡（5 张 4+4 双色组合，5 张 3+3+3 三色组合，每张 3 声望分）
 */

const GEM_COLORS = ['white', 'blue', 'green', 'red', 'black'];
const ALL_TOKENS = ['white', 'blue', 'green', 'red', 'black', 'gold'];

const GEM_META = {
  white: { name: '钻石', short: '白', en: 'Diamond' },
  blue:  { name: '蓝宝石', short: '蓝', en: 'Sapphire' },
  green: { name: '祖母绿', short: '绿', en: 'Emerald' },
  red:   { name: '红宝石', short: '红', en: 'Ruby' },
  black: { name: '玛瑙', short: '黑', en: 'Onyx' },
  gold:  { name: '黄金', short: '金', en: 'Gold' }
};

function emptyCost() {
  return { white: 0, blue: 0, green: 0, red: 0, black: 0 };
}

function makeCost(entries) {
  const cost = emptyCost();
  for (const [color, count] of entries) {
    cost[color] = count;
  }
  return cost;
}

// 90 张 Space Cowboys 官方原版标准发展卡（每种颜色 8 张 I级 + 6 张 II级 + 4 张 III级）
// 保持 c1-1 ~ c3-90 编号与卡面插画（public/assets/cards & card-art.js）一一对应
function buildAllCards() {
  return [
    // ==================== 钻石（white）：I级 c1-1~c1-8 / II级 c2-9~c2-14 / III级 c3-15~c3-18 ====================
    { id: 'c1-1', level: 1, bonus: 'white', points: 0, cost: makeCost([['blue', 1], ['green', 1], ['red', 1], ['black', 1]]) },
    { id: 'c1-2', level: 1, bonus: 'white', points: 0, cost: makeCost([['blue', 1], ['green', 2], ['red', 1], ['black', 1]]) },
    { id: 'c1-3', level: 1, bonus: 'white', points: 0, cost: makeCost([['blue', 2], ['green', 2], ['black', 1]]) },
    { id: 'c1-4', level: 1, bonus: 'white', points: 0, cost: makeCost([['white', 3], ['blue', 1], ['black', 1]]) },
    { id: 'c1-5', level: 1, bonus: 'white', points: 0, cost: makeCost([['red', 2], ['black', 1]]) },
    { id: 'c1-6', level: 1, bonus: 'white', points: 0, cost: makeCost([['blue', 2], ['black', 2]]) },
    { id: 'c1-7', level: 1, bonus: 'white', points: 0, cost: makeCost([['blue', 3]]) },
    { id: 'c1-8', level: 1, bonus: 'white', points: 1, cost: makeCost([['green', 4]]) },
    { id: 'c2-9', level: 2, bonus: 'white', points: 1, cost: makeCost([['green', 3], ['red', 2], ['black', 2]]) },
    { id: 'c2-10', level: 2, bonus: 'white', points: 1, cost: makeCost([['white', 2], ['blue', 3], ['red', 3]]) },
    { id: 'c2-11', level: 2, bonus: 'white', points: 2, cost: makeCost([['green', 1], ['red', 4], ['black', 2]]) },
    { id: 'c2-12', level: 2, bonus: 'white', points: 2, cost: makeCost([['red', 5], ['black', 3]]) },
    { id: 'c2-13', level: 2, bonus: 'white', points: 2, cost: makeCost([['red', 5]]) },
    { id: 'c2-14', level: 2, bonus: 'white', points: 3, cost: makeCost([['white', 6]]) },
    { id: 'c3-15', level: 3, bonus: 'white', points: 3, cost: makeCost([['blue', 3], ['green', 3], ['red', 5], ['black', 3]]) },
    { id: 'c3-16', level: 3, bonus: 'white', points: 4, cost: makeCost([['black', 7]]) },
    { id: 'c3-17', level: 3, bonus: 'white', points: 4, cost: makeCost([['white', 3], ['red', 3], ['black', 6]]) },
    { id: 'c3-18', level: 3, bonus: 'white', points: 5, cost: makeCost([['white', 3], ['black', 7]]) },

    // ==================== 蓝宝石（blue）：I级 c1-19~c1-26 / II级 c2-27~c2-32 / III级 c3-33~c3-36 ====================
    { id: 'c1-19', level: 1, bonus: 'blue', points: 0, cost: makeCost([['white', 1], ['green', 1], ['red', 1], ['black', 1]]) },
    { id: 'c1-20', level: 1, bonus: 'blue', points: 0, cost: makeCost([['white', 1], ['green', 1], ['red', 2], ['black', 1]]) },
    { id: 'c1-21', level: 1, bonus: 'blue', points: 0, cost: makeCost([['white', 1], ['green', 2], ['red', 2]]) },
    { id: 'c1-22', level: 1, bonus: 'blue', points: 0, cost: makeCost([['blue', 1], ['green', 3], ['red', 1]]) },
    { id: 'c1-23', level: 1, bonus: 'blue', points: 0, cost: makeCost([['white', 1], ['black', 2]]) },
    { id: 'c1-24', level: 1, bonus: 'blue', points: 0, cost: makeCost([['green', 2], ['black', 2]]) },
    { id: 'c1-25', level: 1, bonus: 'blue', points: 0, cost: makeCost([['black', 3]]) },
    { id: 'c1-26', level: 1, bonus: 'blue', points: 1, cost: makeCost([['red', 4]]) },
    { id: 'c2-27', level: 2, bonus: 'blue', points: 1, cost: makeCost([['blue', 2], ['green', 2], ['red', 3]]) },
    { id: 'c2-28', level: 2, bonus: 'blue', points: 1, cost: makeCost([['blue', 2], ['green', 3], ['black', 3]]) },
    { id: 'c2-29', level: 2, bonus: 'blue', points: 2, cost: makeCost([['white', 2], ['red', 1], ['black', 4]]) },
    { id: 'c2-30', level: 2, bonus: 'blue', points: 2, cost: makeCost([['white', 5], ['blue', 3]]) },
    { id: 'c2-31', level: 2, bonus: 'blue', points: 2, cost: makeCost([['blue', 5]]) },
    { id: 'c2-32', level: 2, bonus: 'blue', points: 3, cost: makeCost([['blue', 6]]) },
    { id: 'c3-33', level: 3, bonus: 'blue', points: 3, cost: makeCost([['white', 3], ['green', 3], ['red', 3], ['black', 5]]) },
    { id: 'c3-34', level: 3, bonus: 'blue', points: 4, cost: makeCost([['white', 7]]) },
    { id: 'c3-35', level: 3, bonus: 'blue', points: 4, cost: makeCost([['white', 6], ['blue', 3], ['black', 3]]) },
    { id: 'c3-36', level: 3, bonus: 'blue', points: 5, cost: makeCost([['white', 7], ['blue', 3]]) },

    // ==================== 祖母绿（green）：I级 c1-37~c1-44 / II级 c2-45~c2-50 / III级 c3-51~c3-54 ====================
    { id: 'c1-37', level: 1, bonus: 'green', points: 0, cost: makeCost([['white', 1], ['blue', 1], ['red', 1], ['black', 1]]) },
    { id: 'c1-38', level: 1, bonus: 'green', points: 0, cost: makeCost([['white', 1], ['blue', 1], ['red', 1], ['black', 2]]) },
    { id: 'c1-39', level: 1, bonus: 'green', points: 0, cost: makeCost([['blue', 1], ['red', 2], ['black', 2]]) },
    { id: 'c1-40', level: 1, bonus: 'green', points: 0, cost: makeCost([['white', 1], ['blue', 3], ['green', 1]]) },
    { id: 'c1-41', level: 1, bonus: 'green', points: 0, cost: makeCost([['white', 2], ['blue', 1]]) },
    { id: 'c1-42', level: 1, bonus: 'green', points: 0, cost: makeCost([['blue', 2], ['red', 2]]) },
    { id: 'c1-43', level: 1, bonus: 'green', points: 0, cost: makeCost([['red', 3]]) },
    { id: 'c1-44', level: 1, bonus: 'green', points: 1, cost: makeCost([['black', 4]]) },
    { id: 'c2-45', level: 2, bonus: 'green', points: 1, cost: makeCost([['white', 2], ['blue', 3], ['black', 2]]) },
    { id: 'c2-46', level: 2, bonus: 'green', points: 1, cost: makeCost([['white', 3], ['green', 2], ['red', 3]]) },
    { id: 'c2-47', level: 2, bonus: 'green', points: 2, cost: makeCost([['white', 4], ['blue', 2], ['black', 1]]) },
    { id: 'c2-48', level: 2, bonus: 'green', points: 2, cost: makeCost([['blue', 5], ['green', 3]]) },
    { id: 'c2-49', level: 2, bonus: 'green', points: 2, cost: makeCost([['green', 5]]) },
    { id: 'c2-50', level: 2, bonus: 'green', points: 3, cost: makeCost([['green', 6]]) },
    { id: 'c3-51', level: 3, bonus: 'green', points: 3, cost: makeCost([['white', 5], ['blue', 3], ['red', 3], ['black', 3]]) },
    { id: 'c3-52', level: 3, bonus: 'green', points: 4, cost: makeCost([['blue', 7]]) },
    { id: 'c3-53', level: 3, bonus: 'green', points: 4, cost: makeCost([['white', 3], ['blue', 6], ['green', 3]]) },
    { id: 'c3-54', level: 3, bonus: 'green', points: 5, cost: makeCost([['blue', 7], ['green', 3]]) },

    // ==================== 红宝石（red）：I级 c1-55~c1-62 / II级 c2-63~c2-68 / III级 c3-69~c3-72 ====================
    { id: 'c1-55', level: 1, bonus: 'red', points: 0, cost: makeCost([['white', 1], ['blue', 1], ['green', 1], ['black', 1]]) },
    { id: 'c1-56', level: 1, bonus: 'red', points: 0, cost: makeCost([['white', 2], ['blue', 1], ['green', 1], ['black', 1]]) },
    { id: 'c1-57', level: 1, bonus: 'red', points: 0, cost: makeCost([['white', 2], ['green', 1], ['black', 2]]) },
    { id: 'c1-58', level: 1, bonus: 'red', points: 0, cost: makeCost([['white', 1], ['red', 1], ['black', 3]]) },
    { id: 'c1-59', level: 1, bonus: 'red', points: 0, cost: makeCost([['blue', 2], ['green', 1]]) },
    { id: 'c1-60', level: 1, bonus: 'red', points: 0, cost: makeCost([['white', 2], ['red', 2]]) },
    { id: 'c1-61', level: 1, bonus: 'red', points: 0, cost: makeCost([['white', 3]]) },
    { id: 'c1-62', level: 1, bonus: 'red', points: 1, cost: makeCost([['white', 4]]) },
    { id: 'c2-63', level: 2, bonus: 'red', points: 1, cost: makeCost([['white', 2], ['red', 2], ['black', 3]]) },
    { id: 'c2-64', level: 2, bonus: 'red', points: 1, cost: makeCost([['blue', 3], ['red', 2], ['black', 3]]) },
    { id: 'c2-65', level: 2, bonus: 'red', points: 2, cost: makeCost([['white', 1], ['blue', 4], ['green', 2]]) },
    { id: 'c2-66', level: 2, bonus: 'red', points: 2, cost: makeCost([['white', 3], ['black', 5]]) },
    { id: 'c2-67', level: 2, bonus: 'red', points: 2, cost: makeCost([['black', 5]]) },
    { id: 'c2-68', level: 2, bonus: 'red', points: 3, cost: makeCost([['red', 6]]) },
    { id: 'c3-69', level: 3, bonus: 'red', points: 3, cost: makeCost([['white', 3], ['blue', 5], ['green', 3], ['black', 3]]) },
    { id: 'c3-70', level: 3, bonus: 'red', points: 4, cost: makeCost([['green', 7]]) },
    { id: 'c3-71', level: 3, bonus: 'red', points: 4, cost: makeCost([['blue', 3], ['green', 6], ['red', 3]]) },
    { id: 'c3-72', level: 3, bonus: 'red', points: 5, cost: makeCost([['green', 7], ['red', 3]]) },

    // ==================== 玛瑙（black）：I级 c1-73~c1-80 / II级 c2-81~c2-86 / III级 c3-87~c3-90 ====================
    { id: 'c1-73', level: 1, bonus: 'black', points: 0, cost: makeCost([['white', 1], ['blue', 1], ['green', 1], ['red', 1]]) },
    { id: 'c1-74', level: 1, bonus: 'black', points: 0, cost: makeCost([['white', 1], ['blue', 2], ['green', 1], ['red', 1]]) },
    { id: 'c1-75', level: 1, bonus: 'black', points: 0, cost: makeCost([['white', 2], ['blue', 2], ['red', 1]]) },
    { id: 'c1-76', level: 1, bonus: 'black', points: 0, cost: makeCost([['green', 1], ['red', 3], ['black', 1]]) },
    { id: 'c1-77', level: 1, bonus: 'black', points: 0, cost: makeCost([['green', 2], ['red', 1]]) },
    { id: 'c1-78', level: 1, bonus: 'black', points: 0, cost: makeCost([['white', 2], ['green', 2]]) },
    { id: 'c1-79', level: 1, bonus: 'black', points: 0, cost: makeCost([['green', 3]]) },
    { id: 'c1-80', level: 1, bonus: 'black', points: 1, cost: makeCost([['blue', 4]]) },
    { id: 'c2-81', level: 2, bonus: 'black', points: 1, cost: makeCost([['white', 3], ['blue', 2], ['green', 2]]) },
    { id: 'c2-82', level: 2, bonus: 'black', points: 1, cost: makeCost([['white', 3], ['green', 3], ['black', 2]]) },
    { id: 'c2-83', level: 2, bonus: 'black', points: 2, cost: makeCost([['blue', 1], ['green', 4], ['red', 2]]) },
    { id: 'c2-84', level: 2, bonus: 'black', points: 2, cost: makeCost([['green', 5], ['red', 3]]) },
    { id: 'c2-85', level: 2, bonus: 'black', points: 2, cost: makeCost([['white', 5]]) },
    { id: 'c2-86', level: 2, bonus: 'black', points: 3, cost: makeCost([['black', 6]]) },
    { id: 'c3-87', level: 3, bonus: 'black', points: 3, cost: makeCost([['white', 3], ['blue', 3], ['green', 5], ['red', 3]]) },
    { id: 'c3-88', level: 3, bonus: 'black', points: 4, cost: makeCost([['red', 7]]) },
    { id: 'c3-89', level: 3, bonus: 'black', points: 4, cost: makeCost([['green', 3], ['red', 6], ['black', 3]]) },
    { id: 'c3-90', level: 3, bonus: 'black', points: 5, cost: makeCost([['red', 7], ['black', 3]]) }
  ];
}

// 10 张标准版文艺复兴贵族卡（每张 3 声望分）
const ALL_NOBLES = [
  {
    id: 'n-1',
    name: '玛丽·斯图亚特',
    title: '苏格兰女王',
    points: 3,
    requirements: makeCost([['white', 4], ['blue', 4]])
  },
  {
    id: 'n-2',
    name: '查理五世',
    title: '神圣罗马皇帝',
    points: 3,
    requirements: makeCost([['blue', 4], ['green', 4]])
  },
  {
    id: 'n-3',
    name: '苏莱曼大帝',
    title: '奥斯曼苏丹',
    points: 3,
    requirements: makeCost([['green', 4], ['red', 4]])
  },
  {
    id: 'n-4',
    name: '亨利八世',
    title: '都铎国王',
    points: 3,
    requirements: makeCost([['red', 4], ['black', 4]])
  },
  {
    id: 'n-5',
    name: '伊丽莎白一世',
    title: '黄金时代女王',
    points: 3,
    requirements: makeCost([['black', 4], ['white', 4]])
  },
  {
    id: 'n-6',
    name: '伊莎贝拉一世',
    title: '卡斯蒂利亚女王',
    points: 3,
    requirements: makeCost([['white', 3], ['blue', 3], ['green', 3]])
  },
  {
    id: 'n-7',
    name: '凯瑟琳·美第奇',
    title: '法兰西王后',
    points: 3,
    requirements: makeCost([['blue', 3], ['green', 3], ['red', 3]])
  },
  {
    id: 'n-8',
    name: '安妮·布列塔尼',
    title: '布列塔尼女公爵',
    points: 3,
    requirements: makeCost([['green', 3], ['red', 3], ['black', 3]])
  },
  {
    id: 'n-9',
    name: '马基雅维利',
    title: '佛罗伦萨外交家',
    points: 3,
    requirements: makeCost([['red', 3], ['black', 3], ['white', 3]])
  },
  {
    id: 'n-10',
    name: '弗朗索瓦一世',
    title: '文艺复兴之父',
    points: 3,
    requirements: makeCost([['black', 3], ['white', 3], ['blue', 3]])
  }
];

const ALL_CARDS = buildAllCards();

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cloneCard(card) {
  return {
    id: card.id,
    level: card.level,
    bonus: card.bonus,
    points: card.points,
    cost: { ...card.cost }
  };
}

function cloneNoble(noble) {
  return {
    id: noble.id,
    name: noble.name,
    title: noble.title,
    points: noble.points,
    requirements: { ...noble.requirements }
  };
}

function createDecks() {
  return {
    1: shuffle(ALL_CARDS.filter((c) => c.level === 1).map(cloneCard)),
    2: shuffle(ALL_CARDS.filter((c) => c.level === 2).map(cloneCard)),
    3: shuffle(ALL_CARDS.filter((c) => c.level === 3).map(cloneCard))
  };
}

function pickNobles(playerCount) {
  const count = Math.min(ALL_NOBLES.length, playerCount + 1);
  return shuffle(ALL_NOBLES).slice(0, count).map(cloneNoble);
}

module.exports = {
  GEM_COLORS,
  ALL_TOKENS,
  GEM_META,
  ALL_CARDS,
  ALL_NOBLES,
  createDecks,
  pickNobles,
  emptyCost
};
