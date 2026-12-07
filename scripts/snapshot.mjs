// Guarda la tienda del día, el historial de rotaciones y un catálogo ligero.
// Se ejecuta en GitHub Actions (node 20+). Si la API falla, no rompe la publicación.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// ninguna petición puede quedarse colgada: 30 s como máximo
const _fetch = globalThis.fetch;
globalThis.fetch = (u, o = {}) => _fetch(u, { ...o, signal: o.signal || AbortSignal.timeout(30000) });

const API = 'https://fortnite-api.com';
const day = d => new Date(d).toISOString().slice(0, 10);

async function get(url, tries = 4) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'fnhub-snapshot (github.com/imnotadri/fnhub)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j.status !== 200) throw new Error('API ' + j.status);
      return j;
    } catch (e) { err = e; await new Promise(r => setTimeout(r, 3000 * (i + 1))); }
  }
  throw err;
}

const RAR2THEME = { starwars: 'starwars', marvel: 'marvel', dc: 'dc', icon: 'icon', dark: 'dark', frozen: 'frozen', lava: 'lava', shadow: 'shadow', slurp: 'slurp', gaminglegends: 'gaming', lamborghini: 'lamborghini' };
const RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'exotic', 'transcendent'];

function slim(raw, k) {
  const i = raw.images || {};
  const h = Array.isArray(raw.shopHistory) ? [...new Set(raw.shopHistory.map(day))].sort() : null;
  const o = {
    id: raw.id, k, n: raw.name || raw.title || raw.devName || 'Sin nombre',
    d: raw.description || (raw.artist ? `${raw.artist}${raw.album ? ' · ' + raw.album : ''}${raw.releaseYear ? ' · ' + raw.releaseYear : ''}` : ''),
    t: raw.type?.value || (k === 'track' ? 'track' : ''), tl: raw.type?.displayValue || (k === 'track' ? 'Canción' : ''),
    r: raw.rarity?.value || '', rl: raw.rarity?.displayValue || '', s: raw.series?.value || '', sb: raw.series?.backendValue || '',
    set: raw.set?.value || '', intro: raw.introduction?.text || '', added: raw.added ? day(raw.added) : '',
    img: k === 'track' ? raw.albumArt : (i.smallIcon || i.small || i.icon || i.large || i.featured || i.wide || ''),
    imgL: k === 'track' ? raw.albumArt : (i.featured || i.icon || i.large || i.wide || i.smallIcon || i.small || ''),
    h
  };
  const u = v => typeof v === 'string' ? v : v && (v.large || v.wide || v.small) || '';
  o.vid = raw.showcaseVideo || ''; o.lg = u(i.lego); o.bn = u(i.bean);
  for (const key of Object.keys(o)) if (o[key] === '' || o[key] == null) delete o[key];
  return o;
}

await mkdir('data/history', { recursive: true });

// 1) tienda
try {
  const j = await get(`${API}/v2/shop?language=es&responseFlags=4`);
  const shop = j.data;
  await writeFile('data/shop-latest.json', JSON.stringify(j));
  const d = day(shop.date);
  const offers = [];
  for (const e of shop.entries || []) {
    const items = [...(e.brItems || []).map(x => ['br', x]), ...(e.tracks || []).map(x => ['track', x]), ...(e.instruments || []).map(x => ['instrument', x]), ...(e.cars || []).map(x => ['car', x]), ...(e.legoKits || []).map(x => ['legokit', x])];
    if (!items.length) continue;
    const [k, m] = items[0];
    const isB = !!e.bundle && items.length > 1;
    const r = m.rarity?.value || '';
    const img = e.newDisplayAsset?.renderImages?.[0]?.image || (isB && e.bundle.image) || (k === 'track' ? m.albumArt : (m.images?.featured || m.images?.icon || m.images?.large || m.images?.small));
    offers.push({
      id: isB ? 'b:' + e.bundle.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : m.id,
      n: isB ? e.bundle.name : (m.name || m.title), i: img, p: e.finalPrice, s: e.layout?.name || '',
      si: e.layout?.index ?? null, sr: e.layout?.rank ?? null, sc: e.layout?.category || '', sid: e.layout?.id || '', sp: e.sortPriority ?? null, ts: e.tileSize || '',
      tl: isB ? `Lote · ${items.length} objetos` : (k === 'track' ? 'Canción' : m.type?.displayValue || ''),
      th: RAR2THEME[r] || (k === 'track' || k === 'instrument' ? 'music' : k === 'car' ? 'speed' : RAR.includes(r) ? r : 'common'),
      items: items.map(([, x]) => x.id)
    });
  }
  await writeFile(`data/history/${d}.json`, JSON.stringify({ date: d, hash: shop.hash, offers }));
  const idxPath = 'data/history/index.json';
  const idx = existsSync(idxPath) ? JSON.parse(await readFile(idxPath, 'utf8')) : { days: [] };
  idx.days = [{ d, n: offers.length }, ...idx.days.filter(x => x.d !== d)].sort((a, b) => b.d.localeCompare(a.d));
  await writeFile(idxPath, JSON.stringify(idx));
  console.log(`Tienda ${d}: ${offers.length} entradas`);
} catch (e) { console.error('Tienda no disponible:', e.message); }

// 1b) tienda tal como la ordena Epic (itemshop.gg): orden exacto, packs de pago y enlaces directos
try {
  const r = await fetch('https://itemshop.gg/api/v1/shop/fortnite', { headers: { 'user-agent': 'fnhub (github.com/imnotadri/fnhub)', accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  await writeFile('data/itemshop.json', JSON.stringify(j));
  const secs = j.data?.sections || [];
  console.log('itemshop.gg: ' + secs.length + ' secciones · ' + (j.data?.itemCount ?? '?') + ' artículos · fecha ' + j.data?.shopDate);
  console.log('Secciones: ' + secs.map(s => `${s.title} (${(s.items || []).length})`).join(' | '));
  const money = secs.flatMap(s => s.items || []).filter(i => i.price?.currency && !/v-?bucks|pavos/i.test(i.price.currency));
  console.log('Ofertas con dinero real: ' + money.length + (money[0] ? ' · ejemplo: ' + JSON.stringify({ name: money[0].name, price: money[0].price, sourceUrl: money[0].sourceUrl, images: money[0].images }) : ''));
  const ex = secs[0]?.items?.[0];
  if (ex) console.log('Ejemplo de artículo: ' + JSON.stringify({ ...ex, contents: (ex.contents || []).slice(0, 2) }).slice(0, 900));
  console.log('meta: ' + JSON.stringify(j.meta || {}).slice(0, 400));
  // ¿coinciden los códigos de sus enlaces con los offerId de Fortnite-API?
  try {
    const fa = JSON.parse(await readFile('data/shop-latest.json', 'utf8'));
    const ids = new Set((fa.data?.entries || []).map(e => String(e.offerId || '').replace(/^v2:\//, '').slice(0, 8)));
    const all = secs.flatMap(s => s.items || []);
    const codes = all.map(i => (String(i.sourceUrl || '').match(/-([0-9a-f]{8})(?:[/?#]|$)/) || [])[1]).filter(Boolean);
    console.log('Enlaces con código: ' + codes.length + ' · coinciden con offerId: ' + codes.filter(c => ids.has(c)).length);
    console.log('ids de ejemplo itemshop: ' + all.slice(0, 3).map(i => i.id).join(', ') + ' · offerId de ejemplo: ' + (fa.data?.entries || []).slice(0, 2).map(e => e.offerId).join(', '));
  } catch (e) { console.log('Sin comparación: ' + e.message); }
} catch (e) { console.error('itemshop.gg no disponible:', e.message); }

// 1c) packs de pago («Lotes y ofertas especiales») desde el catálogo público de Epic Games Store
try {
  const q = `query searchStoreQuery($namespace:String,$category:String,$country:String!,$locale:String,$count:Int,$sortBy:String,$sortDir:String){Catalog{searchStore(namespace:$namespace,category:$category,country:$country,locale:$locale,count:$count,sortBy:$sortBy,sortDir:$sortDir){elements{title id namespace description effectiveDate expiryDate offerType keyImages{type url} price(country:$country){totalPrice{discountPrice originalPrice currencyCode fmtPrice(locale:$locale){discountPrice originalPrice}}} offerMappings{pageSlug} urlSlug productSlug} paging{total}}}}`;
  const vars = { namespace: 'fn', category: 'addons|digitalextras', country: 'ES', locale: 'es-ES', count: 60, sortBy: 'releaseDate', sortDir: 'DESC' };
  const url = 'https://store.epicgames.com/graphql?operationName=searchStoreQuery&query=' + encodeURIComponent(q) + '&variables=' + encodeURIComponent(JSON.stringify(vars));
  const r = await fetch(url, { headers: { 'user-agent': 'fnhub (github.com/imnotadri/fnhub)', accept: 'application/json' } });
  console.log('EGS HTTP ' + r.status);
  const j = await r.json();
  const el = j.data?.Catalog?.searchStore?.elements || [];
  console.log('EGS packs: ' + el.length + ' · ' + el.slice(0, 15).map(x => `${x.title} [${x.price?.totalPrice?.fmtPrice?.discountPrice}] ${String(x.effectiveDate || '').slice(0, 10)}→${String(x.expiryDate || '').slice(0, 10)} imgs:${(x.keyImages || []).map(k => k.type).join('/')}`).join(' | '));
  if (j.errors) console.log('EGS errores: ' + JSON.stringify(j.errors).slice(0, 300));
  const now = Date.now();
  const img = (x, ...t) => { for (const k of t) { const f = (x.keyImages || []).find(i => i.type === k); if (f) return f.url; } return ''; };
  const packs = el.filter(x => !/pavos|v-?bucks|unreal editor/i.test(x.title) && (!x.expiryDate || Date.parse(x.expiryDate) > now) && (!x.effectiveDate || Date.parse(x.effectiveDate) <= now))
    .map(x => ({ id: x.id, t: x.title, d: x.description || '', p: x.price?.totalPrice?.fmtPrice?.discountPrice || '', po: x.price?.totalPrice?.fmtPrice?.originalPrice || '',
      wide: img(x, 'OfferImageWide', 'featuredMedia', 'Thumbnail'), tall: img(x, 'OfferImageTall', 'CodeRedemption_340x440', 'Thumbnail'),
      end: x.expiryDate || '', club: /club/i.test(x.title), url: 'https://store.epicgames.com/es-ES/p/' + (x.offerMappings?.[0]?.pageSlug || x.productSlug || x.urlSlug || 'fortnite') }));
  await writeFile('data/packs.json', JSON.stringify({ date: new Date().toISOString(), items: packs }));
  console.log('Packs guardados: ' + packs.map(p => p.t).join(' | '));
} catch (e) { console.error('EGS no disponible:', e.message); }

// diagnóstico: ¿cuántas ofertas traen varias imágenes de estilo para la tarjeta?
try {
  const fa = JSON.parse(await readFile('data/shop-latest.json', 'utf8'));
  const es = fa.data?.entries || [];
  const multi = es.filter(e => ((e.newDisplayAsset?.materialInstances || []).length + (e.newDisplayAsset?.renderImages || []).length) > 1);
  const outfits = es.filter(e => !e.bundle && (e.brItems || [])[0]?.type?.value === 'outfit');
  const withVar = outfits.filter(e => (e.brItems[0].variants || []).some(v => (v.options || []).filter(o => o.image).length > 1));
  const ex = withVar[0]?.brItems[0];
  console.log('Trajes sueltos: ' + outfits.length + ' · con estilos con imagen: ' + withVar.length + ' · sin variantes en la tienda: ' + outfits.filter(e => !e.brItems[0].variants).length + (ex ? ' · ejemplo ' + ex.name + ': ' + JSON.stringify(ex.variants.map(v => ({ ch: v.channel, n: v.options.length, img: v.options.filter(o => o.image).length }))) : ''));
  const anyItem = outfits[0]?.brItems[0]; if (anyItem) console.log('Claves de un traje en la tienda: ' + Object.keys(anyItem).join(',') + ' · images: ' + Object.keys(anyItem.images || {}).join(','));
  const bySec = {}; for (const e of es) { const n = (e.layout?.name || '-').trim(); bySec[n] = bySec[n] || (e.layout?.background ? 'sí' : 'no'); }
  console.log('Fondos por sección: ' + Object.entries(bySec).map(([n, v]) => n + '=' + v).join(' | '));
  console.log('Tarjetas con varias imágenes: ' + multi.length + ' de ' + es.length + ' · ejemplo: ' + (multi[0] ? JSON.stringify({ name: multi[0].bundle?.name || multi[0].brItems?.[0]?.name, mi: (multi[0].newDisplayAsset.materialInstances || []).map(m => Object.keys(m.images || {})), ri: (multi[0].newDisplayAsset.renderImages || []).map(r => r.productTag) }) : '-'));
} catch (e) { console.log('diag: ' + e.message); }

// 1d) Osirion (fnapi.osirion.gg): explorar su especificación y su tienda
try {
  let spec = null;
  for (const p of ['/openapi.json', '/openapi', '/swagger.json', '/docs/openapi.json', '/v1/openapi.json']) {
    try { const r = await fetch('https://fnapi.osirion.gg' + p, { headers: { 'user-agent': 'fnhub (github.com/imnotadri/fnhub)' } }); if (r.ok && (r.headers.get('content-type') || '').includes('json')) { spec = await r.json(); console.log('Osirion spec en ' + p); break; } } catch { }
  }
  if (spec) {
    const shopPaths = Object.entries(spec.paths || {}).filter(([k]) => /shop/i.test(k));
    console.log('Osirion rutas tienda: ' + shopPaths.map(([k, v]) => k + ' ' + Object.keys(v).join('/') + ' params:' + (Object.values(v)[0]?.parameters || []).map(x => x.name).join(',')).join(' | '));
  } else console.log('Osirion: sin especificación JSON');
  const get = async p => { const r = await fetch('https://fnapi.osirion.gg' + p, { headers: { 'user-agent': 'fnhub (github.com/imnotadri/fnhub)', accept: 'application/json' } }); if (!r.ok) throw new Error(p + ' HTTP ' + r.status); return r.json(); };
  const shape = (v, d = 0) => Array.isArray(v) ? `[${v.length}]${v.length ? shape(v[0], d + 1) : ''}` : v && typeof v === 'object' ? (d > 3 ? '{…}' : '{' + Object.keys(v).slice(0, 30).map(k => k + ':' + shape(v[k], d + 1)).join(',') + '}') : typeof v;
  // pases de temporada (pase de batalla, LEGO, musical…): datos oficiales vía Osirion
  try {
    const j = await get('/v1/season-passes?lang=es');
    const INTERNAL = /^[A-Z]+ID_\d+_|^[A-Za-z]+_[A-Za-z0-9]+_[A-Za-z0-9]+$/;
    const rw = r => {
      const it = r.item || {}, n = it.name || '';
      if (!n || (INTERNAL.test(n) && !it.type?.name)) return null;
      const o = { id: it.id || r.itemId, n, t: it.type?.name || '', ti: it.type?.id || '', rar: (it.rarity?.id || '').toLowerCase(), img: it.iconUrl || '', d: it.description || '' };
      if (r.quantity > 1) o.x = r.quantity;
      if (it.set?.name) o.set = it.set.name;
      if (it.series?.name) o.sr = it.series.name;
      const vs = (it.variants || []).map(v => ({ c: v.name || '', o: (v.options || []).filter(x => x.icon).slice(0, 30).map(x => ({ n: x.name || '', i: x.icon })) })).filter(v => v.o.length > 1);
      if (vs.length && /character|backpack|pickaxe|glider/.test(o.ti)) o.v = vs.slice(0, 10);
      // fichas de estilo: su icono es una muestra de color; la imagen real está en los estilos del propio objeto
      if (o.ti === 'varianttoken') { const rr = tokRender(it); if (rr) { o.ri = rr.i; o.bn = rr.nm; o.bt = rr.t; } }
      return o;
    };
    const optIdx = [];
    for (const sp of j.seasonPasses || []) for (const c of sp.categories || []) for (const pg of c.pages || []) for (const e of pg.entries || []) for (const r of e.rewards || []) for (const v of r.item?.variants || []) for (const op of v.options || []) if (op.icon && op.name) optIdx.push({ id: String(r.item.id || '').toLowerCase(), n: op.name.toLowerCase(), i: op.icon, nm: r.item.name || '', t: r.item.type?.name || '', ch: v.name || v.channel || '', img: r.item.iconUrl || '' });
    const KIND = { character: 'character', backpack: 'backpack', backbling: 'backpack', pickaxe: 'pickaxe', glider: 'glider', contrail: 'contrail', emote: 'emote', wrap: 'wrap' };
    function tokRender(it) {
      const m = String(it.id || '').match(/^VTID_([A-Za-z]+)_(.+)_[^_]+$/i), tn = String(it.name || '').toLowerCase().trim();
      if (!m || !tn) return null;
      const kind = KIND[m[1].toLowerCase()] || m[1].toLowerCase(), key = m[2].toLowerCase();
      const hit = x => x.n === tn || x.n.startsWith(tn + ' (') || x.n.startsWith(tn + ' ');
      const set = optIdx.filter(x => x.id.includes(key));
      return set.find(x => x.id.startsWith(kind) && hit(x)) || set.find(x => x.id.startsWith('character') && hit(x)) || set.find(hit) || null;
    }
    const qmap = new Map();
    try {
      const qj = await get('/v1/quests?lang=es');
      for (const b of qj.questBundles || []) for (const q of b.quests || []) if (q.quest?.id) qmap.set(q.quest.id, { n: q.quest.displayName || '', r: (q.quest.rewards || []).map(x => x.grantedItem).filter(it => it && it.type?.template !== 'AccountResource') });
      console.log('Misiones: ' + qmap.size);
    } catch (e) { console.log('Misiones: ' + e.message); }
    // estilos de objetos que no están en el pase (o que Osirion no trae): se buscan en Fortnite-API por el nombre interno del set
    try {
      const keys = new Set(), need = [];
      const allTok = [...(j.seasonPasses || []).flatMap(sp => (sp.categories || []).flatMap(c => (c.pages || []).flatMap(pg => (pg.entries || []).flatMap(e => (e.rewards || []).map(r => r.item))))), ...[...qmap.values()].flatMap(q => q.r)];
      for (const it of allTok) if (it?.type?.id === 'varianttoken' && !tokRender(it)) { const k = (String(it.id).match(/^VTID_[A-Za-z]+_(.+)_[^_]+$/i) || [])[1]; if (k) keys.add(k); need.push(it); }
      for (const k of [...keys].slice(0, 12)) {
        const r = await fetch(`${API}/v2/cosmetics/br/search/all?language=es&matchMethod=contains&id=${encodeURIComponent(k)}`);
        if (!r.ok) continue;
        for (const it of (await r.json()).data || []) for (const v of it.variants || []) for (const op of v.options || []) if (op.image && op.name) optIdx.push({ id: String(it.id || '').toLowerCase(), n: op.name.toLowerCase(), i: op.image, nm: it.name || '', t: it.type?.displayValue || '', ch: v.type || v.channel || '', img: it.images?.icon || it.images?.smallIcon || '' });
      }
      console.log(`Estilos extra de Fortnite-API para ${keys.size} sets: ${[...keys].join(', ')}`);
    } catch (e) { console.log('Estilos extra: ' + e.message); }
    const passes = (j.seasonPasses || []).map(sp => {
      let cur = '';
      const cats = (sp.categories || []).map(c => ({ id: c.id, t: c.title || '', sub: c.subTitle || '', img: c.image || '', pages: (c.pages || []).map(pg => (pg.entries || []).map(e => {
        if (!cur && e.offer?.currency) cur = e.offer.currency;
        let r = (e.rewards || []).map(rw).filter(Boolean), qn = '';
        if (e.type === 'Quest') { const q = qmap.get(e.quest?.questId); if (q) { qn = q.n; r = q.r.map(it => rw({ item: it, quantity: 1 })).filter(Boolean); } }
        const o = { w: e.tileSize === 'Size_2_x_1' ? 2 : 1, q: e.type === 'Quest' ? 1 : 0, f: e.offer?.isFreeReward ? 1 : 0, c: e.offer?.cost ?? null, r };
        if (qn) o.qn = qn;
        return o;
      })) }));
      const sc = sp.streamedContent || {};
      return { m: sp.modeId, n: sp.passName, s: sp.seasonName, num: sp.seasonNumber, st: sp.seasonStart, en: sp.seasonEnd, until: sc.seasonEndDateTime || null, untilT: sc.seasonEndDateText || '', desc: sc.purchaseDescription || '', p: sp.price, pb: sp.bundlePrice, lp: sp.levelPrice, lpb: sp.levelBundlePrice, lv: [sp.minLevel, sp.maxLevel], cur, cats };
    }).filter(x => x.cats.length);
    try {
      const toks = []; for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) if (r.ti === 'varianttoken') toks.push(r);
      const ok = toks.filter(r => r.ri);
      console.log(`Fichas de estilo con imagen real: ${ok.length}/${toks.length}` + (toks.length - ok.length ? ' · sin imagen: ' + toks.filter(r => !r.ri).slice(0, 8).map(r => r.id + ' «' + r.n + '»').join(', ') : ''));
    } catch (e) { console.log('Fichas de estilo: ' + e.message); }
    { let qa = 0, qf = 0; for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) if (e.q) { qa++; if (e.r.length) qf++; } console.log(`Huecos de misión con recompensa: ${qf}/${qa}`); }
    // fuera las «imágenes de estilo» que en realidad son un color liso (muestras de color)
    try {
      const sharp = (await import('sharp')).default;
      const all = []; for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) if (r.ri) all.push(r);
      const verdict = new Map();
      for (const u of [...new Set(all.map(r => r.ri))]) {
        try {
          const buf = Buffer.from(await (await fetch(u)).arrayBuffer());
          // detalle: diferencia media entre píxeles vecinos (un degradado o color liso da casi 0; un dibujo, bordes)
          const N = 64, { data, info } = await sharp(buf).resize(N, N, { fit: 'fill' }).flatten({ background: '#000' }).raw().toBuffer({ resolveWithObject: true });
          const L = (x, y) => { const k = (y * N + x) * info.channels; return 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2]; };
          let e = 0, c = 0; for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { e += Math.abs(L(x, y) - L(x + 1, y)) + Math.abs(L(x, y) - L(x, y + 1)); c += 2; }
          verdict.set(u, e / c);
        } catch { verdict.set(u, -1); }
      }
      let drop = 0; for (const r of all) { const sd = verdict.get(r.ri); if (sd >= 0 && sd < 3.5) { delete r.ri; delete r.bn; delete r.bt; drop++; } }
      console.log(`Imágenes de estilo analizadas: ${verdict.size} · sin detalle (muestras) descartadas en ${drop} fichas · detalle: ` + [...verdict].sort((a, b) => a[1] - b[1]).filter((_, k, A) => k < 5 || k > A.length - 6).map(([u, sd]) => u.split('/').pop().replace(/\.(webp|png)$/, '') + '=' + sd.toFixed(1)).join(', '));
    } catch (e) { console.log('Análisis de imágenes no disponible: ' + e.message + ' · se descartan todas por seguridad'); for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) if (r.ri && /_Color_/i.test(r.ri)) { delete r.ri; delete r.bn; delete r.bt; } }
    try {
      const objs = []; for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) if (r.ti !== 'varianttoken' && r.id && !/^currency|^athenaseasonal|pavos/i.test(r.id + r.n)) objs.push(r);
      const ids = [...new Set(objs.map(r => r.id))], fa = new Map();
      for (let k = 0; k < ids.length; k += 40) {
        const q = ids.slice(k, k + 40).map(i => 'id=' + encodeURIComponent(i)).join('&');
        const res = await fetch(`${API}/v2/cosmetics/br/search/ids?language=es&${q}`);
        if (res.ok) for (const it of (await res.json()).data || []) fa.set(String(it.id).toLowerCase(), it);
      }
      let nf = 0, nv = 0, nfb = 0;
      for (const r of objs) {
        const it = fa.get(String(r.id).toLowerCase()); if (!it) continue;
        if (it.images?.featured && /^character_/i.test(r.id)) { r.full = it.images.featured; nf++; }
        const ic = it.images?.icon || it.images?.smallIcon; if (ic) { r.fb = ic; if (!r.img) r.img = ic; nfb++; }
        if (it.showcaseVideo && /^character_/i.test(r.id)) { r.vid = it.showcaseVideo; nv++; }
      }
      console.log(`Fortnite-API en el pase: ${fa.size}/${ids.length} objetos · cuerpo entero ${nf} · respaldo ${nfb} · vídeos ${nv}`);
      // estilos de traje que son el aspecto principal de la skin: imagen de cuerpo entero de esa skin
      const toks = []; for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) if (r.ti === 'varianttoken' && /^VTID_Character_/i.test(r.id)) toks.push(r);
      const baseFa = new Map();
      for (const key of [...new Set(toks.map(r => (r.id.match(/^VTID_Character_(.+)_[^_]+$/i) || [])[1]).filter(Boolean))].slice(0, 30)) {
        try { const res = await fetch(`${API}/v2/cosmetics/br/search/all?language=es&matchMethod=starts&id=${encodeURIComponent('Character_' + key)}`); if (res.ok) baseFa.set(key.toLowerCase(), ((await res.json()).data || []).filter(it => it.type?.value === 'outfit')); } catch { }
      }
      let nb = 0;
      const nrm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      for (const r of toks) {
        const key = (r.id.match(/^VTID_Character_(.+)_[^_]+$/i) || [])[1]?.toLowerCase(); const list = baseFa.get(key) || [];
        const it = list.find(x => nrm(x.name) === nrm(r.n)) || null;
        if (it?.images?.featured) { r.full = it.images.featured; nb++; }
        if (!r.bn && list[0]?.name) r.bn = list[0].name;
        if (!r.vid && list[0]?.showcaseVideo) r.vid = list[0].showcaseVideo;
      }
      console.log(`Estilos de traje con cuerpo entero: ${nb}/${toks.length} · skins base: ` + [...baseFa].map(([k, l]) => `${k}=${l.map(x => x.name).join('/') || '—'}`).join(', '));
    } catch (e) { console.log('Fortnite-API en el pase: ' + e.message); }
    // recreación de los estilos de color: Epic solo publica una muestra de color, así que se tiñe la imagen real
    // de cada objeto con el color exacto de esa muestra (conservando sombras y brillos)
    try {
      const sharp = (await import('sharp')).default;
      await mkdir('data/styles', { recursive: true });
      const rgb2hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
      const hue2 = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
      const hsl2rgb = (h, s, l) => { if (!s) return [l * 255, l * 255, l * 255]; const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, k = h / 360; return [hue2(p, q, k + 1 / 3) * 255, hue2(p, q, k) * 255, hue2(p, q, k - 1 / 3) * 255]; };
      const hd = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
      const raw = new Map();
      const getRaw = async u => { if (!raw.has(u)) { const buf = Buffer.from(await (await fetch(u)).arrayBuffer()); raw.set(u, await sharp(buf).resize(512, 512, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })); } return raw.get(u); };
      const items = []; for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) if (r.ti !== 'varianttoken') items.push(r);
      const KIND2 = { character: 'character', backpack: 'backpack', backbling: 'backpack', pickaxe: 'pickaxe', glider: 'glider', contrail: 'contrail' };
      let made = 0, tried = 0; const log = [];
      for (const x of passes) for (const c of x.cats) for (const pg of c.pages) for (const e of pg) for (const r of e.r) {
        if (r.ti !== 'varianttoken' || r.ri || !r.img) continue;
        const m = String(r.id).match(/^VTID_([A-Za-z]+)_(.+)_[^_]+$/i); if (!m) continue;
        const kind = KIND2[m[1].toLowerCase()], key = m[2].toLowerCase(); if (!kind) continue;
        const opt = tokRender({ id: r.id, name: r.n });
        if (opt && !/color/i.test(opt.ch || '') && !/\(/.test(opt.n)) continue; // solo estilos de color
        const bi = items.find(it => it.id.toLowerCase().startsWith(kind + '_' + key) && (it.full || it.img));
        const base = bi ? { img: bi.full || bi.img, n: bi.n } : (opt?.img ? { img: opt.img, n: opt.nm } : null);
        if (!base) continue;
        tried++;
        try {
          const sw = await getRaw(r.img); let R = 0, G = 0, B2 = 0, n = 0;
          for (let k = 0; k < sw.data.length; k += 4) if (sw.data[k + 3] > 200) { R += sw.data[k]; G += sw.data[k + 1]; B2 += sw.data[k + 2]; n++; }
          if (!n) continue;
          const [tH, tS, tL] = rgb2hsl(R / n, G / n, B2 / n);
          const bs = await getRaw(base.img), d = bs.data, W = bs.info.width, H = bs.info.height;
          // color dominante del objeto (el que cambia el estilo)
          const bins = new Array(36).fill(0);
          for (let k = 0; k < d.length; k += 4) { if (d[k + 3] < 128) continue; const [h, s, l] = rgb2hsl(d[k], d[k + 1], d[k + 2]); if (s > .3 && l > .12 && l < .92) bins[Math.floor(h / 10) % 36]++; }
          const top = bins.indexOf(Math.max(...bins)); if (bins[top] < 200) continue;
          let sh = 0, ss = 0, sl = 0, cnt = 0; const hc = top * 10 + 5;
          for (let k = 0; k < d.length; k += 4) { if (d[k + 3] < 128) continue; const [h, s, l] = rgb2hsl(d[k], d[k + 1], d[k + 2]); if (s > .3 && hd(h, hc) < 18) { sh += h; ss += s; sl += l; cnt++; } }
          const h0 = sh / cnt, S0 = ss / cnt, L0 = sl / cnt;
          const out = Buffer.from(d); let changed = 0, opaque = 0;
          for (let k = 0; k < d.length; k += 4) {
            if (!d[k + 3]) continue;
            opaque++;
            const [h, s, l] = rgb2hsl(d[k], d[k + 1], d[k + 2]); if (s < .15) continue;
            const dist = hd(h, h0); if (dist > 30) continue;
            const w = dist < 20 ? 1 : 1 - (dist - 20) / 10;
            const nl = Math.min(1, Math.max(0, l + (tL - L0))), ns = Math.min(1, Math.max(0, tS * (s / S0)));
            const [nr, ng, nb] = hsl2rgb(tH, ns, nl);
            out[k] = Math.round(d[k] * (1 - w) + nr * w); out[k + 1] = Math.round(d[k + 1] * (1 - w) + ng * w); out[k + 2] = Math.round(d[k + 2] * (1 - w) + nb * w);
            changed++;
          }
          const frac = opaque ? changed / opaque : 0;
          if (frac < .04) continue; // el color principal apenas está en la imagen: no se recrea
          if (log.length < 14) log.push(`${r.n}/${kind}: tono ${Math.round(h0)}°→${Math.round(tH)}° · ${Math.round(frac * 100)} %`);
          const file = `data/styles/${r.id.toLowerCase()}.webp`;
          await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 92, alphaQuality: 100 }).toFile(file);
          r.rc = file; r.bn = base.n || r.bn || ''; made++;
        } catch { }
      }
      console.log(`Recreaciones de estilos de color: ${made}/${tried} · ` + log.join(' | '));
    } catch (e) { console.log('Recreaciones de estilos de color: ' + e.message); }
    if (passes.length) { await writeFile('data/passes.json', JSON.stringify({ date: new Date().toISOString(), passes })); console.log('Pases de temporada: ' + passes.map(x => `${x.n} (${x.s}, ${x.cats.length} págs.)`).join(', ')); }
  } catch (e) { console.log('Pases de temporada: ' + e.message); }
  const shop = await get('/v1/shop/item-shop?lang=es');
  // versión reducida para la app: fotos de cada estilo, enlace, fondos de sección y más vendidos de España
  const slimO = {};
  for (const o of shop.offers || []) {
    const p = (o.presentations || []).filter(x => x.productTag === 'Product.BR' && x.renderImage).map(x => x.renderImage);
    slimO[o.offerId] = { p, u: o.webUrl || '', l: o.layout?.id || '', ln: o.layout?.displayName || '' };
  }
  const bgs = {};
  for (const o of shop.offers || []) { const t = o.layout?.background?.customTexture; if (o.layout?.id && t && !bgs[o.layout.id]) bgs[o.layout.id] = { t, n: o.layout.displayName || '' }; }
  await writeFile('data/osirion.json', JSON.stringify({ date: new Date().toISOString(), best: (shop.bestSellers || []).find(b => b.region === 'ES')?.offerIds || [], offers: slimO, bgs }));
  console.log('Osirion tienda forma: ' + shape(shop).slice(0, 2500));
  const txt = JSON.stringify(shop);
  console.log('Osirion: "vendido"/"best": ' + /vendid|best ?sell/i.test(txt) + ' · urls de imagen: ' + (txt.match(/https?:\/\/[^"]+\.(?:png|jpe?g|webp)/g) || []).length);
  const regs = (shop.bestSellers || []).map(b => b.region);
  console.log('Osirion regiones: ' + regs.slice(0, 12).join(',') + ' … ¿ES?: ' + regs.includes('ES') + ' · ES: ' + JSON.stringify((shop.bestSellers || []).find(b => b.region === 'ES' || b.region === 'es-ES')));
  const drake = (shop.offers || []).find(o => /drake/i.test(o.offerName || '')) || shop.offers[0];
  console.log('Osirion oferta ejemplo: ' + JSON.stringify({ name: drake.offerName, presentations: drake.presentations, layout: drake.layout, items: drake.items, webUrl: drake.webUrl }).slice(0, 2600));
  const np = (shop.offers || []).map(o => (o.presentations || []).length);
  console.log('Osirion presentaciones por oferta: máx ' + Math.max(...np) + ' · con >1: ' + np.filter(n => n > 1).length + ' de ' + np.length + ' · secciones con fondo: ' + new Set((shop.offers || []).filter(o => o.layout?.background && JSON.stringify(o.layout.background).includes('http')).map(o => o.layout.id)).size);
  const rm = await get('/v1/shop/real-money-bundles?lang=es&activeOnly=true');
  console.log('Osirion pack ejemplo: ' + JSON.stringify({ ...rm.offers[0], prices: (rm.offers[0].prices || []).filter(p => /ES|EUR/.test(JSON.stringify(p))).slice(0, 2) }).slice(0, 1500));
} catch (e) { console.error('Osirion no disponible:', e.message); }

// 1e) imágenes de los drops: busca cada recompensa en Fortnite-API y guarda su imagen
try {
  const dj = JSON.parse(await readFile('data/drops.json', 'utf8'));
  const out = {};
  for (const d of dj.items || []) {
    if (!d.search) continue;
    const tries = [`name=${encodeURIComponent(d.search)}&searchLanguage=en`, `name=${encodeURIComponent(d.search)}&searchLanguage=en&matchMethod=contains`, `name=${encodeURIComponent(d.title)}&searchLanguage=es&matchMethod=contains`];
    for (const q of tries) {
      try {
        const r = await fetch(`${API}/v2/cosmetics/br/search/all?${q}&language=es`);
        if (!r.ok) continue;
        const j = await r.json(); const list = j.data || [];
        if (list.length) { const x = list.find(c => c.type?.value === 'outfit') || list[0]; out[d.id] = { img: x.images?.featured || x.images?.icon || '', icon: x.images?.icon || '', name: x.name, id: x.id }; console.log('Drop ' + d.id + ' → ' + x.name + ' (' + x.id + ') ' + (list.length > 1 ? '[' + list.map(c => c.name).slice(0, 5).join(', ') + ']' : '')); break; }
      } catch { }
    }
    if (!out[d.id]) {
      const MT = '';
      for (const [nm, lang] of [[d.search, 'en'], [d.title, 'es']]) {
        try {
          const r = await fetch(`https://fnapi.osirion.gg/v1/cosmetics/search?name=${encodeURIComponent(nm)}${MT ? '&matchType=' + MT : ''}&lang=${lang}`, { headers: { 'user-agent': 'fnhub (github.com/imnotadri/fnhub)' } });
          const j = await r.json(); const arr = Array.isArray(j) ? j : (j.cosmetics || j.data || j.items || j.results || []);
          const nz = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          const hit = arr.find(c => nz(c.name) === nz(d.search) || nz(c.name) === nz(d.title)) || null;
          console.log('Osirion busca ' + nm + ': ' + arr.length + ' · ' + arr.slice(0, 6).map(c => c.name || c.id).join(', ') + (arr[0] ? ' · claves: ' + Object.keys(arr[0]).join(',') : ' · respuesta: ' + JSON.stringify(j).slice(0, 200)));
          if (hit) { out[d.id] = { img: hit.iconUrl || hit.images?.featured || hit.images?.icon || hit.icon || '', name: hit.name, id: hit.id, src: 'osirion' }; console.log('Drop ' + d.id + ' → Osirion ' + hit.name + ' ' + out[d.id].img); break; }
        } catch (e) { console.log('Osirion busca: ' + e.message); }
      }
    }
    if (!out[d.id]) console.log('Drop ' + d.id + ' sin imagen exacta en Fortnite-API ni en Osirion');
  }
  await writeFile('data/drops-img.json', JSON.stringify(out));
} catch (e) { console.log('Imágenes de drops: ' + e.message); }

// 2) catálogo ligero (no se guarda en el historial de git; se publica con la web)
try {
  const j = await get(`${API}/v2/cosmetics?language=es&responseFlags=4`, 3);
  const d = j.data, items = [];
  for (const x of d.br || []) items.push(slim(x, 'br'));
  for (const x of d.tracks || []) items.push(slim(x, 'track'));
  for (const x of d.instruments || []) items.push(slim(x, 'instrument'));
  for (const x of d.cars || []) items.push(slim(x, 'car'));
  for (const x of d.legoKits || []) items.push(slim(x, 'legokit'));
  await writeFile('data/catalog.json', JSON.stringify({ date: new Date().toISOString(), items }));
  console.log(`Catálogo: ${items.length} cosméticos`);
} catch (e) { console.error('Catálogo no disponible:', e.message); }
