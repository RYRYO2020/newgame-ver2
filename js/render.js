/* ============================================================
   render.js - 盤面/カードの DOM 描画
   ============================================================ */

const Render = (() => {

  const SUIT_HINTS = ['♠','♥','♣','♦'];

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /** カードDOMを生成 */
  function createCardElement(card, opts = {}) {
    const wrap = el('div', 'card ' + (card.faceUp ? 'face-up' : 'face-down') + (card.color === 'red' ? ' red' : ''));
    wrap.dataset.id = card.id;
    wrap.dataset.suit = card.suit;
    wrap.dataset.rank = card.rank;

    // 表面
    const front = el('div', 'face-front');
    front.appendChild(buildCornerHTML(card, 'tl'));
    front.appendChild(el('div', 'card-center', card.suitSym));
    front.appendChild(buildCornerHTML(card, 'br'));

    // 裏面
    const back = el('div', 'face-back');

    wrap.appendChild(front);
    wrap.appendChild(back);
    return wrap;
  }

  function buildCornerHTML(card, pos) {
    const c = el('div', 'card-corner ' + pos);
    c.appendChild(el('div', 'rank', card.rank));
    c.appendChild(el('div', 'suit', card.suitSym));
    return c;
  }

  /** 全体描画 */
  function renderAll() {
    const s = Game.state;

    // foundation hints
    for (let i = 0; i < 4; i++) {
      const p = document.getElementById('pile-found-' + i);
      p.dataset.suitHint = SUIT_HINTS[i];
    }

    renderStock();
    renderWaste();
    for (let i = 0; i < 4; i++) renderFoundation(i);
    for (let i = 0; i < 7; i++) renderTableau(i);
    applyCardBack();
  }

  /** 配り直しアニメ付き全体描画 */
  function renderAllWithDeal() {
    renderAll();
    // タブローのカードを順番にディール
    const animEnabled = !document.body.classList.contains('no-anim');
    if (!animEnabled) return;

    let delay = 0;
    for (let i = 0; i < 7; i++) {
      const pile = document.getElementById('pile-tab-' + i);
      const cards = pile.querySelectorAll('.card');
      cards.forEach((c) => {
        c.style.animation = 'none';
        c.style.opacity = '0';
        // forceReflow
        void c.offsetWidth;
        c.style.animation = '';
        c.style.opacity = '';
        c.classList.add('dealt');
        c.style.animationDelay = (delay * 0.04) + 's';
        delay++;
        setTimeout(()=> c.classList.remove('dealt'), 600 + delay * 40);
      });
    }
  }

  function renderStock() {
    const pile = document.getElementById('pile-stock');
    pile.innerHTML = '';
    const s = Game.state.stock;
    if (s.length === 0) {
      pile.classList.add('empty');
      return;
    }
    pile.classList.remove('empty');
    // 一番上(=最後)だけ表示
    const card = s[s.length-1];
    const node = createCardElement({ ...card, faceUp: false });
    pile.appendChild(node);
    // 残数表示
    const badge = el('div', 'stock-count', String(s.length));
    Object.assign(badge.style, {
      position:'absolute', right:'4px', bottom:'4px',
      background:'rgba(0,0,0,.7)', borderRadius:'10px',
      padding:'2px 7px', fontSize:'11px', zIndex:'10',
      fontWeight:'700', letterSpacing:'.5px',
      border:'1px solid rgba(255,255,255,.2)',
    });
    pile.appendChild(badge);
  }

  function renderWaste() {
    const pile = document.getElementById('pile-waste');
    pile.innerHTML = '';
    const w = Game.state.waste;
    // 直近 3 枚を少しずらして表示
    const start = Math.max(0, w.length - 3);
    for (let i = start; i < w.length; i++) {
      const card = w[i];
      const node = createCardElement(card);
      const offset = (i - start) * 14;
      node.style.left = offset + '%';
      node.style.zIndex = i;
      // 最新カードはフリップ風アニメ
      if (i === w.length - 1) {
        node.classList.add('flipping');
        setTimeout(()=> node.classList.remove('flipping'), 500);
      }
      pile.appendChild(node);
    }
  }

  function renderFoundation(idx) {
    const pile = document.getElementById('pile-found-' + idx);
    pile.innerHTML = '';
    const f = Game.state.foundations[idx];
    if (f.length === 0) return;
    const card = f[f.length-1];
    const node = createCardElement(card);
    node.classList.add('foundation-arrive');
    setTimeout(()=> node.classList.remove('foundation-arrive'), 550);
    pile.appendChild(node);
    // ファウンデーション到達時のキラキラ
    spawnSparkles(pile, 5);
  }

  function renderTableau(idx) {
    const pile = document.getElementById('pile-tab-' + idx);
    pile.innerHTML = '';
    const t = Game.state.tableau[idx];
    if (t.length === 0) return;

    // 動的オーバーラップ計算 (列が長いと縮小)
    const pileH = pile.clientHeight || 400;
    const cardH = pile.clientWidth * 1.4;
    const upGap = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--tab-overlap-up')) || 24;
    const downGap = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--tab-overlap-down')) || 14;

    // 計算: 必要トータル height
    let totalNeeded = cardH;
    for (let i = 1; i < t.length; i++) {
      totalNeeded += t[i-1].faceUp ? upGap : downGap;
    }
    let scale = 1;
    if (totalNeeded > pileH && pileH > 0) {
      scale = Math.max(0.4, (pileH - cardH) / (totalNeeded - cardH));
    }

    let top = 0;
    for (let i = 0; i < t.length; i++) {
      const card = t[i];
      const node = createCardElement(card);
      node.style.top = top + 'px';
      node.style.zIndex = i + 1;
      pile.appendChild(node);
      const gap = card.faceUp ? upGap : downGap;
      top += gap * scale;
    }

    // 一番上が直前まで裏で、いま表向きなら flip アニメ
    const last = t[t.length-1];
    if (last && last.faceUp && pile.lastChild) {
      const lastEl = pile.lastChild;
      // データに _justFlipped フラグがあれば flip 演出
      if (last._justFlipped) {
        lastEl.classList.add('flipping');
        setTimeout(()=> lastEl.classList.remove('flipping'), 500);
        last._justFlipped = false;
      }
    }
  }

  /** 状態バー更新 */
  function updateStatus() {
    const scoreEl = document.getElementById('stat-score');
    const movesEl = document.getElementById('stat-moves');
    const timeEl = document.getElementById('stat-time');
    const prevScore = scoreEl.textContent;
    const prevMoves = movesEl.textContent;

    scoreEl.textContent = Game.state.score;
    movesEl.textContent = Game.state.moves;
    const s = Game.elapsedSec();
    const m = Math.floor(s/60);
    timeEl.textContent =
      String(m).padStart(2,'0') + ':' + String(s%60).padStart(2,'0');

    // 数値バンプ
    if (prevScore !== String(Game.state.score)) bumpStatus(scoreEl);
    if (prevMoves !== String(Game.state.moves)) bumpStatus(movesEl);
  }

  function bumpStatus(spanEl) {
    const item = spanEl.closest('.status-item');
    if (!item) return;
    item.classList.remove('bumped');
    void item.offsetWidth;
    item.classList.add('bumped');
    setTimeout(()=> item.classList.remove('bumped'), 420);
  }

  /** カード裏面デザイン適用 */
  function applyCardBack() {
    const cls = (window.UI && UI.settings && UI.settings.back) || 'back-blue';
    document.body.classList.remove('back-blue','back-red','back-grid','back-stars');
    document.body.classList.add(cls);
  }

  /** スコアポップ */
  function showScorePop(text, x, y) {
    const e = el('div', 'score-pop', text);
    e.style.left = x + 'px';
    e.style.top = y + 'px';
    document.body.appendChild(e);
    setTimeout(() => e.remove(), 1100);
  }

  /** カードゆれ (無効移動表示) */
  function shakeCard(cardId) {
    const c = document.querySelector(`.card[data-id="${cardId}"]`);
    if (!c) return;
    c.classList.add('shake');
    setTimeout(()=> c.classList.remove('shake'), 420);
  }

  /** ヒントパルス */
  function pulseCard(cardId) {
    const c = document.querySelector(`.card[data-id="${cardId}"]`);
    if (c) c.classList.add('hint-pulse');
    setTimeout(()=> {
      if (c) c.classList.remove('hint-pulse');
    }, 3200);
  }
  function pulsePile(pileEl) {
    pileEl.classList.add('hint-target');
    setTimeout(()=> pileEl.classList.remove('hint-target'), 3200);
  }

  /** リップル効果 (タップ位置から広がる) */
  function spawnRipple(x, y, parent = document.body) {
    if (document.body.classList.contains('no-anim')) return;
    const r = document.createElement('span');
    r.className = 'ripple';
    const size = 60;
    r.style.left = (x - size/2) + 'px';
    r.style.top = (y - size/2) + 'px';
    r.style.width = size + 'px';
    r.style.height = size + 'px';
    document.body.appendChild(r);
    setTimeout(()=> r.remove(), 700);
  }

  /** スパークル散布 (パイルの周辺で何個か) */
  function spawnSparkles(pileEl, count = 4) {
    if (document.body.classList.contains('no-anim')) return;
    const rect = pileEl.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'sparkle';
      const x = rect.left + Math.random() * rect.width;
      const y = rect.top + Math.random() * rect.height;
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      s.style.animationDelay = (Math.random() * 0.2) + 's';
      document.body.appendChild(s);
      setTimeout(()=> s.remove(), 1000);
    }
  }

  return {
    createCardElement, renderAll, renderAllWithDeal, renderStock, renderWaste,
    renderFoundation, renderTableau,
    updateStatus, applyCardBack,
    showScorePop, shakeCard, pulseCard, pulsePile,
    spawnRipple, spawnSparkles,
  };
})();
