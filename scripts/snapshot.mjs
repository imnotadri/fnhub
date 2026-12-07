// Guarda la tienda del día, el historial de rotaciones y un catálogo ligero.
// Se ejecuta en GitHub Actions (node 20+). Si la API falla, no rompe la publicación.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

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
    console.log('Osirion rutas pase/temporada: ' + Object.keys(spec.paths || {}).filter(k => /pass|season|battle|progress|reward/i.test(k)).join(' | '));
    for (const k of Object.keys(spec.paths || {}).filter(k => /season-pass/.test(k))) console.log('Osirion ' + k + ' params: ' + (Object.values(spec.paths[k])[0]?.parameters || []).map(x => x.name + (x.required ? '*' : '') + (x.schema?.enum ? '[' + x.schema.enum.join('/') + ']' : '')).join(','));
    console.log('Osirion rutas tienda: ' + shopPaths.map(([k, v]) => k + ' ' + Object.keys(v).join('/') + ' params:' + (Object.values(v)[0]?.parameters || []).map(x => x.name).join(',')).join(' | '));
  } else console.log('Osirion: sin especificación JSON');
  const get = async p => { const r = await fetch('https://fnapi.osirion.gg' + p, { headers: { 'user-agent': 'fnhub (github.com/imnotadri/fnhub)', accept: 'application/json' } }); if (!r.ok) throw new Error(p + ' HTTP ' + r.status); return r.json(); };
  const shape = (v, d = 0) => Array.isArray(v) ? `[${v.length}]${v.length ? shape(v[0], d + 1) : ''}` : v && typeof v === 'object' ? (d > 3 ? '{…}' : '{' + Object.keys(v).slice(0, 30).map(k => k + ':' + shape(v[k], d + 1)).join(',') + '}') : typeof v;
  try { const j = await get('/v1/season-passes?lang=es'); await writeFile('data/passes.json', JSON.stringify(j));
    try {
      const sh2 = (v, d = 0) => Array.isArray(v) ? `[${v.length}]${v.length ? sh2(v[0], d + 1) : ''}` : v && typeof v === 'object' ? (d > 7 ? '{…}' : '{' + Object.keys(v).map(k => k + ':' + sh2(v[k], d + 1)).join(',') + '}') : typeof v;
      for (const sp of j.seasonPasses || []) {
        console.log(`PDIAG pase ${sp.modeId} | ${sp.passName} | ${sp.seasonName} | cats=${sp.categories.length} | precio ${sp.price}/${sp.bundlePrice} | niveles ${sp.minLevel}-${sp.maxLevel}`);
        const cnt = {}; let ents = [];
        for (const c of sp.categories) { const n = c.pages.reduce((a, p) => a + p.entries.length, 0); console.log(`PDIAG   cat ${c.id} | ${c.title} | ${c.subTitle} | págs ${c.pages.length} | entradas ${n} | img ${c.image ? 'sí' : 'no'}`); for (const p of c.pages) for (const e of p.entries) { ents.push(e); const k = e.type + '/' + e.tileSize + '/' + e.offer?.currency + '/' + (e.offer?.isFreeReward ? 'free' : 'paid'); cnt[k] = (cnt[k] || 0) + 1; } }
        console.log('PDIAG   tipos ' + JSON.stringify(cnt));
        if (sp.modeId === 'br') {
          const keysE = new Set(), keysP = new Set(), keysC = new Set(), keysO = new Set(), keysR = new Set(), keysI = new Set();
          for (const c of sp.categories) { Object.keys(c).forEach(k => keysC.add(k)); for (const p of c.pages) { Object.keys(p).forEach(k => keysP.add(k)); for (const e of p.entries) { Object.keys(e).forEach(k => keysE.add(k)); Object.keys(e.offer || {}).forEach(k => keysO.add(k)); for (const r of e.rewards || []) { Object.keys(r).forEach(k => keysR.add(k)); Object.keys(r.item || {}).forEach(k => keysI.add(k)); } } } }
          console.log('PDIAG   claves cat=' + [...keysC] + ' pág=' + [...keysP] + ' entrada=' + [...keysE] + ' oferta=' + [...keysO] + ' recompensa=' + [...keysR] + ' item=' + [...keysI]);
          const odd = ents.filter(e => e.type !== 'Reward').slice(0, 3); for (const e of odd) console.log('PDIAG   raro ' + JSON.stringify(e).slice(0, 900));
          const pg = sp.categories[0].pages[0]; console.log('PDIAG   pág0 sin entradas ' + JSON.stringify({ ...pg, entries: undefined }).slice(0, 900));
          console.log('PDIAG   entrada0 ' + JSON.stringify(sp.categories[0].pages[0].entries[0]).slice(0, 3500));
          const withReq = ents.find(e => Object.keys(e).some(k => /req|unlock|level|cond/i.test(k))); if (withReq) console.log('PDIAG   con requisito ' + JSON.stringify(withReq).slice(0, 1500));
          for (const c of sp.categories) console.log(`PDIAG   cat ${c.title}: ` + c.pages.map(p => p.entries.map(e => (e.rewards || []).map(r => (r.item?.name || r.itemId) + '·' + (r.item?.type?.name || '') + (r.quantity > 1 ? '×' + r.quantity : '')).join('+') + '[' + (e.offer?.cost ?? '') + (e.offer?.isFreeReward ? 'G' : '') + ']').join(', ')).join(' || ').slice(0, 1500));
        }
      }
    } catch (e) { console.log('PDIAG error ' + e.message); } console.log('Pases de temporada: ' + (j.seasonPasses || []).map(x => x.passName + ' (' + x.seasonName + ')').join(', ')); } catch (e) { console.log('Pases de temporada: ' + e.message); }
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
  // diagnóstico del pase de batalla (solo registro)
  try {
    const bp = (d.br || []).filter(x => (x.gameplayTags || []).some(t => /battlepass/i.test(t)));
    const bySeason = {};
    for (const x of bp) { const k = x.introduction?.backendValue ?? '?'; (bySeason[k] ||= []).push(x); }
    const ks = Object.keys(bySeason).sort((a, b) => b - a).slice(0, 3);
    console.log('Pase: ' + bp.length + ' cosméticos con etiqueta de pase; temporadas recientes: ' + ks.map(k => k + '=' + bySeason[k].length).join(', '));
    for (const k of ks.slice(0, 2)) for (const x of bySeason[k].slice(0, 60)) console.log(`  PASE ${k} | ${x.type?.value} | ${x.name} | ${x.introduction?.text} | ${(x.gameplayTags || []).filter(t => /source|pass|season|tier|page|level/i.test(t)).join(' ')}`);
    const tagsAll = new Set(); for (const x of bp) for (const t of x.gameplayTags || []) if (/pass/i.test(t)) tagsAll.add(t.replace(/\d+/g, 'N'));
    console.log('Pase etiquetas: ' + [...tagsAll].join(' | '));
  } catch (e) { console.log('Pase diag: ' + e.message); }
  await writeFile('data/catalog.json', JSON.stringify({ date: new Date().toISOString(), items }));
  console.log(`Catálogo: ${items.length} cosméticos`);
} catch (e) { console.error('Catálogo no disponible:', e.message); }
