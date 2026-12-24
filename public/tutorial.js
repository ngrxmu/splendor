// 独立的本地练习。复用牌面、对手面板与支付计算，不读写联机牌局。
window.initSplendorTutorial = function ({
  colors, gemNames, gemIconHTML, renderDevCardHTML, computeClientPayment, assetsHTML,
  opponentAssetsHTML, getRoom
}) {
  const dialog = document.getElementById('guideDialog');
  const $ = id => dialog.querySelector('#' + id);
  const board = $('guideBoard');
  const confirm = $('guideConfirm');
  const back = $('guideBack');

  // 使用牌库中的四张一级牌。练习省略其他玩家的回合，每步只做一次行动。
  const green = { id: 'c1-41', level: 1, bonus: 'green', points: 0, cost: { white: 2, blue: 1 } };
  const white = { id: 'c1-8', level: 1, bonus: 'white', points: 1, cost: { green: 4 } };
  const blue = { id: 'c1-25', level: 1, bonus: 'blue', points: 0, cost: { black: 3 } };
  const red = { id: 'c1-62', level: 1, bonus: 'red', points: 1, cost: { white: 4 } };
  // 三人练习局。先认清轮次与牌面，随后只模拟自己的五个回合。
  const steps = [
    {
      topic: 'turn', quiz: 'order', correct: 'me', next: '认识发展卡',
      title: '什么时候轮到我？',
      text: '开局随机选先手，每人行动一次算一轮。这局从小满开始，沿箭头往右看。实战时点顶部轮次条可查看顺序。',
      hint: '小满行动后，轮到谁？',
      retry: '小满右边是你，阿青排在你后面。',
      success: '你是第二位！拿筹码、预留、买牌，三选一。'
    },
    {
      topic: 'card', quiz: 'read', correct: 'white', next: '开始我的回合',
      title: '认识发展卡',
      text: '桌面上的图画牌叫发展卡。买下后，每次买牌都能少付 1 枚对应颜色的筹码。有些牌还会给你声望。',
      hint: '买下这张牌，以后能少付哪种筹码？',
      retry: '牌底的绿色是价格，右上角的白色才是折扣。',
      success: '对！这张白卡值 1★，以后每次买牌都能抵 1 白。'
    },
    {
      topic: 'take', round: 1, gems: ['white', 'blue', 'green'], next: '确认拿取',
      title: '从银行拿 3 种筹码',
      text: '筹码用来买牌。选 3 种颜色各拿 1 枚，黄金不能直接拿。这里先点白、蓝、绿各 1 枚，准备买绿卡。',
      hint: '跟着金框点。练习会跳过其他两人的回合。',
      retry: '其他三色组合也可以，这次练习请选白、蓝、绿。'
    },
    {
      topic: 'reserve', round: 2, reserve: green, next: '预留（+1 金）',
      title: '差 1 白，先把绿卡留给自己',
      text: '点明牌可预留，也能点牌库盲留顶牌。预留的牌只有你能买，最多留 3 张，不能丢弃。买下后才有折扣。',
      hint: '绿卡要 2 白、1 蓝。点绿卡预留，下个回合再买。'
    },
    {
      topic: 'buy', round: 3, buy: green, next: '确认购买',
      title: '用黄金补差价',
      text: '黄金能代替任意颜色。买牌时可以选桌上的明牌，也可以选自己的预留牌。支付的筹码归还银行。',
      hint: '点预留的绿卡，用 1 枚黄金补上缺的白筹码。'
    },
    {
      topic: 'take', round: 4, gems: ['green', 'green'], next: '确认拿取',
      title: '同一种颜色也能拿 2 枚',
      text: '拿之前银行该色至少有 4 枚，才能一次拿 2 枚同色。白卡要 4 绿，你有 1 枚绿筹码和 1 张绿卡，还差 2 绿。',
      hint: '银行正好有 4 绿。连续点两次绿筹码。'
    },
    {
      topic: 'buy', round: 5, buy: white, next: '确认购买',
      title: '用永久折扣买下 1 分卡',
      text: '先按颜色减去已买的卡，再付剩余筹码。白卡原价 4 绿，减去绿卡的 1 绿折扣，只需付 3 绿。',
      hint: '点白卡核对价格。绿卡用过后依然保留。'
    },
    {
      topic: 'noble', quiz: 'noble', correct: 'card', next: '看看谁获胜',
      title: '拿到 1★！再看看贵族',
      text: '人物牌是贵族。回合末，已买的发展卡满足要求，贵族就会免费来访，送你 3★。每回合最多来 1 位，多位达标时任选其一。',
      hint: '这位对手还差什么才能获得贵族？',
      retry: '只数发展卡。白筹码和黄金都不能代替白卡。',
      success: '还差 1 张白卡。贵族来访不消耗卡，也不占行动。'
    },
    {
      topic: 'win', quiz: 'finish', correct: 'qing', next: '完成教学',
      title: '先拿到 15★ 就赢了吗？',
      text: '你先到 15★，阿青在本轮最后一个回合追平。结算时先比分数，同分看谁买的发展卡少。张数也相同就并列获胜。',
      hint: '本轮已经结束，谁赢了这局？',
      retry: '你和阿青都是 15★，再比一比谁买的卡更少。',
      success: '阿青用 7 张卡拿到 15★，比你少买 1 张，阿青胜出。'
    }
  ];
  const names = { white: '白', blue: '蓝', green: '绿', red: '红', black: '黑', gold: '金' };
  const values = n => Object.fromEntries(colors.map(c => [c, n]));
  const newHand = () => ({ bank: values(5), tokens: values(0), bonuses: values(0), reserved: null, points: 0 });
  let hands, picks, selectedCard, answer;
  const current = () => hands[hands.length - 1];
  const lesson = () => steps[hands.length - 1];

  function feedback(text, kind = '') {
    $('guideFeedback').textContent = text;
    $('guideFeedback').className = kind;
  }

  function drawTable(step, hand) {
    const cards = [hand.bonuses.green ? red : green, white, blue];
    board.innerHTML = `
      <div class="guide-market">
        ${cards.map(card => `
          <div class="guide-card" data-card="${card.id}">
            <div>${card.id === hand.reserved ? '我的预留' : names[card.bonus] + '卡'}</div>
            ${renderDevCardHTML(card, hand, { showAfford: !step.gems })}
          </div>`).join('')}
      </div>
      <div class="guide-wallet">
        <div class="guide-bank">
          <span class="asset-label">银行</span>
          ${colors.map(c => `<button type="button" data-gem="${c}" aria-label="${gemNames[c]}，银行剩 ${hand.bank[c]} 枚"
                  ${!step.gems || c === 'gold' ? 'disabled' : ''}>
            <span class="chip-disc c-${c}">${gemIconHTML(c, 'sm')}</span>
            <span>× ${hand.bank[c]}</span><b></b>
          </button>`).join('')}
        </div>
        <div class="asset-grid">${assetsHTML(hand)}</div>
      </div>`;
    for (const box of board.querySelectorAll('[data-card]')) {
      const target = step.reserve || step.buy;
      const btn = box.querySelector('button');
      btn.disabled = !target;
      btn.classList.toggle('guide-target', target?.id === box.dataset.card);
      btn.setAttribute('aria-pressed', 'false');
    }
    if (step.gems) updatePicks(step);
    else feedback(step.hint);
  }

  function updatePicks(step) {
    const missing = step.gems.slice();
    for (const c of picks) missing.splice(missing.indexOf(c), 1);
    for (const btn of board.querySelectorAll('[data-gem]')) {
      const c = btn.dataset.gem;
      const n = picks.filter(p => p === c).length;
      btn.setAttribute('aria-pressed', String(n > 0));
      btn.classList.toggle('guide-target', missing.includes(c));
      btn.querySelector('b').textContent = n ? '+' + n : '';
    }
    confirm.disabled = !!missing.length;
    if (!missing.length) feedback('回合末最多留 10 枚（含黄金），多出的要退回。', 'success');
    else if (picks.length) feedback(step.gems.length === 2 ? '再点一次绿色，凑够 2 枚。' : '还要点选 ' + missing.map(c => names[c]).join('、') + '。再点已选筹码可取消。');
    else feedback(step.hint);
  }

  function pickGem(c, step) {
    if (!step.gems.includes(c)) {
      feedback(step.retry || step.hint, 'retry');
      return;
    }
    const count = list => list.filter(x => x === c).length;
    if (count(picks) < count(step.gems)) picks.push(c);
    else picks = picks.filter(x => x !== c);
    window.SplendorAudio.playChipClick(picks.length);
    updatePicks(step);
  }

  function selectCard(box, step) {
    const target = step.reserve || step.buy;
    if (box.dataset.card !== target.id) {
      selectedCard = null;
      confirm.disabled = true;
      const expected = board.querySelector('[data-card="' + target.id + '"] button');
      expected.classList.add('guide-target');
      expected.setAttribute('aria-pressed', 'false');
      feedback(step.retry || step.hint, 'retry');
      return;
    }
    selectedCard = target;
    const btn = box.querySelector('button');
    btn.setAttribute('aria-pressed', 'true');
    btn.classList.remove('guide-target');
    if (step.reserve) {
      feedback('银行有黄金时送 1 枚。黄金用完了也能预留。', 'success');
    } else {
      const payment = computeClientPayment(current(), target);
      if (!payment.affordable) return;
      const cost = colors.filter(c => payment.pay[c]).map(c => payment.pay[c] + ' ' + names[c]).join('、');
      feedback('实际支付 ' + cost + '。' + (target.points ? '获得 1★ 和白色折扣。' : '获得绿色折扣。'), 'success');
    }
    confirm.disabled = false;
  }

  function turnLine(round) {
    return `<b>第 ${round} 轮</b><span>行动 2/3</span><strong>轮到你行动</strong>`;
  }

  function orderExample(myTurn) {
    const names = ['小满', '你', '阿青'];
    const current = myTurn ? 1 : 0;
    const labels = myTurn ? ['已行动', '轮到你行动', '下一位'] : ['先手行动中', '下一位', '本轮最后'];
    return `<div class="lesson-order-title"><b>本局行动顺序</b><span>第 1 轮 · 行动 ${current + 1}/3</span></div>
      <ol class="lesson-order" aria-label="本局行动顺序">
        ${names.map((name, i) => `<li${i === current ? ' aria-current="step"' : ''}>
          <strong>${name}</strong><span>${labels[i]}</span>
        </li>`).join('')}
      </ol>`;
  }

  function drawQuiz(step) {
    const choice = (id, label) => `<button type="button" class="btn btn-ghost" aria-pressed="false" data-answer="${id}">${label}</button>`;
    let body, choices;
    if (step.quiz === 'order') {
      body = `<div class="lesson-goal"><strong>15★</strong>
          <span>买发展卡、吸引贵族来赚声望。有人达到 15★ 时，打完当前轮，分高者胜。</span>
        </div>
        <div id="orderExample" aria-live="polite">${orderExample(false)}</div>`;
      choices = [['first', '小满'], ['me', '我'], ['qing', '阿青']];
    } else if (step.quiz === 'read') {
      body = `<div class="lesson-diagram">
        <div class="guide-card">${renderDevCardHTML(white, current(), { showAfford: false })}</div>
        <dl>
          <dt>左上 · 声望</dt><dd>买下获得 1★</dd>
          <dt>右上 · 永久折扣</dt><dd>${gemIconHTML('white','xs')} 每次抵 1 白</dd>
          <dt>牌底 · 价格</dt><dd>${gemIconHTML('green','xs')} 需要 4 绿</dd>
        </dl>
      </div>`;
      choices = [['green', '绿色'], ['blue', '蓝色'], ['white', '白色']];
    } else if (step.quiz === 'noble') {
      const rival = { bonuses: { white: 3, blue: 4, green: 1 }, tokens: { white: 2, red: 1, gold: 1 } };
      const art = window.SplendorArt.getNobleArtUrl('n-1');
      body = `<div class="guide-noble">
          <img src="${art}" alt="">
          <div>玛丽·斯图亚特<strong>需要 4 张白卡和 4 张蓝卡</strong></div>
          <strong>+3★</strong>
        </div>
        <div class="guide-rival">
          <strong>对手的商行</strong>
          ${opponentAssetsHTML(rival)}
        </div>`;
      choices = [['chip', '1 枚白筹码'], ['card', '1 张白卡'], ['enough', '已经达标']];
    } else {
      body = `<div class="lesson-finish"><table aria-label="最后一轮结算">
        <thead><tr><th>行动顺序</th><th>声望</th><th>已买发展卡</th></tr></thead>
        <tbody>
          <tr><th>① 小满</th><td>14★</td><td>6 张</td></tr>
          <tr><th>② 你</th><td>15★</td><td>8 张</td></tr>
          <tr><th>③ 阿青</th><td>15★</td><td>7 张</td></tr>
        </tbody></table></div>`;
      choices = [['me', '我'], ['qing', '阿青'], ['draw', '并列获胜']];
    }
    board.innerHTML = `${body}<div class="guide-question">${step.hint}</div>
        <div class="guide-answers">${choices.map(([id,label]) => choice(id,label)).join('')}</div>`;
    const sample = board.querySelector('.dev-card');
    if (sample) sample.disabled = true;
    feedback('');
  }

  function checkAnswer(btn) {
    const step = lesson();
    answer = btn.dataset.answer;
    confirm.disabled = answer !== step.correct;
    for (const el of board.querySelectorAll('[data-answer]')) {
      el.setAttribute('aria-pressed', String(el === btn));
      el.classList.toggle('incorrect', el === btn && confirm.disabled);
    }
    if (step.quiz === 'order') {
      $('orderExample').innerHTML = orderExample(!confirm.disabled);
    }
    feedback(confirm.disabled ? step.retry : step.success, confirm.disabled ? 'retry' : 'success');
  }

  function drawSummary() {
    $('guideTitle').textContent = '练习完成，准备好开局了';
    $('guideText').textContent = '看到「轮到你行动」，从拿筹码、预留牌、买牌中选一项。';
    board.innerHTML = `
      <div class="guide-summary">
        <p><strong>拿筹码</strong>拿 3 种颜色各 1 枚，或拿同色 2 枚（该色至少剩 4 枚）。回合末最多保留 10 枚。</p>
        <p><strong>预留牌</strong>最多预留 3 张。可以选明牌，也可从牌库盲留。银行有黄金时，预留会送 1 枚，可抵任意颜色。</p>
        <p><strong>买牌</strong>先算永久折扣，再把筹码付给银行。已买的卡达到贵族要求，回合末可获 3★。</p>
        <p><strong>决胜</strong>有人达到 15★，打完当轮再结算。分高者胜，同分时买牌少者胜，再相同则共享胜利。</p>
      </div>`;
    feedback(getRoom() ? '练习不会影响房间里的其他人。' : '本次练习不计入胜率。');
    confirm.disabled = false;
    confirm.textContent = getRoom() ? '返回房间' : '创建新房间';
    back.textContent = '再练一次';
  }

  function render() {
    const step = lesson();
    picks = [];
    selectedCard = null;
    answer = null;
    $('guideProgress').textContent = step ? hands.length + ' / ' + steps.length + ' 步' : '全部完成';
    $('guideBar').style.width = Math.min(100, hands.length * 100 / steps.length) + '%';
    back.disabled = hands.length === 1;
    back.textContent = '上一步';
    confirm.disabled = true;
    board.className = step?.quiz ? 'quiz ' + step.quiz : step ? 'practice' : 'summary';
    $('guideTurn').classList.toggle('hidden', !step?.round);
    $('guideTurn').innerHTML = step?.round ? turnLine(step.round) : '';
    if (!step) drawSummary();
    else {
      $('guideTitle').textContent = step.title;
      $('guideText').textContent = step.text;
      confirm.textContent = step.next;
      if (step.quiz) drawQuiz(step);
      else drawTable(step, current());
    }
    dialog.scrollTop = 0;
    $('guideTitle').focus({ preventScroll: true });
  }

  function advance() {
    if (confirm.disabled || !dialog.open) return;
    const step = lesson();
    if (!step) {
      dialog.close();
      if (!getRoom()) document.getElementById('createRoomBtn').click();
      return;
    }
    const previous = current();
    const next = { ...previous, bank: { ...previous.bank }, tokens: { ...previous.tokens }, bonuses: { ...previous.bonuses } };
    if (step.gems) {
      for (const c of picks) {
        next.tokens[c]++;
        next.bank[c]--;
      }
      window.SplendorAudio.playTakeGems();
    } else if (step.reserve && selectedCard) {
      next.reserved = selectedCard.id;
      next.tokens.gold++;
      next.bank.gold--;
      window.SplendorAudio.playReserve();
    } else if (step.buy && selectedCard) {
      const payment = computeClientPayment(previous, selectedCard);
      if (!payment.affordable) return;
      for (const c of colors) {
        next.tokens[c] -= payment.pay[c];
        next.bank[c] += payment.pay[c];
      }
      next.bonuses[selectedCard.bonus]++;
      next.points += selectedCard.points;
      if (next.reserved === selectedCard.id) next.reserved = null;
      window.SplendorAudio.playBuyCard(selectedCard.points);
    } else if (step.quiz && answer === step.correct) {
      if (step.quiz === 'noble') window.SplendorAudio.playNoble();
    } else return;
    hands.push(next);
    render();
  }

  // 只在切换时隐藏练习，不重新渲染选中的筹码、卡牌或答案。
  const lookup = $('guideLookup');
  const book = $('guideBook');
  const topics = $('guideTopics');
  for (const block of document.querySelectorAll('#rulesModal [data-topic]')) {
    const details = document.createElement('details');
    details.dataset.topic = block.dataset.topic;
    details.name = 'guide-rule';
    const label = document.createElement('summary');
    label.textContent = block.querySelector('h3').textContent;
    details.append(label);
    for (const p of block.querySelectorAll('p')) details.append(p.cloneNode(true));
    topics.append(details);
  }

  function showBook(visible) {
    lookup.setAttribute('aria-expanded', String(visible));
    lookup.textContent = visible ? '返回' : '查规则';
    book.classList.toggle('hidden', !visible);
    $('guideLesson').classList.toggle('hidden', visible);
    dialog.querySelector('.guide-actions').classList.toggle('hidden', visible);
    dialog.setAttribute('aria-labelledby', visible ? 'guideBookTitle' : 'guideTitle');
    dialog.scrollTop = 0;
    if (visible) {
      const topic = lesson()?.topic || 'win';
      for (const entry of topics.children) {
        entry.open = entry.dataset.topic === topic;
        entry.classList.toggle('current', entry.open);
      }
      topics.scrollTop = 0;
      $('guideBookTitle').focus({ preventScroll: true });
    } else if (dialog.open) lookup.focus({ preventScroll: true });
  }
  lookup.addEventListener('click', () => showBook(book.classList.contains('hidden')));
  $('guideResume').addEventListener('click', () => showBook(false));
  dialog.addEventListener('cancel', e => {
    if (!book.classList.contains('hidden')) {
      e.preventDefault();
      showBook(false);
    }
  });

  board.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    if (btn.dataset.gem) pickGem(btn.dataset.gem, lesson());
    else if (btn.dataset.answer) checkAnswer(btn);
    else if (btn.closest('[data-card]')) selectCard(btn.closest('[data-card]'), lesson());
  });
  confirm.addEventListener('click', advance);
  back.addEventListener('click', () => {
    if (hands.length === 1) return;
    if (lesson()) hands.pop();
    else hands = [newHand()];
    render();
  });
  $('guideExit').addEventListener('click', () => dialog.close());
  document.querySelectorAll('[data-guide]').forEach(btn => btn.addEventListener('click', () => {
    hands = [newHand()];
    dialog.dataset.room = getRoom()?.code || '';
    showBook(false);
    dialog.showModal();
    render();
  }));
};
