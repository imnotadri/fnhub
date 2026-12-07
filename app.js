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
const cap1 = t => t ? t[0].toUpperCase() + t.slice(1) : t;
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
  if (i.icon) it.ic = i.icon;
  if (k === 'track') { it.art = raw.artist || ''; it.dur = raw.duration || 0; it.yr = raw.releaseYear || ''; }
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
      sec: (e.layout?.name || '').trim() || 'Más artículos', secI: e.layout?.index ?? 999, secR: e.layout?.rank ?? 0, secC: (e.layout?.category || '').trim(), secId: e.layout?.id || '', sp: e.sortPriority ?? 0,
      colors: e.colors || null, banner: e.banner?.value || '', bg: e.layout?.background || '',
      tw: +((e.tileSize || '').match(/Size_(\d+)_x/) || [0, 1])[1] || 1,
      // estilos con el mismo encuadre que el icono: solo cambia la ropa
      frames: (() => { if (isB || m.t !== 'outfit' || !m.v || !m.ic) return []; const ch = m.v.find(v => v.o.length > 1); if (!ch) return []; const fr = [m.ic]; for (const op of ch.o) if (fr.length < 8 && op.i && !fr.includes(op.i)) fr.push(op.i); return fr.length > 1 ? fr : []; })(),
      hk, isNew, away, last, first, times, cont, ord: offers.length, gal, ri: hist ? rarityInfo(hist, day) : null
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

function vIcon() { return '<i class="vbw">V</i>'; }
function tileHTML(o) {
  const c1 = hex(o.colors?.color1) || '#4a4f6e', c2 = hex(o.colors?.color2) || c1, c3 = hex(o.colors?.color3) || '#1d1f33', tb = hex(o.colors?.textBackgroundColor) || c3;
  const disc = o.reg > o.p && o.p > 0 ? o.reg - o.p : 0;
  const bDisc = /descuento|off\b|rebaj/i.test(o.banner || '');
  const tags = [];
  if (o.banner && !bDisc) tags.push(`<span class="tg y">${esc(o.banner)}</span>`);
  if (leaveLabel(o.out) === 'Último día') tags.push('<span class="tg g">Termina hoy</span>');
  const rw = o.ri && !o.ri.debut && o.ri.away >= 180 ? rTier(o.ri.away) : null;
  if (rw) tags.push(`<span class="tg rv rv-${rw[2]}">Vuelve tras ${nf.format(o.ri.away)} días</span>`);
  const sub = o.m.k === 'track' && !o.isB ? o.m.art : '';
  return `<article class="tile w${Math.min(o.tw || 1, 4)}${!o.isB && o.tw > 1 ? ' solo' : ''}" data-o="${esc(o.key)}" style="--c1:${c1};--c2:${c2};--c3:${c3};--tb:${tb}" tabindex="0" role="button" aria-label="${esc(o.name)}">
${o.frames && o.frames.length > 1 ? `<img class="ti cyc${o.fk === 'p' ? '' : ' fr'}" src="${esc(o.frames[0])}" alt="" loading="lazy" decoding="async">` : `<img class="ti" src="${esc(o.img)}" alt="" loading="lazy" decoding="async" onerror="this.style.opacity=0">`}
${tags.length ? `<div class="tgs">${tags.join('')}</div>` : ''}
<div class="tm">${bDisc ? `<span class="dpill">${esc(o.banner)}</span>` : o.isB && disc ? `<span class="dpill">${nf.format(disc)} pavos de descuento</span>` : ''}${sub ? `<span class="tsub">${esc(sub)}</span>` : ''}<span class="tn">${esc(o.name)}</span>
<span class="tpr">${o.p ? `${vIcon()}${nf.format(o.p)}${o.reg > o.p ? `<s>${nf.format(o.reg)}</s>` : ''}` : 'Gratis'}</span></div>
<button class="tplus${col[o.id]?.w ? ' on' : ''}" data-wishq="${esc(o.id)}" aria-label="Añadir a mi lista de deseos"></button>
</article>`;
}
function orderInSection(list) {
  // Epic coloca cada lote seguido de sus objetos sueltos; el resto por prioridad
  const byId = new Map(list.filter(o => !o.isB).map(o => [o.m.id, o]));
  const used = new Set(), units = [];
  for (const b of list.filter(o => o.isB).sort((a, c) => a.sp - c.sp || a.ord - c.ord)) {
    const grp = [b];
    for (const it of b.items) { const s = byId.get(it.id); if (s && !used.has(s)) { grp.push(s); used.add(s); } }
    units.push({ sp: b.sp, ord: b.ord, l: grp });
  }
  for (const o of list) if (!o.isB && !used.has(o)) units.push({ sp: o.sp, ord: o.ord, l: [o] });
  units.sort((a, c) => a.sp - c.sp || a.ord - c.ord);
  return units.flatMap(u => u.l);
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


/* ===== rareza y cuándo vuelve (según el historial de la tienda) ===== */
const addDay = (d, n) => new Date(dayMs(d) + n * 864e5).toISOString().slice(0, 10);
function runsOf(h) { const r = []; for (const d of h) { const L = r[r.length - 1]; if (L && diffDays(L.b, d) <= 2) L.b = d; else r.push({ a: d, b: d }); } return r; }
function rarityInfo(h, ref, notInShop) {
  if (!h || !h.length) return null;
  ref = ref || S.shopDay || utcDay(Date.now());
  const runs = runsOf(h.filter(d => notInShop ? d < ref : d <= ref)); if (!runs.length) return null;
  const L = runs[runs.length - 1], inShop = diffDays(L.b, ref) <= 0;
  const gaps = []; for (let i = 1; i < runs.length; i++) gaps.push(diffDays(runs[i - 1].b, runs[i].a));
  const away = inShop ? (gaps.length ? gaps[gaps.length - 1] : null) : diffDays(L.b, ref);
  const rec = gaps.slice(-6).sort((a, b) => a - b), med = rec.length >= 2 ? rec[rec.length >> 1] : null;
  const est = !inShop && med != null && gaps.length >= 2 ? addDay(L.b, med) : null;
  return { runs: runs.length, away, med, est, overdue: !!est && est <= ref, inShop, debut: inShop && runs.length === 1, last: L.b };
}
const RTIERS = [[730, 'Legendaria', 'leg'], [365, 'Muy rara', 'vr'], [180, 'Rara', 'ra'], [60, 'Poco común', 'pc'], [0, 'Habitual', 'hab']];
const rTier = d => d == null ? null : RTIERS.find(t => d >= t[0]);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function approxDay(d) {
  const x = new Date(d + 'T12:00:00Z'), dd = x.getUTCDate(), y = x.getUTCFullYear();
  return `${dd <= 10 ? 'principios' : dd <= 20 ? 'mediados' : 'finales'} de ${MESES[x.getUTCMonth()]}${y !== new Date().getUTCFullYear() ? ' de ' + y : ''}`;
}
function rareHTML(ri, out) {
  if (!ri) return '';
  const t = ri.debut ? null : rTier(ri.away);
  const big = ri.debut ? '1.ª' : ri.away != null ? nf.format(ri.away) : '—';
  const lbl = ri.debut ? 'vez en la tienda: es su estreno' : ri.inShop ? (ri.away != null ? 'días sin salir antes de esta vuelta' : '') : 'días sin salir en la tienda';
  const lines = [];
  lines.push(`Ha salido ${plural(ri.runs, 'vez', 'veces')} en la tienda`);
  if (ri.med != null) lines.push(`Suele tardar unos ${plural(ri.med, 'día', 'días')} en volver`);
  let est = '';
  if (ri.inShop && ri.med != null && out) { const o = utcDay(out); if (o) est = `Cuando se vaya, por su ritmo volvería hacia <b>${esc(approxDay(addDay(o, ri.med)))}</b>`; }
  else if (!ri.inShop && ri.est) est = ri.overdue ? '<b>Ya le toca:</b> por su ritmo ya debería haber vuelto' : `Vuelta estimada: hacia <b>${esc(approxDay(ri.est))}</b>`;
  else if (!ri.inShop && ri.runs < 3) est = 'Ha salido pocas veces: aún no se puede estimar cuándo vuelve';
  return `<section class="rare ${t ? 'rv-' + t[2] : 'rv-new'}"><div class="rtop"><div class="rbig"><b>${big}</b><span>${esc(lbl)}</span></div><span class="rchip">${t ? esc(t[1]) : 'Estreno'}</span></div>
<ul>${lines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${est ? `<p class="rest">${est}</p>` : ''}<p class="fine">Estimación según su historial en la tienda; Epic no anuncia las vueltas.</p></section>`;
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
  const ri = col[it.id]?.w ? rarityInfo(it.h, null, true) : null;
  const tip = ri?.est ? (ri.overdue ? '<span class="out est">Ya le toca volver</span>' : `<span class="out est">≈ vuelve a ${esc(approxDay(ri.est))}</span>`) : '';
  return `<span class="out" title="Última vez en tienda: ${esc(fmtDay(l))}">↺ ${d <= 1 ? 'Ayer' : d < 60 ? `Hace ${d} días` : esc(fMonth.format(new Date(l + 'T12:00:00Z')))}</span>${tip}`;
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
  if (S.ish && S.ish.data.shopDate === S.shopDay) indexItemshop(); else { S.ish = null; loadItemshop(); }
  if (S.osi) applyOsirion(); else loadOsirion();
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
  const sectioned = S.filt.sort === 'shop';
  $('#snav').classList.toggle('hidden', !sectioned);
  if (sectioned) {
    const secs = new Map();
    for (const o of l) { if (!secs.has(o.sec)) secs.set(o.sec, { i: o.secI, r: o.secR, c: o.secC, bg: '', l: [] }); const x = secs.get(o.sec); x.l.push(o); if (!x.bg && o.bg) x.bg = o.bg; }
    const arr = [...secs].sort((a, b) => b[1].r - a[1].r || a[1].i - b[1].i).map(([n, x]) => ({ n, x }));
    // «Lo más vendido de hoy» (España), en la tercera posición como en fortnite.com
    const best = (S.best || []).map(id => S.offers.find(o => o.offerId === id)).filter(Boolean);
    const plain = !S.filt.q && S.filt.cat === 'all' && !S.filt.tg.size && !S.filt.rar && !S.filt.col && !S.filt.wish;
    if (best.length >= 3 && plain) arr.splice(Math.min(2, arr.length), 0, { n: 'Lo más vendido de hoy', x: { c: '', l: best }, best: true });
    const seenR = new Set(), rare = l.filter(o => o.ri && !o.ri.debut && o.ri.away >= 180 && !seenR.has(o.id) && seenR.add(o.id)).sort((a, b) => b.ri.away - a.ri.away);
    if (rare.length >= 2 && plain) arr.splice(Math.min(3, arr.length), 0, { n: 'Vuelven tras mucho tiempo', x: { c: '', l: rare.slice(0, 16) }, best: true });
    S.secList = arr.map(({ n, x, best: isBest }, k) => {
      const lead = isBest ? x.l[0] : (orderInSection(x.l)[0] || x.l[0]), f = lead?.colors || {};
      const sid = isBest ? '' : (x.l.find(o => o.secId)?.secId || '');
      return { n, c: x.c, id: 'sec-' + k, bg: { k: n, tex: (sid && S.secBg?.[sid]) || '', img: lead?.img || '', c1: hex(f.color1) || '#3a4bb0', c2: hex(f.color2) || hex(f.color1) || '#2a3590', c3: hex(f.color3) || '#0f1338', th: isBest ? 'glow' : secTheme(n, x.l) } };
    });
    arr.forEach(({ n: name, x, best: isBest }, k) => {
      if (isBest) { html += `<section class="ssec" id="sec-${k}" data-sec="${esc(name)}" data-k="${k}"><h2 class="stitle">${esc(name)}</h2><div class="carousel">${x.l.map(tileHTML).join('')}</div></section>`; return; }
      const base = orderInSection(x.l);
      const exact = base.filter(o => o.ish).length >= base.length * .6;
      const list = exact ? base.map((o, q) => [o, o.ish ? o.ish.k : 1e4 + q]).sort((a, b) => a[1] - b[1]).map(a => a[0]) : base;
      const isTracks = list.length > 12 && list.every(o => o.c === 'canciones');
      const shown = isTracks && !S.allTracks ? list.slice(0, 8) : list;
      html += `<section class="ssec" id="sec-${k}" data-sec="${esc(name)}" data-k="${k}"><h2 class="stitle">${esc(name)}</h2><div class="sgrid">${shown.map(tileHTML).join('')}</div>${shown.length < list.length ? `<button class="vertodo" data-alltracks>Ver todo</button>` : ''}</section>`;
    });
  } else html = `<div class="sgrid flat">${l.map(tileHTML).join('')}</div>`;
  if (sectioned && S.packs?.length) {
    const club = S.packs.filter(p => p.club), packs = S.packs.filter(p => !p.club);
    S.secList.push({ n: 'Lotes y ofertas especiales', c: '', id: 'sec-packs', bg: { k: 'packs', img: S.packs[0]?.wide || '', c1: '#6a3cff', c2: '#3a1d9e', c3: '#120a36', th: 'glow' } });
    html += `<section class="ssec" id="sec-packs" data-sec="Lotes y ofertas especiales" data-k="${S.secList.length - 1}"><h2 class="stitle">Lotes y ofertas especiales</h2>
<p class="pkintro">Mejora tu experiencia de Fortnite con estos packs que incluyen trajes, accesorios, misiones, paVos adicionales y mucho más. Se compran con dinero real en la Epic Games Store.</p>
<div class="pkgrid">${packs.map(p => `<a class="pk" href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.wide || p.tall)}" alt="" loading="lazy"><div><b>${esc(p.t)}</b><span>${esc(p.p)}${p.po && p.po !== p.p ? ` <s>${esc(p.po)}</s>` : ''}</span>${p.end && Date.parse(p.end) - Date.now() < 30 * 864e5 ? `<em>Hasta el ${esc(fShort.format(new Date(p.end)))}</em>` : ''}</div></a>`).join('')}</div>
${club.map(p => `<a class="pkclub" href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.wide || p.tall)}" alt="" loading="lazy"><div><b>${esc(p.t)}</b><span>${esc(p.p)} al mes</span><p>${esc(p.d)}</p></div></a>`).join('')}</section>`;
  }
  if (S.ish?.meta?.attribution?.url) html += `<p class="attr">Orden y enlaces de la tienda: <a href="${esc(S.ish.meta.attribution.url)}" target="_blank" rel="noopener">${esc(S.ish.meta.attribution.text || 'Data from itemshop.gg')}</a> · Datos: Fortnite-API y <a href="https://fnapi.osirion.gg" target="_blank" rel="noopener">Osirion</a></p>`;
  $('#shop').innerHTML = html;
  if (sectioned) buildSecNav(); else setSecBg(null);
  watchCycles();
}

/* tema visual de cada sección para su fondo */
function secTheme(name, list) {
  const n = norm(name);
  if (/star ?wars/.test(n)) return 'starwars';
  if (/invern|navid|elf on the shelf|elfo|nieve|winter|helad|festival de invierno/.test(n)) return 'winter';
  if (/pistas|jam|musica|cancion/.test(n)) return 'music';
  if (/vehicul|motores|racing|mustang|mercedes|takumi|recoil|porsche|ferrari|lamborghini/.test(n)) return 'speed';
  if (/hololive|miku|doki|anime|kawaii/.test(n)) return 'anime';
  if (/lego/.test(n)) return 'lego';
  const cnt = {}; for (const o of list) if (isCollab(o.th) || o.th === 'xmas' || o.th === 'halloween') cnt[o.th] = (cnt[o.th] || 0) + 1;
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= list.length * .4) return { xmas: 'winter', frozen: 'winter', icon: 'stage', gaming: 'neon', lamborghini: 'speed' }[top[0]] || top[0];
  if (list.every(o => o.c === 'canciones')) return 'music';
  if (list.every(o => o.c === 'vehiculos')) return 'speed';
  return 'glow';
}

/* las tarjetas cambian solas de estilo, como en fortnite.com */
let cycIO = null, cycT = null;
const cycVis = new Set();
function watchCycles() {
  cycIO?.disconnect(); cycVis.clear();
  cycIO = new IntersectionObserver(es => { for (const e of es) e.isIntersecting ? cycVis.add(e.target) : cycVis.delete(e.target); }, { rootMargin: '0px' });
  $$('#shop .tile, #drops .tile').forEach(t => { const o = S.offerById.get(t.dataset.o); if (o && o.frames && o.frames.length > 1) { t._fr = o.frames; t._k = 0; cycIO.observe(t); } });
  clearInterval(cycT);
  cycT = setInterval(() => {
    if (document.hidden || S.view !== 'tienda') return;
    for (const t of cycVis) {
      const img = t.querySelector('.ti.cyc:not(.wipe)'); if (!img || t._busy) continue;
      const k = (t._k + 1) % t._fr.length, src = t._fr[k];
      const pre = new Image();
      pre.onload = () => {
        t._k = k; t._busy = true;
        const nx = img.cloneNode(); nx.src = src; nx.classList.add('wipe'); nx.removeAttribute('loading');
        const sh = document.createElement('i'); sh.className = 'wipe-shine';
        img.after(nx, sh); img.classList.add('wout');
        const done = () => { if (!t._busy) return; nx.classList.remove('wipe'); img.remove(); sh.remove(); t._busy = false; };
        nx.addEventListener('animationend', done, { once: true });
        setTimeout(() => { if (t._busy) done(); }, 1500);
      };
      pre.onerror = () => { t._k = k; }; pre.src = src;
    }
  }, 3000);
}

/* el fondo de toda la app cambia según la sección en la que estás */
function setSecBg(bg) {
  const a = $('#secbg'); if (!a) return;
  const key = bg ? bg.k + '|' + (bg.tex || '') : '';
  if (a.dataset.k === key) return;
  a.dataset.k = key;
  const layers = a.children, next = layers[a.dataset.f === '1' ? 0 : 1], prev = layers[a.dataset.f === '1' ? 1 : 0];
  a.dataset.f = a.dataset.f === '1' ? '0' : '1';
  if (!bg) { next.className = ''; next.innerHTML = ''; next.style.cssText = ''; }
  if (bg) {
    next.className = 'sb-' + bg.th;
    next.style.cssText = `--c1:${bg.c1};--c2:${bg.c2};--c3:${bg.c3}`;
    next.innerHTML = bg.tex ? `<b class="sb-tex" style="background-image:url('${String(bg.tex).replace(/'/g, '%27')}')"></b>` : `<b class="sb-tint"></b>${bg.img ? `<b class="sb-art" style="background-image:url('${String(bg.img).replace(/'/g, '%27')}')"></b>` : ''}<b class="sb-pat"></b><b class="sb-grain"></b>`;
    if (bg.tex) next.className = 'sb-real';
  }
  requestAnimationFrame(() => { next.classList.add('on'); prev.classList.remove('on'); });
  document.body.classList.toggle('has-secbg', !!bg);
}

/* itemshop.gg: orden exacto de Epic dentro de cada sección y enlace directo de fortnite.com */
async function loadOsirion() {
  try {
    const j = await getJSON('data/osirion.json?d=' + S.shopDay, { tries: 1, timeout: 15000 });
    if (!j?.offers) return;
    S.osi = j; applyOsirion(); renderShop();
  } catch { }
}
function applyOsirion() {
  const j = S.osi; if (!j) return;
  S.secBg = {}; for (const [id, v] of Object.entries(j.bgs || {})) S.secBg[id] = v.t;
  S.best = j.best || [];
  for (const o of S.offers) {
    const r = j.offers[o.offerId]; o.osi = r || null;
    if (r && r.p && r.p.length) { o.img = r.p[0]; if (r.p.length > 1) { o.frames = r.p; o.fk = 'p'; } }
  }
}
async function loadPacks() {
  try { const j = await getJSON('data/packs.json?d=' + utcDay(Date.now()), { tries: 1, timeout: 12000 }); S.packs = (j.items || []).filter(p => !p.end || Date.parse(p.end) > Date.now()); if (S.packs.length) renderShop(); } catch { }
}
async function loadItemshop() {
  try {
    const j = await getJSON('data/itemshop.json?d=' + S.shopDay, { tries: 1, timeout: 15000 });
    if (!j?.data?.sections || j.data.shopDate !== S.shopDay) return;
    S.ish = j; indexItemshop(); renderShop();
  } catch { }
}
function indexItemshop() {
  if (!S.ish) return;
  const pos = new Map(), bundles = [];
  S.ish.data.sections.forEach((sec, si) => (sec.items || []).forEach((it, k) => {
    const rec = { si, k, url: /^https:\/\/www\.fortnite\.com\//.test(it.sourceUrl || '') ? it.sourceUrl : '', t: sec.title };
    if (it.type === 'Bundle') bundles.push({ rec, ids: new Set((it.contents || []).map(c => String(c.itemKey || '').split(':').pop().toLowerCase())) });
    else { const id = String(it.id || '').toLowerCase(); if (id && !pos.has(id)) pos.set(id, rec); }
  }));
  for (const o of S.offers) {
    let rec = null;
    if (o.isB) { let best = 0; for (const b of bundles) { const n = o.items.filter(x => b.ids.has(String(x.id).toLowerCase())).length; if (n > best) { best = n; rec = b.rec; } } }
    else rec = pos.get(String(o.m.id).toLowerCase()) || null;
    o.ish = rec;
    if (o.sec === 'Más artículos' && rec) { if (/vehicle/i.test(rec.t)) { o.sec = 'Accesorios de vehículo'; o.secR = -1; } else if (/also available/i.test(rec.t)) { o.sec = 'También disponible'; o.secR = -2; } }
  }
}
const buyUrl = o => o?.osi?.u ? o.osi.u + (o.osi.u.includes('?') ? '&' : '?') + 'lang=es-ES' : o?.ish?.url ? o.ish.url + (o.ish.url.includes('?') ? '&' : '?') + 'lang=es-ES' : 'https://www.fortnite.com/item-shop?lang=es-ES';

/* barra fija con la sección actual y desplegable de secciones */

function buildSecNav() {
  const list = S.secList || [];
  let h = '', k = 0;
  while (k < list.length) {
    const s = list[k];
    if (s.c) {
      const grp = []; while (k < list.length && list[k].c === s.c) grp.push(list[k++]);
      h += `<div class="sdg"><button class="sdi cat" data-cat-t>${esc(s.c)}<i></i></button><div class="sdsub">${grp.map(x => `<button class="sdi" data-go="${x.id}">${esc(x.n)}</button>`).join('')}</div></div>`;
    } else { h += `<button class="sdi" data-go="${s.id}">${esc(s.n)}</button>`; k++; }
  }
  $('#sdrop').innerHTML = h;
  $('#snavName').textContent = list[0]?.n || '';
  if (S.view === 'tienda' && list[0]) setSecBg(list[0].bg);
  S.curSec = null; syncSec();
}
// sección actual: la última cuyo título ya pasó bajo la barra (también arriba del todo)
function syncSec() {
  secTick = 0;
  if (S.view !== 'tienda') return;
  const secs = document.querySelectorAll('#shop .ssec'); if (!secs.length) return;
  let cur = secs[0];
  for (const x of secs) { if (x.getBoundingClientRect().top <= 150) cur = x; else break; }
  if (cur === S.curSec) return;
  S.curSec = cur; $('#snavName').textContent = cur.dataset.sec;
  const sx = S.secList?.[+cur.dataset.k]; if (sx && S.filt.sort === 'shop') setSecBg(sx.bg);
}
let secTick = 0;
addEventListener('scroll', () => { if (!secTick) secTick = requestAnimationFrame(syncSec); }, { passive: true });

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

const ytThumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
const fmtDur = sec => sec ? `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}` : '';
function bigPrice(o) { return o.p ? `<div class="pgp">${vIcon()}<b>${nf.format(o.p)}</b>${o.reg > o.p ? `<s>${nf.format(o.reg)}</s>` : ''}</div>` : '<div class="pgp"><b>Gratis</b></div>'; }
function stageHTML(id, slides, mode, hidden) {
  if (!slides.length) return '';
  return `<div class="stage" id="${id}" data-mode="${mode}"${hidden ? ' hidden' : ''}>
<div class="slides">${slides.map((x, k) => `<div class="slide" data-k="${k}"${x.vid ? ` data-yt="${esc(x.vid)}"` : ''}><img class="sart${x.vid ? ' cover' : ''}" src="${esc(x.img)}" alt="" ${k ? 'loading="lazy"' : ''} onerror="this.style.opacity=0"></div>`).join('')}</div>
${slides.length > 1 ? `<button class="sl-nav prev" data-sl="-1" aria-label="Anterior">‹</button><button class="sl-nav next" data-sl="1" aria-label="Siguiente">›</button>` : ''}
${mode === 'v' ? '' : `<p class="cap">${esc(slides[0].n || '')}</p>`}
${mode !== 'v' && slides.length > 1 && slides.length <= 12 ? `<div class="dots">${slides.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
</div>${mode === 'v' ? `<p class="vcap" data-for="${id}"${hidden ? ' hidden' : ''}>${esc(slides[0].n || '')}${slides.length > 1 ? ` <span>1/${slides.length}</span>` : ''}</p>` : ''}${mode === 'i' && slides.length > 1 ? `<div class="thumbs" data-for="${id}">${slides.map((x, k) => `<button class="thb${k ? '' : ' on'}" data-th="${k}" aria-label="${esc(x.n || 'Imagen ' + (k + 1))}"><img src="${esc(x.img)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}`;
}
function openOffer(o) {
  S.cur = { type: 'o', key: o.key };
  const items = o.isB ? o.items : [o.m];
  const vids = items.map(it => ({ n: it.n, vid: it.vid || '', img: it.vid ? ytThumb(it.vid) : (o.isB ? it.imgL || it.img : o.img) }));
  const hasVid = vids.some(v => v.vid);
  const gal = (() => {
    // trajes: solo los estilos de cuerpo entero, sin primeros planos
    if (!o.isB && o.m.t === 'outfit') {
      const ch = o.m.v?.find(v => v.o.length > 1);
      if (o.fk === 'p' && o.frames?.length > 1) return o.frames.map((u, k) => [ch && ch.o.length === o.frames.length ? `Estilo · ${ch.o[k].n}` : k ? `Estilo ${k + 1}` : 'Estilo original', u]);
      return [['', o.img]];
    }
    const g = galleryList(o.isB ? null : o.m, o.isB ? (o.gal.filter(x => x[0] === 'Lote').length ? o.gal.filter(x => x[0] === 'Lote') : o.gal.slice(0, 1)) : o.gal);
    if (o.isB) for (const it of o.items) { const u = it.imgL || it.img; if (u && !g.some(x => x[1] === u)) g.push([it.n, u]); }
    else for (const v of o.m.v || []) for (const op of v.o) if (g.length < 36 && !g.some(x => x[1] === op.i)) g.push([`Estilo · ${op.n || v.c}`, op.i]);
    return g.length ? g : [['', o.img]];
  })().map(([l, u]) => ({ n: l, img: u }));
  const parent = !o.isB ? S.offers.find(b => b.isB && b.items.some(x => x.id === o.m.id)) : null;
  const c1 = hex(o.colors?.color1) || '#3b4a9a', c3 = hex(o.colors?.color3) || '#11143a';
  const sec = S.offers.find(x => x.sec === o.sec && x.bg);
  const bDisc = /descuento|off\b|rebaj/i.test(o.banner || '');
  const tags = [o.banner && !bDisc && `<span class="tg y">${esc(o.banner)}</span>`, leaveLabel(o.out) === 'Último día' && '<span class="tg g">Termina hoy</span>', bDisc ? `<span class="dpill">${esc(o.banner)}</span>` : o.isB && o.reg > o.p && `<span class="dpill">${nf.format(o.reg - o.p)} pavos de descuento</span>`].filter(Boolean).join('');
  const typeLn = o.isB ? '' : `${o.m.s ? `<span class="ser">${esc(o.m.s)}</span>` : ''}<span class="typ">${esc(o.m.k === 'track' ? 'Pista de improvisación' : (o.m.tl || catLabel(o.m.c)))}</span>`;
  const desc = !o.isB ? [o.m.d, o.m.intro && o.m.intro.replace(/^introducido en:\s*/i, 'Se introduce en '), o.m.set && `Parte del set ${o.m.set}.`].filter(Boolean) : [];
  const outTxt = o.out && o.out.getFullYear() < 9000 ? `Puedes comprar este objeto hasta el ${fmtDT(o.out)} (hora de España).` : '';
  const seen = o.hk ? (o.isNew ? 'Primera vez en la tienda' : o.cont ? 'Ya estaba ayer en la tienda' : `Última vez en tienda: ${fmtDay(o.last)} · hace ${plural(o.away, 'día', 'días')}`) : '';
  openSheet(`<div class="pg" style="--c1:${c1};--c3:${c3}${sec ? `;--pbg:url('${esc(sec.bg)}')` : ''}">
<div class="pgbar"><button class="back" data-close aria-label="Volver a la tienda">‹ <span>Tienda</span></button><b class="pgbt">${esc(o.name)}</b></div>
<div class="pgh">${tags ? `<div class="tgs static">${tags}</div>` : ''}${typeLn ? `<div class="typeln">${typeLn}</div>` : ''}
<h1 class="pgt">${esc(o.name)}</h1>${o.isB ? '<p class="pgsub">Precio de los objetos incluidos:</p>' : ''}${bigPrice(o)}</div>
${hasVid ? '<div class="mtabs"><button class="on" data-mt="i">Imágenes</button><button data-mt="v">Vídeo</button></div>' : ''}
${stageHTML('sti', gal, 'i', false)}${hasVid ? stageHTML('stv', vids, 'v', true) : ''}
<div class="pgbody">
${o.m.k === 'track' && !o.isB ? `<div class="tinfo"><span>Pista de improvisación</span>${o.m.yr ? `<span>${esc(o.m.yr)}</span>` : ''}${o.m.dur ? `<span>${fmtDur(o.m.dur)}</span>` : ''}</div>${o.m.art && !(o.m.d || '').includes(o.m.art) ? `<p class="dtxt">${esc(o.m.art)}</p>` : ''}` : ''}
${desc.map(t => `<p class="dtxt">${esc(t)}</p>`).join('')}
${outTxt ? `<p class="fine">${esc(outTxt)}</p>` : ''}
${bigPrice(o)}
<a class="buyb" href="${esc(buyUrl(o))}" target="_blank" rel="noopener"${o.osi?.u || o.ish?.url ? '' : ` data-buy="${esc(o.name)}"`}>Comprar en Fortnite</a>
${parent ? `<p class="partof">Forma parte de <b>${esc(parent.name)}</b></p><button class="verb" data-goto="${esc(parent.key)}">Ver oferta</button>` : ''}
${actionsHTML(o.id)}
<button class="wide ghost" data-calc="${esc(o.key)}">${S.calcSel?.includes(o.key) ? '✓ Calculadora' : '+ Calculadora'}</button>
${seen ? `<p class="seen">${esc(seen)}</p>` : ''}
${!o.isB || o.items.length === 1 ? rareHTML(o.ri, o.out) : ''}
${o.isB ? `<h3 class="inc">Incluido en la oferta</h3><div class="incg">${o.items.map(it => `<button class="inct" data-incl="${esc(it.id)}" style="--c1:${c1};--c3:${c3}"><img src="${esc(it.imgL || it.img)}" alt="" loading="lazy"><span class="it">${esc(it.k === 'track' ? 'Pista de improvisación' : (it.tl || catLabel(it.c)))}</span><b>${esc(it.n)}</b></button>`).join('')}</div>` : ''}
${o.hk ? `<h3 class="inc">Historial en la tienda</h3>${histHTML(o.items.find(x => x.h && x.h.length)?.h)}` : ''}
${o.m.v && !o.isB ? stylesHTML(o.m.v) : ''}
</div></div>`, 'page');
  S.sheetItems = new Map(o.items.map(x => [x.id, x]));
  S.stageCaps = { stv: vids.map(v => v.n), sti: gal.map(g => g.n) };
  bindStages();
  const box = $('.sheet .box'), bar = $('.sheet .pgbar');
  if (box && bar) { let on = false; box.addEventListener('scroll', () => { const v = box.scrollTop > 60; if (v !== on) { on = v; bar.classList.toggle('sc', v); } }, { passive: true }); }
}
function bindStages() {
  $$('.sheet .stage').forEach(st => {
    const sl = st.querySelector('.slides');
    let t;
    sl.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => stageGo(st, Math.round(sl.scrollLeft / sl.clientWidth), false), 120); }, { passive: true });
    stageGo(st, 0, false);
  });
}
function stageGo(st, k, scroll = true) {
  const sl = st.querySelector('.slides'), sls = [...sl.children];
  k = Math.max(0, Math.min(sls.length - 1, k));
  if (scroll) sl.scrollTo({ left: k * sl.clientWidth, behavior: 'smooth' });
  st.querySelectorAll('.dots i').forEach((d, x) => d.classList.toggle('on', x === k));
  sls.forEach((s2, x) => s2.classList.toggle('cur', x === k));
  const tb = $(`.sheet .thumbs[data-for="${st.id}"]`);
  if (tb) { tb.querySelectorAll('.thb').forEach((b, x) => b.classList.toggle('on', x === k)); const b = tb.children[k]; if (b) tb.scrollTo({ left: b.offsetLeft - tb.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' }); }
  const cap = st.querySelector('.cap'); if (cap) cap.textContent = S.stageCaps?.[st.id]?.[k] ?? cap.textContent;
  const vc = $(`.sheet .vcap[data-for="${st.id}"]`); if (vc) vc.innerHTML = esc(S.stageCaps?.[st.id]?.[k] || '') + (sls.length > 1 ? ` <span>${k + 1}/${sls.length}</span>` : '');
  if (st.dataset.mode !== 'v' || st.hidden) return;
  sls.forEach((s, x) => { const f = s.querySelector('iframe'); if (x !== k && f) f.remove(); });
  const cur = sls[k];
  if (cur?.dataset.yt && !cur.querySelector('iframe')) {
    const id = encodeURIComponent(cur.dataset.yt);
    cur.insertAdjacentHTML('beforeend', `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=1&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&fs=1" title="Vídeo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen frameborder="0"></iframe>`);
  }
}
function ytCmd(st, func) { const f = st.querySelector('iframe'); if (f) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*'); }
function galleryList(it, extra = []) {
  const seen = new Set(), out = [];
  const add = (l, u) => { if (u && !seen.has(u)) { seen.add(u); out.push([l, u]); } };
  for (const [l, u] of extra) add(l, u);
  if (it) {
    const big = it.imgL && it.imgL !== it.img;
    add(it.t === 'outfit' ? 'Cuerpo entero' : 'Imagen', it.imgL);
    if (big && it.t !== 'outfit') add('Icono', it.img);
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
    rows.push(['Días en la tienda', nf.format(h.length)]);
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
${inShop ? `<div class="two"><a class="wide buy" href="${esc(buyUrl(inShop))}" target="_blank" rel="noopener"${inShop.ish?.url ? '' : ` data-buy="${esc(it.n)}"`}>Comprar en Fortnite</a><button class="wide ghost" data-goto="${esc(inShop.key)}">Ver oferta</button></div>` : ''}
${mediaHTML(it, [])}
${h.length ? rareHTML(rarityInfo(h, null, !inShop), inShop?.out) : ''}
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
    $('#catalog').innerHTML = l.length ? '<div id="cgrid"></div><div id="csent" style="height:1px"></div>' : '<div class="empty"><b>Sin resultados</b>Prueba con otra búsqueda o quita filtros.</div>';
  }
  const g = $('#cgrid'); if (!g) return;
  const next = S.clist.slice(S.cshown, S.cshown + 72);
  g.insertAdjacentHTML('beforeend', `<div class="grid sm cchunk">${next.map(x => itemCard(x)).join('')}</div>`);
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
  try { const im = await getJSON('data/drops-img.json?t=' + Date.now(), { tries: 1, timeout: 10000 }); for (const d of S.drops) if (im[d.id]?.img) d.img = im[d.id].img; } catch { }
  if (S.view === 'drops') renderDrops();
  dropBanner();
}
const dropState = d => { const now = Date.now(), a = Date.parse(d.start), b = Date.parse(d.end); return b <= now ? 'end' : a > now ? 'soon' : 'live'; };
const DTYPE = { twitch: 'Twitch Drop', event: 'Recompensa de evento', code: 'Código oficial', free: 'Gratis', quest: 'Misiones' };
function dropCard(d) {
  const st = dropState(d);
  if (!d.img && S.news) { const key = norm(d.search || d.title).split(' ').filter(w => w.length > 3); const n = S.news.find(x => x.image && key.some(w => norm(x.title + ' ' + x.body).includes(w))); if (n) d.img = n.image; }
  return `<article class="drop${st === 'live' ? ' live' : ''}">
<div class="dimg t-${/oro|gold|dorad/i.test(d.title) ? 'mythic' : d.item?.th || 'epic'}">${d.img ? `<img src="${esc(d.img)}" alt="" loading="lazy">` : '<svg><use href="#i-gift"/></svg>'}</div>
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
<div class="panel"><h2>Gratis en la tienda hoy</h2>${free.length ? `<p>${plural(free.length, 'artículo gratuito', 'artículos gratuitos')} ahora mismo. Se reclaman desde la tienda del juego.</p><div class="sgrid flat" style="margin-top:12px">${free.map(tileHTML).join('')}</div>` : '<p>Hoy no hay ningún artículo gratuito en la tienda. Esta sección se actualiza sola en cada rotación.</p>'}</div>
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
    const L0 = S.leaks;
    if (!S.passes) { await loadPasses(); if (S.newsTab !== 'leak') return; }
    const inPass = new Set(); for (const P of S.passes || []) for (const c of P.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) if (r.id) inPass.add(String(r.id).toLowerCase());
    const L = L0.err ? L0 : { ...L0, list: L0.list.filter(x => !inPass.has(String(x.id).toLowerCase())) };
    const nPass = L0.err ? 0 : L0.list.length - L.list.length;
    if (L.err) { box.innerHTML = '<div class="err">No se han podido cargar las filtraciones ahora mismo.</div>'; return; }
    const sets = {}; for (const x of L.list) if (x.set) sets[x.set] = (sets[x.set] || 0) + 1;
    const cols = {}; for (const x of L.list) if (isCollab(x.th)) cols[x.th] = (cols[x.th] || 0) + 1;
    box.innerHTML = `<div class="panel" style="border-color:rgba(255,214,10,.45);background:rgba(255,214,10,.06)"><span class="bd leak">FILTRACIÓN</span>
<h2 style="margin-top:10px">En los archivos del juego</h2><p>Aún no han salido en la tienda${nPass ? ` (sin contar ${plural(nPass, 'objeto que ya está', 'objetos que ya están')} en el pase)` : ''}${L.build ? ` · versión ${esc(String(L.build).replace(/^\+\+Fortnite\+Release-/, '').replace(/-CL-.*$/, ''))}` : ''}. Sin confirmar por Epic.</p>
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
  box.innerHTML = `<p class="note" style="margin:0 0 12px">${plural(days.length, 'tienda guardada', 'tiendas guardadas')}. Toca un día para ver qué se vendió.</p><div class="rows">${days.map(x => `<div class="row" data-hday="${esc(x.d)}" data-src="${x.src}" role="button" tabindex="0"><div class="tx"><b>${esc(cap1(fLong.format(new Date(x.d + 'T12:00:00Z'))))}</b><small>${plural(x.n, 'artículo', 'artículos')}</small></div><span class="pr">Ver</span></div>`).join('')}</div>`;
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
<p>De dónde salen los datos:</p>
<ul class="src">
<li><a href="https://fortnite-api.com" target="_blank" rel="noopener">Fortnite-API</a>: tienda, catálogo, historial, noticias y filtraciones.</li>
<li><a href="https://itemshop.gg" target="_blank" rel="noopener">itemshop.gg</a>: orden exacto de la tienda y enlaces de compra (Data from itemshop.gg).</li>
<li><a href="https://fnapi.osirion.gg" target="_blank" rel="noopener">Osirion</a>: fondos de sección, estilos, lo más vendido en España y pases de temporada.</li>
<li><a href="https://store.epicgames.com/es-ES/p/fortnite" target="_blank" rel="noopener">Epic Games Store</a>: packs de pago en euros.</li>
<li><a href="https://status.epicgames.com" target="_blank" rel="noopener">Epic Games Public Status</a>: estado de servidores.</li>
</ul>
<p class="note">Versión 2.0</p></div>`;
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


/* ================= próximas colaboraciones ================= */
async function loadCollabs() {
  try { const j = await getJSON('data/collabs.json?t=' + Date.now(), { tries: 2 }); S.collabs = j; LS.set('collabs', j); }
  catch { S.collabs = LS.get('collabs', null) || { items: [] }; }
}
const todayES = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const fDayShort = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
function collabsHTML() {
  const C = S.collabs || { items: [] }, today = todayES();
  const items = (C.items || []).filter(x => !x.date || x.date >= today);
  const dated = items.filter(x => x.date).sort((a, b) => a.date.localeCompare(b.date)), soon = items.filter(x => !x.date);
  const days = d => Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);
  const card = x => {
    const n = x.date ? days(x.date) : null;
    const when = x.date ? (n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`) : (x.status || 'Próximamente');
    return `<article class="colc${n === 0 ? ' today' : ''}${x.status ? ' doubt' : ''}">
<div class="colw"><b${when.length > 8 ? ' class="sm"' : ''}>${esc(when)}</b>${x.date ? `<span>${esc(fDayShort.format(new Date(x.date + 'T12:00:00Z')))}</span>` : '<span>Sin fecha</span>'}</div>
<div class="colt">${x.name !== x.who || x.kind ? `<p class="colf">${esc(x.name)}${x.kind === 'uefn' ? ' · <em>para creadores</em>' : ''}</p>` : ''}<h3>${esc(x.who)}</h3><p>${esc(x.what)}</p>
<a class="colsrc" href="${esc(x.src)}" target="_blank" rel="noopener">Fuente</a></div></article>`;
  };
  return `<p class="colnote"><span class="bd ok">ANUNCIADAS</span> Solo lo anunciado por Epic o la marca. Cuando pasa su día, desaparece sola.</p>
${dated.length ? `<h3 class="inc">Con fecha</h3><div class="cols">${dated.map(card).join('')}</div>` : ''}
${soon.length ? `<h3 class="inc">Próximamente</h3><div class="cols">${soon.map(card).join('')}</div>` : ''}
${!items.length ? '<div class="empty"><b>Nada anunciado</b>Ahora mismo no hay colaboraciones anunciadas pendientes.</div>' : ''}
<button class="colleak" data-menu="leakcol"><b>¿Y las filtradas?</b><span>Lo que ya está en los archivos del juego, sin confirmar por Epic ›</span></button>
<p class="attr">Lista revisada el ${esc(fmtDT(new Date(C.updated || Date.now())))}</p>`;
}

/* ================= pase de batalla ================= */
const faIcon = id => id ? `https://fortnite-api.com/images/cosmetics/br/${String(id).toLowerCase()}/icon.png` : '';
window.fbImg = el => { const f = el.dataset.fb; if (f && el.getAttribute('src') !== f) el.src = f; else el.style.opacity = 0; };
const PCUR = { AthenaBattleStar: ['★', 'estrella de batalla', 'estrellas de batalla'], JunoSeasonPassCurrency: ['◆', 'punto de pase', 'puntos de pase'], MusicPassNote: ['♪', 'nota', 'notas'] };
let passLoad = null;
function loadPasses() {
  if (S.passes && Date.now() - (S.passesAt || 0) < 30 * 6e4) return Promise.resolve();
  return passLoad ||= getJSON('data/passes.json?t=' + Date.now(), { tries: 2 })
    .then(j => { S.passes = j.passes || []; S.passesAt = Date.now(); LS.set('passes', j); })
    .catch(() => { const c = LS.get('passes', null); S.passes = c?.passes || []; })
    .finally(() => { passLoad = null; });
}
const bpMain = e => e.r.find(x => /character/.test(x.ti)) || e.r.find(x => /^vtid_character_/i.test(x.id)) || e.r.find(x => x.t !== 'Estilo') || e.r[0];
// estilos de color (fichas de estilo): el juego solo trae una muestra de color, así que se enseña la skin a la que pertenecen
const VT_KIND = { character: 'Traje', backpack: 'Mochila', contrail: 'Estela', glider: 'Ala delta', pickaxe: 'Pico', emote: 'Gesto', wrap: 'Envoltorio' };
function bpTokenInfo(P, e) {
  if (!e.r.length || !e.r.every(x => x.ti === 'varianttoken')) return null;
  const m = e.r.find(x => /^vtid_character_/i.test(x.id)) || e.r[0];
  const key = (m.id.match(/^VTID_[A-Za-z]+_([A-Za-z0-9]+)_/i) || [])[1];
  let base = null;
  if (key) for (const c of P.cats) for (const pg of c.pages) for (const x of pg) for (const r of x.r) if (!base && /character/.test(r.ti) && r.id.toLowerCase().startsWith('character_' + key.toLowerCase())) base = r;
  const kindOf = x => VT_KIND[(x.id.match(/^VTID_([A-Za-z]+)_/i) || [])[1]?.toLowerCase().replace('backbling', 'backpack')] || x.bt || x.t;
  const ORD = ['Traje', 'Mochila', 'Pico', 'Ala delta', 'Estela', 'Gesto', 'Envoltorio'];
  const kinds = [...new Set(e.r.map(kindOf))].sort((a, b) => (ORD.indexOf(a) + 1 || 99) - (ORD.indexOf(b) + 1 || 99));
  // imágenes reales del estilo (sacadas de los estilos de cada objeto); la del traje primero
  const parts = [];
  for (const x of [...e.r].sort((a, b) => /^vtid_character_/i.test(b.id) - /^vtid_character_/i.test(a.id))) { const u = x.ri || x.rc; if (u && !parts.some(p => p.img === u)) parts.push({ n: x.n, bn: x.bn || '', t: kindOf(x), img: u, rec: !x.ri }); }
  if (m.full) parts.unshift({ n: m.n, bn: m.bn || base?.n || '', t: 'Traje', img: m.full, rec: false, full: true });
  const img = m.full || m.ri || m.rc || parts[0]?.img || '';
  return { m, base, kinds, parts, img, full: !!m.full, rec: !m.full && !!img && !m.ri && !parts.find(p => p.img === img && !p.rec) };
}
const bpMystery = e => e.r.length && e.r.every(x => x.n === '???');
function passStats(P) {
  let n = 0, free = 0, vb = 0, cost = 0, quests = 0, outfits = 0;
  for (const c of P.cats) for (const pg of c.pages) for (const e of pg) {
    if (e.q) { quests++; continue; }
    if (!e.r.length || bpMystery(e)) continue;
    n++; if (e.f) free++; cost += e.c || 0;
    for (const r of e.r) { if (/pavos/i.test(r.n) || r.ti === 'currency') vb += r.x || 0; if (/character/.test(r.ti)) outfits++; }
  }
  return { n, free, vb, cost, quests, outfits };
}
function bpTile(P, ci, pi, ei) {
  const e = P.cats[ci].pages[pi][ei], cur = PCUR[P.cur] || ['★', 'punto', 'puntos'];
  const at = `data-bp="${ci}.${pi}.${ei}"`;
  if (!e.r.length) return '';
  if (bpMystery(e)) return `<div class="bpt mys${e.w === 2 ? ' w2' : ''}"><b>?</b><span>Se revelará más adelante</span>${e.c != null ? `<i class="bpc">${cur[0]} ${e.c}</i>` : ''}</div>`;
  const tk = bpTokenInfo(P, e);
  if (tk && tk.img) return `<button class="bpt ${tk.rec ? 'vtc' : 'vtr'} t-${esc(tk.m.rar || 'epic')}${e.w === 2 ? ' w2' : ''}" ${at} aria-label="Estilo ${esc(tk.m.n)}" style="--sw:url('${esc(tk.m.img)}')">
<img${tk.full ? ' class="full"' : ''} src="${esc(tk.img)}" alt="" loading="lazy" decoding="async" onerror="this.style.opacity=0">
${e.f ? '<i class="bpf">GRATIS</i>' : ''}${e.q ? '<i class="bpc bpq">MISIÓN</i>' : e.c != null ? `<i class="bpc">${e.c ? `${cur[0]} ${e.c}` : 'Incluido'}</i>` : ''}
<span class="bpn"><b><i class="swd"></i>${esc(tk.m.n)}</b><small>${tk.rec ? 'Recreación' : 'Estilo'}${tk.base ? ' · ' + esc(tk.base.n) : tk.parts[0]?.bn ? ' · ' + esc(tk.parts[0].bn) : ''}</small></span></button>`;
  if (tk && tk.base) return `<button class="bpt vt${e.w === 2 ? ' w2' : ''}" ${at} aria-label="Estilo ${esc(tk.m.n)}" style="--sw:url('${esc(tk.m.img)}')">
<img src="${esc(tk.base.img)}" alt="" loading="lazy" decoding="async" onerror="this.style.opacity=0">
${e.f ? '<i class="bpf">GRATIS</i>' : ''}${e.q ? '<i class="bpc bpq">MISIÓN</i>' : e.c != null ? `<i class="bpc">${e.c ? `${cur[0]} ${e.c}` : 'Incluido'}</i>` : ''}
<span class="bpn"><b><i class="swd"></i>${esc(tk.m.n)}</b><small>Estilo de color · ${esc(tk.base.n)}</small></span></button>`;
  const m = bpMain(e), more = e.r.length - 1;
  return `<button class="bpt t-${esc(m.rar || 'common')}${e.w === 2 ? ' w2' : ''}" ${at} aria-label="${esc(m.n)}">
<img${m.full ? ' class="full"' : ''} src="${esc(m.full || m.img || m.fb || faIcon(m.id))}" data-fb="${esc(m.fb || faIcon(m.id))}" alt="" loading="lazy" decoding="async" onerror="fbImg(this)">
${e.f ? '<i class="bpf">GRATIS</i>' : ''}${e.q ? '<i class="bpc bpq">MISIÓN</i>' : e.c != null ? `<i class="bpc">${e.c ? `${cur[0]} ${e.c}` : 'Incluido'}</i>` : ''}
<span class="bpn"><b>${esc(m.x ? `${nf.format(m.x)} ${m.n}` : m.n)}${more > 0 ? ` <em>+${more}</em>` : ''}</b><small>${esc(m.t)}</small></span></button>`;
}
function renderPass() {
  const box = $('#pass'); if (!box) return;
  if (!S.passes) { box.innerHTML = `<div class="grid" style="margin-top:6px">${'<div class="skel"></div>'.repeat(6)}</div>`; return; }
  if (!S.passes.length) { box.innerHTML = '<div class="panel"><h2>Sin datos del pase</h2><p>Ahora mismo no se ha podido cargar el pase de esta temporada. Se vuelve a intentar sola en la próxima actualización.</p></div>'; setSecBg(null); return; }
  const pi = Math.min(S.passI || 0, S.passes.length - 1), P = S.passes[pi];
  const st = passStats(P), cur = PCUR[P.cur] || ['★', 'punto', 'puntos'];
  const live = P.until && Date.parse(P.until) > Date.now();
  const words = P.n.split(' '); $('#passH').innerHTML = `${esc(words.slice(0, -1).join(' ') || P.n)} <em>${esc(words.length > 1 ? words.at(-1) : '')}</em>`;
  const desc = (P.desc || '').split('\n').map(x => x.trim()).filter(Boolean);
  box.innerHTML = `
${S.passes.length > 1 ? `<div class="seg" id="passSeg">${S.passes.map((x, k) => `<button data-pass="${k}"${k === pi ? ' class="on"' : ''}>${esc(x.n.replace(/^Pase (de |)/i, '').replace(/^./, c => c.toUpperCase()))}</button>`).join('')}</div>` : ''}
<section class="bphero">
  <p class="bpk">${esc(P.n)}${P.num && P.m === 'br' ? ` · temporada ${P.num}` : ''}</p>
  <h2>${esc(P.s)}</h2>
  ${live ? `<div class="cdw"><span>Se puede comprar durante</span><b data-pend="${esc(P.until)}">${fmtLeft(Date.parse(P.until) - Date.now())}</b></div><p class="note">Hasta el ${esc(fmtDT(new Date(P.until)))} (hora de España)</p>` : P.untilT ? `<p class="note">${esc(P.untilT)}</p>` : ''}
  ${desc.length ? `<ul class="bpdesc">${desc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  <div class="bpst">
    <div><b>${nf.format(st.n)}</b><span>recompensas</span></div>
    <div><b>${nf.format(st.free)}</b><span>gratis</span></div>
    ${st.vb ? `<div><b>${nf.format(st.vb)}</b><span>paVos</span></div>` : ''}
    <div><b>${nf.format(P.lv[1])}</b><span>niveles</span></div>
  </div>
  <div class="bppr">
    <div><span>Pase</span><b>${vIcon()} ${nf.format(P.p)}</b></div>
    ${P.pb ? `<div><span>Lote del pase</span><b>${vIcon()} ${nf.format(P.pb)}</b></div>` : ''}
    ${P.lp ? `<div><span>Nivel suelto</span><b>${vIcon()} ${nf.format(P.lp)}</b></div>` : ''}
  </div>
  ${P.m === 'br' ? `<a class="buyb" href="https://www.fortnite.com/battle-pass?lang=es-ES" target="_blank" rel="noopener">Ver el pase en Fortnite</a>` : ''}
</section>
${P.cats.length > 1 ? `<div class="bpcats" id="bpcats">${P.cats.map((c, k) => `<button class="bpcat${k === 0 ? ' on' : ''}" data-bpjump="${k}"><img src="${esc(c.img)}" alt="" loading="lazy" decoding="async" onerror="this.style.opacity=0"><span><small>${esc(c.sub)}</small><b>${esc(c.t)}</b></span></button>`).join('')}</div>` : ''}
${P.cats.map((c, k) => `<section class="bpsec" id="bpc-${k}" data-k="${k}">${P.cats.length > 1 ? `<div class="bpsh"><small>${esc(c.sub)}</small><h3>${esc(c.t)}</h3></div>` : ''}
${c.pages.map((pg, n) => `${c.pages.length > 1 ? `<p class="bppn">Página ${n + 1}</p>` : ''}<div class="bpgrid">${pg.map((_, ei) => bpTile(P, k, n, ei)).join('')}</div>`).join('')}</section>`).join('')}`;
  const bgOf = c => ({ k: 'bp-' + P.m + '-' + c.id, th: 'glow', c1: '#3b2a9a', c2: '#7b3cff', c3: '#0d0a2a', img: c.img });
  setSecBg(bgOf(P.cats[0]));
  S.passIO?.disconnect();
  if (P.cats.length > 1) {
    S.passIO = new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting) { const k = +en.target.dataset.k; setSecBg(bgOf(P.cats[k])); $$('#bpcats .bpcat').forEach((b, q) => b.classList.toggle('on', q === k)); const b = $(`#bpcats [data-bpjump="${k}"]`); if (b) b.parentElement.scrollTo({ left: b.offsetLeft - 16, behavior: 'smooth' }); } }, { rootMargin: '-45% 0px -50% 0px' });
    $$('.bpsec').forEach(x => S.passIO.observe(x));
  }
}
function openPassItem(ci, pi, ei) {
  const P = S.passes[Math.min(S.passI || 0, S.passes.length - 1)], e = P.cats[ci]?.pages[pi]?.[ei]; if (!e || !e.r.length) return;
  const m = bpMain(e), cur = PCUR[P.cur] || ['★', 'punto', 'puntos'];
  const tk = bpTokenInfo(P, e);
  if (tk && tk.parts.length) {
    const how = e.q ? (e.qn ? `Recompensa de misión: ${e.qn}.` : 'Recompensa de misión.') : e.f ? 'Gratis, sin comprar el pase.' : e.c === 0 ? 'Viene con la página.' : e.c != null ? `${e.c} ${e.c === 1 ? cur[1] : cur[2]}.` : '';
    const slides = tk.parts.map(p => ({ n: `${p.t}${p.bn ? ' · ' + p.bn : ''}${p.full ? ' · cuerpo entero' : ''}${p.rec ? ' (recreación)' : ''}`, img: p.img }));
    openSheet(`<div class="pg" style="--c1:#3b2a9a;--c3:#100c33">
<div class="pgbar"><button class="back" data-close aria-label="Volver al pase">‹ <span>Pase</span></button><b class="pgbt">Estilo ${esc(tk.m.n)}</b></div>
<div class="pgh"><div class="typeln"><span class="typ">Estilo</span></div><h1 class="pgt">${esc(tk.m.n)}</h1>${e.q ? '<div class="tgs static"><span class="tg y">Misión</span></div>' : e.f ? '<div class="tgs static"><span class="tg g">Gratis</span></div>' : ''}</div>
${stageHTML('stb', slides, 'i', false)}
<div class="pgbody">
<p class="dtxt">Se aplica a: ${esc(tk.kinds.join(', ').toLowerCase())}${tk.base ? ` de ${esc(tk.base.n)}` : ''}.</p>
${how ? `<p class="fine">${esc(how)}</p>` : ''}
${tk.parts.some(p => p.rec) ? '<p class="fine">Recreación: Epic no publica imágenes de los estilos de color (en el juego solo hay una muestra del color), así que la app tiñe la imagen real de cada objeto con el color exacto del estilo. Puede no coincidir al 100 % con el juego.</p>' : ''}
${tk.parts.length < tk.kinds.length ? `<p class="fine">Sin imagen para ${tk.kinds.length - tk.parts.length === 1 ? 'uno de los objetos' : 'algunos objetos'} en este estilo.</p>` : ''}
</div></div>`, 'page');
    S.stageCaps = { stb: slides.map(x => x.n) };
    bindStages();
    return;
  }
  if (tk && tk.base) {
    const how = e.q ? (e.qn ? `Recompensa de misión: ${e.qn}.` : 'Recompensa de misión.') : e.c != null ? `${e.c} ${e.c === 1 ? cur[1] : cur[2]}.` : '';
    openSheet(`<div class="pg" style="--c1:#3b2a9a;--c3:#100c33">
<div class="pgbar"><button class="back" data-close aria-label="Volver al pase">‹ <span>Pase</span></button><b class="pgbt">Estilo ${esc(tk.m.n)}</b></div>
<div class="pgh"><div class="typeln"><span class="typ">Estilo de color</span></div><h1 class="pgt">${esc(tk.m.n)}</h1></div>
<div class="vtstage" style="--sw:url('${esc(tk.m.img)}')"><img src="${esc(tk.base.img)}" alt=""><span class="vtchip"><i class="swd"></i>Color ${esc(tk.m.n)}</span></div>
<div class="pgbody">
<p class="dtxt">Estilo de color para ${esc(tk.base.n)}. Se aplica a: ${esc(tk.kinds.join(', ').toLowerCase())}.</p>
<p class="fine">${esc(how)} La imagen es ${esc(tk.base.n)} con su color original: el juego no publica una imagen de este estilo, solo la muestra de color.</p>
</div></div>`, 'page');
    return;
  }
  const slides = [{ n: m.full ? `${m.n} · cuerpo entero` : m.n, img: m.full || m.img || m.fb }];
  if (m.full && m.img) slides.push({ n: m.n, img: m.img });
  for (const r of e.r) if (r !== m && (r.full || r.img || r.fb)) slides.push({ n: r.n, img: r.full || r.img || r.fb });
  for (const v of m.v || []) for (const o of v.o) if (slides.length < 30 && !slides.some(x => x.img === o.i)) slides.push({ n: `${v.c} · ${o.n}`, img: o.i });
  const how = e.q ? (e.qn ? `Recompensa de misión: ${e.qn}.` : 'Recompensa de misión.') : e.f ? 'Gratis, sin comprar el pase.' : e.c === 0 ? 'Viene con la página.' : e.c != null ? `${e.c} ${e.c === 1 ? cur[1] : cur[2]}.` : '';
  openSheet(`<div class="pg" style="--c1:#3b2a9a;--c3:#100c33">
<div class="pgbar"><button class="back" data-close aria-label="Volver al pase">‹ <span>Pase</span></button><b class="pgbt">${esc(m.n)}</b></div>
<div class="pgh"><div class="typeln">${m.sr ? `<span class="ser">${esc(m.sr)}</span>` : ''}<span class="typ">${esc(m.t)}</span></div>
<h1 class="pgt">${esc(m.x ? `${nf.format(m.x)} ${m.n}` : m.n)}</h1>${e.f ? '<div class="tgs static"><span class="tg g">Gratis</span></div>' : ''}</div>
${stageHTML('stb', slides, 'i', false)}
<div class="pgbody">
${m.d ? `<p class="dtxt">${esc(m.d)}</p>` : ''}
${m.set ? `<p class="dtxt">Parte del set ${esc(m.set)}.</p>` : ''}
${how ? `<p class="fine">${esc(how)}</p>` : ''}
${e.r.length > 1 ? `<h3 class="inc">Incluye</h3><div class="incg">${e.r.map(r => `<div class="inct"><img src="${esc(r.img)}" alt="" loading="lazy"><span class="it">${esc(r.t)}</span><b>${esc(r.n)}</b></div>`).join('')}</div>` : ''}
${m.ti !== 'currency' && !/pavos/i.test(m.n) ? actionsHTML(m.id) : ''}
</div></div>`, 'page');
  S.stageCaps = { stb: slides.map(x => x.n) };
  bindStages();
  const box = $('.sheet .box'), bar = $('.sheet .pgbar');
  if (box && bar) { let on = false; box.addEventListener('scroll', () => { const v = box.scrollTop > 60; if (v !== on) { on = v; bar.classList.toggle('sc', v); } }, { passive: true }); }
}

/* ================= navegación ================= */
const MAIN = ['tienda', 'pase', 'colabs', 'catalogo', 'drops', 'favoritos', 'noticias'];
const ALL = [...MAIN, 'calculadora', 'historial', 'ajustes'];
function route() {
  const v = ALL.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'tienda';
  if (S.view === v) return;
  if (S.view) (S.scrollAt ||= {})[S.view] = scrollY;
  S.view = v; closeSheet();
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  const i = MAIN.indexOf(v);
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));

  const back = v === 'tienda' || v === 'catalogo' ? (S.scrollAt?.[v] || 0) : 0;
  window.scrollTo(0, back);
  if (v !== 'tienda') setSecBg(null); else { S.curSec = null; requestAnimationFrame(() => { window.scrollTo(0, back); syncSec(); }); }
  if (v === 'colabs') { const b = $('#colabs'); if (S.collabs) b.innerHTML = collabsHTML(); else { b.innerHTML = '<div class="panel"><p>Cargando colaboraciones…</p></div>'; } loadCollabs().then(() => { if (S.view === 'colabs') b.innerHTML = collabsHTML(); }); }
  if (v === 'pase') { renderPass(); loadPasses().then(() => S.view === 'pase' && renderPass()); }
  if (v === 'catalogo') loadCatalog();
  if (v === 'drops') { renderDrops(); loadDrops().then(() => S.view === 'drops' && renderDrops()); if (!S.news) loadNews().then(() => S.view === 'drops' && renderDrops()); }
  if (v === 'favoritos') renderFavs();
  if (v === 'noticias') renderNews();
  if (v === 'calculadora') renderCalc();
  if (v === 'historial') renderHist();
  if (v === 'ajustes') renderSettings();
}
addEventListener('hashchange', route);
// tocar la pestaña en la que ya estás te sube arriba del todo
$('#nav')?.addEventListener('click', e => { const a = e.target.closest('a[data-v]'); if (a && a.dataset.v === S.view) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });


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
  const pz = t.closest('[data-pass]'); if (pz) { S.passI = +pz.dataset.pass; renderPass(); window.scrollTo({ top: 0 }); return; }
  const pj = t.closest('[data-bpjump]'); if (pj) { const sx = $('#bpc-' + pj.dataset.bpjump); if (sx) window.scrollTo({ top: sx.getBoundingClientRect().top + scrollY - 84, behavior: 'smooth' }); return; }
  const bp = t.closest('[data-bp]'); if (bp) { const [ci, pi, ei] = bp.dataset.bp.split('.').map(Number); openPassItem(ci, pi, ei); return; }
  const buy = t.closest('[data-buy]'); if (buy) { try { navigator.clipboard.writeText(buy.dataset.buy).then(() => toast('Nombre copiado para buscarlo')).catch(() => { }); } catch { } return; }
  const sn = t.closest('[data-sl]');
  if (sn) { const st = sn.closest('.stage'); if (st) { const sl = st.querySelector('.slides'); stageGo(st, Math.round(sl.scrollLeft / sl.clientWidth) + +sn.dataset.sl); } else { const sl = $('.sheet .slides'); sl.scrollBy({ left: sl.clientWidth * +sn.dataset.sl, behavior: 'smooth' }); } return; }
  const th = t.closest('[data-th]'); if (th) { const st = document.getElementById(th.parentNode.dataset.for); if (st) stageGo(st, +th.dataset.th); return; }
  const mt = t.closest('[data-mt]');
  if (mt) { $$('.sheet [data-mt]').forEach(b => b.classList.toggle('on', b === mt)); const v = $('#stv'), im = $('#sti'); const showV = mt.dataset.mt === 'v'; if (v) { v.hidden = !showV; const vc = $('.sheet .vcap[data-for="stv"]'); if (vc) vc.hidden = !showV; if (!showV) v.querySelectorAll('iframe').forEach(f => f.remove()); else stageGo(v, Math.round(v.querySelector('.slides').scrollLeft / v.querySelector('.slides').clientWidth), false); } if (im) { im.hidden = showV; const tb = $('.sheet .thumbs[data-for="sti"]'); if (tb) tb.hidden = showV; } return; }
  const vm = t.closest('[data-vmute]'); if (vm) { const st = vm.closest('.stage'); const m = st.dataset.muted === '1'; ytCmd(st, m ? 'unMute' : 'mute'); st.dataset.muted = m ? '' : '1'; vm.textContent = m ? '🔊' : '🔇'; return; }
  const vp = t.closest('[data-vplay]'); if (vp) { const st = vp.closest('.stage'); const p = st.dataset.paused === '1'; ytCmd(st, p ? 'playVideo' : 'pauseVideo'); st.dataset.paused = p ? '' : '1'; vp.textContent = p ? '❚❚' : '▶'; return; }
  const wq = t.closest('[data-wishq]'); if (wq) { e.stopPropagation(); const on = toggleFlag(wq.dataset.wishq, 'w'); $$(`[data-wishq="${CSS.escape(wq.dataset.wishq)}"]`).forEach(b => b.classList.toggle('on', on)); return; }
  const inc = t.closest('[data-incl]'); if (inc) { const it = findItem(inc.dataset.incl); if (it) openItem(it); return; }
  if (t.closest('[data-alltracks]')) { S.allTracks = true; const y = scrollY; renderShop(); scrollTo(0, y); return; }
  if (t.closest('#snav .snb, #snav .snh')) { $('#snav').classList.toggle('open'); return; }
  const ct2 = t.closest('[data-cat-t]'); if (ct2) { ct2.parentNode.classList.toggle('open'); return; }
  const go2 = t.closest('[data-go]'); if (go2) { $('#snav').classList.remove('open'); document.getElementById(go2.dataset.go)?.scrollIntoView({ behavior: 'smooth' }); return; }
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
  if (cl) { const k = cl.dataset.calc; S.calcSel = S.calcSel.includes(k) ? S.calcSel.filter(x => x !== k) : [...S.calcSel, k]; saveCalc(); cl.textContent = S.calcSel.includes(k) ? '✓ Calculadora' : '+ Calculadora'; toast(S.calcSel.includes(k) ? 'Añadido a la calculadora' : 'Quitado de la calculadora'); return; }
  const pk = t.closest('[data-pick]');
  if (pk) { const k = pk.dataset.pick; S.calcSel = S.calcSel.includes(k) ? S.calcSel.filter(x => x !== k) : [...S.calcSel, k]; saveCalc(); const y = scrollY; renderCalc(); scrollTo(0, y); return; }
  if (t.closest('[data-calc-clear]')) { S.calcSel = []; saveCalc(); renderCalc(); return; }
  const gv = t.closest('[data-goto-view]'); if (gv) { location.hash = gv.dataset.gotoView; return; }
  const go = t.closest('[data-goto]'); if (go) { const o = S.offerById.get(go.dataset.goto); closeSheet(); if (o) openOffer(o); return; }
  const mn = t.closest('[data-menu]');
  if (mn) { const v = mn.dataset.menu; closeSheet(); if (v === 'srv' || v === 'leakcol') { S.newsTab = v === 'leakcol' ? 'leak' : v; if (S.view === 'noticias') renderNews(); else location.hash = 'noticias'; } else location.hash = v; return; }
  const hd = t.closest('[data-hday]'); if (hd) { openHistDay(hd.dataset.hday, hd.dataset.src); return; }
  const fs = t.closest('#favSeg button'); if (fs) { S.favTab = fs.dataset.f; renderFavs(); return; }
  const ns = t.closest('#newsSeg button'); if (ns) { S.newsTab = ns.dataset.n; renderNews(); return; }
  if (t.closest('[data-notif]')) { try { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Notificaciones activadas' : 'Permiso no concedido'); if (p === 'granted') { LS.del('notified'); wishAlert(); } } catch { toast('Este navegador no lo permite'); } renderSettings(); return; }
  if (t.closest('[data-backup]')) { try { await navigator.clipboard.writeText(JSON.stringify({ fnhub: 1, col })); toast('Copia copiada al portapapeles'); } catch { $('#restore').value = JSON.stringify({ fnhub: 1, col }); toast('Cópiala desde el cuadro de texto'); } return; }
  if (t.closest('[data-restore]')) { try { const j = JSON.parse($('#restore').value); if (!j.col) throw 0; col = { ...col, ...j.col }; saveCol(); toast('Colección restaurada'); renderSettings(); badgeNav(); } catch { toast('El texto no es una copia válida'); } return; }
  if (t.closest('[data-clear]')) { await IDB.clear(); LS.del('snaps'); S.cat = null; S.news = null; S.leaks = null; toast('Caché borrada'); loadShop(); return; }
  const tl = t.closest('.tile[data-o]'); if (tl) { const o = S.offerById.get(tl.dataset.o); if (o) openOffer(o); return; }
  const c = t.closest('.card[data-o], .card[data-i]');
  if (c && !c.classList.contains('hero')) {
    if (c.dataset.o) { const o = S.offerById.get(c.dataset.o); if (o) openOffer(o); }
    else { const it = findItem(c.dataset.i) || S.leakMap?.get(c.dataset.i); if (it) openItem(it); else { const s = col[c.dataset.i]; if (s || c.closest('.sheet')) openItem({ id: c.dataset.i, n: s?.n || c.querySelector('h3').textContent, img: c.querySelector('img').src, imgL: c.querySelector('img').src, tl: s?.t || '', th: s?.th || 'common', c: s?.c || '', h: null }); } }
  }
});
document.addEventListener('pointerdown', e => { const sn = $('#snav'); if (sn?.classList.contains('open') && !e.target.closest('#snav')) sn.classList.remove('open'); }, true);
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
  for (const el of document.querySelectorAll('[data-pend]')) el.textContent = fmtLeft(Date.parse(el.dataset.pend) - now);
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
    if (document.hidden || scrolling || t - last < 40 || $('#layer').firstElementChild) return; last = t;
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
  loadPacks();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !S.reloaded) { S.reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { r.update(); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update(); }); }).catch(() => { });
  }
})();
})();
