'use strict';

/* =========================================================
   Ruleta Regalona · Bitsis
   Juego de convivencia navideña — estado 100% en el navegador
   ========================================================= */

/* ------------------------- Config ------------------------- */
const STORE_KEY = 'ruleta-regalona.v1';
const MAX_BET = 3;
const SPIN_MS = 4400;
const AVATAR_SIZE = 320;

const CATEGORIES = [
  { name: 'Galleta', emoji: '🍪', color: '#d9a05b' },
  { name: 'Chocolate', emoji: '🍫', color: '#4b2e1c' },
  { name: 'Vale', emoji: '🎟️', color: '#2f7d54' },
  { name: 'Bebida Alcohólica', emoji: '🍷', color: '#9b1b30' },
  { name: 'Tecnología', emoji: '🎧', color: '#2f5f8f' },
];
const CATEGORY_BY_KEY = new Map(CATEGORIES.map(c => [normalize(c.name), c]));
const CATEGORY_ALIASES = {
  galleta: 'Galleta', galletas: 'Galleta', cookie: 'Galleta', cookies: 'Galleta', galletita: 'Galleta',
  chocolate: 'Chocolate', chocolates: 'Chocolate', bombon: 'Chocolate', bombones: 'Chocolate',
  vale: 'Vale', vales: 'Vale', 'gift card': 'Vale', giftcard: 'Vale', tarjeta: 'Vale', cupon: 'Vale', cupones: 'Vale',
  bebida: 'Bebida Alcohólica', bebidas: 'Bebida Alcohólica', 'bebida alcoholica': 'Bebida Alcohólica',
  alcohol: 'Bebida Alcohólica', vino: 'Bebida Alcohólica', licor: 'Bebida Alcohólica', cerveza: 'Bebida Alcohólica',
  tecnologia: 'Tecnología', tech: 'Tecnología', tecnologicos: 'Tecnología', electronica: 'Tecnología',
};
const PLAYER_PALETTE = ['#c62d42', '#1f7a4d', '#c9a227', '#7d2f8c', '#2f5f8f', '#b5651d', '#0f766e', '#9d174d'];

// Comodín de la primera ruleta: no es una categoría de la base, no tiene premios propios.
const SURPRISE = { name: 'Premio Sorpresa', emoji: '🎁', color: '#7d3f98', surprise: true };
const SURPRISE_KEY = normalize(SURPRISE.name);

/* ------------------------- Helpers ------------------------ */
const $ = (id) => document.getElementById(id);

function normalize(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function mod(n, m) { return ((n % m) + m) % m; }

function pick(array) { return array[Math.floor(Math.random() * array.length)]; }

function shade(hex, percent) {
  const n = parseInt(hex.slice(1), 16);
  const amt = Math.round(2.55 * percent);
  const r = Math.min(255, Math.max(0, (n >> 16) + amt));
  const g = Math.min(255, Math.max(0, ((n >> 8) & 0xff) + amt));
  const b = Math.min(255, Math.max(0, (n & 0xff) + amt));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase();
}

function categoryMeta(name) {
  if (normalize(name) === SURPRISE_KEY) return SURPRISE;
  return CATEGORY_BY_KEY.get(normalize(name)) || { name, emoji: '🎁', color: '#4a5568' };
}

function looksLikeImage(value) {
  const v = String(value || '').trim();
  if (!v) return false;
  if (/^(https?:|data:|\.{0,2}\/)/i.test(v)) return true;
  return /\.(png|jpe?g|gif|webp|avif|svg|bmp)(\?.*)?$/i.test(v);
}

function toast(message, kind = '') {
  const el = $('toast');
  el.textContent = message;
  el.className = 'toast show ' + kind;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.className = 'toast ' + kind; }, 3200);
}

/* ------------------------- Estado ------------------------- */
const storage = {
  available: true,
  read() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      this.available = false;
      return null;
    }
  },
  write(state) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      this.available = false;
      toast('No se pudo guardar en el navegador (almacenamiento lleno o bloqueado).', 'error');
      return false;
    }
  },
};

function blankState() {
  return { version: 1, prizes: [], participants: [], history: [], turnNumber: 0 };
}

function hydrate(raw) {
  const base = blankState();
  if (!raw || typeof raw !== 'object') return base;
  const participants = Array.isArray(raw.participants) ? raw.participants.map((p) => ({
    id: p.id || uid(),
    name: String(p.name || 'Sin nombre'),
    photo: typeof p.photo === 'string' ? p.photo : '',
    chips: Math.max(0, Number(p.chips) || 0),
    initialChips: Math.max(0, Number(p.initialChips ?? p.chips) || 0),
  })) : [];
  const prizes = Array.isArray(raw.prizes) ? raw.prizes.map((p) => ({
    code: String(p.code ?? ''),
    name: String(p.name ?? 'Premio'),
    image: String(p.image ?? ''),
    category: categoryMeta(p.category).name,
    won: Boolean(p.won),
    wonBy: p.wonBy || null,
    wonAt: p.wonAt || null,
  })).filter((p) => p.code) : [];
  return {
    version: 1,
    prizes,
    participants,
    history: Array.isArray(raw.history) ? raw.history : [],
    turnNumber: Number(raw.turnNumber) || 0,
  };
}

let state = hydrate(storage.read());

const turn = {
  step: 'idle',        // idle | category | winner | done
  category: null,
  bets: Object.create(null),
  winnerId: null,
  prize: null,
};

function save() { storage.write(state); }

/* ------------------------- Ruleta ------------------------- */
const wheel = { el: null, rotation: 0, busy: false, signature: '' };

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) out = out.slice(0, -1);
  return out + '…';
}

function paintWheel(slices) {
  const canvas = wheel.el;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const cx = W / 2;
  const cy = H / 2;
  const R = W / 2 - 10;

  ctx.clearRect(0, 0, W, H);

  if (!slices.length) {
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(238,246,241,.45)';
    ctx.font = '600 34px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sin datos', cx, cy);
    return;
  }

  const seg = (Math.PI * 2) / slices.length;

  slices.forEach((slice, i) => {
    const a0 = i * seg;
    const a1 = a0 + seg;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, a0, a1);
    ctx.closePath();
    ctx.fillStyle = slice.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,.3)';
    ctx.stroke();
  });

  const size = Math.max(13, Math.min(26, 300 / slices.length + 9));
  ctx.textBaseline = 'middle';

  slices.forEach((slice, i) => {
    const angle = i * seg + seg / 2;
    const flip = angle > Math.PI / 2 && angle < (Math.PI * 3) / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    // en la mitad izquierda se gira el texto 180° para que quede derecho
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = slice.textColor || '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 6;
    const dir = flip ? -1 : 1;
    ctx.textAlign = flip ? 'left' : 'right';

    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    const textRadius = R - (slice.emoji ? 76 : 28);
    const text = fitText(ctx, slice.label, textRadius - 84);
    ctx.fillText(text, dir * textRadius, 0);

    if (slice.emoji) {
      ctx.font = `600 ${size + 4}px "Segoe UI Emoji", "Apple Color Emoji", "Segoe UI", system-ui, sans-serif`;
      ctx.fillText(slice.emoji, dir * (R - 40), 0);
    }
    ctx.restore();
  });

  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(233,196,106,.7)';
  ctx.stroke();
}

function wheelSignature(slices) {
  return slices.map((s) => `${s.label}|${s.emoji || ''}|${s.color}`).join('~');
}

/** Pinta la ruleta y, si cambió su contenido, la devuelve al ángulo 0 sin animar. */
function prepareWheel(slices) {
  const sig = wheelSignature(slices);
  if (sig === wheel.signature) return;
  wheel.signature = sig;
  wheel.rotation = 0;
  wheel.el.style.transition = 'none';
  wheel.el.style.transform = 'rotate(0deg)';
  paintWheel(slices);
  // fuerza el reflow para que el próximo cambio de transform sí anime
  void wheel.el.offsetWidth;
}

function spinToIndex(index, slices) {
  return new Promise((resolve) => {
    const seg = 360 / slices.length;
    const center = index * seg + seg / 2;
    const jitter = (Math.random() * 0.6 - 0.3) * seg;
    const desired = mod(270 - (center + jitter), 360);
    const current = mod(wheel.rotation, 360);
    let delta = desired - current;
    if (delta < 0) delta += 360;

    const total = wheel.rotation + 360 * 5 + delta;
    wheel.rotation = total;
    wheel.busy = true;

    wheel.el.style.transition = `transform ${SPIN_MS}ms cubic-bezier(.13,.86,.15,1)`;
    requestAnimationFrame(() => {
      wheel.el.style.transform = `rotate(${total}deg)`;
    });

    setTimeout(() => {
      wheel.busy = false;
      resolve();
    }, SPIN_MS + 140);
  });
}

/* ------------------------- Pool de premios ------------------------- */
function availablePrizes() { return state.prizes.filter((p) => !p.won); }

function availableCategories() {
  const set = new Set(availablePrizes().map((p) => p.category));
  return CATEGORIES.filter((c) => set.has(c.name));
}

/** Opciones de la primera ruleta: cada categoría con stock, más el comodín. */
function categoryOptions() {
  if (!availablePrizes().length) return [];
  return [...availableCategories(), SURPRISE];
}

function isSurpriseRound() {
  return Boolean(turn.category) && normalize(turn.category) === SURPRISE_KEY;
}

function categorySlices() {
  return categoryOptions().map((c) => ({
    label: c.name,
    emoji: c.emoji,
    color: c.color,
  }));
}

function participantSlices() {
  const slices = [];
  const indexById = new Map(state.participants.map((p, i) => [p.id, i]));
  state.participants.forEach((p) => {
    const bet = Number(turn.bets[p.id]) || 0;
    if (bet <= 0) return;
    const color = PLAYER_PALETTE[(indexById.get(p.id) || 0) % PLAYER_PALETTE.length];
    for (let i = 0; i < bet; i += 1) {
      slices.push({
        label: p.name,
        color: i % 2 === 0 ? color : shade(color, -14),
        participantId: p.id,
      });
    }
  });
  return slices;
}

function prizeSlices() {
  // En una ronda sorpresa entra cualquier premio del pool, pintado con el color de su categoría real.
  const pool = availablePrizes().filter((p) => isSurpriseRound() || p.category === turn.category);
  return pool.map((p, i) => {
    const meta = categoryMeta(p.category);
    return {
      label: p.name,
      emoji: meta.emoji,
      color: i % 2 === 0 ? meta.color : shade(meta.color, -12),
      prize: p,
    };
  });
}

/* ------------------------- Fin de partida ------------------------- */
function gameStatus() {
  if (!state.participants.length) return { over: false, note: 'Cargá jugadores para jugar.' };
  if (!state.prizes.length) return { over: false, note: 'Cargá premios desde el CSV.' };
  if (!availablePrizes().length) return { over: true, reason: 'Todos los premios fueron entregados. 🎉' };
  const chips = state.participants.reduce((acc, p) => acc + p.chips, 0);
  if (chips === 0) return { over: true, reason: 'Ningún jugador tiene fichas. Podés dar más para seguir entregando premios.' };
  return { over: false };
}

/* ------------------------- Render ------------------------- */
function renderStats() {
  $('statPrizes').textContent = String(availablePrizes().length);
  $('statChips').textContent = String(state.participants.reduce((a, p) => a + p.chips, 0));
  $('statPlayers').textContent = String(state.participants.length);
}

function avatarHtml(participant, extraClass = '') {
  if (participant.photo) {
    return `<img class="avatar ${extraClass}" src="${escapeHtml(participant.photo)}" alt="${escapeHtml(participant.name)}">`;
  }
  return `<div class="avatar ${extraClass}" aria-hidden="true">${escapeHtml(initials(participant.name))}</div>`;
}

function prizeImageHtml(prize, className = 'thumb-emoji') {
  const meta = categoryMeta(prize.category);
  if (looksLikeImage(prize.image)) {
    return `<img class="thumb" src="${escapeHtml(prize.image)}" alt="${escapeHtml(prize.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'">
            <span class="thumb-emoji" style="display:none">${meta.emoji}</span>`;
  }
  return `<span class="${className}">${escapeHtml(prize.image || meta.emoji)}</span>`;
}

function renderGame() {
  const stepOrder = { idle: 0, category: 1, winner: 3, done: 4 };
  const activeIndex = stepOrder[turn.step] ?? 0;

  document.querySelectorAll('#steps li').forEach((li, i) => {
    li.classList.toggle('is-active', i === activeIndex);
    li.classList.toggle('is-done', i < activeIndex);
  });

  const players = state.participants;
  const status = gameStatus();
  const betEntries = players.filter((p) => (turn.bets[p.id] || 0) > 0);
  const betTotal = betEntries.reduce((acc, p) => acc + turn.bets[p.id], 0);

  // --- ruleta de fondo por fase ---
  // El giro pinta su propia ruleta; acá solo se prepara la vista en reposo.
  if (!wheel.busy) {
    if (turn.step === 'idle') {
      prepareWheel(categorySlices());
    } else if (turn.step === 'category') {
      const preview = participantSlices();
      if (preview.length) prepareWheel(preview);
    }
    // 'winner' conserva la ruleta de participantes y 'done' la del premio
  }

  $('wheelHub').textContent = { idle: '🎯', category: '🪙', winner: '🎁', done: '🎁' }[turn.step] || '🎁';

  // --- caption + botón ---
  const caption = $('wheelCaption');
  const actionBtn = $('actionBtn');
  actionBtn.disabled = wheel.busy;

  if (turn.step === 'idle') {
    caption.innerHTML = status.over
      ? `<strong>Partida terminada</strong> — ${escapeHtml(status.reason || '')}`
      : availableCategories().length
        ? 'Paso 1: girá la ruleta de <strong>categorías</strong> para abrir la ronda.'
        : 'Cargá premios desde la pestaña Premios.';
    actionBtn.textContent = 'Girar categoría';
    actionBtn.disabled = wheel.busy || !availableCategories().length;
  } else if (turn.step === 'category') {
    caption.innerHTML = isSurpriseRound()
      ? `🎁 <strong>Premio Sorpresa</strong> — entra cualquier premio disponible (${availablePrizes().length} en el pool).`
      : `Categoría de la ronda: <strong>${escapeHtml(turn.category)}</strong> — ahora apuesten las fichas.`;
    actionBtn.textContent = `Girar ganador (${betTotal} ${betTotal === 1 ? 'ficha' : 'fichas'})`;
    actionBtn.disabled = wheel.busy || betTotal === 0;
  } else if (turn.step === 'winner') {
    caption.innerHTML = 'Paso 4: girá la ruleta del <strong>premio</strong> de la categoría.';
    actionBtn.textContent = 'Girar premio';
    actionBtn.disabled = wheel.busy || !prizeSlices().length;
  } else {
    caption.innerHTML = 'Turno cerrado. Todo listo para la próxima ronda.';
    actionBtn.textContent = 'Siguiente turno ➜';
    actionBtn.disabled = wheel.busy;
  }

  $('clearBetsBtn').hidden = turn.step !== 'category';

  // --- banner fin de juego ---
  const banner = $('gameOver');
  if (status.over && turn.step === 'idle') {
    banner.hidden = false;
    banner.innerHTML = `<span>🎄 <strong>Fin del juego:</strong> ${escapeHtml(status.reason || '')}</span>
      <span class="row"><button class="btn btn-sm btn-primary" data-action="open-chips">Dar fichas</button>
      <button class="btn btn-sm btn-ghost" data-action="goto-prizes">Ver premios</button></span>`;
  } else {
    banner.hidden = true;
    banner.innerHTML = '';
  }

  // --- panel ---
  const betPanel = $('betPanel');
  const resultPanel = $('resultPanel');

  if (turn.step === 'done' && turn.prize) {
    betPanel.hidden = true;
    betPanel.innerHTML = '';
    resultPanel.hidden = false;
    resultPanel.innerHTML = renderResult(turn.prize, players.find((p) => p.id === turn.winnerId), betTotal);
  } else {
    betPanel.hidden = false;
    resultPanel.hidden = true;
    resultPanel.innerHTML = '';
    betPanel.innerHTML = turn.step === 'category'
      ? renderBetting(players)
      : turn.step === 'winner'
        ? renderBetsSummary(betEntries, betTotal)
        : renderLobby(players, status);
  }

  renderChipsTools();
}

function renderLobby(players, status) {
  if (!players.length) {
    return `<h3>Jugadores</h3><p class="panel-sub">Todavía no cargaste jugadores.</p>
      <button class="btn btn-primary btn-sm" data-action="goto-participants">Cargar jugadores</button>`;
  }
  const rows = players
    .slice()
    .sort((a, b) => b.chips - a.chips)
    .map((p) => `<div class="bet-card ${p.chips === 0 ? 'out' : ''}">
        ${avatarHtml(p)}
        <div><div class="bet-name">${escapeHtml(p.name)}</div>
        <div class="bet-meta">${p.chips} ${p.chips === 1 ? 'ficha' : 'fichas'} disponibles</div></div>
        <div class="row">
          <button class="mini-btn" title="Dar 1 ficha" data-action="give-chips" data-id="${p.id}" data-n="1">+</button>
        </div>
      </div>`)
    .join('');
  return `<div class="panel-head"><h3>Jugadores</h3><span class="panel-sub">${state.participants.length} en la mesa</span></div>
    <p class="panel-sub">${escapeHtml(status.note || 'Girá la categoría para empezar la ronda.')}</p>
    <div class="bet-list">${rows}</div>`;
}

function renderBetting(players) {
  if (!players.length) {
    return `<h3>Apuestas</h3><p class="panel-sub">No hay jugadores cargados.</p>
      <button class="btn btn-primary btn-sm" data-action="goto-participants">Cargar jugadores</button>`;
  }
  const total = players.reduce((acc, p) => acc + (turn.bets[p.id] || 0), 0);
  const cards = players.map((p) => {
    const bet = turn.bets[p.id] || 0;
    const max = Math.min(MAX_BET, p.chips);
    const dec = `<button data-action="bet-dec" data-id="${p.id}" ${bet <= 0 ? 'disabled' : ''} aria-label="Restar ficha a ${escapeHtml(p.name)}">−</button>`;
    const inc = `<button data-action="bet-inc" data-id="${p.id}" ${bet >= max ? 'disabled' : ''} aria-label="Sumar ficha a ${escapeHtml(p.name)}">+</button>`;
    return `<div class="bet-card ${bet > 0 ? 'has-bet' : ''} ${p.chips === 0 ? 'out' : ''}">
      ${avatarHtml(p)}
      <div>
        <div class="bet-name">${escapeHtml(p.name)}</div>
        <div class="bet-meta">${p.chips} ${p.chips === 1 ? 'ficha' : 'fichas'}${p.chips === 0 ? ' · sin fichas' : ''}</div>
      </div>
      <div class="bet-controls">
        ${dec}
        <span class="bet-value ${bet === 0 ? 'zero' : ''}">${bet}</span>
        ${inc}
      </div>
    </div>`;
  }).join('');

  return `<div class="panel-head"><h3>Apuestas de la ronda</h3>
      <span class="panel-sub">1 a ${MAX_BET} fichas por jugador</span></div>
    <div class="bet-total"><span>Fichas en juego</span><strong>${total}</strong></div>
    <div class="bet-list">${cards}</div>
    <div class="row wrap">
      <button class="btn btn-ghost btn-sm" data-action="bet-one-all">1 ficha a todos</button>
      <button class="btn btn-ghost btn-sm" data-action="bet-clear">Limpiar</button>
    </div>`;
}

function renderBetsSummary(bettors, total) {
  if (!bettors.length) return `<h3>Apuestas</h3><p class="panel-sub">Nadie apostó en esta ronda.</p>`;
  const rows = bettors.map((p) => `<div class="bet-card has-bet">
      ${avatarHtml(p)}
      <div><div class="bet-name">${escapeHtml(p.name)}</div>
      <div class="bet-meta">${p.chips} fichas · apostó ${turn.bets[p.id]}</div></div>
      <span class="bet-value">${turn.bets[p.id]}</span>
    </div>`).join('');
  return `<div class="panel-head"><h3>Apostadores</h3><span class="panel-sub">${bettors.length} en la ruleta</span></div>
    <div class="bet-total"><span>Fichas en juego</span><strong>${total}</strong></div>
    <div class="bet-list">${rows}</div>
    <p class="panel-sub">Quien apueste más fichas tiene más casillas en la ruleta. Cuando salga el premio, todos los apostadores pierden sus fichas.</p>`;
}

function renderResult(prize, winner, totalChips) {
  const meta = categoryMeta(prize.category);
  return `<div class="result">
    <span class="badge">${isSurpriseRound() ? '🎁 Sorpresa · ' + escapeHtml(prize.category) : 'Categoría ' + escapeHtml(prize.category)}</span>
    ${winner ? avatarHtml(winner, 'lg') : ''}
    <h3><span>${escapeHtml(winner ? winner.name : '—')}</span> ganó</h3>
    <div class="prize-line">
      <span class="prize-emoji">${meta.emoji}</span>
      <div><strong>${escapeHtml(prize.name)}</strong><small>Código ${escapeHtml(prize.code)}</small></div>
    </div>
    <p class="spent">Se jugaron ${totalChips} ${totalChips === 1 ? 'ficha' : 'fichas'} en la ronda y el premio salió del pool.</p>
  </div>`;
}

function renderChipsTools() {
  const select = $('chipsToolsPlayer');
  const previous = select.value;
  select.innerHTML = state.participants
    .map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${p.chips})</option>`)
    .join('');
  if (state.participants.some((p) => p.id === previous)) select.value = previous;
  select.disabled = !state.participants.length;
  $('chipsToolsGive').disabled = !state.participants.length;
  $('chipsToolsAll').disabled = !state.participants.length;
}

function renderPrizes() {
  const list = availablePrizes();
  $('prizeCount').textContent = String(state.prizes.length);
  $('prizesEmpty').hidden = state.prizes.length > 0;
  $('prizesTable').hidden = state.prizes.length === 0;

  const summary = CATEGORIES.map((c) => {
    const total = state.prizes.filter((p) => p.category === c.name).length;
    const left = list.filter((p) => p.category === c.name).length;
    return { c, total, left };
  }).filter((row) => row.total > 0);

  $('prizeSummary').innerHTML = summary.length
    ? summary.map(({ c, total, left }) => `<div class="line">
        <span>${c.emoji} ${escapeHtml(c.name)}</span>
        <b>${left} / ${total}</b>
      </div>`).join('')
    : '<p class="empty">Sin premios cargados.</p>';

  $('prizesTable').querySelector('tbody').innerHTML = state.prizes.map((p) => `<tr>
      <td><span class="pill code">${escapeHtml(p.code)}</span></td>
      <td>${prizeImageHtml(p)}</td>
      <td>${escapeHtml(p.name)}</td>
      <td><span class="cat-tag">${escapeHtml(p.category)}</span></td>
      <td>${p.won
        ? `<span class="pill gone">Entregado${p.wonBy ? ' a ' + escapeHtml(p.wonBy) : ''}</span>`
        : '<span class="pill ok">Disponible</span>'}</td>
      <td><button class="mini-btn" title="Quitar premio" data-action="delete-prize" data-code="${escapeHtml(p.code)}">✕</button></td>
    </tr>`).join('');
}

function renderParticipants() {
  $('participantCount').textContent = String(state.participants.length);
  $('participantsEmpty').hidden = state.participants.length > 0;
  $('participantsList').innerHTML = state.participants.map((p) => `<div class="player-row">
      ${avatarHtml(p)}
      <div>
        <div class="bet-name">${escapeHtml(p.name)}</div>
        <div class="bet-meta">inicial ${p.initialChips} · disponible <span class="chips-pill">${p.chips}</span></div>
      </div>
      <div class="row">
        <button class="mini-btn" data-action="give-chips" data-id="${p.id}" data-n="1" title="Dar 1 ficha">+1</button>
        <button class="mini-btn" data-action="give-chips" data-id="${p.id}" data-n="5" title="Dar 5 fichas">+5</button>
        <button class="mini-btn" data-action="give-chips" data-id="${p.id}" data-n="-1" title="Quitar 1 ficha">−1</button>
        <button class="mini-btn" data-action="edit-participant" data-id="${p.id}" title="Editar">✎</button>
        <button class="mini-btn" data-action="delete-participant" data-id="${p.id}" title="Borrar">✕</button>
      </div>
    </div>`).join('');
}

function renderHistory() {
  const rows = state.history.slice().reverse();
  $('historyCount').textContent = String(rows.length);
  $('historyEmpty').hidden = rows.length > 0;
  $('historyTable').hidden = rows.length === 0;
  $('historyTable').querySelector('tbody').innerHTML = rows.map((h) => `<tr>
      <td>${h.n}</td>
      <td>${escapeHtml(h.time || '')}</td>
      <td><span class="cat-tag">${escapeHtml(h.category || '')}</span>${h.surprise ? ' <span class="pill code">🎁 Sorpresa</span>' : ''}</td>
      <td>${escapeHtml(h.prizeName)} <span class="pill code">${escapeHtml(h.prizeCode)}</span></td>
      <td>${escapeHtml(h.participantName)}</td>
      <td>${h.winnerBet} <span class="muted">/ ${h.roundChips} en la ronda</span></td>
    </tr>`).join('');
}

function renderAll() {
  renderStats();
  renderGame();
  renderPrizes();
  renderParticipants();
  renderHistory();
}

/* ------------------------- Turno ------------------------- */
function setBet(participantId, value) {
  const player = state.participants.find((p) => p.id === participantId);
  if (!player) return;
  const max = Math.min(MAX_BET, player.chips);
  const next = Math.max(0, Math.min(max, value));
  if (next === 0) delete turn.bets[participantId];
  else turn.bets[participantId] = next;
  renderGame();
}

async function spinCategory() {
  const options = categoryOptions();
  const slices = categorySlices();
  if (!slices.length) return;
  prepareWheel(slices);
  const index = Math.floor(Math.random() * slices.length);
  $('actionBtn').disabled = true;
  await spinToIndex(index, slices);
  turn.category = options[index].name;
  turn.step = 'category';
  renderAll();
}

function weightedWinnerIndex(slices) {
  return Math.floor(Math.random() * slices.length);
}

async function spinWinner() {
  const slices = participantSlices();
  if (!slices.length) return toast('Todavía nadie apostó fichas.', 'error');
  prepareWheel(slices);
  const index = weightedWinnerIndex(slices);
  await spinToIndex(index, slices);
  turn.winnerId = slices[index].participantId;
  turn.step = 'winner';
  renderAll();
}

async function spinPrize() {
  const slices = prizeSlices();
  if (!slices.length) return toast(isSurpriseRound() ? 'No quedan premios en el pool.' : 'No quedan premios en esta categoría.', 'error');
  prepareWheel(slices);
  const index = Math.floor(Math.random() * slices.length);
  await spinToIndex(index, slices);
  commitTurn(slices[index].prize);
  renderAll();
  confetti();
}

function commitTurn(prize) {
  const bettors = state.participants.filter((p) => (turn.bets[p.id] || 0) > 0);
  const winner = state.participants.find((p) => p.id === turn.winnerId);
  const winnerBet = turn.bets[turn.winnerId] || 0;
  const roundChips = bettors.reduce((acc, p) => acc + turn.bets[p.id], 0);

  bettors.forEach((p) => {
    p.chips = Math.max(0, p.chips - turn.bets[p.id]);
  });

  prize.won = true;
  prize.wonBy = winner ? winner.name : null;
  prize.wonAt = new Date().toISOString();

  state.turnNumber += 1;
  state.history.push({
    n: state.turnNumber,
    time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
    at: prize.wonAt,
    surprise: isSurpriseRound(),
    category: prize.category,
    prizeCode: prize.code,
    prizeName: prize.name,
    participantId: winner ? winner.id : null,
    participantName: winner ? winner.name : '—',
    winnerBet,
    roundChips,
  });

  turn.prize = prize;
  turn.step = 'done';
  save();
}

function nextTurn() {
  turn.step = 'idle';
  turn.category = null;
  turn.bets = Object.create(null);
  turn.winnerId = null;
  turn.prize = null;
  wheel.signature = '';
  renderAll();
}

function giveChips(participantId, amount) {
  const player = state.participants.find((p) => p.id === participantId);
  if (!player) return;
  player.chips = Math.max(0, Math.min(999, player.chips + amount));
  save();
  renderAll();
}

/* ------------------------- Confeti ------------------------- */
function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = $('confetti');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvas.hidden = false;

  const colors = ['#e9c46a', '#d6384a', '#2f8f5b', '#ffffff', '#8c2b3c', '#5ee0a0'];
  const pieces = Array.from({ length: 170 }, () => ({
    x: Math.random() * W,
    y: -30 - Math.random() * H * 0.5,
    vx: (Math.random() - 0.5) * 110,
    vy: 110 + Math.random() * 220,
    w: 5 + Math.random() * 7,
    h: 8 + Math.random() * 10,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 10,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const start = performance.now();
  const DURATION = 3000;
  let last = start;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const elapsed = now - start;
    ctx.clearRect(0, 0, W, H);

    pieces.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.rot += p.vr * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = elapsed > DURATION - 600 ? Math.max(0, (DURATION - elapsed) / 600) : 1;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });

    if (elapsed < DURATION) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, W, H);
      canvas.hidden = true;
    }
  }
  requestAnimationFrame(frame);
}

/* ------------------------- CSV premios ------------------------- */
function detectDelimiter(line) {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = -1;
  candidates.forEach((d) => {
    const count = line.split(d).length;
    if (count > bestCount) { bestCount = count; best = d; }
  });
  return best;
}

function parseCsv(text) {
  const clean = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const delimiter = detectDelimiter(clean.split('\n')[0] || '');
  const rows = [];
  let field = '';
  let row = [];
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i += 1; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field); field = '';
    } else if (ch === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return { rows: rows.filter((r) => r.some((c) => c.trim() !== '')), delimiter };
}

const HEADER_ALIASES = {
  code: ['codigo', 'code', 'cod', 'id', 'nro', 'numero'],
  name: ['nombre', 'name', 'premio', 'prize', 'descripcion', 'description', 'detalle'],
  image: ['imagen', 'image', 'img', 'foto', 'photo', 'url', 'urlimagen'],
  category: ['categoria', 'category', 'tipo', 'type', 'rubro'],
};

function resolveCategory(raw) {
  const key = normalize(raw);
  if (!key) return null;
  if (CATEGORY_BY_KEY.has(key)) return CATEGORY_BY_KEY.get(key).name;
  return CATEGORY_ALIASES[key] || null;
}

function importPrizesCsv(text, { replace }) {
  const { rows } = parseCsv(text);
  if (!rows.length) return { added: 0, updated: 0, skipped: 0, errors: ['El archivo está vacío.'] };

  const header = rows[0].map(normalize);
  const map = {};
  Object.entries(HEADER_ALIASES).forEach(([target, aliases]) => {
    const index = header.findIndex((h) => aliases.includes(h));
    if (index >= 0) map[target] = index;
  });

  const errors = [];
  const missing = ['code', 'name', 'category'].filter((key) => map[key] === undefined);
  if (missing.length) {
    const label = { code: 'codigo', name: 'nombre', category: 'categoria' };
    return {
      added: 0, updated: 0, skipped: 0,
      errors: [`Faltan columnas obligatorias: ${missing.map((k) => label[k]).join(', ')}. Encontradas: ${rows[0].join(' | ')}`],
    };
  }

  const parsed = [];
  const seen = new Set();
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const code = String(cells[map.code] ?? '').trim();
    const name = String(cells[map.name] ?? '').trim();
    const categoryRaw = String(cells[map.category] ?? '').trim();
    const image = map.image === undefined ? '' : String(cells[map.image] ?? '').trim();

    if (!code && !name) return;
    if (!/^\d+$/.test(code)) return errors.push(`Línea ${line}: el código "${code}" no es numérico.`);
    if (!name) return errors.push(`Línea ${line}: falta el nombre del premio.`);
    const category = resolveCategory(categoryRaw);
    if (!category) {
      return errors.push(normalize(categoryRaw) === SURPRISE_KEY
        ? `Línea ${line}: "Premio Sorpresa" es un comodín de la ruleta y no lleva premios asociados.`
        : `Línea ${line}: categoría "${categoryRaw}" inválida.`);
    }
    if (seen.has(code)) return errors.push(`Línea ${line}: código ${code} repetido en el archivo.`);

    seen.add(code);
    parsed.push({ code, name, image, category });
  });

  if (replace) {
    state.prizes = parsed.map((p) => ({ ...p, won: false, wonBy: null, wonAt: null }));
  } else {
    parsed.forEach((p) => {
      const existing = state.prizes.find((x) => x.code === p.code);
      if (existing) {
        existing.name = p.name;
        existing.image = p.image;
        existing.category = p.category;
      } else {
        state.prizes.push({ ...p, won: false, wonBy: null, wonAt: null });
      }
    });
  }

  save();
  nextTurn();
  return { added: parsed.length, errors, skipped: 0 };
}

function reportCsv(result) {
  const box = $('csvReport');
  box.hidden = false;
  const parts = [];
  if (result.added) parts.push(`<p class="ok">✓ ${result.added} premio(s) cargado(s).</p>`);
  if (result.errors.length) {
    parts.push(`<p class="err">${result.errors.length} problema(s):</p><ul>${result.errors
      .slice(0, 12)
      .map((e) => `<li>${escapeHtml(e)}</li>`)
      .join('')}</ul>`);
    if (result.errors.length > 12) parts.push(`<p class="muted">…y ${result.errors.length - 12} más.</p>`);
  }
  if (!result.added && !result.errors.length) parts.push('<p class="err">No se encontraron filas válidas.</p>');
  box.innerHTML = parts.join('');
}

const TEMPLATE_CSV = `codigo,nombre,imagen,categoria
1001,Galleta de jengibre artesanal,🍪,Galleta
1002,Caja de alfajores navideños,🍪,Galleta
1003,Chocolate amargo 70% cacao,🍫,Chocolate
1004,Tableta de chocolate con avellanas,🍫,Chocolate
2001,Vale de $20.000 en restaurantes,🎟️,Vale
2002,Vale de día libre,🎟️,Vale
3001,Vino reserva malbec,🍷,Bebida Alcohólica
3002,Espumante brut nature,🥂,Bebida Alcohólica
4001,Auriculares inalámbricos,🎧,Tecnología
4002,Parlante bluetooth portátil,🔊,Tecnología
`;

function download(filename, content, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ------------------------- Fotos ------------------------- */
function imageToAvatar(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const S = AVATAR_SIZE;
      const canvas = document.createElement('canvas');
      canvas.width = S;
      canvas.height = S;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(S / img.width, S / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      URL.revokeObjectURL(url);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch (error) {
        reject(new Error('No se pudo procesar la imagen.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('El archivo no es una imagen válida.'));
    };
    img.src = url;
  });
}

/* ------------------------- Formulario participantes ------------------------- */
let pendingPhoto = '';

function setPhotoPreview(photo) {
  pendingPhoto = photo || '';
  const box = $('photoPreview');
  box.innerHTML = pendingPhoto
    ? `<img src="${escapeHtml(pendingPhoto)}" alt="Foto del jugador">`
    : '<span class="avatar-empty">Sin foto</span>';
}

function resetParticipantForm() {
  $('participantId').value = '';
  $('participantName').value = '';
  $('participantChips').value = '10';
  $('participantPhoto').value = '';
  $('participantFormTitle').textContent = 'Agregar participante';
  $('participantCancel').hidden = true;
  setPhotoPreview('');
}

function startEditParticipant(id) {
  const p = state.participants.find((x) => x.id === id);
  if (!p) return;
  $('participantId').value = p.id;
  $('participantName').value = p.name;
  $('participantChips').value = String(p.initialChips);
  $('participantFormTitle').textContent = 'Editar participante';
  $('participantCancel').hidden = false;
  setPhotoPreview(p.photo);
  $('participantName').focus();
}

function submitParticipant(event) {
  event.preventDefault();
  const name = $('participantName').value.trim();
  if (!name) return toast('El nombre es obligatorio.', 'error');
  const chips = Math.max(0, Math.min(999, Number($('participantChips').value) || 0));
  const id = $('participantId').value;

  if (id) {
    const p = state.participants.find((x) => x.id === id);
    if (!p) return;
    const delta = chips - p.initialChips;
    p.name = name;
    p.photo = pendingPhoto;
    p.initialChips = chips;
    p.chips = Math.max(0, Math.min(999, p.chips + delta));
  } else {
    state.participants.push({ id: uid(), name, photo: pendingPhoto, chips, initialChips: chips });
  }

  save();
  resetParticipantForm();
  renderAll();
  toast(id ? 'Jugador actualizado.' : 'Jugador agregado.', 'ok');
}

/* ------------------------- Acciones globales ------------------------- */
function switchTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === name));
  document.querySelectorAll('.view').forEach((v) => {
    const active = v.id === `view-${name}`;
    v.classList.toggle('is-active', active);
    v.hidden = !active;
  });
}

function resetGame() {
  if (!confirm('¿Reiniciar la partida? Los premios vuelven a estar disponibles, las fichas vuelven a su valor inicial y se borra el historial.')) return;
  state.prizes.forEach((p) => { p.won = false; p.wonBy = null; p.wonAt = null; });
  state.participants.forEach((p) => { p.chips = p.initialChips; });
  state.history = [];
  state.turnNumber = 0;
  turn.step = 'idle';
  turn.category = null;
  turn.bets = Object.create(null);
  turn.winnerId = null;
  turn.prize = null;
  wheel.signature = '';
  save();
  renderAll();
  toast('Partida reiniciada.', 'ok');
}

/* ------------------------- Eventos ------------------------- */
function bindEvents() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  // delegación de acciones de listas y paneles
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const { action, id, n, code } = btn.dataset;

    switch (action) {
      case 'bet-inc':
        event.preventDefault();
        return setBet(id, (turn.bets[id] || 0) + 1);
      case 'bet-dec':
        event.preventDefault();
        return setBet(id, (turn.bets[id] || 0) - 1);
      case 'give-chips': {
        event.preventDefault();
        const player = state.participants.find((p) => p.id === id);
        const before = player ? player.chips : 0;
        giveChips(id, Number(n));
        const after = state.participants.find((p) => p.id === id);
        if (after && before === 0 && after.chips > 0) toast(`${after.name} vuelve al juego con ${after.chips} fichas.`, 'ok');
        return undefined;
      }
      case 'bet-one-all': {
        event.preventDefault();
        turn.bets = Object.create(null);
        state.participants.forEach((p) => {
          if (p.chips > 0) turn.bets[p.id] = 1;
        });
        return renderGame();
      }
      case 'bet-clear':
        event.preventDefault();
        turn.bets = Object.create(null);
        return renderGame();
      case 'delete-prize': {
        event.preventDefault();
        if (!confirm(`¿Quitar el premio ${code}?`)) return undefined;
        state.prizes = state.prizes.filter((p) => p.code !== code);
        save();
        return renderAll();
      }
      case 'delete-participant': {
        event.preventDefault();
        const player = state.participants.find((p) => p.id === id);
        if (!player || !confirm(`¿Borrar a ${player.name}?`)) return undefined;
        state.participants = state.participants.filter((p) => p.id !== id);
        delete turn.bets[id];
        save();
        return renderAll();
      }
      case 'edit-participant':
        event.preventDefault();
        return startEditParticipant(id);
      case 'goto-participants':
        return switchTab('participantes');
      case 'goto-prizes':
        return switchTab('premios');
      case 'open-chips':
        $('chipsTools').hidden = false;
        $('chipsToolsToggle').textContent = '− Ocultar';
        return undefined;
      default:
        return undefined;
    }
  });

  // botón principal del juego
  $('actionBtn').addEventListener('click', () => {
    if (wheel.busy) return;
    if (turn.step === 'idle') spinCategory();
    else if (turn.step === 'category') spinWinner();
    else if (turn.step === 'winner') spinPrize();
    else nextTurn();
  });

  $('clearBetsBtn').addEventListener('click', () => {
    turn.bets = Object.create(null);
    renderGame();
  });

  // herramientas de fichas
  $('chipsToolsToggle').addEventListener('click', () => {
    const body = $('chipsTools');
    body.hidden = !body.hidden;
    $('chipsToolsToggle').textContent = body.hidden ? '＋ Dar fichas a media partida' : '− Ocultar';
  });
  $('chipsToolsGive').addEventListener('click', () => {
    const id = $('chipsToolsPlayer').value;
    const amount = Math.max(1, Math.min(99, Number($('chipsToolsAmount').value) || 1));
    if (!id) return;
    giveChips(id, amount);
    toast(`+${amount} fichas entregadas.`, 'ok');
  });
  $('chipsToolsAll').addEventListener('click', () => {
    const amount = Math.max(1, Math.min(99, Number($('chipsToolsAmount').value) || 1));
    state.participants.forEach((p) => { p.chips = Math.min(999, p.chips + amount); });
    save();
    renderAll();
    toast(`+${amount} fichas a todos.`, 'ok');
  });

  // premios
  $('csvFile').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const text = await file.text();
    const result = importPrizesCsv(text, { replace: $('csvReplace').checked });
    reportCsv(result);
    renderAll();
    if (result.added) toast(`CSV cargado: ${result.added} premios.`, 'ok');
    event.target.value = '';
  });

  $('csvTemplate').addEventListener('click', () => download('plantilla-premios.csv', TEMPLATE_CSV));
  $('resetPrizes').addEventListener('click', () => {
    if (!confirm('¿Marcar todos los premios como disponibles otra vez?')) return;
    state.prizes.forEach((p) => { p.won = false; p.wonBy = null; p.wonAt = null; });
    save();
    renderAll();
  });
  $('clearPrizes').addEventListener('click', () => {
    if (!confirm('¿Vaciar la lista de premios?')) return;
    state.prizes = [];
    save();
    nextTurn();
  });

  // participantes
  $('participantForm').addEventListener('submit', submitParticipant);
  $('participantCancel').addEventListener('click', resetParticipantForm);
  $('participantPhoto').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      setPhotoPreview(await imageToAvatar(file));
    } catch (error) {
      toast(error.message, 'error');
    }
  });
  $('giveChipsAll').addEventListener('click', () => {
    state.participants.forEach((p) => { p.chips = Math.min(999, p.chips + 1); });
    save();
    renderAll();
    toast('+1 ficha a todos.', 'ok');
  });
  $('resetChips').addEventListener('click', () => {
    if (!confirm('¿Devolver las fichas de todos a su valor inicial?')) return;
    state.participants.forEach((p) => { p.chips = p.initialChips; });
    save();
    renderAll();
  });
  $('clearParticipants').addEventListener('click', () => {
    if (!confirm('¿Borrar todos los jugadores?')) return;
    state.participants = [];
    turn.bets = Object.create(null);
    save();
    renderAll();
  });

  // historial
  $('exportHistory').addEventListener('click', () => {
    if (!state.history.length) return toast('No hay premios entregados todavía.', 'error');
    const head = 'n,hora,categoria,codigo,premio,ganador,fichas_ganador,fichas_ronda\n';
    const body = state.history.map((h) => [
      h.n, h.time, h.category, h.prizeCode, h.prizeName, h.participantName, h.winnerBet, h.roundChips,
    ].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    download('premios-entregados.csv', head + body);
  });

  $('exportBackup').addEventListener('click', () => {
    const stamp = new Date().toISOString().slice(0, 10);
    download(`respaldo-ruleta-${stamp}.json`, JSON.stringify(state, null, 2), 'application/json');
    toast('Respaldo descargado: guardalo por si se corta la partida.', 'ok');
  });

  $('importBackup').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.participants) || !Array.isArray(data.prizes)) {
        throw new Error('El archivo no es un respaldo válido.');
      }
      if (!confirm('¿Reemplazar los datos actuales con este respaldo?')) return;
      state = hydrate(data);
      save();
      nextTurn();
      renderAll();
      toast('Respaldo restaurado.', 'ok');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      event.target.value = '';
    }
  });
  $('resetGame').addEventListener('click', resetGame);
}

/* ------------------------- Init ------------------------- */
function init() {
  wheel.el = $('wheel');

  if (!storage.available) {
    toast('Este navegador bloquea el guardado local. La partida funcionará, pero no se conservará al recargar.', 'error');
  }

  setPhotoPreview('');
  bindEvents();
  renderAll();

  if (!state.prizes.length) toast('Empezá cargando el CSV de premios en la pestaña Premios.');
  else if (!state.participants.length) toast('Cargá los jugadores y sus fichas en la pestaña Participantes.');
}

init();
