/* FN Hub · app de Adri · no oficial, no afiliada a Epic Games.
   Datos: Fortnite-API (fortnite-api.com) y estado de Epic Games (status.epicgames.com). */
(() => {
'use strict';

/* ================= utilidades ================= */
const API = 'https://fortnite-api.com';
const STATUS_API = 'https://status.epicgames.com/api/v2/summary.json';
const TZ = 'Europe/Madrid';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('es-ES');
const fDate = new Intl.DateTimeFormat('es-ES', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
const fShort = new Intl.DateTimeFormat('es-ES', { timeZone: TZ, day: 'numeric', month: 'short' });
const fLong = new Intl.DateTimeFormat('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const fMonth = new Intl.DateTimeFormat('es-ES', { timeZone: TZ, month: 'short', year: 'numeric' });
const fTime = new Intl.DateTimeFormat('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const utcDay = d => { const x = new Date(d); return isNaN(x) ? '' : x.toISOString().slice(0, 10); };
const dayMs = d => Date.parse(d + 'T00:00:00Z');
const diffDays = (a, b) => Math.round((dayMs(b) - dayMs(a)) / 864e5);
const fmtDay = d => d ? fDate.format(new Date(d + 'T12:00:00Z')) : '—';
const fmtDT = d => d ? `${fShort.format(d)}, ${fTime.format(d)}` : '—';
const vb = '<svg class="vb" aria-hidden="true"><use href="#i-vb"/></svg>';
const price = (p, reg) => p === 0 ? '<span class="price free">Gratis</span>'
  : `<span class="price">${vb}${nf.format(p)}${reg > p ? ` <s>${nf.format(reg)}</s>` : ''}</span>`;
const plural = (n, a, b) => `${nf.format(n)} ${n === 1 ? a : b}`;

const LS = {
  get(k, d) { try { const v = localStorage.getItem('fnhub.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fnhub.' + k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem('fnhub.' + k); } catch { } }
};

const IDB = (() => {
  let p = null, mem = new Map();
  const open = () => p || (p = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('fnhub', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => { const t = db.transaction('kv', mode); const q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); });
  };
  return {
    async get(k) { try { return await tx('readonly', s => s.get(k)); } catch { return mem.get(k); } },
    async set(k, v) { mem.set(k, v); try { await tx('readwrite', s => s.put(v, k)); } catch { } },
    async clear() { mem.clear(); try { await tx('readwrite', s => s.clear()); } catch { } }
  };
})();

async function getJSON(url, { tries = 3, timeout = 25000, progress } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      let j;
      if (progress && r.body && r.body.getReader) {
        const rd = r.body.getReader(), parts = []; let got = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(got); }
        const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
        j = JSON.parse(new TextDecoder().decode(buf));
      } else j = await r.json();
      clearTimeout(t);
      if (j && typeof j.status === 'number' && j.status !== 200) throw new Error('API ' + j.status);
      return j;
    } catch (e) { clearTimeout(t); err = e; if (i < tries - 1) await sleep(900 * 2 ** i); }
  }
  throw err;
}

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2500);
}

/* ================= clasificación ================= */
const CAT = {
  lote: 'Lotes', skins: 'Skins', gestos: 'Gestos y bailes', picos: 'Picos', mochilas: 'Mochilas', envoltorios: 'Envoltorios',
  alas: 'Alas delta', vehiculos: 'Vehículos', instrumentos: 'Instrumentos', canciones: 'Canciones', lego: 'LEGO',
  zapatillas: 'Zapatillas', estelas: 'Estelas', musica: 'Música de sala', pantallas: 'Pantallas de carga', emoticonos: 'Emoticonos',
  grafitis: 'Grafitis', juguetes: 'Juguetes', companeros: 'Compañeros', auras: 'Auras', estandartes: 'Estandartes'
};
const CAT_ORDER = Object.keys(CAT);
const TYPE2CAT = {
  outfit: 'skins', backpack: 'mochilas', petcarrier: 'mochilas', pet: 'mochilas', pickaxe: 'picos', glider: 'alas', emote: 'gestos',
  shout: 'gestos', wrap: 'envoltorios', shoe: 'zapatillas', contrail: 'estelas', music: 'musica', loadingscreen: 'pantallas',
  emoji: 'emoticonos', spray: 'grafitis', toy: 'juguetes', sidekick: 'companeros', aura: 'auras', banner: 'estandartes',
  guitar: 'instrumentos', bass: 'instrumentos', drum: 'instrumentos', mic: 'instrumentos', keyboard: 'instrumentos',
  body: 'vehiculos', skin: 'vehiculos', wheel: 'vehiculos', drifttrail: 'vehiculos', booster: 'vehiculos',
  track: 'canciones', legoset: 'lego', legoprop: 'lego'
};
const dynCat = {}; // categorías nuevas que Fortnite añada
function catOf(it) {
  if (it.k === 'track') return 'canciones';
  if (it.k === 'instrument') return 'instrumentos';
  if (it.k === 'car') return 'vehiculos';
  if (it.k === 'legokit') return 'lego';
  const c = TYPE2CAT[it.t];
  if (c) return c;
  const key = 'x-' + (it.t || 'otros');
  dynCat[key] = it.tl || 'Otros';
  return key;
}
const catLabel = c => CAT[c] || dynCat[c] || 'Otros';

const THEMES = {
  starwars: 'Star Wars', disney: 'Disney', marvel: 'Marvel', dc: 'DC', dragonball: 'Dragon Ball', naruto: 'Naruto',
  pokemon: 'Pokémon', gaming: 'Gaming Legends', icon: 'Serie Ídolos', dark: 'Serie Oscura', lava: 'Serie Lava',
  frozen: 'Serie Congelada', shadow: 'Serie Sombras', slurp: 'Serie Slurp', lamborghini: 'Lamborghini', xmas: 'Navidad',
  halloween: 'Halloween', lego: 'LEGO', music: 'Música', speed: 'Vehículos'
};
const RARITY_THEME = { common: 1, uncommon: 1, rare: 1, epic: 1, legendary: 1, mythic: 1, exotic: 1, transcendent: 1 };
const RULES = [
  ['starwars', /star ?wars|columbusseries|\bjedi\b|\bsith\b|mandalor|skywalker|vader|grogu|kenobi|stormtrooper|soldado de asalto/],
  ['marvel', /marvel/],
  ['dc', /\bdc\b|dcuseries|batman|superman|wonder woman|mujer maravilla|joker|gotham|harley quinn|aquaman|flash\b/],
  ['dragonball', /dragon ?ball|goku|vegeta|bulma|\bgohan|freezer|frieza|majin/],
  ['naruto', /naruto|sasuke|kakashi|sakura haruno|hinata|itachi|konoha|akatsuki/],
  ['pokemon', /pok[eé]mon|pikachu/],
  ['disney', /disney|pixar|mickey|minnie|stitch|toy story|encanto|los increibles|increibles|rey leon|vaiana|moana|monstruos s\.?a/],
  ['gaming', /platformseries|gaming legends|leyendas de los videojuegos|leyendas gamer/],
  ['icon', /creatorcollabseries|serie (de )?idolos|icon series/],
  ['dark', /cubeseries|serie oscura|dark series/],
  ['lava', /lavaseries|serie (de )?lava/],
  ['frozen', /frozenseries|serie congelada/],
  ['shadow', /shadowseries|serie (de )?sombras|shadow series/],
  ['slurp', /slurpseries|serie slurp/],
  ['lamborghini', /lamborghini/],
  ['xmas', /navid|winterfest|festival de invierno|invernal|papa noel|santa claus|\brenos?\b|muerdago|cascanueces/],
  ['halloween', /halloween|pesadillas|fortnitemares|calabaza|truco o trato/],
  ['lego', /\blego\b/]
];
const RAR2THEME = { starwars: 'starwars', marvel: 'marvel', dc: 'dc', icon: 'icon', dark: 'dark', frozen: 'frozen', lava: 'lava', shadow: 'shadow', slurp: 'slurp', gaminglegends: 'gaming', lamborghini: 'lamborghini' };
function themeOf(it, extra = '') {
  if (RAR2THEME[it.r]) return RAR2THEME[it.r];
  // primero los metadatos del propio objeto; la sección de la tienda solo desempata
  const own = norm([it.sb, it.s, it.set, it.n, it.d].join(' '));
  for (const [k, re] of RULES) if (re.test(own)) return k;
  if (extra) { const ex = norm(extra); for (const [k, re] of RULES) if (re.test(ex)) return k; }
  if (it.k === 'track' || it.k === 'instrument') return 'music';
  if (it.k === 'car') return 'speed';
  if (it.k === 'legokit') return 'lego';
  return RARITY_THEME[it.r] ? it.r : 'common';
}
const isCollab = th => !!THEMES[th] && !RARITY_THEME[th] && th !== 'music' && th !== 'speed';

/* ítem ligero común a tienda, catálogo e historial */
function slim(raw, k) {
  const i = raw.images || {};
  const h = Array.isArray(raw.shopHistory) ? [...new Set(raw.shopHistory.map(utcDay))].filter(Boolean).sort() : null;
  const it = {
    id: raw.id, k, n: raw.name || raw.title || raw.devName || 'Sin nombre',
    d: raw.description || (raw.artist ? `${raw.artist}${raw.album ? ' · ' + raw.album : ''}${raw.releaseYear ? ' · ' + raw.releaseYear : ''}` : ''),
    t: raw.type?.value || (k === 'track' ? 'track' : ''), tl: raw.type?.displayValue || (k === 'track' ? 'Canción' : ''),
    r: raw.rarity?.value || '', rl: raw.rarity?.displayValue || '',
    s: raw.series?.value || '', sb: raw.series?.backendValue || '',
    set: raw.set?.value || '', intro: raw.introduction?.text || '', added: raw.added ? utcDay(raw.added) : '',
    img: k === 'track' ? raw.albumArt : (i.smallIcon || i.small || i.icon || i.large || i.featured || i.wide || ''),
    imgL: k === 'track' ? raw.albumArt : (i.featured || i.icon || i.large || i.wide || i.smallIcon || i.small || ''),
    h
  };
  const u = v => typeof v === 'string' ? v : v && (v.large || v.wide || v.small) || '';
  if (raw.showcaseVideo) it.vid = raw.showcaseVideo;
  if (u(i.lego)) it.lg = u(i.lego);
  if (u(i.bean)) it.bn = u(i.bean);
  if (Array.isArray(raw.variants)) {
    it.v = raw.variants.map(v => ({ c: v.type || v.channel || 'Estilos', o: (v.options || []).filter(o => o.image).slice(0, 40).map(o => ({ n: o.name || '', i: o.image })) })).filter(v => v.o.length);
    if (!it.v.length) delete it.v;
  }
  it.c = catOf(it);
  it.th = themeOf(it);
  return it;
}

/* ================= estado ================= */
const S = {
  shop: null, offers: [], offerById: new Map(), shopIds: new Set(), shopDay: '', shopSrc: '', fetchedAt: 0, raw: null,
  vbIcon: '', filt: { q: '', cat: 'all', rar: '', col: '', tg: new Set(), sort: 'shop', wish: false },
  cat: null, cfilt: { q: '', cat: 'all', rar: '', col: '', tg: new Set(), sort: 'added' }, cshown: 0, clist: [],
  news: null, leaks: null, status: null, busy: false, view: ''
};
let col = LS.get('col', {});
let prices = LS.get('prices', {});
const saveCol = () => LS.set('col', col);

/* ================= tienda ================= */
function normShop(raw) {
  const day = utcDay(raw.date) || utcDay(Date.now());
  const offers = [];
  for (const e of raw.entries || []) {
    const items = [
      ...(e.brItems || []).map(x => slim(x, 'br')), ...(e.tracks || []).map(x => slim(x, 'track')),
      ...(e.instruments || []).map(x => slim(x, 'instrument')), ...(e.cars || []).map(x => slim(x, 'car')),
      ...(e.legoKits || []).map(x => slim(x, 'legokit'))
    ];
    if (!items.length) continue;
    const m = items[0];
    const isB = !!e.bundle && items.length > 1;
    const extra = [e.layout?.name, e.layout?.category, e.bundle?.name, e.devName].join(' ');
    let th = themeOf(m, extra);
    if (isB) { const sp = items.map(x => x.th).find(isCollab); if (sp) th = sp; }
    const rd = e.newDisplayAsset?.renderImages;
    const img = (rd && rd[0] && rd[0].image) || (isB && e.bundle.image) || m.imgL || m.img;
    const gal = [];
    for (const r of rd || []) if (r.image) gal.push(['Tienda', r.image]);
    for (const mi of e.newDisplayAsset?.materialInstances || []) { const oi = mi.images?.OfferImage; if (oi) gal.push(['Tienda', oi]); }
    if (isB && e.bundle.image) gal.push(['Lote', e.bundle.image]);
    // historial del artículo principal
    let hk = false, isNew = false, away = null, last = '', first = '', times = 0, cont = false;
    const hist = items.map(x => x.h).find(h => h && h.length);
    if (hist) {
      hk = true; first = hist[0]; times = hist.length;
      const prior = hist.filter(d => d < day);
      if (!prior.length) isNew = true;
      else { last = prior[prior.length - 1]; away = diffDays(last, day); cont = away <= 1; }
    }
    const inDay = e.inDate ? utcDay(e.inDate) : '';
    if (inDay && inDay < day) { cont = true; isNew = false; }
    const out = e.outDate ? new Date(e.outDate) : null;
    const o = {
      key: 'o' + (e.offerId || offers.length), offerId: e.offerId,
      id: isB ? 'b:' + norm(e.bundle.name) : m.id, isB,
      name: isB ? e.bundle.name : (m.n), items, m,
      c: isB ? 'lote' : m.c,
      tl: isB ? `Lote · ${items.length} objetos` : (m.k === 'track' ? 'Canción' : (m.tl || catLabel(m.c))),
      r: m.r, rl: m.s || m.rl, rk: m.sb || m.r, th, img,
      p: e.finalPrice ?? 0, reg: e.regularPrice ?? 0, out, inDay,
      sec: e.layout?.name || 'Más artículos', secI: e.layout?.index ?? 999, secR: e.layout?.rank ?? 0, sp: e.sortPriority || 0,
      colors: e.colors || null, banner: e.banner?.value || '',
      hk, isNew, away, last, first, times, cont, ord: offers.length, gal
    };
    o.q = norm([o.name, o.tl, o.rl, o.sec, THEMES[th], ...items.map(x => x.n + ' ' + x.set)].join(' '));
    offers.push(o);
  }
  // precio por separado de los lotes (solo con precios reales de hoy)
  const single = new Map(offers.filter(o => !o.isB).map(o => [o.m.id, o.p]));
  for (const o of offers) if (o.isB) {
    const ps = o.items.map(x => single.get(x.id));
    if (ps.every(v => typeof v === 'number')) { o.sep = ps.reduce((a, b) => a + b, 0); }
  }
  return { day, offers };
}

function hex(c) { if (!c) return ''; const h = String(c).replace('#', ''); return /^[0-9a-f]{6,8}$/i.test(h) ? '#' + h.slice(0, 6) : ''; }

function badges(o) {
  const b = [];
  if (o.isNew) b.push('<span class="bd new">Nuevo</span>');
  else if (o.hk && !o.cont && o.away > 1) b.push(`<span class="bd back">Regresa · ${plural(o.away, 'día', 'días')}</span>`);
  const left = leaveLabel(o.out);
  if (left) b.push(`<span class="bd leave">${left}</span>`);
  if (o.reg > o.p && o.p > 0) b.push(`<span class="bd">-${Math.round((1 - o.p / o.reg) * 100)}%</span>`);
  return b.join('');
}
function leaveLabel(out) {
  if (!out) return '';
  const ms = out - Date.now(); if (ms <= 0) return '';
  if (ms < 864e5 && out.getTime() <= nextRotation(Date.now()).getTime() + 6e4) return 'Último día';
  if (ms < 2 * 864e5) return 'Se va mañana';
  return '';
}

function cardHTML(o, small) {
  const c1 = hex(o.colors?.color1), c3 = hex(o.colors?.color3) || hex(o.colors?.color2);
  const st = (RARITY_THEME[o.th] && c1 ? `--a:${c1};--b:${c3 || '#0b0b1a'};` : '') + `--d:${(o.ord % 9) * .6}s`;
  const st2 = col[o.id] || {};
  const outTxt = o.out && o.out.getFullYear() < 9000 ? `Hasta ${fShort.format(o.out)}` : '';
  return `<article class="card t-${o.th}" data-o="${esc(o.key)}" style="${st}" tabindex="0" role="button" aria-label="${esc(o.name)}">
<div class="fx"></div><div class="fx2"></div>
<img class="art" src="${esc(o.img)}" alt="" loading="lazy" decoding="async" onerror="this.style.opacity=0">
<div class="shine"></div>
<div class="badges">${badges(o)}${o.m.vid && !o.isB ? '<span class="bd play">▶ Vídeo</span>' : ''}</div>
<button class="fav${st2.f ? ' on' : ''}" data-fav="${esc(o.id)}" aria-label="Favorito"><svg><use href="#i-heart"/></svg></button>
${st2.o ? '<span class="own">LO TENGO</span>' : st2.w ? '<span class="wish">LO QUIERO</span>' : ''}
<div class="meta"><span class="kind">${esc(o.tl)}${o.rl ? ' · ' + esc(o.rl) : ''}</span><h3>${esc(o.name)}</h3>${price(o.p, o.reg)}</div>
</article>`;
}

function itemCard(it, extraBadge = '') {
  const st = col[it.id] || {};
  const inShop = S.shopIds.has(it.id);
  return `<article class="card t-${it.th}" data-i="${esc(it.id)}" tabindex="0" role="button" aria-label="${esc(it.n)}">
<div class="fx"></div><div class="fx2"></div>
<img class="art" src="${esc(it.img || it.imgL)}" alt="" loading="lazy" decoding="async" onerror="this.style.opacity=0">
<div class="badges">${inShop ? '<span class="bd shop">En tienda</span>' : ''}${extraBadge}</div>
<button class="fav${st.f ? ' on' : ''}" data-fav="${esc(it.id)}" aria-label="Favorito"><svg><use href="#i-heart"/></svg></button>
${st.o ? '<span class="own">LO TENGO</span>' : st.w ? '<span class="wish">LO QUIERO</span>' : ''}
<div class="meta"><span class="kind">${esc(it.tl || catLabel(it.c))}${(it.s || it.rl) ? ' · ' + esc(it.s || it.rl) : ''}</span><h3>${esc(it.n)}</h3>${lastSeenLine(it, inShop)}</div>
</article>`;
}

function lastSeen(it) {
  if (!it.h) return null;
  const ref = S.shopDay || utcDay(Date.now());
  const prior = it.h.filter(d => d < ref);
  return prior.length ? prior[prior.length - 1] : '';
}
function lastSeenLine(it, inShop) {
  if (inShop) return '';
  const l = lastSeen(it);
  if (l === null) return '';
  if (!l) return '<span class="out">Nunca en tienda</span>';
  const d = diffDays(l, S.shopDay || utcDay(Date.now()));
  return `<span class="out" title="Última vez en tienda: ${esc(fmtDay(l))}">↺ ${d <= 1 ? 'Ayer' : d < 60 ? `Hace ${d} días` : esc(fMonth.format(new Date(l + 'T12:00:00Z')))}</span>`;
}
function nextRotation(t) { const d = new Date(t); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)); }

async function loadShop() {
  if (S.busy) return; S.busy = true;
  let raw = null, src = '';
  try {
    const j = await getJSON(`${API}/v2/shop?language=es&responseFlags=4`);
    raw = j.data; src = 'api';
  } catch (e) {
    try { const j = await getJSON('data/shop-latest.json?t=' + Date.now(), { tries: 2 }); raw = j.data || j; src = 'mirror'; }
    catch { const c = await IDB.get('shop'); if (c) { raw = c.data; src = 'cache'; S.fetchedAt = c.t; } }
  }
  S.busy = false;
  if (!raw) {
    if (!S.raw) { $('#shopErr').innerHTML = '<div class="err">No se ha podido cargar la tienda y no hay ninguna guardada todavía. Comprueba la conexión; la app lo reintentará sola.</div>'; $('#shop').innerHTML = ''; }
    return;
  }
  if (src !== 'cache') { S.fetchedAt = Date.now(); if (!S.raw || S.raw.hash !== raw.hash) IDB.set('shop', { t: S.fetchedAt, data: raw }); }
  const changed = !S.raw || S.raw.hash !== raw.hash || S.shopSrc !== src;
  S.raw = raw; S.shopSrc = src; S.vbIcon = raw.vbuckIcon || '';
  if (changed) applyShop();
  else updateStatus();
}

function applyShop() {
  const { day, offers } = normShop(S.raw);
  S.shopDay = day; S.offers = offers;
  S.offerById = new Map(offers.map(o => [o.key, o]));
  S.shopIds = new Set(); for (const o of offers) { S.shopIds.add(o.id); for (const it of o.items) S.shopIds.add(it.id); }
  // memoria de precios y foto del día para comparar
  for (const o of offers) prices[o.id] = o.p;
  LS.set('prices', prices);
  const snaps = LS.get('snaps', {});
  snaps[day] = offers.map(o => ({ id: o.id, n: o.name, i: o.img, p: o.p, th: o.th, tl: o.tl }));
  const keep = Object.keys(snaps).sort().slice(-8); const ns = {}; for (const k of keep) ns[k] = snaps[k];
  LS.set('snaps', ns);
  buildShopFilters();
  renderShop();
  updateStatus();
  wishAlert();
  if (S.view === 'drops') renderDrops();
  if (S.view === 'calculadora') renderCalc();
  if (S.view === 'catalogo' && S.cat) renderCatalog(true);
  badgeNav();
}

function setStatus(kind, html) { $('#shopStatus').innerHTML = `<span class="dot ${kind}"></span>${html}`; }
function updateStatus() {
  if (!S.raw) return;
  const when = S.fetchedAt ? fmtDT(new Date(S.fetchedAt)) : '—';
  $('#shopDay').textContent = 'del ' + fLong.format(new Date(S.shopDay + 'T12:00:00Z'));
  $('#shopStatus').innerHTML = '';
  $('#shopErr').innerHTML = S.shopSrc === 'cache' ? `<div class="err">Sin conexión · tienda guardada el ${esc(when)}</div>` : '';
}

function buildShopFilters() {
  const cats = {}; for (const o of S.offers) cats[o.c] = (cats[o.c] || 0) + 1;
  const ord = c => c === 'canciones' || c === 'musica' ? 200 : (CAT_ORDER.indexOf(c) + 1 || 99);
  const keys = Object.keys(cats).sort((a, b) => ord(a) - ord(b));
  if (S.filt.cat !== 'all' && !cats[S.filt.cat]) S.filt.cat = 'all';
  $('#cats').innerHTML = `<button class="chip${S.filt.cat === 'all' ? ' on' : ''}" data-cat="all">Todo <i>${S.offers.length}</i></button>` +
    keys.map(k => `<button class="chip${S.filt.cat === k ? ' on' : ''}" data-cat="${esc(k)}">${esc(catLabel(k))} <i>${cats[k]}</i></button>`).join('');
  const rar = new Map(); for (const o of S.offers) if (o.rk) rar.set(o.rk, o.rl || o.rk);
  $('#fRar').innerHTML = '<option value="">Todas</option>' + [...rar].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([k, v]) => `<option value="${esc(k)}"${S.filt.rar === k ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const cols = new Set(S.offers.map(o => o.th).filter(isCollab));
  $('#fCol').innerHTML = '<option value="">Todas</option>' + [...cols].sort().map(k => `<option value="${k}"${S.filt.col === k ? ' selected' : ''}>${esc(THEMES[k])}</option>`).join('');
}

function filteredOffers() {
  const f = S.filt, q = norm(f.q).trim();
  let l = S.offers.filter(o =>
    (f.cat === 'all' || o.c === f.cat) && (!f.rar || o.rk === f.rar) && (!f.col || o.th === f.col) &&
    (!q || q.split(/\s+/).every(w => o.q.includes(w))) &&
    (!f.tg.has('new') || o.isNew) && (!f.tg.has('back') || (o.hk && !o.cont && !o.isNew)) &&
    (!f.tg.has('leave') || !!leaveLabel(o.out)) && (!f.tg.has('disc') || o.reg > o.p || (o.sep && o.sep > o.p)) &&
    (!f.wish || col[o.id]?.w || o.items.some(x => col[x.id]?.w)));
  const s = f.sort;
  if (s === 'az') l.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  else if (s === 'pa') l.sort((a, b) => a.p - b.p);
  else if (s === 'pd') l.sort((a, b) => b.p - a.p);
  else if (s === 'seen') l.sort((a, b) => (b.isNew ? -1 : b.away ?? -2) - (a.isNew ? -1 : a.away ?? -2));
  else if (s === 'recent') l.sort((a, b) => (a.cont ? 0 : a.isNew ? 1e6 : a.away ?? 1e6) - (b.cont ? 0 : b.isNew ? 1e6 : b.away ?? 1e6));
  return l;
}

function renderShop() {
  const all = S.offers;
  const nNew = all.filter(o => o.isNew).length, nBack = all.filter(o => o.hk && !o.cont && !o.isNew).length, nLeave = all.filter(o => leaveLabel(o.out) === 'Último día').length;
  const tg = S.filt.tg;
  const gone = goneToday();
  $('#shopStats').innerHTML = [
    ['all', all.length, 'artículos', 'var(--blue)'], ['new', nNew, 'nuevos', 'var(--yellow)'],
    ['back', nBack, 'regresan', 'var(--cyan)'], ['leave', nLeave, 'último día', 'var(--red)'],
    ...(gone ? [['gone', gone.length, 'se fueron', 'var(--mute)']] : [])
  ].filter(([k, n]) => k !== 'all' && n > 0).map(([k, n, l, c]) => `<button class="stat${tg.has(k) ? ' on' : ''}" data-st="${k}" style="--k:${c}"><i></i>${nf.format(n)} ${l}</button>`).join('');
  const l = filteredOffers();
  $('#count').innerHTML = l.length !== all.length ? `<b>${nf.format(l.length)}</b> de ${nf.format(all.length)}${S.filt.wish ? ' · tu lista de deseos' : ''}` : '';
  if (!l.length) { $('#shop').innerHTML = '<div class="empty"><b>Sin resultados</b>Prueba con otra búsqueda o quita filtros.</div>'; return; }
  let html = '';
  if (S.filt.sort === 'shop') {
    const isMusic = o => o.c === 'canciones' || o.c === 'musica';
    const music = l.filter(isMusic), rest = l.filter(o => !isMusic(o));
    const secs = new Map();
    for (const o of rest) { if (!secs.has(o.sec)) secs.set(o.sec, { i: o.secI, r: o.secR, f: o.ord, l: [] }); secs.get(o.sec).l.push(o); }
    for (const s of secs.values()) s.score = s.l.filter(o => isCollab(o.th)).length / s.l.length;
    const tier = s => s.score >= .5 ? 0 : s.score > 0 ? 1 : 2;
    const arr = [...secs].sort((a, b) => tier(a[1]) - tier(b[1]) || a[1].i - b[1].i || b[1].r - a[1].r || a[1].f - b[1].f);
    for (const [name, s] of arr) {
      s.l.sort((a, b) => isCollab(b.th) - isCollab(a.th) || b.sp - a.sp || a.ord - b.ord);
      html += `<div class="sec"><h2>${esc(name)}</h2><span>${s.l.length}</span></div><div class="grid">${s.l.map(o => cardHTML(o)).join('')}</div>`;
    }
    if (music.length) {
      const open = S.musicOpen || (S.filt.cat === 'canciones' || S.filt.cat === 'musica');
      html += `<details class="fold" id="musicFold"${open ? ' open' : ''}><summary><span>Música y canciones</span><b>${music.length}</b></summary>${open ? `<div class="grid">${music.map(o => cardHTML(o)).join('')}</div>` : ''}</details>`;
    }
  } else html = `<div class="grid" style="margin-top:14px">${l.map(o => cardHTML(o)).join('')}</div>`;
  $('#shop').innerHTML = html;
  const mf = $('#musicFold');
  if (mf) mf.addEventListener('toggle', () => { S.musicOpen = mf.open; if (mf.open && !mf.querySelector('.grid')) { const m = filteredOffers().filter(o => o.c === 'canciones' || o.c === 'musica'); mf.insertAdjacentHTML('beforeend', `<div class="grid">${m.map(o => cardHTML(o)).join('')}</div>`); } });
}

function goneToday() {
  const y = new Date(dayMs(S.shopDay) - 864e5).toISOString().slice(0, 10);
  const prev = LS.get('snaps', {})[y] || S.histYesterday;
  if (!prev) return null;
  const ids = new Set(S.offers.map(o => o.id));
  return (S.gone = prev.filter(x => !ids.has(x.id)));
}

async function loadYesterdayFromHistory() {
  if (!S.shopDay) return;
  const y = new Date(dayMs(S.shopDay) - 864e5).toISOString().slice(0, 10);
  if (LS.get('snaps', {})[y]) return;
  try { const j = await getJSON(`data/history/${y}.json`, { tries: 1 }); S.histYesterday = j.offers; renderShop(); } catch { }
}

/* animaciones solo en tarjetas visibles */
function observeCards() { }

/* ================= detalle ================= */
function openSheet(html, cls = '') {
  const l = $('#layer');
  l.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="box">${html}</div></div>`;
  document.body.style.overflow = 'hidden';
  const sh = $('.sheet', l);
  sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('[data-close]')) closeSheet(); });
  observeCards(sh);
  // deslizar hacia abajo para cerrar
  const box = $('.box', sh); let y0 = null, x0 = 0;
  box.addEventListener('touchstart', e => { y0 = box.scrollTop <= 0 && !e.target.closest('.slides') ? e.touches[0].clientY : null; x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchmove', e => { if (y0 == null) return; const dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0); if (dx > dy) return; if (dy > 0) box.style.transform = `translateY(${dy}px)`; }, { passive: true });
  box.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; box.style.transform = ''; if (dy > 120) closeSheet(); y0 = null; });
}
function closeSheet() { $('#layer').innerHTML = ''; document.body.style.overflow = ''; }
const grab = '<div class="grab"><span></span><button class="icon-btn" data-close aria-label="Cerrar"><svg><use href="#i-close"/></svg></button></div>';

function actionsHTML(id) {
  const s = col[id] || {};
  return `<div class="actions">
<button class="act fv${s.f ? ' on' : ''}" data-flag="f" data-id="${esc(id)}"><svg><use href="#i-heart"/></svg>Favorito</button>
<button class="act${s.w ? ' on' : ''}" data-flag="w" data-id="${esc(id)}"><svg><use href="#i-star"/></svg>Lo quiero</button>
<button class="act ao${s.o ? ' on' : ''}" data-flag="o" data-id="${esc(id)}"><svg><use href="#i-check"/></svg>Ya lo tengo</button></div>`;
}
function histHTML(h, day) {
  if (!h || !h.length) return '<p class="note">Sin apariciones registradas en la tienda.</p>';
  const list = [...h].reverse().slice(0, 24);
  return `<div class="tl">${list.map(d => `<span>${esc(fmtDay(d))}</span>`).join('')}</div>${h.length > 24 ? `<p class="note">Y ${h.length - 24} apariciones más.</p>` : ''}`;
}

function openOffer(o) {
  S.cur = { type: 'o', key: o.key };
  const rows = [['Sección', esc(o.sec)], ['Precio', price(o.p, o.reg)]];
  if (o.isB && o.sep) rows.push(['Por separado hoy', `${price(o.sep)}${o.sep > o.p ? ` · ahorras ${nf.format(o.sep - o.p)}` : ''}`]);
  if (o.reg > o.p) rows.push(['Descuento', `${nf.format(o.reg - o.p)} paVos (${Math.round((1 - o.p / o.reg) * 100)}%)`]);
  if (o.out && o.out.getFullYear() < 9000) rows.push(['Sale de la tienda', esc(fmtDT(o.out))]);
  if (o.hk) {
    if (o.first) rows.push(['Primera aparición', esc(fmtDay(o.first))]);
    rows.push(['Veces en la tienda', nf.format(o.times)]);
  }
  if (o.m.set) rows.push(['Colección', esc(o.m.set)]);
  if (o.m.intro) rows.push(['Introducido', esc(o.m.intro.replace(/^introducido en:\s*/i, ''))]);
  const c1 = hex(o.colors?.color1), c3 = hex(o.colors?.color3);
  const st = RARITY_THEME[o.th] && c1 ? ` style="--a:${c1};--b:${c3 || '#0b0b1a'}"` : '';
  openSheet(`${grab}
${heroHTML(o.th, st, (() => { const g = galleryList(o.isB ? null : o.m, o.gal); return g.length ? g : [['', o.img]]; })())}
<div class="pad">
<div class="badges" style="position:static;margin-bottom:8px">${badges(o)}${isCollab(o.th) ? `<span class="bd">${esc(THEMES[o.th])}</span>` : ''}</div>
<h2 class="dtitle">${esc(o.name)}</h2><p class="dsub">${esc(o.tl)}${o.rl ? ' · ' + esc(o.rl) : ''}</p>
${o.hk ? `<p class="seen">${o.isNew ? '<b>Primera vez en la tienda</b>' : o.cont ? 'Ya estaba ayer en la tienda' : `Última vez en tienda: <b>${esc(fmtDay(o.last))}</b> · hace ${plural(o.away, 'día', 'días')}`}</p>` : ''}
${!o.isB && o.m.d ? `<p class="desc">${esc(o.m.d)}</p>` : ''}
${actionsHTML(o.id)}
<div class="two"><button class="wide" data-calc="${esc(o.key)}">${S.calcSel?.includes(o.key) ? 'Quitar de la calculadora' : 'A la calculadora'}</button><button class="wide ghost" data-shareo="${esc(o.key)}">Compartir</button></div>
${mediaHTML(o.isB ? null : o.m, [])}
<div class="kv">${rows.map(([a, b]) => `<div>${a}</div><div>${b}</div>`).join('')}</div>
${o.items.length > 1 ? `<div class="h3">Incluye ${o.items.length} objetos</div><div class="mini">${o.items.map(it => itemCard(it)).join('')}</div>` : ''}
${o.hk ? `<div class="h3">Historial en la tienda</div>${histHTML(o.items.find(x => x.h && x.h.length)?.h)}` : ''}
${o.m.v && !o.isB ? stylesHTML(o.m.v) : ''}
</div>`);
  S.sheetItems = new Map(o.items.map(x => [x.id, x]));
  bindSlides();
}
function galleryList(it, extra = []) {
  const seen = new Set(), out = [];
  const add = (l, u) => { if (u && !seen.has(u)) { seen.add(u); out.push([l, u]); } };
  for (const [l, u] of extra) add(l, u);
  if (it) {
    const big = it.imgL && it.imgL !== it.img;
    add(it.t === 'outfit' ? 'Cuerpo entero' : 'Imagen', it.imgL);
    if (big) add(it.t === 'outfit' ? 'Primer plano' : 'Icono', it.img);
    add('Versión LEGO', it.lg); add('Versión Fall Guys', it.bn);
  }
  return out;
}
function heroHTML(th, style, gal) {
  const multi = gal.length > 1;
  return `<div class="hero card t-${th} on"${style}><div class="fx"></div><div class="fx2"></div>
<div class="slides">${gal.map(([l, u], i) => `<div class="slide"><img class="sart" src="${esc(u)}" alt="" ${i ? 'loading="lazy"' : ''} onerror="this.parentNode.remove()">${multi ? `<span class="slab">${esc(l)}</span>` : ''}</div>`).join('')}</div>
<div class="shine"></div>
${multi ? `<button class="sl-nav prev" data-sl="-1" aria-label="Imagen anterior">‹</button><button class="sl-nav next" data-sl="1" aria-label="Imagen siguiente">›</button><div class="dots">${gal.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}</div>`;
}
function bindSlides() {
  const sl = $('.sheet .slides'); if (!sl) return;
  sl.addEventListener('scroll', () => { const i = Math.round(sl.scrollLeft / sl.clientWidth); $$('.sheet .dots i').forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
}
function mediaHTML(it, gal) {
  let h = '';
  if (it && it.vid) h += `<div class="h3">Vídeo oficial</div><button class="vid" data-vid="${esc(it.vid)}" aria-label="Reproducir vídeo"><img src="https://i.ytimg.com/vi/${encodeURIComponent(it.vid)}/hqdefault.jpg" alt="" loading="lazy"><span class="pl">▶</span></button>`;
  return h;
}
function stylesHTML(v) {
  return `<div class="h3">Estilos y variantes</div>${v.map(g => `<p class="note">${esc(g.c)}</p><div class="styles">${g.o.map(x => `<figure><img src="${esc(x.i)}" alt="" loading="lazy">${esc(x.n)}</figure>`).join('')}</div>`).join('')}`;
}

function openItem(it) {
  S.cur = { type: 'i', id: it.id };
  const inShop = S.offers.find(o => o.id === it.id || o.items.some(x => x.id === it.id));
  const h = it.h || [];
  const today = utcDay(Date.now());
  const prior = h.filter(d => d < (S.shopDay || today));
  const rows = [['Tipo', esc(it.tl || catLabel(it.c))]];
  if (it.s || it.rl) rows.push(['Rareza o serie', esc(it.s || it.rl)]);
  if (it.set) rows.push(['Colección', esc(it.set)]);
  if (it.intro) rows.push(['Introducido', esc(it.intro.replace(/^introducido en:\s*/i, ''))]);
  if (it.added) rows.push(['Añadido a los archivos', esc(fmtDay(it.added))]);
  rows.push(['En la tienda ahora', inShop ? `Sí · ${price(inShop.p, inShop.reg)}` : 'No']);
  if (h.length) {
    rows.push(['Primera aparición', esc(fmtDay(h[0]))]);
    if (prior.length) rows.push(['Última aparición', `${esc(fmtDay(prior[prior.length - 1]))} · hace ${plural(diffDays(prior[prior.length - 1], today), 'día', 'días')}`]);
    rows.push(['Veces en la tienda', nf.format(h.length)]);
  }
  const lp = prices[it.id] ?? col[it.id]?.p;
  if (!inShop && lp != null) rows.push(['Último precio visto', price(lp)]);
  openSheet(`${grab}
${heroHTML(it.th, '', (() => { const g = galleryList(it); return g.length ? g : [['', it.imgL || it.img]]; })())}
<div class="pad">
<div class="badges" style="position:static;margin-bottom:8px">${inShop ? '<span class="bd shop">En la tienda hoy</span>' : ''}${isCollab(it.th) ? `<span class="bd">${esc(THEMES[it.th])}</span>` : ''}</div>
<h2 class="dtitle">${esc(it.n)}</h2><p class="dsub">${esc(it.tl || catLabel(it.c))}${(it.s || it.rl) ? ' · ' + esc(it.s || it.rl) : ''}</p>
${!inShop && h.length ? `<p class="seen">${prior.length ? `Última vez en tienda: <b>${esc(fmtDay(prior[prior.length - 1]))}</b> · hace ${plural(diffDays(prior[prior.length - 1], S.shopDay || today), 'día', 'días')}` : 'Nunca ha estado en la tienda'}</p>` : ''}
${it.d ? `<p class="desc">${esc(it.d)}</p>` : ''}
${actionsHTML(it.id)}
${inShop ? `<button class="wide ghost" data-goto="${esc(inShop.key)}">Ver en la tienda</button>` : ''}
${mediaHTML(it, [])}
<div class="kv">${rows.map(([a, b]) => `<div>${a}</div><div>${b}</div>`).join('')}</div>
<div class="h3">Historial en la tienda</div>${histHTML(h)}
${it.v ? stylesHTML(it.v) : ''}
</div>`);
  S.sheetItems = new Map([[it.id, it]]);
  bindSlides();
  if (it.k === 'br' && !it.v && !it.vTried && it.id) {
    it.vTried = true;
    getJSON(`${API}/v2/cosmetics/br/${encodeURIComponent(it.id)}?language=es`, { tries: 1, timeout: 12000 }).then(j => {
      const full = slim(j.data || {}, 'br');
      if (full.v && S.cur?.id === it.id) { it.v = full.v; $('.sheet .pad')?.insertAdjacentHTML('beforeend', stylesHTML(full.v)); }
    }).catch(() => { });
  }
}

function findItem(id) {
  if (S.sheetItems?.has(id)) return S.sheetItems.get(id);
  for (const o of S.offers) for (const x of o.items) if (x.id === id) return x;
  return S.catMap?.get(id) || null;
}

/* ================= colección ================= */
function metaFor(id) {
  const o = S.offers.find(x => x.id === id);
  if (o) return { n: o.name, i: o.img, p: o.p, t: o.tl, th: o.th, c: o.c };
  const it = findItem(id);
  if (it) return { n: it.n, i: it.imgL || it.img, p: prices[id], t: it.tl || catLabel(it.c), th: it.th, c: it.c };
  return {};
}
function toggleFlag(id, flag) {
  const cur = col[id] || {};
  const m = metaFor(id);
  const next = { ...cur, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)) };
  next[flag] = !cur[flag];
  if (flag === 'o' && next.o) next.w = false;
  if (flag === 'w' && next.w) next.o = false;
  if (!next.f && !next.w && !next.o) delete col[id]; else col[id] = next;
  saveCol();
  const on = !!col[id]?.[flag];
  toast({ f: on ? 'Añadido a favoritos' : 'Quitado de favoritos', w: on ? 'Añadido a «Lo quiero»' : 'Quitado de «Lo quiero»', o: on ? 'Marcado como «Ya lo tengo»' : 'Desmarcado' }[flag]);
  refreshMarks();
  badgeNav();
  return on;
}
function refreshMarks() {
  $$('[data-fav]').forEach(b => b.classList.toggle('on', !!col[b.dataset.fav]?.f));
  $$('.act[data-flag]').forEach(b => b.classList.toggle('on', !!col[b.dataset.id]?.[b.dataset.flag]));
  $$('.card').forEach(c => {
    const id = c.dataset.i || S.offerById.get(c.dataset.o)?.id; if (!id) return;
    c.querySelector('.own,.wish')?.remove();
    const s = col[id]; if (!s) return;
    if (s.o || s.w) c.querySelector('.fav').insertAdjacentHTML('afterend', s.o ? '<span class="own">LO TENGO</span>' : '<span class="wish">LO QUIERO</span>');
  });
  if (S.view === 'favoritos') renderFavs();
}
function badgeNav() {
  const n = Object.keys(col).filter(id => col[id].w && S.shopIds.has(id)).length;
  const a = $('#nav a[data-v="favoritos"]'); a.querySelector('.n')?.remove();
  if (n) a.insertAdjacentHTML('beforeend', `<span class="n">${n}</span>`);
}

function wishAlert() {
  const hits = Object.keys(col).filter(id => col[id].w && S.shopIds.has(id));
  $('#wishBanner').innerHTML = hits.length ? `<div class="banner" data-wish><svg width="28" height="28" style="color:var(--pink);flex:none"><use href="#i-bell"/></svg><div><b>${hits.length === 1 ? `¡${esc(col[hits[0]].n || 'Un artículo')} está en la tienda!` : `${hits.length} artículos de tu lista están hoy en la tienda`}</b><span>Toca para verlos</span></div></div>` : '';
  if (!hits.length) return;
  const key = S.shopDay + ':' + hits.join(',');
  if (LS.get('notified', '') === key) return;
  try {
    if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then(r => r.showNotification('FN Hub · tu lista de deseos', {
        body: hits.length === 1 ? `${col[hits[0]].n} ha vuelto a la tienda.` : `${hits.length} artículos que quieres están hoy en la tienda.`,
        icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'wish-' + S.shopDay
      })).catch(() => { });
      LS.set('notified', key);
    }
  } catch { }
}

function renderFavs() {
  const f = S.favTab || 'w';
  $$('#favSeg button').forEach(b => b.classList.toggle('on', b.dataset.f === f));
  const ids = Object.keys(col).filter(id => col[id][f]);
  let head = '';
  if (f === 'w') {
    let tot = 0, unk = 0, inShop = 0, shopCost = 0;
    for (const id of ids) {
      const live = S.offers.find(o => o.id === id);
      const p = live ? live.p : (prices[id] ?? col[id].p);
      if (typeof p === 'number') tot += p; else unk++;
      if (live) { inShop++; shopCost += live.p; }
    }
    head = `<div class="panel"><div class="total"><div><p style="margin:0">Coste total estimado</p><div class="big">${vb}${nf.format(tot)}</div></div>
<div style="text-align:right"><p style="margin:0">${plural(ids.length, 'artículo', 'artículos')}${unk ? ` · ${unk} sin precio conocido` : ''}</p>
${inShop ? `<p style="margin:4px 0 0;color:var(--green);font-weight:700">${inShop} en la tienda hoy · ${nf.format(shopCost)} paVos</p>` : ''}</div></div>
<button class="wide ghost" data-goto-view="calculadora" style="margin-top:10px">Abrir la calculadora</button></div>`;
  }
  if (f === 'o' && ids.length) {
    let tot = 0, known = 0; const byCat = {};
    for (const id of ids) {
      const p = S.offers.find(o => o.id === id)?.p ?? prices[id] ?? col[id].p;
      const c = col[id].c || findItem(id)?.c || 'otros';
      byCat[c] = byCat[c] || { n: 0, v: 0 }; byCat[c].n++;
      if (typeof p === 'number') { tot += p; known++; byCat[c].v += p; }
    }
    const cats = Object.entries(byCat).sort((a, b) => b[1].v - a[1].v || b[1].n - a[1].n);
    head = `<div class="panel"><div class="total"><div><p style="margin:0">Valor de tu taquilla</p><div class="big">${vb}${nf.format(tot)}</div></div>
<div style="text-align:right"><p style="margin:0">${plural(ids.length, 'cosmético', 'cosméticos')}</p><p style="margin:4px 0 0">${known === ids.length ? 'Todos con precio' : `${nf.format(ids.length - known)} sin precio conocido`}</p></div></div>
<div class="rows" style="margin-top:12px">${cats.map(([c, v]) => `<div class="row"><div class="tx"><b>${esc(catLabel(c))}</b><small>${plural(v.n, 'objeto', 'objetos')}</small></div><span class="pr">${v.v ? vb + nf.format(v.v) : '—'}</span></div>`).join('')}</div>
</div>`;
  }
  if (!ids.length) {
    $('#favs').innerHTML = head + `<div class="empty"><b>${{ w: 'Tu lista de deseos está vacía', f: 'Sin favoritos', o: 'Nada marcado todavía' }[f]}</b>Abre cualquier cosmético de la tienda o del catálogo y pulsa ${{ w: '«Lo quiero»', f: 'el corazón', o: '«Ya lo tengo»' }[f]}.</div>`;
    return;
  }
  ids.sort((a, b) => (S.shopIds.has(b) - S.shopIds.has(a)) || String(col[a].n).localeCompare(String(col[b].n), 'es'));
  $('#favs').innerHTML = head + `<div class="grid sm">${ids.map(id => {
    const s = col[id], it = findItem(id);
    const card = it || { id, n: s.n || id, img: s.i, imgL: s.i, tl: s.t, th: s.th || 'common', c: s.c };
    const p = S.offers.find(o => o.id === id)?.p ?? prices[id] ?? s.p;
    return itemCard(card, typeof p === 'number' && f === 'w' ? `<span class="bd">${nf.format(p)} paVos</span>` : '');
  }).join('')}</div>`;
  observeCards($('#favs'));
}

/* ================= catálogo ================= */
function slimCatalog(d) {
  const out = [];
  for (const x of d.br || []) out.push(slim(x, 'br'));
  for (const x of d.tracks || []) out.push(slim(x, 'track'));
  for (const x of d.instruments || []) out.push(slim(x, 'instrument'));
  for (const x of d.cars || []) out.push(slim(x, 'car'));
  for (const x of d.legoKits || []) out.push(slim(x, 'legokit'));
  return out;
}
async function loadCatalog() {
  if (S.cat || S.catLoading) return; S.catLoading = true;
  $('#catalog').innerHTML = `<div class="panel"><b>Cargando el catálogo completo…</b><div class="progress"><i id="cp"></i></div><p id="cpt">Conectando</p></div><div class="grid sm">${'<div class="skel"></div>'.repeat(12)}</div>`;
  const prog = n => { const t = $('#cpt'); if (t) t.textContent = `${(n / 1048576).toFixed(1)} MB recibidos`; const p = $('#cp'); if (p) p.style.width = Math.min(95, n / 1048576 * 3) + '%'; };
  let items = null, date = 0, src = '';
  const c = await IDB.get('catalog');
  if (c && Date.now() - c.t < 20 * 3600e3) { items = c.items; date = c.t; src = 'cache'; }
  if (!items) {
    try { const j = await getJSON('data/catalog.json?d=' + utcDay(Date.now()), { tries: 1, timeout: 90000, progress: prog }); items = j.items.map(x => { x.c = catOf(x); x.th = themeOf(x); return x; }); date = Date.parse(j.date) || Date.now(); src = 'mirror'; }
    catch {
      try { const j = await getJSON(`${API}/v2/cosmetics?language=es&responseFlags=4`, { tries: 2, timeout: 180000, progress: prog }); items = slimCatalog(j.data); date = Date.now(); src = 'api'; }
      catch { if (c) { items = c.items; date = c.t; src = 'cache'; } }
    }
    if (items && src !== 'cache') IDB.set('catalog', { t: date, items });
  }
  S.catLoading = false;
  if (!items) { $('#catalog').innerHTML = '<div class="err">No se ha podido descargar el catálogo. Se reintentará al volver a abrir esta pestaña.</div>'; return; }
  for (const x of items) if (x.c && x.c.startsWith('x-')) dynCat[x.c] = x.tl || 'Otros';
  S.cat = items; S.catMap = new Map(items.map(x => [x.id, x]));
  $('#catStatus').textContent = '';
  buildCatFilters(); renderCatalog(true);
}
function buildCatFilters() {
  const cats = {}; for (const x of S.cat) cats[x.c] = (cats[x.c] || 0) + 1;
  const keys = Object.keys(cats).sort((a, b) => (CAT_ORDER.indexOf(a) + 1 || 99) - (CAT_ORDER.indexOf(b) + 1 || 99));
  $('#ccats').innerHTML = `<button class="chip${S.cfilt.cat === 'all' ? ' on' : ''}" data-ccat="all">Todo <i>${nf.format(S.cat.length)}</i></button>` +
    keys.map(k => `<button class="chip${S.cfilt.cat === k ? ' on' : ''}" data-ccat="${esc(k)}">${esc(catLabel(k))} <i>${nf.format(cats[k])}</i></button>`).join('');
  const rar = new Map(); for (const x of S.cat) { const k = x.sb || x.r; if (k) rar.set(k, x.s || x.rl || k); }
  $('#cRar').innerHTML = '<option value="">Todas</option>' + [...rar].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
  const cols = new Set(S.cat.map(x => x.th).filter(isCollab));
  $('#cCol').innerHTML = '<option value="">Todas</option>' + [...cols].sort().map(k => `<option value="${k}">${esc(THEMES[k])}</option>`).join('');
}
function renderCatalog(reset) {
  if (!S.cat) return;
  if (reset) {
    const f = S.cfilt, q = norm(f.q).trim(), ws = q ? q.split(/\s+/) : [];
    let l = S.cat.filter(x => (f.cat === 'all' || x.c === f.cat) && (!f.rar || (x.sb || x.r) === f.rar) && (!f.col || x.th === f.col) &&
      (!f.tg.has('inshop') || S.shopIds.has(x.id)) && (!f.tg.has('never') || !(x.h && x.h.length)) &&
      (!ws.length || ws.every(w => (x._q || (x._q = norm(x.n + ' ' + x.set + ' ' + x.s + ' ' + x.tl))).includes(w))));
    const lastOf = x => x.h && x.h.length ? x.h[x.h.length - 1] : '';
    if (f.sort === 'az') l.sort((a, b) => a.n.localeCompare(b.n, 'es'));
    else if (f.sort === 'last') l.sort((a, b) => lastOf(b).localeCompare(lastOf(a)));
    else if (f.sort === 'away') l = l.filter(x => lastOf(x)).sort((a, b) => lastOf(a).localeCompare(lastOf(b)));
    else if (f.sort === 'times') l.sort((a, b) => (b.h?.length || 0) - (a.h?.length || 0));
    else l.sort((a, b) => (b.added || '').localeCompare(a.added || ''));
    S.clist = l; S.cshown = 0;
    $('#ccount').innerHTML = l.length !== S.cat.length ? `<b>${nf.format(l.length)}</b> de ${nf.format(S.cat.length)}` : '';
    $('#catalog').innerHTML = l.length ? '<div class="grid sm" id="cgrid"></div><div id="csent" style="height:1px"></div>' : '<div class="empty"><b>Sin resultados</b>Prueba con otra búsqueda o quita filtros.</div>';
  }
  const g = $('#cgrid'); if (!g) return;
  const next = S.clist.slice(S.cshown, S.cshown + 72);
  g.insertAdjacentHTML('beforeend', next.map(x => itemCard(x)).join(''));
  S.cshown += next.length;
  observeCards(g);
  if (catIO && $('#csent')) { catIO.disconnect(); if (S.cshown < S.clist.length) catIO.observe($('#csent')); }
}
const catIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) renderCatalog(false); }, { rootMargin: '900px' }) : null;

/* ================= drops ================= */
const fmtLeft = ms => { const m = Math.max(0, Math.floor(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24, mi = m % 60; return d ? `${d} d ${h} h` : h ? `${h} h ${mi} min` : `${mi} min`; };
async function loadDrops() {
  if (S.drops && Date.now() - S.dropsAt < 15 * 60e3) return;
  try { const j = await getJSON('data/drops.json?t=' + Date.now(), { tries: 2 }); S.drops = j.items || []; S.dropsUpd = j.updated; LS.set('drops', j); }
  catch { const c = LS.get('drops', null); S.drops = c?.items || []; S.dropsUpd = c?.updated; }
  S.dropsAt = Date.now();
  for (const d of S.drops) if (d.search && !d.img) {
    getJSON(`${API}/v2/cosmetics/br/search?name=${encodeURIComponent(d.search)}&searchLanguage=en&language=es`, { tries: 1, timeout: 10000 })
      .then(j => { const x = j.data; if (x) { d.img = x.images?.featured || x.images?.icon; d.item = slim(x, 'br'); if (S.view === 'drops') renderDrops(); dropBanner(); } }).catch(() => { });
  }
  dropBanner();
}
const dropState = d => { const now = Date.now(), a = Date.parse(d.start), b = Date.parse(d.end); return b <= now ? 'end' : a > now ? 'soon' : 'live'; };
const DTYPE = { twitch: 'Twitch Drop', event: 'Recompensa de evento', code: 'Código oficial', free: 'Gratis', quest: 'Misiones' };
function dropCard(d) {
  const st = dropState(d);
  return `<article class="drop${st === 'live' ? ' live' : ''}">
<div class="dimg t-${d.item?.th || 'epic'}">${d.img ? `<img src="${esc(d.img)}" alt="" loading="lazy">` : '<svg><use href="#i-gift"/></svg>'}</div>
<div class="dtx"><div class="badges" style="position:static;margin-bottom:6px"><span class="bd ${st === 'live' ? 'shop' : 'ok'}">${st === 'live' ? '● Activo' : 'Próximamente'}</span><span class="bd">${esc(DTYPE[d.type] || 'Recompensa')}</span></div>
<h3>${esc(d.title)}</h3><p class="dsub" style="margin:2px 0 8px">${esc(d.reward || '')}</p>
<div class="cdw"><span>${st === 'live' ? 'Termina en' : 'Empieza en'}</span><b data-end="${esc(st === 'live' ? d.end : d.start)}">${fmtLeft(Date.parse(st === 'live' ? d.end : d.start) - Date.now())}</b></div>
<p class="note">${st === 'live' ? 'Hasta el' : 'Desde el'} ${esc(fmtDT(new Date(st === 'live' ? d.end : d.start)))} (hora de España)${st !== 'live' ? ` · hasta el ${esc(fmtDT(new Date(d.end)))}` : ''}</p>
${d.req ? `<p style="margin:10px 0 0"><b>Requisito:</b> ${esc(d.req)}</p>` : ''}
${d.steps ? `<ol class="steps">${d.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
${d.code ? `<p><b>Código:</b> <code>${esc(d.code)}</code></p>` : ''}
<div class="dl">${(d.links || []).map(([l, u]) => `<a class="chip" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('')}</div>
</div></article>`;
}
function dropBanner() {
  const live = (S.drops || []).filter(d => dropState(d) === 'live');
  const el = $('#dropBanner'); if (!el) return;
  el.innerHTML = live.length ? `<a class="banner drop-b" href="#drops"><svg width="28" height="28" style="color:var(--yellow);flex:none"><use href="#i-gift"/></svg><div><b>${live.length === 1 ? `Gratis: ${esc(live[0].title)}` : `${live.length} recompensas gratis activas`}</b><span>Termina en <b data-end="${esc(live[0].end)}" style="display:inline">${fmtLeft(Date.parse(live[0].end) - Date.now())}</b></span></div></a>` : '';
}
const REWARD_RE = /gratis|gratuit|recompensa|drop|reclama|desbloquea|regalo|codigo|mision|evento|torneo|consigue/;
function renderDrops() {
  const free = S.offers.filter(o => o.p === 0);
  const newsHits = (S.news || []).filter(n => REWARD_RE.test(norm(n.title + ' ' + n.body)));
  const links = [
    ['i-twitch', 'Twitch Drops activos', 'Campañas vigentes de Fortnite en Twitch, con fechas y requisitos', 'https://www.twitch.tv/drops/campaigns'],
    ['i-gift', 'Reclamar tus drops', 'Inventario de Twitch donde se reclaman las recompensas ganadas', 'https://www.twitch.tv/drops/inventory'],
    ['i-link', 'Vincular Twitch con Epic', 'Necesario para que los drops lleguen a tu cuenta de Fortnite', 'https://www.epicgames.com/account/connections'],
    ['i-key', 'Canjear un código', 'Página oficial de Fortnite para códigos promocionales y tarjetas', 'https://www.fortnite.com/redeem']
  ];
  const ds = (S.drops || []).filter(d => dropState(d) !== 'end').sort((a, b) => (dropState(a) === 'live' ? 0 : 1) - (dropState(b) === 'live' ? 0 : 1) || Date.parse(a.end) - Date.parse(b.end));
  $('#drops').innerHTML = `
<div class="panel"><h2>Drops y recompensas</h2>${S.drops == null ? '<p>Cargando…</p>' : ds.length ? `<div class="drops">${ds.map(dropCard).join('')}</div>` : '<p>Ahora mismo no hay ningún Twitch Drop, código ni recompensa gratuita confirmada en vigor.</p>'}
</div>
<div class="panel"><h2>Gratis en la tienda hoy</h2>${free.length ? `<p>${plural(free.length, 'artículo gratuito', 'artículos gratuitos')} ahora mismo. Se reclaman desde la tienda del juego.</p><div class="grid" style="margin-top:12px">${free.map(o => cardHTML(o)).join('')}</div>` : '<p>Hoy no hay ningún artículo gratuito en la tienda. Esta sección se actualiza sola en cada rotación.</p>'}</div>
<div class="panel"><h2>Recompensas en noticias oficiales</h2>${newsHits.length ? `<div class="news" style="margin-top:12px">${newsHits.map(newsCard).join('')}</div>` : '<p>Las noticias oficiales del juego no anuncian ahora mismo recompensas, misiones especiales ni eventos con premio.</p>'}</div>
<div class="panel"><h2>Reclamar y vincular</h2><div class="links" style="margin-top:12px">${links.map(([i, t, d, u]) => `<a class="lk" href="${u}" target="_blank" rel="noopener"><span class="ic"><svg><use href="#${i}"/></svg></span><span><b>${t}</b><span>${d}</span></span></a>`).join('')}</div>
</div>`;
  observeCards($('#drops'));
}

/* ================= noticias ================= */
function newsCard(n) {
  return `<article class="nw">${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="bd ok">✓ Oficial</span><div><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></div></article>`;
}
async function loadNews() {
  if (S.news) return;
  try {
    const j = await getJSON(`${API}/v2/news/br?language=es`);
    const d = j.data || {};
    S.news = (d.motds || []).filter(m => !m.hidden).sort((a, b) => (b.sortingPriority || 0) - (a.sortingPriority || 0)).map(m => ({ title: m.title, body: m.body, image: m.image || m.tileImage }));
    if (!S.news.length && d.messages) S.news = d.messages.map(m => ({ title: m.title, body: m.body, image: m.image }));
    S.newsDate = d.date;
    IDB.set('news', { t: Date.now(), news: S.news, date: d.date });
  } catch { const c = await IDB.get('news'); S.news = c?.news || []; S.newsDate = c?.date; S.newsCached = !!c; }
}
async function loadLeaks() {
  if (S.leaks) return;
  try {
    const j = await getJSON(`${API}/v2/cosmetics/new?language=es&responseFlags=4`);
    const d = j.data || {}, it = d.items || {};
    const list = [
      ...(it.br || []).map(x => slim(x, 'br')), ...(it.tracks || []).map(x => slim(x, 'track')),
      ...(it.instruments || []).map(x => slim(x, 'instrument')), ...(it.cars || []).map(x => slim(x, 'car')), ...(it.legoKits || []).map(x => slim(x, 'legokit'))
    ].filter(x => !(x.h && x.h.length));
    S.leaks = { build: d.build, date: d.date, list };
  } catch { S.leaks = { err: true, list: [] }; }
}
async function loadStatus() {
  try {
    const j = await getJSON(STATUS_API, { tries: 2, timeout: 12000 });
    const grp = (j.components || []).find(c => /fortnite/i.test(c.name) && c.group);
    const comps = (j.components || []).filter(c => grp ? c.group_id === grp.id : /fortnite/i.test(c.name));
    const incs = (j.incidents || []).filter(i => /fortnite/i.test(i.name + ' ' + (i.components || []).map(c => c.name).join(' ')) || (grp && (i.components || []).some(c => c.group_id === grp.id)));
    S.status = { comps, incs, maint: j.scheduled_maintenances || [], at: Date.now() };
  } catch { S.status = { err: true }; }
}
const ST = { operational: ['Operativo', ''], degraded_performance: ['Rendimiento reducido', 'warn'], partial_outage: ['Caída parcial', 'err'], major_outage: ['Caída total', 'err'], under_maintenance: ['Mantenimiento', 'warn'] };
async function renderNews() {
  const tab = S.newsTab || 'off';
  $$('#newsSeg button').forEach(b => b.classList.toggle('on', b.dataset.n === tab));
  const box = $('#news');
  if (tab === 'off') {
    if (!S.news) { box.innerHTML = '<div class="news">' + '<div class="skel" style="aspect-ratio:16/12"></div>'.repeat(3) + '</div>'; await loadNews(); if ((S.newsTab || 'off') !== 'off') return; }
    box.innerHTML = (S.newsCached ? '<div class="err">Sin conexión: se muestran las últimas noticias guardadas.</div>' : '') +
      (S.news.length ? `<div class="news">${S.news.map(newsCard).join('')}</div>` : '<div class="empty"><b>Sin noticias</b>Epic no tiene noticias activas en el juego ahora mismo.</div>');
  } else if (tab === 'leak') {
    if (!S.leaks) { box.innerHTML = `<div class="grid sm">${'<div class="skel"></div>'.repeat(9)}</div>`; await loadLeaks(); if (S.newsTab !== 'leak') return; }
    const L = S.leaks;
    if (L.err) { box.innerHTML = '<div class="err">No se han podido cargar las filtraciones ahora mismo.</div>'; return; }
    const sets = {}; for (const x of L.list) if (x.set) sets[x.set] = (sets[x.set] || 0) + 1;
    const cols = {}; for (const x of L.list) if (isCollab(x.th)) cols[x.th] = (cols[x.th] || 0) + 1;
    box.innerHTML = `<div class="panel" style="border-color:rgba(255,214,10,.45);background:rgba(255,214,10,.06)"><span class="bd leak">FILTRACIÓN</span>
<h2 style="margin-top:10px">En los archivos del juego</h2><p>Aún no han salido en la tienda${L.build ? ` · versión ${esc(String(L.build).replace(/^\+\+Fortnite\+Release-/, '').replace(/-CL-.*$/, ''))}` : ''}. Sin confirmar por Epic.</p>
${Object.keys(cols).length ? `<p style="margin-top:10px"><b style="color:#fff">Posibles colaboraciones:</b> ${Object.entries(cols).map(([k, n]) => `${esc(THEMES[k])} (${n})`).join(' · ')}</p>` : ''}
${Object.keys(sets).length ? `<div class="tl" style="margin-top:10px">${Object.entries(sets).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([s, n]) => `<span>${esc(s)} · ${n}</span>`).join('')}</div>` : ''}</div>
${L.list.length ? `<div class="grid sm">${L.list.map(x => itemCard(x, '<span class="bd leak">FILTRADO</span>')).join('')}</div>` : '<div class="empty"><b>Nada pendiente</b>Todo lo añadido en la última actualización ya ha salido en la tienda.</div>'}
`;
    S.sheetItems = new Map(L.list.map(x => [x.id, x]));
    S.leakMap = S.sheetItems;
    observeCards(box);
  } else {
    box.innerHTML = '<div class="panel"><p>Comprobando servidores…</p></div>';
    await loadStatus(); if (S.newsTab !== 'srv') return;
    const s = S.status;
    if (s.err) { box.innerHTML = '<div class="err">No se ha podido consultar el estado ahora mismo.</div><a class="lk" href="https://status.epicgames.com" target="_blank" rel="noopener"><span class="ic"><svg><use href="#i-server"/></svg></span><span><b>Estado de Epic Games</b><span>status.epicgames.com</span></span></a>'; return; }
    const allOk = s.comps.every(c => c.status === 'operational');
    box.innerHTML = `<div class="panel"><h2>${allOk ? 'Todo funciona' : 'Hay incidencias'}</h2><p>Estado oficial de los servicios de Fortnite · ${esc(fmtDT(new Date(s.at)))}</p>
<div class="rows status-list" style="margin-top:12px">${s.comps.map(c => { const [t, k] = ST[c.status] || [c.status, 'warn']; return `<div class="row"><b>${esc(c.name)}</b><span class="status"><span class="dot ${k}"></span>${esc(t)}</span></div>`; }).join('')}</div></div>
${s.incs.length ? `<div class="panel"><h2>Incidencias abiertas</h2>${s.incs.map(i => `<p><b style="color:#fff">${esc(i.name)}</b><br>${esc(i.incident_updates?.[0]?.body || '')}</p>`).join('')}</div>` : ''}
<a class="lk" href="https://status.epicgames.com" target="_blank" rel="noopener"><span class="ic"><svg><use href="#i-server"/></svg></span><span><b>Página oficial de estado</b><span>status.epicgames.com</span></span></a>`;
  }
}

/* ================= calculadora ================= */
S.calcSel = (() => { const c = LS.get('calc', null); return c && c.day === utcDay(Date.now()) ? c.sel : []; })();
const saveCalc = () => LS.set('calc', { day: S.shopDay || utcDay(Date.now()), sel: S.calcSel });
function bestCombo(items, budget) {
  // mochila 0/1: el mayor gasto posible sin pasarse
  const U = 50, W = Math.floor(budget / U), n = items.length;
  if (!n || W <= 0) return [];
  const w = items.map(o => Math.ceil(o.p / U));
  const dp = new Int32Array(W + 1).fill(-1); dp[0] = 0;
  const take = new Uint8Array((n) * (W + 1));
  for (let i = 0; i < n; i++) for (let c = W; c >= w[i]; c--) if (dp[c - w[i]] >= 0 && dp[c - w[i]] + w[i] > dp[c]) { dp[c] = dp[c - w[i]] + w[i]; take[i * (W + 1) + c] = 1; }
  let c = 0; for (let x = W; x >= 0; x--) if (dp[x] >= 0) { c = x; break; }
  // reconstrucción
  const res = []; let cc = c;
  for (let i = n - 1; i >= 0 && cc > 0; i--) if (take[i * (W + 1) + cc]) {
    res.push(items[i]); cc -= w[i];
  }
  const sum = res.reduce((a, o) => a + o.p, 0);
  return sum <= budget ? res : [];
}
function renderCalc() {
  const budget = LS.get('budget', 0);
  if (!S.offers.length) { $('#calc').innerHTML = '<div class="empty"><b>Cargando la tienda</b>La calculadora usa los precios reales de hoy.</div>'; return; }
  S.calcSel = S.calcSel.filter(k => S.offerById.has(k));
  const sel = S.calcSel.map(k => S.offerById.get(k));
  const tot = sel.reduce((a, o) => a + o.p, 0);
  const rest = budget - tot;
  const pct = budget ? Math.min(100, tot / budget * 100) : (tot ? 100 : 0);
  const best = bestCombo(sel.filter(o => o.p > 0), budget);
  const bestSum = best.reduce((a, o) => a + o.p, 0);
  const byCheap = [...sel].sort((a, b) => a.p - b.p); let acc = 0; const cheap = []; for (const o of byCheap) if (acc + o.p <= budget) { acc += o.p; cheap.push(o); }
  const wish = S.offers.filter(o => col[o.id]?.w && !S.calcSel.includes(o.key));
  const q = norm(S.calcQ || '');
  const pool = S.offers.filter(o => !q || o.q.includes(q)).sort((a, b) => S.calcSel.includes(b.key) - S.calcSel.includes(a.key) || a.name.localeCompare(b.name, 'es'));
  const row = o => `<div class="row" data-pick="${esc(o.key)}" role="button" tabindex="0"><span class="check${S.calcSel.includes(o.key) ? ' on' : ''}"></span><img class="t-${o.th}" src="${esc(o.img)}" alt="" loading="lazy"><div class="tx"><b>${esc(o.name)}</b><small>${esc(o.tl)}</small></div><span class="pr">${o.p ? vb + nf.format(o.p) : 'Gratis'}</span></div>`;
  $('#calc').innerHTML = `
<div class="panel">
  <label class="filters" style="padding:0;display:block"><span style="font-size:13px;color:var(--mute);font-weight:600">Mis paVos disponibles</span>
  <input class="inp" id="budget" type="number" inputmode="numeric" min="0" step="100" placeholder="Por ejemplo, 2800" value="${budget || ''}" style="margin-top:6px;font:900 italic 26px var(--hd);height:56px"></label>
  <div class="total" style="margin-top:14px"><div><p style="margin:0">Seleccionado</p><div class="big">${vb}${nf.format(tot)}</div></div>
  <div style="text-align:right">${!budget ? '<p style="margin:0">Escribe tus paVos</p>' : rest >= 0 ? `<p style="margin:0">Te quedarían</p><div class="big" style="color:var(--green)">${nf.format(rest)}</div>` : `<p style="margin:0">Te faltan</p><div class="big" style="color:var(--red)">${nf.format(-rest)}</div>`}</div></div>
  <div class="meter${rest < 0 ? ' over' : ''}"><i style="width:${pct}%"></i></div>
  ${sel.length && budget && rest < 0 ? `<p class="note"><b style="color:#fff">Combinación que más aprovecha tus paVos:</b> ${best.length ? best.map(o => esc(o.name)).join(', ') + ` · ${nf.format(bestSum)} paVos, te sobran ${nf.format(budget - bestSum)}` : 'no te llega para ninguno de los elegidos'}.</p>
  ${cheap.length ? `<p class="note"><b style="color:#fff">Para llevarte el máximo de artículos:</b> ${cheap.length} de ${sel.length} (${cheap.map(o => esc(o.name)).join(', ')}) por ${nf.format(acc)} paVos.</p>` : ''}` : ''}
  ${sel.length && budget && rest >= 0 ? '<p class="note">Te llega para todo lo seleccionado.</p>' : ''}
  ${sel.length ? '<button class="wide ghost" data-calc-clear style="margin-top:10px">Vaciar selección</button>' : ''}
</div>
${wish.length ? `<div class="panel"><h2>De tu lista, hoy en tienda</h2><div class="rows" style="margin-top:10px">${wish.map(row).join('')}</div></div>` : ''}
<div class="panel"><h2>Tienda de hoy</h2>
  <label class="field" style="margin:10px 0"><svg><use href="#i-search"/></svg><input id="calcQ" type="search" placeholder="Buscar artículo" value="${esc(S.calcQ || '')}" autocomplete="off"></label>
  <div class="rows" id="calcRows">${pool.map(row).join('')}</div></div>`;
}

/* ================= historial ================= */
async function renderHist() {
  const box = $('#hist');
  box.innerHTML = '<div class="panel"><p>Cargando historial…</p></div>';
  let days = [];
  try { const j = await getJSON('data/history/index.json?t=' + Date.now(), { tries: 1 }); days = (j.days || []).map(d => ({ d: d.d, n: d.n, src: 'srv' })); } catch { }
  const snaps = LS.get('snaps', {});
  for (const d of Object.keys(snaps)) if (!days.some(x => x.d === d)) days.push({ d, n: snaps[d].length, src: 'loc' });
  days.sort((a, b) => b.d.localeCompare(a.d));
  if (!days.length) { box.innerHTML = '<div class="empty"><b>Aún no hay historial</b>Cada día la app guarda la tienda. Vuelve mañana para comparar.</div>'; return; }
  box.innerHTML = `<p class="note" style="margin:0 0 12px">${plural(days.length, 'tienda guardada', 'tiendas guardadas')}. Toca un día para ver qué se vendió.</p><div class="rows">${days.map(x => `<div class="row" data-hday="${esc(x.d)}" data-src="${x.src}" role="button" tabindex="0"><div class="tx"><b style="text-transform:capitalize">${esc(fLong.format(new Date(x.d + 'T12:00:00Z')))}</b><small>${plural(x.n, 'artículo', 'artículos')}</small></div><span class="pr">Ver</span></div>`).join('')}</div>`;
}
async function openHistDay(d, src) {
  let list = LS.get('snaps', {})[d];
  if (!list || src === 'srv') { try { const j = await getJSON(`data/history/${d}.json`, { tries: 1 }); list = j.offers; } catch { } }
  if (!list) { toast('No se ha podido abrir ese día'); return; }
  openSheet(`${grab}<div class="pad"><h2 class="dtitle" style="text-transform:capitalize">${esc(fLong.format(new Date(d + 'T12:00:00Z')))}</h2><p class="dsub">${plural(list.length, 'artículo', 'artículos')} en la tienda</p>
<div class="grid sm" style="margin-top:14px">${list.map(x => itemCard({ id: x.id, n: x.n, img: x.i, imgL: x.i, tl: x.tl || '', th: x.th || 'common', c: '' }, typeof x.p === 'number' ? `<span class="bd">${x.p ? nf.format(x.p) + ' paVos' : 'Gratis'}</span>` : '')).join('')}</div></div>`);
}

/* ================= ajustes ================= */
function renderSettings() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  $('#settings').innerHTML = `
<div class="panel" id="install"><h2>Instalar en el iPhone</h2>${standalone ? '<p style="color:var(--green);font-weight:700">Ya la estás usando como app instalada.</p>' : ''}
<ol class="steps"><li>Abre este enlace en <b>Safari</b>.</li><li>Pulsa el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba).</li><li>Baja y elige <b>Añadir a pantalla de inicio</b>.</li><li>Deja el nombre <b>FN Hub</b> y pulsa <b>Añadir</b>. Se abrirá a pantalla completa, como una app.</li></ol>
<p class="note">En Android: menú de Chrome (⋮) → <b>Instalar aplicación</b>.</p></div>
<div class="panel"><h2>Avisos de tu lista de deseos</h2>
<p>Cuando abres la app y un cosmético de «Lo quiero» está en la tienda, aparece un aviso arriba y su número en el menú. Si activas las notificaciones, además recibirás una notificación del sistema en ese momento.</p>
<p class="note">Las notificaciones con la app cerrada necesitarían un servidor de envío que esta versión no tiene. En iPhone, las notificaciones solo funcionan con la app instalada en la pantalla de inicio.</p>
${perm === 'granted' ? '<p style="color:var(--green);font-weight:700;margin-top:10px">Notificaciones activadas.</p>' : perm === 'unsupported' ? '<p class="note">Este navegador no admite notificaciones.</p>' : `<button class="wide" data-notif style="margin-top:12px">Activar notificaciones</button>`}</div>
<div class="panel"><h2>Datos</h2>
<div class="kv"><div>Tienda</div><div>${S.fetchedAt ? esc(fmtDT(new Date(S.fetchedAt))) : '—'} · ${({ api: 'Fortnite-API en directo', mirror: 'copia del servidor de la app', cache: 'guardada en el dispositivo' })[S.shopSrc] || '—'}</div>
<div>Rotación</div><div>Todos los días a la 01:00 (00:00 UTC)</div><div>Colección</div><div>${plural(Object.keys(col).length, 'cosmético marcado', 'cosméticos marcados')}</div></div>
<button class="wide ghost" data-backup>Copiar copia de seguridad de mi colección</button>
<textarea class="inp" id="restore" placeholder="Pega aquí una copia para restaurarla" style="height:80px;padding:10px;margin-top:10px;font-size:14px"></textarea>
<button class="wide ghost" data-restore style="margin-top:8px">Restaurar colección</button>
<button class="wide ghost" data-clear style="margin-top:8px">Borrar caché de datos (no borra tu colección)</button></div>
<div class="panel"><h2>Acerca de</h2><p>FN Hub es una app personal y no oficial. No está afiliada, patrocinada ni aprobada por Epic Games. Fortnite es una marca de Epic Games, Inc.</p>
<p>Datos de la tienda, el catálogo, las noticias y las filtraciones: <a href="https://fortnite-api.com" target="_blank" rel="noopener">Fortnite-API</a>. Estado de servidores: <a href="https://status.epicgames.com" target="_blank" rel="noopener">Epic Games Public Status</a>. Imágenes oficiales de los cosméticos servidas por Fortnite-API.</p>
<p class="note">Versión 1.0</p></div>`;
  if (ios && !standalone && location.hash === '#ajustes' && S.wantInstall) $('#install').scrollIntoView();
}

/* precios vistos en el historial de tiendas guardado por la app */
async function loadHistoryPrices() {
  try {
    const idx = await getJSON('data/history/index.json?t=' + utcDay(Date.now()), { tries: 1 });
    const done = new Set(LS.get('pricedDays', []));
    for (const { d } of (idx.days || []).filter(x => !done.has(x.d)).slice(0, 60)) {
      try {
        const j = await getJSON(`data/history/${d}.json`, { tries: 1 });
        for (const o of j.offers || []) { if (prices[o.id] == null) prices[o.id] = o.p; if (o.items && o.items.length === 1 && prices[o.items[0]] == null) prices[o.items[0]] = o.p; }
        done.add(d);
      } catch { }
    }
    LS.set('prices', prices); LS.set('pricedDays', [...done].slice(-400));
  } catch { }
}
/* ================= compartir imagen ================= */
function themeColors(th, colors) {
  const c1 = hex(colors?.color1), c3 = hex(colors?.color3) || hex(colors?.color2);
  if (RARITY_THEME[th] && c1) return [c1, c3 || '#0b0b1a'];
  const el = document.createElement('div'); el.className = 't-' + th; el.style.display = 'none'; document.body.appendChild(el);
  const cs = getComputedStyle(el), r = [cs.getPropertyValue('--a').trim() || '#2a2f45', cs.getPropertyValue('--b').trim() || '#0d1020'];
  el.remove(); return r;
}
function loadImg(src, cors = true) {
  return new Promise(res => {
    if (!src) return res(null);
    const im = new Image(); if (cors) im.crossOrigin = 'anonymous';
    const t = setTimeout(() => res(null), 8000);
    im.onload = () => { clearTimeout(t); res(im); }; im.onerror = () => { clearTimeout(t); res(null); };
    im.src = src;
  });
}
function rr(cx, x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
function wrapText(cx, txt, maxW, maxLines) {
  const words = String(txt).split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (cx.measureText(l + '…').width > maxW && l.length) l = l.slice(0, -1); lines[maxLines - 1] = l + '…'; }
  return lines;
}
function coin(cx, x, y, r) {
  const g = cx.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, '#9fe6ff'); g.addColorStop(1, '#1e7bff');
  cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill(); cx.lineWidth = r * .14; cx.strokeStyle = '#fff'; cx.stroke();
  cx.fillStyle = '#fff'; cx.font = `900 italic ${r * 1.3}px BC, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('V', x, y + r * .06); cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
}
async function buildShare(list, title) {
  const MAX = 24, items = list.slice(0, MAX), extra = list.length - items.length;
  const W = 1080, P = 36, G = 18, cols = items.length === 1 ? 1 : 3;
  const cw = items.length === 1 ? W - P * 2 : (W - P * 2 - G * (cols - 1)) / cols, ch = items.length === 1 ? 1180 : cw * 1.36;
  const rows = Math.ceil(items.length / cols), HEAD = 250, FOOT = extra > 0 ? 150 : 100;
  const H = HEAD + rows * ch + (rows - 1) * G + FOOT;
  try { await Promise.all(['900 italic 40px BC', '800 italic 40px BC', '700 20px BW', '600 20px BW'].map(f => document.fonts.load(f))); } catch { }
  const [logo, ...imgs] = await Promise.all([loadImg('icons/icon-192.png', false), ...items.map(o => loadImg(o.img))]);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d');
  // fondo
  cx.fillStyle = '#07051a'; cx.fillRect(0, 0, W, H);
  for (const [x, y, r, c] of [[0, 0, 700, 'rgba(138,60,255,.45)'], [W, 300, 700, 'rgba(30,123,255,.35)'], [W / 2, H, 800, 'rgba(58,215,255,.18)']]) { const g = cx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
  // cabecera
  if (logo) { cx.save(); rr(cx, P, 40, 96, 96, 24); cx.clip(); cx.drawImage(logo, P, 40, 96, 96); cx.restore(); }
  cx.fillStyle = '#fff'; cx.font = '900 italic 64px BC, sans-serif'; cx.fillText('FN HUB', P + 120, 100);
  cx.fillStyle = '#a9a3d6'; cx.font = '600 28px BW, sans-serif'; cx.fillText('Tienda de Fortnite · ' + fLong.format(new Date(S.shopDay + 'T12:00:00Z')), P + 122, 136);
  cx.fillStyle = '#ffd60a'; cx.font = '900 italic 54px BC, sans-serif'; cx.fillText(title.toUpperCase(), P, 220);
  // tarjetas
  items.forEach((o, i) => {
    const x = P + (i % cols) * (cw + G), y = HEAD + Math.floor(i / cols) * (ch + G);
    const [a, b] = themeColors(o.th, o.colors);
    cx.save(); rr(cx, x, y, cw, ch, 26); cx.clip();
    const g = cx.createRadialGradient(x + cw / 2, y + ch * .32, 10, x + cw / 2, y + ch * .4, ch * .8); g.addColorStop(0, a); g.addColorStop(1, b);
    cx.fillStyle = g; cx.fillRect(x, y, cw, ch);
    const im = imgs[i];
    if (im) { const bw = cw * .96, bh = ch * .78, s = Math.min(bw / im.width, bh / im.height), dw = im.width * s, dh = im.height * s; cx.drawImage(im, x + (cw - dw) / 2, y + ch * .02 + (bh - dh), dw, dh); }
    const sg = cx.createLinearGradient(0, y + ch * .55, 0, y + ch); sg.addColorStop(0, 'rgba(5,3,20,0)'); sg.addColorStop(.45, 'rgba(5,3,20,.8)'); sg.addColorStop(1, 'rgba(5,3,20,.95)');
    cx.fillStyle = sg; cx.fillRect(x, y + ch * .55, cw, ch * .45);
    const big = items.length === 1, fs = big ? 76 : 34;
    cx.fillStyle = '#fff'; cx.font = `900 italic ${fs}px BC, sans-serif`;
    const lines = wrapText(cx, o.name.toUpperCase(), cw - 32, 2);
    const priceY = y + ch - (big ? 44 : 22);
    lines.forEach((l, k) => cx.fillText(l, x + 16, priceY - (big ? 70 : 38) - (lines.length - 1 - k) * fs * .95));
    if (o.p === 0) { cx.fillStyle = '#38e07b'; cx.font = `900 italic ${big ? 60 : 30}px BC, sans-serif`; cx.fillText('GRATIS', x + 16, priceY); }
    else { const r = big ? 26 : 13; coin(cx, x + 16 + r, priceY - r * .75, r); cx.fillStyle = '#fff'; cx.font = `900 italic ${big ? 60 : 30}px BC, sans-serif`; cx.fillText(nf.format(o.p), x + 22 + r * 2, priceY); }
    const tag = o.isNew ? ['NUEVO', '#ffd60a', '#211800'] : (o.hk && !o.cont && o.away > 1) ? [`VUELVE · ${o.away} DÍAS`, '#3ad7ff', '#001a26'] : null;
    if (tag) { cx.font = `800 ${big ? 30 : 18}px BW, sans-serif`; const tw = cx.measureText(tag[0]).width + 20; cx.fillStyle = tag[1]; rr(cx, x + 12, y + 12, tw, big ? 46 : 32, 10); cx.fill(); cx.fillStyle = tag[2]; cx.fillText(tag[0], x + 22, y + (big ? 46 : 34)); }
    cx.restore();
  });
  cx.fillStyle = '#a9a3d6'; cx.font = '600 26px BW, sans-serif';
  if (extra > 0) cx.fillText(`Y ${extra} artículos más en la tienda`, P, H - 92);
  cx.fillStyle = '#7a74ad'; cx.font = '600 22px BW, sans-serif'; cx.fillText('Hecho con FN Hub · app no oficial', P, H - 40);
  return new Promise(res => cv.toBlob(res, 'image/png'));
}
async function shareList(list, title) {
  if (!list.length) { toast('No hay artículos que compartir'); return; }
  toast('Preparando la imagen…');
  let blob;
  try { blob = await buildShare(list, title); } catch { blob = null; }
  if (!blob) { toast('No se ha podido crear la imagen'); return; }
  const name = `FN-Hub-${S.shopDay}.png`, file = new File([blob], name, { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  openSheet(`${grab}<div class="pad"><h2 class="dtitle">Compartir</h2><p class="dsub">${esc(title)} · ${plural(list.length, 'artículo', 'artículos')}</p>
<img src="${url}" alt="Imagen de la tienda para compartir" style="width:100%;border-radius:16px;margin:14px 0">
${navigator.canShare && navigator.canShare({ files: [file] }) ? '<button class="wide" data-doshare>Compartir imagen</button>' : ''}
<p class="note">También puedes mantener pulsada la imagen para guardarla en Fotos.</p></div>`);
  S.shareFile = file;
}
function openShareMenu() {
  const view = filteredOffers(), news = S.offers.filter(o => o.isNew || (o.hk && !o.cont && !o.isNew)), wish = S.offers.filter(o => col[o.id]?.w), leave = S.offers.filter(o => leaveLabel(o.out) === 'Último día');
  const opts = [['view', 'Lo que estoy viendo', view.length], ['news', 'Novedades y regresos', news.length], ['wish', 'Mi lista de deseos en la tienda', wish.length], ['leave', 'Último día en la tienda', leave.length]].filter(o => o[2]);
  S.shareSets = { view: [view, 'Tienda de hoy'], news: [news, 'Novedades y regresos'], wish: [wish, 'Lo que quiero de la tienda'], leave: [leave, 'Último día en tienda'] };
  openSheet(`${grab}<div class="menu">${opts.map(([k, t, n]) => `<button data-share="${k}"><svg><use href="#i-share"/></svg><div>${t}<span>${plural(n, 'artículo', 'artículos')}${n > 24 ? ' · se muestran los 24 primeros' : ''}</span></div></button>`).join('')}</div>`);
}

/* ================= navegación ================= */
const MAIN = ['tienda', 'catalogo', 'drops', 'favoritos', 'noticias'];
const ALL = [...MAIN, 'calculadora', 'historial', 'ajustes'];
function route() {
  const v = ALL.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'tienda';
  if (S.view === v) return;
  S.view = v; closeSheet();
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  const i = MAIN.indexOf(v);
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  const pill = $('#pill');
  pill.style.opacity = i < 0 ? 0 : 1;
  if (i >= 0) { const a = $$('#nav a')[i]; pill.style.width = a.offsetWidth + 'px'; pill.style.transform = `translateX(${a.offsetLeft - 6}px)`; }
  window.scrollTo(0, 0);
  if (v === 'catalogo') loadCatalog();
  if (v === 'drops') { renderDrops(); loadDrops().then(() => S.view === 'drops' && renderDrops()); if (!S.news) loadNews().then(() => S.view === 'drops' && renderDrops()); }
  if (v === 'favoritos') renderFavs();
  if (v === 'noticias') renderNews();
  if (v === 'calculadora') renderCalc();
  if (v === 'historial') renderHist();
  if (v === 'ajustes') renderSettings();
}
addEventListener('hashchange', route);
addEventListener('resize', () => { const i = MAIN.indexOf(S.view); if (i >= 0) { const a = $$('#nav a')[i]; $('#pill').style.width = a.offsetWidth + 'px'; $('#pill').style.transform = `translateX(${a.offsetLeft - 6}px)`; } });

function openMenu() {
  const it = [['calculadora', 'i-calc', 'Calculadora de paVos', 'Cuánto te queda y qué te puedes comprar'], ['historial', 'i-hist', 'Historial de tiendas', 'Rotaciones guardadas día a día'],
    ['srv', 'i-server', 'Estado de servidores', 'Servicios de Fortnite en tiempo real'], ['ajustes', 'i-phone', 'Instalar y ajustes', 'Instalar en el iPhone, avisos, copia de seguridad']];
  openSheet(`${grab}<div class="menu">${it.map(([v, i, t, d]) => `<button data-menu="${v}"><svg><use href="#${i}"/></svg><div>${t}<span>${d}</span></div></button>`).join('')}</div>`);
}

/* ================= eventos ================= */
let qT;
$('#q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { S.filt.q = e.target.value; renderShop(); }, 120); });
$('#cq').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { S.cfilt.q = e.target.value; renderCatalog(true); }, 160); });
$('#sort').addEventListener('change', e => { S.filt.sort = e.target.value; renderShop(); });
$('#fRar').addEventListener('change', e => { S.filt.rar = e.target.value; renderShop(); });
$('#fCol').addEventListener('change', e => { S.filt.col = e.target.value; renderShop(); });
$('#csort').addEventListener('change', e => { S.cfilt.sort = e.target.value; renderCatalog(true); });
$('#cRar').addEventListener('change', e => { S.cfilt.rar = e.target.value; renderCatalog(true); });
$('#cCol').addEventListener('change', e => { S.cfilt.col = e.target.value; renderCatalog(true); });
for (const [b, p] of [['#fBtn', '#fPanel'], ['#cfBtn', '#cfPanel']]) $(b).addEventListener('click', () => { const h = $(p).classList.toggle('hidden'); $(b).setAttribute('aria-expanded', String(!h)); });
$('#menuBtn').addEventListener('click', openMenu);
document.addEventListener('gesturestart', e => e.preventDefault());

document.addEventListener('click', async e => {
  const t = e.target;
  const fav = t.closest('[data-fav]');
  if (fav) { e.stopPropagation(); const on = toggleFlag(fav.dataset.fav, 'f'); fav.classList.toggle('on', on); fav.classList.remove('pop'); void fav.offsetWidth; fav.classList.add('pop'); return; }
  if (t.closest('#shareBtn')) { openShareMenu(); return; }
  const sh = t.closest('[data-share]'); if (sh) { const [l, ti] = S.shareSets[sh.dataset.share]; closeSheet(); shareList(l, ti); return; }
  const so = t.closest('[data-shareo]'); if (so) { const o = S.offerById.get(so.dataset.shareo); if (o) { closeSheet(); shareList([o], o.isNew ? 'Nuevo en la tienda' : 'Hoy en la tienda'); } return; }
  if (t.closest('[data-doshare]')) { try { await navigator.share({ files: [S.shareFile], title: 'Tienda de Fortnite de hoy' }); } catch { } return; }
  const sn = t.closest('[data-sl]'); if (sn) { const sl = $('.sheet .slides'); sl.scrollBy({ left: sl.clientWidth * +sn.dataset.sl, behavior: 'smooth' }); return; }
  const vd = t.closest('[data-vid]');
  if (vd) { vd.outerHTML = `<div class="vidf"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(vd.dataset.vid)}?autoplay=1&playsinline=1&rel=0&modestbranding=1" title="Vídeo del cosmético" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`; return; }
  const fl = t.closest('[data-flag]'); if (fl) { toggleFlag(fl.dataset.id, fl.dataset.flag); return; }
  const cat = t.closest('[data-cat]'); if (cat) { S.filt.cat = cat.dataset.cat; $$('#cats .chip').forEach(c => c.classList.toggle('on', c === cat)); renderShop(); return; }
  const ccat = t.closest('[data-ccat]'); if (ccat) { S.cfilt.cat = ccat.dataset.ccat; $$('#ccats .chip').forEach(c => c.classList.toggle('on', c === ccat)); renderCatalog(true); return; }
  const tg = t.closest('[data-t]');
  if (tg) {
    const k = tg.dataset.t;
    if (k === 'clear') { Object.assign(S.filt, { q: '', cat: 'all', rar: '', col: '', sort: 'shop', wish: false }); S.filt.tg.clear(); $('#q').value = ''; $('#sort').value = 'shop'; buildShopFilters(); $$('[data-t]').forEach(x => x.classList.remove('on')); }
    else { S.filt.tg.has(k) ? S.filt.tg.delete(k) : S.filt.tg.add(k); tg.classList.toggle('on'); }
    renderShop(); return;
  }
  const st = t.closest('[data-st]');
  if (st) {
    const k = st.dataset.st;
    if (k === 'gone') { const g = S.gone || []; openSheet(`${grab}<div class="pad"><h2 class="dtitle">Se fueron hoy</h2><p class="dsub">${plural(g.length, 'artículo estaba', 'artículos estaban')} ayer y hoy ya no</p><div class="grid sm" style="margin-top:14px">${g.map(x => itemCard(findItem(x.id) || { id: x.id, n: x.n, img: x.i, imgL: x.i, tl: x.tl || '', th: x.th || 'common', c: '' })).join('')}</div></div>`); return; }
    if (k === 'all') { S.filt.tg.clear(); S.filt.wish = false; } else { S.filt.tg.has(k) ? S.filt.tg.delete(k) : S.filt.tg.add(k); }
    $$('[data-t]').forEach(x => x.classList.toggle('on', S.filt.tg.has(x.dataset.t))); renderShop();
    $('.tools').scrollIntoView({ behavior: 'smooth' }); return;
  }
  const ct = t.closest('[data-c]');
  if (ct) { const k = ct.dataset.c; if (k === 'clear') { Object.assign(S.cfilt, { q: '', cat: 'all', rar: '', col: '', sort: 'added' }); S.cfilt.tg.clear(); $('#cq').value = ''; $('#csort').value = 'added'; $('#cRar').value = ''; $('#cCol').value = ''; $$('[data-c]').forEach(x => x.classList.remove('on')); buildCatFilters(); } else { S.cfilt.tg.has(k) ? S.cfilt.tg.delete(k) : S.cfilt.tg.add(k); ct.classList.toggle('on'); } renderCatalog(true); return; }
  if (t.closest('[data-wish]')) { S.filt.wish = true; renderShop(); $('.tools').scrollIntoView({ behavior: 'smooth' }); return; }
  if (t.closest('[data-gone]')) { const g = S.gone || []; openSheet(`${grab}<div class="pad"><h2 class="dtitle">Se fueron ayer</h2><p class="dsub">${plural(g.length, 'artículo', 'artículos')} que estaban ayer y hoy ya no</p><div class="grid sm" style="margin-top:14px">${g.map(x => itemCard({ id: x.id, n: x.n, img: x.i, imgL: x.i, tl: x.tl || '', th: x.th || 'common', c: '' })).join('')}</div></div>`); return; }
  const cl = t.closest('[data-calc]');
  if (cl) { const k = cl.dataset.calc; S.calcSel = S.calcSel.includes(k) ? S.calcSel.filter(x => x !== k) : [...S.calcSel, k]; saveCalc(); cl.textContent = S.calcSel.includes(k) ? 'Quitar de la calculadora' : 'Añadir a la calculadora'; toast(S.calcSel.includes(k) ? 'Añadido a la calculadora' : 'Quitado de la calculadora'); return; }
  const pk = t.closest('[data-pick]');
  if (pk) { const k = pk.dataset.pick; S.calcSel = S.calcSel.includes(k) ? S.calcSel.filter(x => x !== k) : [...S.calcSel, k]; saveCalc(); const y = scrollY; renderCalc(); scrollTo(0, y); return; }
  if (t.closest('[data-calc-clear]')) { S.calcSel = []; saveCalc(); renderCalc(); return; }
  const gv = t.closest('[data-goto-view]'); if (gv) { location.hash = gv.dataset.gotoView; return; }
  const go = t.closest('[data-goto]'); if (go) { const o = S.offerById.get(go.dataset.goto); closeSheet(); if (o) openOffer(o); return; }
  const mn = t.closest('[data-menu]');
  if (mn) { const v = mn.dataset.menu; closeSheet(); if (v === 'srv') { S.newsTab = 'srv'; if (S.view === 'noticias') renderNews(); else location.hash = 'noticias'; } else location.hash = v; return; }
  const hd = t.closest('[data-hday]'); if (hd) { openHistDay(hd.dataset.hday, hd.dataset.src); return; }
  const fs = t.closest('#favSeg button'); if (fs) { S.favTab = fs.dataset.f; renderFavs(); return; }
  const ns = t.closest('#newsSeg button'); if (ns) { S.newsTab = ns.dataset.n; renderNews(); return; }
  if (t.closest('[data-notif]')) { try { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Notificaciones activadas' : 'Permiso no concedido'); if (p === 'granted') { LS.del('notified'); wishAlert(); } } catch { toast('Este navegador no lo permite'); } renderSettings(); return; }
  if (t.closest('[data-backup]')) { try { await navigator.clipboard.writeText(JSON.stringify({ fnhub: 1, col })); toast('Copia copiada al portapapeles'); } catch { $('#restore').value = JSON.stringify({ fnhub: 1, col }); toast('Cópiala desde el cuadro de texto'); } return; }
  if (t.closest('[data-restore]')) { try { const j = JSON.parse($('#restore').value); if (!j.col) throw 0; col = { ...col, ...j.col }; saveCol(); toast('Colección restaurada'); renderSettings(); badgeNav(); } catch { toast('El texto no es una copia válida'); } return; }
  if (t.closest('[data-clear]')) { await IDB.clear(); LS.del('snaps'); S.cat = null; S.news = null; S.leaks = null; toast('Caché borrada'); loadShop(); return; }
  const c = t.closest('.card[data-o], .card[data-i]');
  if (c && !c.classList.contains('hero')) {
    if (c.dataset.o) { const o = S.offerById.get(c.dataset.o); if (o) openOffer(o); }
    else { const it = findItem(c.dataset.i) || S.leakMap?.get(c.dataset.i); if (it) openItem(it); else { const s = col[c.dataset.i]; if (s || c.closest('.sheet')) openItem({ id: c.dataset.i, n: s?.n || c.querySelector('h3').textContent, img: c.querySelector('img').src, imgL: c.querySelector('img').src, tl: s?.t || '', th: s?.th || 'common', c: s?.c || '', h: null }); } }
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
  if ($('.sheet .slides') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { const sl = $('.sheet .slides'); sl.scrollBy({ left: sl.clientWidth * (e.key === 'ArrowRight' ? 1 : -1), behavior: 'smooth' }); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[role=button], .row[role=button]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'budget') { const v = Math.max(0, parseInt(e.target.value, 10) || 0); LS.set('budget', v); clearTimeout(S.bT); S.bT = setTimeout(() => { const pos = e.target.selectionStart; renderCalc(); const b = $('#budget'); b.focus(); try { b.setSelectionRange(pos, pos); } catch { } }, 500); }
  if (e.target.id === 'calcQ') { S.calcQ = e.target.value; clearTimeout(S.cT); S.cT = setTimeout(() => { renderCalc(); const i = $('#calcQ'); i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch { } }, 250); }
});

/* ================= reloj y actualización automática ================= */
function tick() {
  const now = Date.now(), nx = nextRotation(now), s = Math.max(0, Math.floor((nx - now) / 1000));
  for (const el of document.querySelectorAll('[data-end]')) { const ms = Date.parse(el.dataset.end) - now; if (ms <= 0 && !el.dataset.done) { el.dataset.done = 1; loadDrops().then(() => { dropBanner(); if (S.view === 'drops') renderDrops(); }); } el.textContent = fmtLeft(ms); }
  $('#cd').textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(v => String(v).padStart(2, '0')).join(':');
}
setInterval(tick, 1000); tick();
let lastCheck = 0;
function maybeRefresh() {
  if (document.hidden) return;
  const now = Date.now();
  const rotated = S.shopDay && S.shopDay < utcDay(now);
  const stale = now - S.fetchedAt > 10 * 60e3;
  if ((rotated && now - lastCheck > 55e3) || (stale && now - lastCheck > 10 * 60e3) || (!S.raw && now - lastCheck > 30e3)) { lastCheck = now; loadShop(); }
}
setInterval(maybeRefresh, 15e3);
document.addEventListener('visibilitychange', maybeRefresh);
addEventListener('online', () => { lastCheck = 0; maybeRefresh(); });

/* ================= partículas ================= */
(function particles() {
  const cv = $('#particles'); if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cx = cv.getContext('2d'); let W, H, dpr, ps = [];
  const cols = ['58,215,255', '138,60,255', '255,214,10', '255,255,255'];
  const sprites = cols.map(c => { const s = document.createElement('canvas'); s.width = s.height = 32; const g2 = s.getContext('2d'), g = g2.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(1, `rgba(${c},0)`); g2.fillStyle = g; g2.fillRect(0, 0, 32, 32); return s; });
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); const n = Math.round(Math.min(26, W * H / 30000)); ps = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + .4, v: Math.random() * .25 + .06, d: Math.random() * Math.PI * 2, ci: Math.random() * cols.length | 0, a: Math.random() * .5 + .25 })); };
  size(); addEventListener('resize', size);
  let scrolling = false, sT; addEventListener('scroll', () => { scrolling = true; clearTimeout(sT); sT = setTimeout(() => scrolling = false, 180); }, { passive: true });
  let last = 0;
  const loop = t => {
    requestAnimationFrame(loop);
    if (document.hidden || scrolling || t - last < 40) return; last = t;
    cx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.y -= p.v; p.d += .01; p.x += Math.sin(p.d) * .2;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      const sp = sprites[p.ci], d = p.r * 12; cx.globalAlpha = p.a; cx.drawImage(sp, p.x - d / 2, p.y - d / 2, d, d);
    }
  };
  requestAnimationFrame(loop);
})();

/* ================= arranque ================= */
(async function boot() {
  $('#shop').innerHTML = `<div class="grid" style="margin-top:14px">${'<div class="skel"></div>'.repeat(10)}</div>`;
  route();
  const c = await IDB.get('shop');
  if (c && !S.raw) { S.raw = c.data; S.shopSrc = 'cache'; S.fetchedAt = c.t; S.vbIcon = c.data.vbuckIcon; applyShop(); }
  lastCheck = Date.now();
  await loadShop();
  loadYesterdayFromHistory();
  loadDrops();
  loadHistoryPrices();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !S.reloaded) { S.reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { r.update(); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update(); }); }).catch(() => { });
  }
})();
})();
