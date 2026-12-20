import { RULES, rupees, campusBill, campusUnitPrice, directUnitPrice, directCartTotal, messEarning } from './pricing.js';

/* ============ data source: live backend if present, else saved demo data ============ */
const HOSTELS = Array.from({ length: 18 }, (_, i) => 'H' + (i + 1));
const CLUSTERS = [['H13', 'H17', 'H18'], ['H15', 'H16'], ['H11', 'H12'], ['H1', 'H2'], ['H5', 'H6', 'H7', 'H8']];
const clusterOf = h => (CLUSTERS.find(c => c.includes(h)) || [h]).join('/');
const S = { hostel: 'H17', mode: 'demo', data: null, cart: [], delivery: 'run', pay: 'upi', orders: [], voted: null, vegOnly: false, room: false, exam: false, runAt: null, suggested: [] };
const $app = document.getElementById('app');
const LS = 'nm_proto_v1';

async function boot() {
  S.data = await (await fetch('data/demo-data.json', { cache: 'no-store' })).json();
  try { Object.assign(S, JSON.parse(localStorage.getItem(LS) || '{}'), { mode: S.mode, data: S.data }); } catch (e) {}
  window.addEventListener('hashchange', render);
  window.addEventListener('scroll', () => document.querySelector('.top')?.classList.toggle('scrolled', scrollY > 4));
  let hj = null;
  // Live mode only exists on the local server; hosted copies skip the check
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) try { const h = await fetch('/api/health', { cache: 'no-store' }); hj = h.ok && h.headers.get('content-type')?.includes('json') ? await h.json() : null; } catch (e) {}
  if (hj) S.health = hj;
  if (hj?.signIn) S.signIn = hj.signIn + (hj.servers?.food?.status === 'connected' ? '?server=instamart' : '');
  if (hj?.ok) S.loadingLive = true;
  render();
  if (!hj?.ok) return;
  try {
    const r = await fetch('/api/campus-data', { cache: 'no-store' });
    if (r.ok) { S.data = await r.json(); S.mode = 'live'; }
    else { try { S.liveError = (await r.json()).error; } catch (e) { S.liveError = 'HTTP ' + r.status; } }
  } catch (e) { S.liveError = 'Could not reach the local server'; }
  S.loadingLive = false; render();
}
const save = () => { try { const { cart, delivery, pay, orders, voted, showMcp, tourDone, vegOnly, exam, runAt, suggested, hostel, noteText, sortAsc } = S; localStorage.setItem(LS, JSON.stringify({ cart, delivery, pay, orders, voted, showMcp, tourDone, vegOnly, exam, runAt, suggested, hostel, noteText, sortAsc })); } catch (e) {} };

/* ============ clock and mess runs ============ */
// Runs leave every 30 min from 11:30 PM until the mess closes (3 AM, or 4 AM in exam week).
// Outside night hours the prototype uses a demo clock of 11:08 PM so the countdown makes sense.
const fmtT = t => { t = ((t % 1440) + 1440) % 1440; const h = Math.floor(t / 60), m = t % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')}\u00a0${h < 12 ? 'AM' : 'PM'}`; };
function clockNow() { const d = new Date(); let m = d.getHours() * 60 + d.getMinutes(); if (m < 300) m += 1440; return m >= 1320 && m <= 1680 ? { m, demo: false } : { m: 23 * 60 + 8, demo: true }; }
function runList() { const c = clockNow(), end = (S.exam ? 28 : 27) * 60, out = []; for (let t = 23 * 60 + 30; t <= end; t += 30) if (t - 15 > c.m) out.push(t); return out; }
function syncRun() {
  const L = runList(); if (!L.includes(S.runAt)) S.runAt = L[0] ?? null;
  S.data.nightMess.nextRun = S.runAt != null ? fmtT(S.runAt) : '11:30 PM tomorrow';
  S.data.nightMess.close = S.exam ? '4:00\u00a0AM' : '3:00\u00a0AM';
  S.data.campus.hostel = S.hostel || 'H17';
}
const vegOk = x => !S.vegOnly || x.veg === true;
const lateOk = x => { const m = String(x.openTill || '').match(/(\d+):(\d+)[\s\u00a0]*AM/); return !!m && +m[1] % 12 >= 1 && +m[1] % 12 <= 5; };
function messMonth() { const now = new Date(); const os = S.orders.filter(o => o.pay === 'messbill' && new Date(o.at).getMonth() === now.getMonth()); return { n: os.length, sum: os.reduce((s, o) => s + o.total, 0) }; }

/* ============ helpers ============ */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function ic(i, s = 44) { const r = Math.floor(i / 6), c = i % 6; return `<span class="ic" style="width:${s}px;height:${s}px;background-size:${s * 6}px ${s * 7}px;background-position:${-c * s}px ${-r * s}px"></span>`; }
const TINT = { Biryani: '#FFF0E0', Gujarati: '#FFF7DA', 'South Indian': '#EAF7EF', Maharashtrian: '#FDEDEA', Rajasthani: '#FFF2DF', Desserts: '#F6ECFB', Chinese: '#FDEAEA', 'North Indian': '#EEF4FE', mess: '#EEF0F3' };
const vn = veg => veg === 'egg' ? `<span class="vn egg" title="Egg"><i></i></span>` : `<span class="vn ${veg ? 'veg' : 'non'}" title="${veg ? 'Veg' : 'Non-veg'}"><i></i></span>`;
const svg = {
  pin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l-1 13H7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
  mess: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/></svg>',
  homeS: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3z"/></svg>',
  search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  chev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  up: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 7l7 9H5z"/></svg>',
  seal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>'
};
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 1300); }
const dish = id => S.data.swiggyDishes.find(d => d.id === id);
const messItem = id => S.data.nightMess.menu.find(d => d.id === id);
const imItem = id => S.data.instamart.find(d => d.id === id);
const qtyOf = id => (S.cart.find(l => l.id === id) || {}).qty || 0;
const cartCount = () => S.cart.reduce((s, l) => s + l.qty, 0);
function route() { const h = location.hash.replace(/^#\/?/, ''); const [path, qs] = h.split('?'); return { parts: path.split('/').filter(Boolean), q: new URLSearchParams(qs || '') }; }

/* ============ cart ============ */
function addToCart(kind, id, opts = {}) {
  const item = kind === 'swiggy' ? dish(opts.dishId || id) : kind === 'mess' ? messItem(id) : kind === 'im' ? imItem(id) : null;
  if (!item) return;
  const slotsOf = (k, it, o) => k === 'mess' || o.rescue ? ['night'] : (it.slots || ['night']);
  if (S.cart.length && !opts.force) {
    let why = '';
    if (S.cart.some(l => (l.kind === 'im') !== (kind === 'im'))) why = 'Instamart snacks and meals check out separately.';
    else if (kind !== 'im') {
      const common = S.cart.reduce((acc, l) => acc.filter(x => l.slots.includes(x)), ['night', 'lunch']);
      if (!slotsOf(kind, item, opts).some(x => common.includes(x))) why = common.includes('lunch') ? "Your cart is a lunch pre-order. Tonight's dishes go in a separate order." : "Your cart is for tonight. Lunch pre-orders go in a separate order.";
    }
    if (why) return confirmSheet('Start a new cart?', why + ` Clear your cart and add ${item.name}?`, 'Clear cart and add', () => { S.cart = []; addToCart(kind, id, { ...opts, force: true }); });
  }
  const l = S.cart.find(x => x.id === id);
  if (l) l.qty++;
  else S.cart.push({ id, dishId: opts.dishId || (kind === 'swiggy' ? id : null), kind, name: item.name, price: opts.price ?? item.price, veg: item.veg ?? true, qty: 1, rescue: !!opts.rescue, slots: slotsOf(kind, item, opts) });
  if (kind === 'swiggy' && !slotsOf(kind, item, opts).includes('night')) S.delivery = 'lunch';
  save(); render();
}
function changeQty(id, d) { const l = S.cart.find(x => x.id === id); if (!l) return; l.qty += d; if (l.qty <= 0) S.cart = S.cart.filter(x => x !== l); save(); render(); }

/* ============ shared UI ============ */
function top(opts = {}) {
  const pill = `<button class="mode-pill ${S.mode}" data-sheet="mcp" title="${S.mode === 'live' ? 'Live data from Swiggy MCP' : S.data.source === 'sample' ? 'Demo with sample data' : 'Demo with saved Swiggy MCP data'}">${S.mode === 'live' ? (S.data.source === 'swiggy-mcp' ? 'Live' : 'Live · setup') : S.data.source === 'sample' ? 'Sample' : 'Demo'}</button>`;
  if (opts.title !== undefined) return `<header class="top"><a class="back" href="${opts.back || '#/'}" aria-label="Back">${svg.back}</a><div class="title">${opts.sub ? `<small class="pre">${opts.title}</small><span class="sub">${svg.homeS}<b>${S.data.campus.hostel}</b> | ${esc(S.data.campus.address || S.data.campus.name)}</span>` : opts.title}</div>${pill}</header>`;
  const nm = S.data.nightMess;
  return `<header class="top"><div class="loc" data-sheet="hostel" role="button" tabindex="0"><b>${svg.pin}${S.data.campus.hostel}, ${S.data.campus.name} ${svg.chev}</b><small>Night mess open ${nm.open}–${nm.close} · next run ${nm.nextRun}</small></div>${pill}<div class="avatar">A</div></header>`;
}
function nav(active) {
  const n = S.orders.filter(o => o.stage < o.steps.length - 1).length;
  const it = (href, key, icon, label) => `<a href="${href}" class="${active === key ? 'on' : ''}">${icon}<span>${label}${key === 'orders' && n ? ` (${n})` : ''}</span></a>`;
  return `<nav class="nav">${it('#/', 'home', svg.home, 'Home')}${it('#/menu', 'menu', svg.menu, 'Campus menu')}${it('#/orders', 'orders', svg.bag, 'Orders')}${it('#/mess', 'mess', svg.mess, 'Mess staff')}</nav>`;
}
function cartBar() {
  if (!S.cart.length) return '';
  const im = S.cart[0].kind === 'im';
  const total = im ? S.cart.reduce((s, l) => s + l.price * l.qty, 0) : campusBill(S.cart).total;
  return `<a class="cartbar" href="#/cart"><div><b>${cartCount()} item${cartCount() > 1 ? 's' : ''} · ${rupees(total)}</b><small>${im ? 'Instamart · ~10 min' : 'All-in price · no delivery fee'}</small></div><b>View cart ›</b></a>`;
}
const icn = (name, sz = 44, cls = '') => `<img class="icn ${cls}" src="img/icons/${name}.png" width="${sz}" height="${sz}" alt="">`;
const photo = id => `<img class="photo" src="img/${id}.jpg" alt="" loading="lazy" onerror="this.remove()">`;
function thumb(d, h = 120, size = 84) {
  const bg = '#F6F3EF';
  return `<div class="thumb" style="background:${bg};height:${h}px">${ic(d.icon ?? 22, size)}${d.image ? `<img class="photo" src="${esc(d.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='img/${d.id}.jpg'}else{this.remove()}">` : photo(d.id)}${d.restaurant ? `<span class="src badge">via Swiggy</span>` : ''}</div>`;
}
function priceLine(d) {
  const now = campusUnitPrice(d), dir = directUnitPrice(d);
  return `<div class="price"><span class="now">${rupees(now)}</span><span class="ctx">on the mess run</span></div><div class="dl" title="${d.directIsReal ? 'Real Swiggy bill for this dish delivered alone' : 'Estimated bill for this dish delivered alone'}">${d.directIsReal ? '' : '≈'}${rupees(dir)} with normal delivery</div>`;
}
function addBtn(kind, id) {
  const q = qtyOf(id);
  return q ? `<div class="stepper"><button data-dec="${id}" aria-label="Remove one">−</button><span>${q}</span><button data-inc="${kind}:${id}" aria-label="Add one">+</button></div>`
    : `<button class="add" data-add="${kind}:${id}">ADD</button>`;
}
const restHead = d => `<div class="rhead">${icn('ic-night-mess', 16, 'rh-ic')}<span class="rh-n">${esc(d.restaurant || '')}</span>${d.restRating ? `<span class="rh-r">★ ${esc(d.restRating)}</span>` : ''}</div>`;
function dishRow(d, kind = 'swiggy') {
  const isMess = kind === 'mess';
  return `<div class="dish" data-name="${esc((d.name + ' ' + (d.restaurant || '') + ' ' + (d.cuisine || d.cat || '')).toLowerCase())}"><div class="info">${vn(d.veg)}${isMess ? ' <span class="badge blue">Night mess</span>' : ''}
      ${isMess ? '' : restHead(d)}<b>${esc(d.name)}</b>
      ${isMess ? `<div class="price"><span class="now">${rupees(d.price)}</span></div><div class="rest">Night mess · ${esc(d.cat || '')}</div>`
        : `${priceLine(d)}<div class="rest">${esc(d.area ? d.area : d.cuisine)}${d.km != null ? ` · ${d.km} km` : ''}${d.bestseller ? ' · <span class="best">★ Bestseller</span>' : ''}</div><div class="note">${S.f?.late && d.openTill ? `<span class="slot">Open till ${esc(d.openTill)}</span>` : ''}</div>`}
    </div><div class="pic">${thumb(isMess ? { ...d, cuisine: 'mess' } : d, 112, 78)}${addBtn(kind, d.id)}</div></div>`;
}
function wire() {
  $app.querySelectorAll('[data-add]').forEach(b => b.onclick = e => { e.preventDefault(); const [k, id] = b.dataset.add.split(':'); addToCart(k, id); });
  $app.querySelectorAll('[data-inc]').forEach(b => b.onclick = e => { e.preventDefault(); const [k, id] = b.dataset.inc.split(':'); addToCart(k, id); });
  $app.querySelectorAll('[data-dec]').forEach(b => b.onclick = e => { e.preventDefault(); changeQty(b.dataset.dec, -1); });
}
const mcpTag = (...tools) => S.showMcp ? `<div class="mcpline">${tools.map(t => `<span class="mcp">⚡ ${t}</span>`).join('')}</div>` : '';
const foot = () => `<div class="foot">A student initiative by an IIM Lucknow team for Swiggy's Food for Thought 2.0. Not a Swiggy product.${S.data.source === 'sample' && S.mode === 'demo' ? '<br>Dishes and prices shown are sample data.' : S.data.capturedAt ? `<br>Swiggy data captured ${new Date(S.data.capturedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.` : ''} Icons: Snehal Patil.</div>`;

/* ============ live-mode status (only shown when the local server is running) ============ */
function liveStatus() {
  const h = S.health; if (!h) return '';
  const L = S.data.live || {}, out = [];
  if (S.loadingLive) return `<div class="banner info"><span class="spin"></span><span><b>Loading real dishes from Swiggy near IIM Lucknow…</b><br>Searching restaurants and reading delivery bills. This takes about a minute the first time.</span></div>`;
  if (h.servers?.food?.status !== 'connected') out.push(`<a class="banner warn" href="${S.signIn || '/auth/start'}">${icn('ic-order-by', 36)}<span><b>Connect your Swiggy account</b><br>Sign in on Swiggy's page to load real dishes near IIM Lucknow. Nothing is ordered.</span></a>`);
  else if (S.liveError) out.push(`<div class="banner warn">${ic(41, 30)}<span><b>Couldn't load Swiggy data</b><br>${esc(S.liveError)}. Showing sample dishes. <a href="/api/debug" target="_blank"><b>Open debug info</b></a></span></div>`);
  else if (L.needsCampusAddress) out.push(`<div class="banner warn">${icn('ic-night-mess', 40)}<span><b>Swiggy needs IIM Lucknow as a saved address</b><br>Swiggy searches around one of your saved addresses, and none of your ${L.savedAddresses} is on campus. Until then you're seeing sample dishes.<span class="addform"><input id="cname" placeholder="Your name" autocomplete="name"><input id="cphone" placeholder="10-digit mobile" inputmode="numeric" maxlength="10" autocomplete="tel-national"></span><small>Swiggy asks for the account holder's name and number to save an address. They go only to Swiggy.</small><button class="mini-cta" id="addcampus">Add IIM Lucknow to my Swiggy addresses</button></span></div>`);
  else if (S.mode === 'live' && L.dishes === 0) out.push(`<div class="banner warn">${ic(41, 30)}<span><b>Swiggy returned no dishes we could read</b><br>${esc((S.data.notes || [])[0] || '')} <a href="/api/debug" target="_blank"><b>Open debug info</b></a></span></div>`);
  else if (S.mode === 'live') out.push(`<div class="banner green">${icn('ic-night-mess', 36)}<span><b>Live from Swiggy near IIM Lucknow</b><br>${L.dishes} dishes${L.instamartItems ? ` and ${L.instamartItems} Instamart items` : ''} loaded. ${L.billsRead ? `Delivery prices read from ${L.billsRead} real Swiggy bills.` : 'Delivery prices are estimates.'}</span></div>`);
  if (h.servers?.food?.status === 'connected' && h.servers?.instamart?.status === 'needs-auth') out.push(`<a class="banner info" href="/auth/start?server=instamart">${ic(0, 30)}<span><b>Connect Instamart too</b><br>Instamart needs its own sign-in to show real snacks and prices.</span></a>`);
  return out.join('');
}

/* ============ screens ============ */
// order cut-off: 15 minutes before the run
function cutoff(run) { const m = run.match(/(\d+):(\d+)[\s\u00a0]*(AM|PM)/); if (!m) return 'the cut-off'; let t = (+m[1] % 12) * 60 + +m[2] + (m[3] === 'PM' ? 720 : 0) - 15; t = (t + 1440) % 1440; const h = Math.floor(t / 60), mm = t % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')}\u00a0${h < 12 ? 'AM' : 'PM'}`; }
function home() {
  const d = S.data, nm = d.nightMess;
  const cheapest = Math.min(...d.swiggyDishes.filter(x => x.slots.includes('night')).map(campusUnitPrice));
  const directMin = Math.min(...d.swiggyDishes.map(directUnitPrice));
  const imMin = Math.min(...d.instamart.map(x => x.price));
  const tonight = d.swiggyDishes.filter(x => x.slots.includes('night') && vegOk(x));
  const lunch = d.swiggyDishes.filter(x => x.slots.includes('lunch') && vegOk(x));
  const c = clockNow(), L = runList();
  const cd = L.length ? `<a class="cd" href="#/menu?tab=night"><span class="cd-n">${L[0] - 15 - c.m}<small>MIN</small></span><span class="cd-t"><small>left to order for the</small><b class="nw">${fmtT(L[0])} run</b>${c.demo ? `<small>demo time ${fmtT(c.m)}</small>` : ''}</span><span class="cd-go">ORDER NOW</span></a>`
    : `<div class="cd"><span><b>The last run has left</b><small>The night mess counter is open till ${nm.close}.</small></span></div>`;
  return `${top()}<main class="screen">
    ${liveStatus()}
    ${S.tourDone ? '' : `<div class="tour"><b>👋 Quick tour</b><ol><li>Tap <b>I can wait ~30 min</b></li><li>Add a dish, then <b>View cart</b></li><li>Keep <b>Night mess run</b>, pick a run time and pay</li></ol><button data-tour>Got it</button></div>`}
    <div class="searchbar"><a href="#/menu?tab=night&focus=1">${svg.search}<span>Search for '${esc(['thepla', 'biryani', 'masala dosa', 'waffle'][new Date().getMinutes() % 4])}'</span></a><button class="vegsw ${S.vegOnly ? 'on' : ''}" data-veg aria-pressed="${S.vegOnly}" aria-label="Veg only"><small>${S.vegOnly ? 'VEG ONLY' : 'ALL FOOD'}</small><i></i></button></div>
    ${S.exam ? `<div class="banner info">📚<span><b>Exam week:</b> mess runs continue till 4 AM.</span></div>` : ''}
    <div class="hero"><div class="k">NIGHT MESS × SWIGGY · A STUDENT INITIATIVE</div><h2>Swiggy food, delivered by your night mess</h2><p>No delivery fee. Pay with your mess bill. <a class="why" href="#" data-sheet="why">Why it's cheaper</a></p><span class="art">${icn('ic-night-mess', 78)}</span></div>
    ${cd}
    <section class="sec how"><h3>How it works</h3><div class="steps3">
      <div>${icn('ic-order-by', 64)}<b>Order by<br><span class="nw">${cutoff(nm.nextRun)}</span></b></div><i>›</i>
      <div>${icn('ic-rider-to-mess', 64)}<b>One rider drops all orders at the mess</b></div><i>›</i>
      <div>${icn('ic-staff-to-hostel', 64)}<b>Mess staff bring it to ${d.campus.hostel}</b></div></div></section>
    <section class="sec"><h3>How soon do you need it?</h3>${mcpTag('food.get_addresses', 'food.search_menu', 'instamart.search_products')}
      <div class="router">
        <a class="route best big" href="#/menu?tab=night"><span class="tile" style="background:#E9F8F1">${icn('ic-staff-to-hostel', 56)}</span><span class="body"><b>I can wait ~30 min <span class="badge green">Cheapest</span></b><small>Night mess run · ${nm.nextRun} to ${d.campus.hostel}</small></span><span class="meta"><b>from ${rupees(cheapest)}</b><small>no delivery fee</small></span></a>
        <div class="route-row">
          <a class="route small" href="#/instamart"><span class="tile" style="background:#FDEDEA">${ic(0, 36)}</span><span class="body"><b>Starving now</b><small>Instamart · ~10 min · from ${rupees(imMin)}</small></span></a>
          <a class="route small" href="#/menu?tab=direct"><span class="tile" style="background:#EEF4FE">${icn('ic-direct-delivery', 40)}</span><span class="body"><b>Meal right now</b><small>To the gate · 35–50 min · from ${rupees(directMin)}</small></span></a>
        </div>
      </div></section>
    <section class="sec"><h3>What's on your mind?</h3><div class="mind">${[['Biryani', 21, 'biryani'], ['Thepla', 24, 'thepla'], ['Dosa', 36, 'dosa'], ['Noodles', 18, 'noodles'], ['Paratha', 2, 'paratha'], ['Waffles', 16, 'waffle'], ['Shakes', 7, 'shake']].map(([l, i, q]) => `<a href="#/menu?tab=${q === 'paratha' || q === 'shake' ? 'mess' : 'night'}&q=${q}"><span class="circle">${ic(i, 46)}${photo({ biryani: 'sw1', thepla: 'sw2', dosa: 'sw3', noodles: 'sw7', paratha: 'nm1', waffle: 'sw6', shake: 'nm8' }[q])}</span>${l}</a>`).join('')}</div></section>
    <div class="divider"></div>
    <section class="sec"><h3>Tonight on the campus menu</h3>${mcpTag('food.search_menu', 'food.get_food_cart (real bill)')}
      <div class="hscroll">${tonight.map(x => `<div class="mini"><a href="#/menu?tab=night&q=${encodeURIComponent(x.name.split(' ')[0].toLowerCase())}">${thumb(x)}</a><div class="mini-add">${addBtn('swiggy', x.id)}</div><small class="mrest">${esc(x.restaurant)}</small><b>${esc(x.name)}</b>${priceLine(x)}</div>`).join('')}</div></section>
    ${d.rescue.length ? `<a class="banner green" href="#/rescue" style="margin-top:6px">${icn('ic-rescue-shelf', 40)}<span><b>${d.rescue.length} sealed orders up for rescue</b><br>Up to ${Math.max(...d.rescue.map(r => r.discountPct))}% off</span></a>` : ''}
    <section class="sec"><h3 class="withicn">${icn('ic-lunch-preorder', 36)}<span>Lunch tomorrow at the mess<small>Pre-order by 10 AM · collect at the lunch counter</small></span></h3>
      <div class="hscroll">${lunch.map(x => `<a class="mini" href="#/menu?tab=lunch">${thumb(x)}<small class="mrest">${esc(x.restaurant)}</small><b>${esc(x.name)}</b>${priceLine(x)}</a>`).join('')}</div></section>
    <div class="divider"></div>
    <section class="sec"><h3>Campus Legends</h3>
      ${d.legends.map(l => { const x = dish(l.dishId); return x && vegOk(x) ? dishRow(x).replace('<div class="note">', `<div class="why-l">“${esc(l.why)}”</div><div class="note">`) : ''; }).join('')}</section>
    <div class="divider"></div>
    <section class="sec"><a class="card" href="#/vote" style="display:flex;gap:12px;align-items:center"><span style="flex:none">${icn('ic-vote-dish', 48)}</span><span style="flex:1"><b style="font-weight:800">Vote next week's dish</b><br><small style="color:var(--mute)">Top 2 join the campus menu on Monday</small></span><b style="color:var(--orange)">Vote ›</b></a></section>
    ${foot()}</main>${cartBar()}${nav('home')}`;
}

function menu() {
  const { q } = route(); const tab = q.get('tab') || 'night'; const d = S.data; const f = S.f || (S.f = {});
  const tabs = [['night', 'Tonight'], ['lunch', 'Lunch pre-order'], ['mess', 'Night mess menu'], ['direct', 'Direct delivery']];
  const unit = x => x.restaurant ? campusUnitPrice(x) : x.price;
  const order = list => S.sortAsc ? [...list].sort((a, b) => unit(a) - unit(b)) : list;
  const keep = x => vegOk(x) && (!f.non || x.veg !== true) && (!f.under || (x.restaurant ? campusUnitPrice(x) : x.price) < 150) && (!f.late || !x.restaurant || lateOk(x));
  const empty = list => list.length ? list : [];
  let body = '';
  if (tab === 'night') body = `<section class="sec">${order(d.swiggyDishes.filter(x => x.slots.includes('night') && keep(x))).map(x => dishRow(x)).join('') || '<div class="empty">No dishes match these filters.</div>'}</section>`;
  if (tab === 'lunch') body = `<div class="hint">☀️ Order by <b>10 AM</b> · collect at the mess lunch counter</div><section class="sec">${order(d.swiggyDishes.filter(x => x.slots.includes('lunch') && keep(x))).map(x => dishRow(x)).join('') || '<div class="empty">No dishes match these filters.</div>'}</section>`;
  if (tab === 'mess') {
    const cats = ['All', ...new Set(d.nightMess.menu.map(x => x.cat))]; const cat = q.get('cat') || 'All';
    body = `<div class="catrow">${cats.map(c => `<a class="chip ${c === cat ? 'on' : ''}" href="#/menu?tab=mess&cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join('')}</div>
      <div class="hint">🍳 Night mess items at MealPe prices · come on the same run as your Swiggy dishes</div>
      <section class="sec">${order(d.nightMess.menu.filter(x => (cat === 'All' || x.cat === cat) && keep(x))).map(x => dishRow(x, 'mess')).join('') || '<div class="empty">No items match these filters.</div>'}</section>`;
  }
  if (tab === 'direct') body = `<div class="hint warn">🛵 Normal Swiggy delivery to the gate in 35–50 min. Cheaper on the mess run.</div><section class="sec">${order(d.swiggyDishes.filter(keep)).map(x => `<div class="dish" data-name="${esc((x.name + ' ' + x.restaurant + ' ' + x.cuisine).toLowerCase())}"><div class="info">${vn(x.veg)}<b>${esc(x.name)}</b><div class="price"><span class="now">${rupees(directUnitPrice(x))}</span><span class="save">or ${rupees(campusUnitPrice(x))} on the mess run</span></div><div class="rest">${esc(x.restaurant)} · 35–50 min</div></div><div class="pic">${thumb(x, 112, 64)}<button class="add" data-direct="${x.id}">ADD</button></div></div>`).join('')}</section>`;
  const chip = (k, label, cls = '') => `<button class="fchip ${cls} ${(k === 'veg' ? S.vegOnly : f[k]) ? 'on' : ''}" data-f="${k}">${label}</button>`;
  const hasLate = d.swiggyDishes.some(x => x.openTill);
  return `${top({ title: '' })}<main class="screen">
    <div class="restcard"><div class="rc-top"><div><div class="rc-k">NIGHT MESS × SWIGGY</div><h2>Order through the night mess</h2><small>Next run ${d.nightMess.nextRun} to ${esc(d.campus.hostel)} · order by ${cutoff(d.nightMess.nextRun)}</small></div>${icn('ic-night-mess', 64, 'rc-icn')}</div>
      <div class="rc-strip">Free delivery on every mess run · no minimum order <span class="tag">CAMPUS</span></div></div>
    <div class="msearch">${svg.search}<input id="msearch" placeholder="Search for dishes" value="${esc(q.get('q') || '')}" autocomplete="off"></div>
    <div class="fchips"><button class="fchip ${S.sortAsc ? 'on' : ''}" data-sort>₹ Low to high</button>${chip('veg', '<span class="vn veg"><i></i></span> Veg')}${chip('non', '<span class="vn non"><i></i></span> Non-veg')}${chip('under', 'Under ₹150')}${hasLate ? chip('late', '🌙 Open after 1 AM') : ''}</div>
    <div class="tabs">${tabs.map(([k, l]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/menu?tab=${k}">${l}</a>`).join('')}</div>${body}${foot()}</main>${cartBar()}${nav('menu')}`;
}

function cart() {
  if (!S.cart.length) return `${top({ title: 'Cart' })}<main class="screen"><div class="empty">${ic(29, 64)}<p>Your cart is empty.</p><a class="cta orange" href="#/">Browse the campus menu</a></div></main>${nav('')}`;
  const im = S.cart[0].kind === 'im', d = S.data;
  const lines = S.cart.map(l => `<div class="line">${l.kind === 'im' ? '' : vn(l.veg)}<span class="nm">${esc(l.name)}${l.rescue ? ' <span class="badge green">Rescue</span>' : ''}<small>${l.kind === 'mess' ? 'Night mess' : l.kind === 'im' ? 'Instamart' : esc((dish(l.dishId || l.id) || {}).restaurant || '')}</small></span><span class="qty"><button data-dec="${l.id}">−</button><span>${l.qty}</span><button data-inc="${l.kind}:${l.id}">+</button></span><b class="amt">${rupees(l.price * l.qty)}</b></div>`).join('');
  const req = [...(S.notes || []), S.noteText].filter(Boolean).join(' · ');
  const addMore = `${req && !im ? `<div class="reqline">✎ ${esc(req)}</div>` : ''}<div class="cart-acts"><a href="${im ? '#/instamart' : '#/menu'}" class="ghostchip">+ Add items</a>${im ? '' : `<button class="ghostchip" data-sheet="note">✎ ${S.noteText || (S.notes || []).length ? 'Edit cooking request' : 'Cooking requests'}</button>`}</div>`;
  if (im) {
    const sum = S.cart.reduce((s, l) => s + l.price * l.qty, 0), mrp = S.cart.reduce((s, l) => s + (imItem(l.id)?.mrp || l.price) * l.qty, 0);
    const fee = sum >= 99 ? 0 : 25, total = sum + fee;
    S.pay = 'upi';
    return `${top({ title: 'Instamart', sub: true, back: '#/instamart' })}<main class="screen has-paybar">
      ${mrp - sum > 0 ? `<div class="savestrip">✧ <b>${rupees(mrp - sum)} saved</b> on this order</div>` : ''}
      <section class="sec"><div class="card">${lines}${addMore}</div>
      <div class="card bill"><div class="row"><span>Item total</span><span>${mrp > sum ? `<s>${rupees(mrp)}</s> ` : ''}${rupees(sum)}</span></div><div class="row"><span>Delivery to ${d.campus.hostel}</span>${fee ? `<span>₹25 <small class="mute">(free over ₹99)</small></span>` : '<span class="free">FREE</span>'}</div><div class="row total"><span>To pay</span><span>${rupees(total)}</span></div></div>
      <p class="policy">Instamart orders don't go through the mess, so they can't be added to the mess bill.</p></section>${foot()}</main>
      ${payBar(total, 'Arrives in ~10 mins')}`;
  }
  const hasMess = S.cart.some(l => l.kind === 'mess'), lunchOnly = S.cart.some(l => l.kind === 'swiggy' && !l.slots.includes('night'));
  const nightOnly = S.cart.some(l => l.kind === 'swiggy' && !l.slots.includes('lunch')) || hasMess;
  if (lunchOnly && S.delivery !== 'lunch') S.delivery = 'lunch';
  if (!lunchOnly && S.delivery === 'lunch' && nightOnly) S.delivery = 'run';
  const swLines = S.cart.filter(l => l.kind === 'swiggy');
  const directDisabled = hasMess || S.cart.some(l => l.rescue) || !swLines.length;
  if (directDisabled && S.delivery === 'direct') S.delivery = 'run';
  if (S.delivery === 'direct' && S.pay === 'messbill') S.pay = 'upi';
  const b = campusBill(S.cart);
  const directTotal = directCartTotal(swLines, dish);
  // "Before" price = each Swiggy dish delivered on its own, plus mess items at their price
  const before = directTotal + b.messFood;
  const total = S.delivery === 'direct' ? directTotal : b.total;
  const saved = S.delivery === 'direct' ? 0 : Math.max(0, Math.round(before - b.total));
  const OI = { run: 'ic-staff-to-hostel', counter: 'ic-counter-pickup', lunch: 'ic-lunch-preorder', direct: 'ic-direct-delivery' };
  const opt = (key, title, sub, time, right, disabled, isNew) => `<button class="dopt ${S.delivery === key ? 'on' : ''} ${disabled ? 'off' : ''}" data-del="${key}" ${disabled ? 'disabled' : ''}><span class="radio"></span>${icn(OI[key], 40, 'oicn')}<span class="t"><b>${title}${isNew ? ' <span class="badge green">NEW</span>' : ''}</b><small>${sub}</small></span><span class="r"><b>${time}</b><small>${right}</small></span></button>`;
  const rows = S.delivery === 'direct'
    ? `<div class="row"><span>Item total</span><span>${rupees(swLines.reduce((s, l) => s + l.price * l.qty, 0))}</span></div><div class="row"><span>Delivery fee, platform fee, GST${S.mode === 'live' ? ' (real Swiggy cart)' : ''}</span><span>${rupees(directTotal - swLines.reduce((s, l) => s + l.price * l.qty, 0))}</span></div>`
    : `<div class="row"><span>Item total</span><span>${rupees(b.food)}</span></div><div class="row"><span>Delivery fee</span><span><s>${rupees(Math.max(0, before - b.total - 0))}</s> <span class="free">FREE</span></span></div>${b.platform ? `<div class="row"><span>Platform fee</span><span>${rupees(b.platform)}</span></div>` : ''}${b.gst ? `<div class="row"><span>GST on Swiggy dishes</span><span>${rupees(b.gst)}</span></div>` : ''}${b.messFood ? `<div class="row mute"><span>Night mess items include GST</span><span></span></div>` : ''}`;
  return `${top({ title: 'Night Mess × Swiggy', sub: true, back: '#/menu' })}<main class="screen has-paybar">
    ${saved > 0 ? `<div class="savestrip">✧ <b>${rupees(saved)} saved!</b> No delivery fee and no minimum order</div>` : ''}
    <section class="sec">
    <div class="card">${lines}${addMore}</div>
    <div class="card dtype"><div class="seg"><span class="on">Delivery Type</span><span data-sheet="pay">${S.pay === 'messbill' ? 'Mess bill' : 'UPI'}</span><span data-sheet="note">Instructions</span></div>${mcpTag('food.update_food_cart', 'food.get_food_cart', 'food.place_food_order (bulk, per run)')}
      ${opt('run', 'Night mess run', `Comes with the ${d.nightMess.nextRun} mess run to ${d.campus.hostel}`, '~30 mins', 'FREE', lunchOnly, true)}
      ${S.delivery === 'run' && !lunchOnly ? `<div class="runpick"><small>Pick a run</small><div>${runList().map(t => `<button class="rchip ${t === S.runAt ? 'on' : ''}" data-run="${t}">${fmtT(t)}</button>`).join('') || '<span class="mute">No runs left tonight</span>'}</div></div>` : ''}
      ${opt('counter', 'Pick up at the mess counter', 'Ready when the rider drops it at the mess', 'Self pickup', 'FREE', lunchOnly)}
      ${opt('lunch', 'Lunch tomorrow', 'Collect at the mess lunch counter · order by 10 AM', 'Next day', 'FREE', nightOnly)}
      ${opt('direct', 'Normal delivery', directDisabled ? (hasMess ? 'Not for night mess items' : 'Not for rescue orders') : 'Straight to the hostel gate, normal Swiggy price', '35–50 mins', directDisabled ? '' : '+' + rupees(directTotal - b.total), directDisabled)}
    </div>
    <div class="card topay ${S.billOpen ? 'open' : ''}"><button class="tp-head" data-bill><span class="tp-ic">${ic(13, 26)}</span><span><b>To Pay ${saved > 0 ? `<s>${rupees(before)}</s> ` : ''}${rupees(total)}</b>${saved > 0 ? `<small class="green">${rupees(saved)} saved on the total!</small>` : `<small class="mute">Incl. all taxes and charges</small>`}</span>${svg.chev}</button>
      <div class="bill">${rows}<div class="row total"><span>To pay</span><span>${rupees(total)}</span></div></div></div>
    ${S.pay === 'messbill' && S.delivery !== 'direct' ? (() => { const mm = messMonth(); return `<div class="mbill">${icn('ic-mess-bill', 34)}<span>${mm.n ? `This month's mess bill already has <b>${rupees(mm.sum)}</b> from ${mm.n} Swiggy order${mm.n > 1 ? 's' : ''}.` : 'Nothing from Swiggy on this month\'s mess bill yet.'} This order adds <b>${rupees(total)}</b>.</span></div>`; })() : ''}
    <p class="policy"><b>Cancellation policy:</b> If you can't collect your order, send it to the rescue shelf from the order page. Another student can buy it and you get part of the money back as credit.</p>
    <p class="policy">${S.mode === 'live' ? 'Live mode: prices come from your Swiggy account. No real order is placed.' : 'Student initiative demo: no real order is placed.'}</p>
  </section>${foot()}</main>
  ${payBar(total, S.delivery === 'lunch' ? 'Pre-order for tomorrow' : '')}`;
}
function payBar(total, note) {
  const mess = S.pay === 'messbill';
  return `<div class="paybar"><button class="pb-using" data-sheet="pay"><small>PAY USING ${svg.up}</small><b>${mess ? 'Mess bill · MealPe' : 'UPI'}</b></button>
    <button class="pb-go" id="place"><b>${mess ? 'Add ' + rupees(total) + ' to mess bill' : 'Pay ' + rupees(total)}</b>${note ? `<small>${note}</small>` : ''}</button></div>`;
}

const RUN_STEPS = d => [
  ['Order placed', `Joined the ${d.nightMess.nextRun} mess run`, 'ic-order-by'],
  ['Sealed at the kitchen', 'The restaurant packs and seals your bag', 'ic-sealed-bag'],
  ['Reached the night mess', 'One rider drops all campus orders at the mess', 'ic-rider-to-mess'],
  [`On the ${d.nightMess.nextRun} run`, `Mess staff are bringing it to ${d.campus.hostel}`, 'ic-staff-to-hostel'],
  ['Delivered', `At ${d.campus.hostel}`, 'ic-home-dish']];
const STEPS = {
  run: RUN_STEPS,
  counter: d => [['Order placed', 'Night mess has your order'], ['Sealed at the kitchen', 'Packed and sealed'], ['Ready at the counter', 'Show your order number at the night mess counter'], ['Collected', 'Enjoy!']],
  lunch: d => [['Pre-order confirmed', 'Bulk order closes at 10:00 AM'], ['Sent to the kitchen', 'One bulk order for the mess'], ['At the mess', 'Arrives before lunch service'], ['Collected at lunch', 'Lunch counter']],
  direct: d => [['Order placed', 'Restaurant confirmed'], ['Food being prepared', ''], ['Rider on the way', '35–50 min to campus'], ['At the hostel gate', `Collect at ${d.campus.hostel} gate`]],
  im: d => [['Order placed', 'Instamart'], ['Packed', 'Sealed bag'], ['On the way', '~10 min'], ['Delivered', d.campus.hostel]]
};
async function placeOrder() {
  const d = S.data, im = S.cart[0].kind === 'im';
  const kind = im ? 'im' : S.delivery;
  const imSum = S.cart.reduce((s, l) => s + l.price * l.qty, 0);
  const total = im ? imSum + (imSum < 99 ? 25 : 0) : S.delivery === 'direct' ? directCartTotal(S.cart.filter(l => l.kind === 'swiggy'), dish) : campusBill(S.cart).total;
  let liveNote = '';
  if (S.mode === 'live') {
    try {
      const r = await fetch('/api/place-order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cart: S.cart, delivery: kind, pay: S.pay }) });
      const j = await r.json(); liveNote = j.message || '';
    } catch (e) { liveNote = 'Could not reach the backend.'; }
  }
  const id = 'CC' + Math.random().toString(36).slice(2, 7).toUpperCase();
  S.orders.unshift({ id, kind, note: [...(S.notes || []), S.noteText].filter(Boolean).join(' · '), lines: S.cart, total, pay: S.pay, at: Date.now(), stage: 0, steps: STEPS[kind](d), liveNote, hostel: d.campus.hostel, run: d.nightMess.nextRun });
  S.cart = []; S.notes = []; S.noteText = ''; save();
  const mess = S.pay === 'messbill';
  const ov = document.createElement('div'); ov.className = 'paying';
  ov.innerHTML = `<div class="ph-top"><b>${mess ? 'MESS BILL' : 'PAYMENT DETAILS'}</b><small>${cartCountOf(S.orders[0].lines)} item${cartCountOf(S.orders[0].lines) > 1 ? 's' : ''} · Total: ${rupees(total)}</small></div><div class="ring"></div><h2>Hold On!</h2><p>${mess ? 'Adding this order to your MealPe mess bill. It is settled with this month\'s bill.' : 'We are verifying your payment status.'}</p><p class="small"><b>Note:</b> Do not hit back button or close this screen until the ${mess ? 'order is confirmed' : 'transaction is complete'}</p>`;
  document.body.appendChild(ov);
  setTimeout(() => { ov.remove(); location.hash = '#/track/' + id; }, 1500);
}
const cartCountOf = lines => lines.reduce((s, l) => s + l.qty, 0);

function track(id) {
  const o = S.orders.find(x => x.id === id);
  if (!o) return `${top({ title: 'Order' })}<main class="empty">Order not found.</main>${nav('orders')}`;
  const runCount = 18 + (o.id.charCodeAt(2) % 12);
  const last = o.steps.length - 1, done = o.stage >= last, pct = Math.round(o.stage / last * 100);
  const eta = { run: `by ${o.run.replace(' PM', '').replace(' AM', '')}${o.run.slice(-3)}`, counter: 'at the mess counter', lunch: 'at lunch tomorrow', direct: 'in 35–50 mins', im: 'in ~10 mins' }[o.kind];
  return `${top({ title: 'Order #' + o.id, back: '#/orders' })}<main class="screen"><section class="sec">
    <div class="eta ${done ? 'done' : ''}"><small>${done ? 'Enjoy your meal!' : o.steps[o.stage][0]}</small><h2>${done ? o.steps[last][0] : 'Arriving ' + eta}</h2><div class="bar"><i style="width:${pct}%"></i></div>
      ${o.kind === 'run' ? `<div class="eta-run">${icn('ic-staff-to-hostel', 40)}<span><b>${o.run} mess run → ${o.hostel}</b><br>Mess staff are bringing this with ${runCount - 1} other orders.</span></div>` : ''}</div>
    <div class="card"><div class="steps">${o.steps.map(([t, s, im], i) => `<div class="step ${i < o.stage ? 'done' : i === o.stage ? 'cur' : ''} ${im ? 'has-icn' : ''}">${im ? icn(im, 40, 'sicn') : ''}<b>${t}</b><small>${s}</small></div>`).join('')}</div></div>
    ${o.kind !== 'direct' ? `<div class="seal">${icn('ic-sealed-bag', 36)}<span>Sealed at the kitchen. If the seal is broken, report it and get a full refund.</span><button style="margin-left:auto;font-weight:800;color:var(--red)" id="report">Report</button></div>` : ''}
    <div class="card" style="margin-top:12px">${o.note ? `<div class="reqline">✎ ${esc(o.note)}</div>` : ''}${o.lines.map(l => `<div class="line"><span class="nm">${l.qty} × ${esc(l.name)}</span><b>${rupees(l.price * l.qty)}</b></div>`).join('')}
      <div class="bill"><div class="row total"><span>${o.pay === 'messbill' ? 'Added to mess bill' : 'Paid by UPI'}</span><span>${rupees(o.total)}</span></div></div></div>
    ${o.liveNote ? `<div class="banner info">${esc(o.liveNote)}</div>` : ''}
    ${o.kind === 'im' ? `<a class="combo" href="#/menu?tab=night" style="margin:12px 0 0">${icn('ic-staff-to-hostel', 46)}<span><b>Want a proper meal too?</b><small>Order now for the ${S.data.nightMess.nextRun} mess run. No delivery fee.</small></span><b class="cd-go">Menu ›</b></a>` : ''}
    ${done || o.kind === 'im' ? '' : `<button class="cta ghost" id="cancel" style="margin-top:10px">Can't collect it? Send to the rescue shelf</button>`}
    <div class="democtl"><span>Demo controls</span><button id="adv" ${done ? 'disabled' : ''}>Next step ›</button><button id="auto" ${done ? 'disabled' : ''}>${S.autoplay ? '❚❚ Pause' : '▶ Play'}</button></div>
  </section>${foot()}</main>${nav('orders')}`;
}

function orders() {
  const mm = messMonth();
  return `${top({ title: 'Your orders' })}<main class="screen"><section class="sec">${mm.n ? `<div class="mbill">${icn('ic-mess-bill', 34)}<span>On this month's mess bill: <b>${rupees(mm.sum)}</b> from ${mm.n} Swiggy order${mm.n > 1 ? 's' : ''}. Settled with your MealPe bill.</span></div>` : ''}${S.orders.length ? S.orders.map(o => `<a class="card" href="#/track/${o.id}" style="display:block"><div style="display:flex;justify-content:space-between"><b style="font-weight:800">${o.id}</b><span class="badge ${o.stage >= o.steps.length - 1 ? 'green' : 'orange'}">${o.steps[o.stage][0]}</span></div><small style="color:var(--mute)">${o.lines.map(l => `${l.qty}× ${esc(l.name)}`).join(', ')}</small><div class="price"><span class="now">${rupees(o.total)}</span><small style="color:var(--mute)">${{ run: 'Mess run', counter: 'Counter pickup', lunch: 'Lunch pre-order', direct: 'Direct delivery', im: 'Instamart' }[o.kind]}</small></div></a>`).join('') : `<div class="empty">No orders yet.</div>`}</section></main>${cartBar()}${nav('orders')}`;
}

function instamart() {
  const d = S.data;
  const cheapest = Math.min(...d.swiggyDishes.filter(x => x.slots.includes('night')).map(campusUnitPrice));
  const card = x => { const off = x.mrp > x.price ? Math.round((1 - x.price / x.mrp) * 100) : 0; const q = qtyOf(x.id);
    return `<div class="pcard"><div class="pimg">${ic(x.icon ?? 34, 64)}${x.image ? `<img class="photo" src="${esc(x.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='img/${x.id}.jpg'}else{this.remove()}">` : photo(x.id)}${q ? `<div class="pstep"><button data-dec="${x.id}">−</button><span>${q}</span><button data-inc="im:${x.id}">+</button></div>` : `<button class="padd" data-add="im:${x.id}" aria-label="Add">+</button>`}</div>
      <div class="pp"><b>${rupees(x.price)}</b>${off ? `<s>${rupees(x.mrp)}</s>` : ''}</div>${off ? `<div class="poff">${off}% OFF</div>` : '<div class="poff"> </div>'}<div class="pname">${esc(x.name)}</div><div class="peta">${x.eta} MINS</div></div>`; };
  return `${top({ title: 'Instamart' })}<main class="screen im">
    <div class="msearch">${svg.search}<input placeholder="Search for 'Maggi'" disabled></div>
    <a class="combo" href="#/menu?tab=night">${icn('ic-staff-to-hostel', 46)}<span><b>Snack now, meal on the run</b><small>Grab something here in ~10 min, then get a proper meal on the ${d.nightMess.nextRun} run from ${rupees(cheapest)}.</small></span><b class="cd-go">Menu ›</b></a>
    <section class="sec"><h3>Late-night cravings</h3><div class="pgrid">${d.instamart.map(card).join('')}</div></section>${foot()}</main>
    <div class="imstrip">FREE DELIVERY on orders above ₹99</div>${cartBar()}${nav('')}`;
}

function rescue() {
  const d = S.data;
  return `${top({ title: 'Rescue shelf' })}<main class="screen"><div class="banner green" style="margin-top:4px">${icn('ic-rescue-shelf', 40)}<span>Orders someone cancelled or didn't collect. Still sealed, waiting at the mess. Whoever cancelled gets part of your price back as credit.</span></div>
    <section class="sec">${d.rescue.map(r => { const x = dish(r.dishId); if (!x || !vegOk(x)) return ''; const p = Math.round(campusUnitPrice(x) * (1 - r.discountPct / 100)); return `<div class="dish"><div class="info">${vn(x.veg)} <span class="badge green">${r.discountPct}% off</span><b>${esc(x.name)}</b><div class="price"><span class="now">${rupees(p)}</span><s>${rupees(campusUnitPrice(x))}</s></div><div class="rest">${esc(r.reason)} · ${r.minutesLeft} min left</div></div><div class="pic">${thumb(x, 112, 64)}<button class="add" data-rescue="${r.id}">CLAIM</button></div></div>`; }).join('')}</section>
    <section class="sec"><div class="card"><b style="font-weight:800">How it stays fair</b><ul style="margin:6px 0 0;padding-left:18px;color:var(--ink2);font-size:.88rem"><li>The person who cancelled, and anyone on their order, can't claim it.</li><li>Max 2 cancellations a month per student.</li><li>No ice cream or shakes. Veg students see veg orders only.</li></ul></div></section>${foot()}</main>${cartBar()}${nav('')}`;
}

function vote() {
  const d = S.data; const total = d.vote.reduce((s, v) => s + v.votes + (S.voted === v.id ? 1 : 0), 0);
  return `${top({ title: "Vote next week's dish" })}<main class="screen"><section class="sec"><p style="color:var(--mute);margin-top:0">The top 2 join the campus menu on Monday. Swiggy sources them from kitchens near campus.</p>
    ${d.vote.map(v => { const n = v.votes + (S.voted === v.id ? 1 : 0); return `<button class="opt ${S.voted === v.id ? 'on' : ''}" data-vote="${v.id}" ${S.voted ? 'disabled' : ''}><span class="radio"></span><span class="vimg">${ic(36, 34)}${photo(v.id)}</span><span style="flex:1"><b>${esc(v.name)}</b>${S.voted ? `<div class="bar"><i style="width:${Math.round(n / total * 100)}%"></i></div>` : ''}</span>${S.voted ? `<span class="right">${Math.round(n / total * 100)}%</span>` : ''}</button>`; }).join('')}
    ${(S.suggested || []).map(v => `<div class="opt sugg"><span class="vimg">${icn('ic-home-dish', 34)}</span><span style="flex:1"><b>${esc(v)}</b><small>Your suggestion · goes on next week's ballot</small></span></div>`).join('')}
    <p class="note">${S.voted ? `Thanks! Your vote is in. ${total} votes so far.` : 'One vote per student per week. Results show after you vote.'}</p>
    <h3 style="margin-top:18px">Missing a dish from home?</h3><div class="suggest"><input id="sugg" maxlength="40" placeholder="e.g. Chhena poda, Appam, Litti chokha"><button id="sugbtn">Suggest</button></div></section>${foot()}</main>${cartBar()}${nav('')}`;
}

function messView() { S.autoplay = false;
  const d = S.data;
  const mine = S.orders.filter(o => o.kind !== 'direct' && o.kind !== 'im');
  const sw = mine.flatMap(o => o.lines.filter(l => l.kind === 'swiggy'));
  const earning = messEarning(sw);
  const lunch = mine.filter(o => o.kind === 'lunch').reduce((s, o) => s + o.lines.reduce((a, l) => a + l.qty, 0), 0);
  const runs = [['11:30 PM', 'H13/17/18', 23], ['11:30 PM', 'H15/16', 14], ['12:00 AM', 'H11/12', 11], ['12:00 AM', 'H5–8', 9]];
  return `${top({ title: 'Mess staff view' })}<main class="screen"><section class="sec"><div class="staffhead">${icn('ic-mess-staff', 64)}<div><b>What the mess team sees</b><small>Swiggy orders arrive here. Staff deliver them on normal runs; the mess earns 15%.</small></div></div><p class="policy" style="margin-top:0">Sample numbers, plus orders placed in this demo.</p>
    <label class="roomrow" style="margin:0 0 12px"><input type="checkbox" id="exam" ${S.exam ? 'checked' : ''}><span><b>Exam week mode</b><small>Runs continue till 4 AM; students see a banner</small></span></label>
    <div class="kpis"><div class="kpi"><small>Swiggy items tonight</small><b>${86 + sw.reduce((s, l) => s + l.qty, 0)}</b></div><div class="kpi">${icn('ic-mess-earns', 34, 'kicn')}<small>Mess earns (15%)</small><b>${rupees(1680 + earning)}</b></div><div class="kpi"><small>Avg Swiggy order</small><b>${rupees(Math.round((11904 + mine.reduce((s, o) => s + o.total, 0)) / (64 + mine.length)))}</b></div><div class="kpi"><small>Avg night mess order</small><b>₹115</b></div><div class="kpi"><small>Lunch pre-orders</small><b>${42 + lunch}</b></div><div class="kpi"><small>Rescued tonight</small><b>${d.rescue.length}</b></div></div>
    <h3 style="margin-top:18px">Next runs</h3><table class="t"><tr><th>Run</th><th>Hostels</th><th>Orders</th></tr>${runs.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2] + (r[1] === clusterOf(S.hostel).replace(/\/H/g, '/') ? mine.filter(o => o.kind === 'run').length : 0)}</td></tr>`).join('')}</table>
    <h3 style="margin-top:18px">Swiggy rider arrivals</h3><table class="t"><tr><th>Kitchen</th><th>Items</th><th>ETA at mess</th></tr><tr><td>Pista House</td><td>24</td><td>11:12 PM</td></tr><tr><td>Maa Kitchen</td><td>31</td><td>11:18 PM</td></tr><tr><td>Gossip &amp; Bite</td><td>17</td><td>11:20 PM</td></tr></table>
    <p class="note">Billing: Swiggy items go on each student's MealPe tab and are reconciled with the monthly mess bill.</p></section>${foot()}</main>${nav('mess')}`;
}

/* ============ sheets ============ */
function confirmSheet(title, text, yes, onYes) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><p style="color:var(--ink2);margin:6px 0 16px">${esc(text)}</p><div style="display:flex;gap:10px"><button class="cta ghost" data-no style="margin:0">No</button><button class="cta" data-yes style="margin:0">${esc(yes)}</button></div></div>`;
  bg.onclick = e => { if (e.target === bg || e.target.hasAttribute('data-no')) bg.remove(); if (e.target.hasAttribute('data-yes')) { bg.remove(); onYes(); } };
  document.body.appendChild(bg);
}
function sheet(kind) {
  const d = S.data; let html = '';
  if (kind === 'why') {
    const x = d.swiggyDishes.find(y => y.slots.includes('night')) || d.swiggyDishes[0];
    const gst = Math.round(x.price * RULES.gstRate), dir = directUnitPrice(x), camp = campusUnitPrice(x);
    html = `<h3>Why is it cheaper?</h3>
      <div class="whyrow">${icn('ic-group-orders', 52)}<span><b>One trip instead of many</b><small>A single Swiggy rider brings all campus orders to the night mess.</small></span></div>
      <div class="whyrow">${icn('ic-staff-to-hostel', 52)}<span><b>Mess staff do the last stretch</b><small>They already walk to the hostels every ${d.nightMess.runEveryMin} minutes.</small></span></div>
      <div class="whyrow">${icn('ic-no-delivery-fee', 52)}<span><b>So there's no delivery fee</b><small>You pay the food, GST and a ₹${RULES.platformFee} platform fee.</small></span></div>
      <div class="cmp"><div><b>Straight to the gate</b><div class="r"><span>${esc(x.name.split(' ').slice(0, 3).join(' '))}</span><span>${rupees(x.price)}</span></div><div class="r"><span>Delivery, fees, GST</span><span>${rupees(dir - x.price)}</span></div><div class="r t"><span>You pay</span><span>${rupees(dir)}</span></div></div>
      <div class="win"><b>Night mess run</b><div class="r"><span>Same dish</span><span>${rupees(x.price)}</span></div><div class="r"><span>GST</span><span>${rupees(gst)}</span></div><div class="r"><span>Platform fee</span><span>${rupees(RULES.platformFee)}</span></div><div class="r"><span>Delivery</span><span>₹0</span></div><div class="r t"><span>You pay</span><span>${rupees(camp)}</span></div></div></div>
      <div class="card" style="font-size:.88rem;color:var(--ink2)"><b style="color:var(--ink)">Who gains</b><br>Students save ${rupees(dir - camp)} on this dish. The mess earns ${Math.round(RULES.messMarginRate * 100)}% of the food value for handling it. Swiggy gets night orders in one drop at the mess instead of many single trips.</div>
      ${x.directIsReal ? '' : '<p class="note">The "straight to the gate" bill is an estimate here. In live mode it is read from a real Swiggy cart.</p>'}`;
  }
  if (kind === 'pay') {
    const im = S.cart[0]?.kind === 'im', direct = S.delivery === 'direct';
    const o = (k, t, sub, off) => `<button class="popt ${S.pay === k ? 'on' : ''}" data-pay="${k}" ${off ? 'disabled' : ''}>${k === 'messbill' ? icn('ic-mess-bill', 40) : ic(5, 36)}<span><b>${t}</b><small>${sub}</small></span></button>`;
    html = `<h3>Pay using</h3>${o('messbill', 'Mess bill · MealPe', im ? 'Not for Instamart orders' : direct ? 'Only for orders that come through the mess' : 'Added to your MealPe tab, settled with this month\'s mess bill', im || direct)}${o('upi', 'UPI', 'GPay, PhonePe, Paytm')}`;
  }
  if (kind === 'hostel') {
    html = `<h3>Your hostel</h3><p style="color:var(--ink2);margin:0 0 10px">Mess runs go cluster by cluster. Yours comes with the ${clusterOf(S.hostel)} run.</p><div class="hgrid">${HOSTELS.map(h => `<button class="${h === S.hostel ? 'on' : ''}" data-hostel="${h}">${h}</button>`).join('')}</div>`;
  }
  if (kind === 'note') {
    html = `<h3>Cooking requests</h3><p style="color:var(--ink2);margin:0 0 10px">Sent to the kitchen with your order.</p><div class="fchips" style="padding:0;flex-wrap:wrap">${['Less spicy', 'No onion or garlic', 'Extra chutney', 'Jain'].map(t => `<button class="fchip ${(S.notes || []).includes(t) ? 'on' : ''}" data-note="${t}">${t}</button>`).join('')}</div>
      <textarea id="notetext" maxlength="140" rows="3" placeholder="Anything else? e.g. pack the raita separately">${esc(S.noteText || '')}</textarea><button class="cta" data-notesave style="margin-top:10px">Save request</button>`;
  }
  if (kind === 'mcp') {
    const rows = [['Find dishes near campus', 'food.search_menu'], ['Your hostel address', 'food.get_addresses'], ['Real bill to compare', 'food.update_food_cart → get_food_cart → flush_food_cart'], ['Starving-now snacks', 'instamart.search_products'], ['Bulk order per mess run', 'food.place_food_order (pilot)'], ['Live tracking', 'food.track_food_order (pilot)']];
    const head = S.mode === 'live' ? 'Live: Swiggy MCP' : S.data.source === 'sample' ? 'Demo with sample data' : 'Demo with saved Swiggy data';
    const sub = S.mode === 'live' ? "This app is reading your Swiggy account through Swiggy's MCP servers. No order is ever placed."
      : S.data.source === 'sample' ? 'Dishes and prices are made up to show the flow. Run the app locally in live mode to load real Swiggy data.'
      : `Real dishes and prices captured from Swiggy MCP${S.data.capturedAt ? ' on ' + new Date(S.data.capturedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : ''}.`;
    html = `<h3>${head}</h3><p style="color:var(--ink2);margin:0">${sub}</p>
      <table class="t" style="margin-top:12px"><tr><th>Feature</th><th>MCP tool</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td><span class="mcp">${r[1]}</span></td></tr>`).join('')}</table>
      <label style="display:flex;gap:8px;align-items:center;margin:14px 0 6px;font-weight:700"><input type="checkbox" id="showmcp" ${S.showMcp ? 'checked' : ''}> Show MCP tags on screens</label>
      ${S.mode === 'live' ? '<b>Recent calls</b><div class="calls" id="calls">Loading…</div>' : ''}`;
  }
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="x" aria-label="Close">×</button>${html}</div>`;
  bg.onclick = e => { if (e.target === bg || e.target.classList.contains('x')) bg.remove(); };
  document.body.appendChild(bg);
  bg.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => { if (b.disabled) return; S.pay = b.dataset.pay; save(); bg.remove(); render(); });
  bg.querySelectorAll('[data-note]').forEach(b => b.onclick = () => { const t = b.dataset.note; S.notes = (S.notes || []).includes(t) ? S.notes.filter(x => x !== t) : [...(S.notes || []), t]; b.classList.toggle('on'); });
  const ns = bg.querySelector('[data-notesave]'); if (ns) ns.onclick = () => { S.noteText = bg.querySelector('#notetext').value.trim(); save(); bg.remove(); render(); };
  bg.querySelectorAll('[data-hostel]').forEach(b => b.onclick = () => { S.hostel = b.dataset.hostel; save(); bg.remove(); render(); toast('Delivering to ' + S.hostel); });
  const cb = bg.querySelector('#showmcp'); if (cb) cb.onchange = () => { S.showMcp = cb.checked; save(); bg.remove(); render(); };
  const calls = bg.querySelector('#calls');
  if (calls) fetch('/api/mcp-log').then(r => r.json()).then(l => { calls.innerHTML = l.slice(-30).reverse().map(c => `<div><span class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'}</span> ${c.server}.${c.tool} <span style="opacity:.6">${c.ms} ms</span></div>`).join('') || 'No calls yet.'; }).catch(() => calls.textContent = 'Could not load.');
}

/* ============ router ============ */
function render() {
  syncRun();
  const { parts } = route();
  const [p0, p1] = parts;
  const view = !p0 ? home() : p0 === 'menu' ? menu() : p0 === 'cart' ? cart() : p0 === 'track' ? track(p1) : p0 === 'orders' ? orders() : p0 === 'instamart' ? instamart() : p0 === 'rescue' ? rescue() : p0 === 'vote' ? vote() : p0 === 'mess' ? messView() : home();
  const same = render._last === location.hash, y = window.scrollY;
  $app.innerHTML = view;
  window.scrollTo(0, same ? y : 0); render._last = location.hash;
  wire();
  $app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (b.disabled) return; S.delivery = b.dataset.del; save(); render(); });
  $app.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => { if (b.disabled) return; S.pay = b.dataset.pay; save(); render(); });
  $app.querySelectorAll('[data-direct]').forEach(b => b.onclick = () => { addToCart('swiggy', b.dataset.direct); S.delivery = 'direct'; save(); render(); });
  $app.querySelectorAll('[data-rescue]').forEach(b => b.onclick = () => { const r = S.data.rescue.find(x => x.id === b.dataset.rescue); const x = dish(r.dishId); if (qtyOf(r.id)) { toast('Already in your cart'); return; } addToCart('swiggy', r.id, { dishId: x.id, price: Math.round(x.price * (1 - r.discountPct / 100)), rescue: true }); });
  $app.querySelectorAll('[data-vote]').forEach(b => b.onclick = () => { S.voted = b.dataset.vote; save(); render(); toast('Vote counted'); });
  $app.querySelectorAll('[data-sheet]').forEach(b => b.onclick = e => { e.preventDefault(); sheet(b.dataset.sheet); });
  $app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const k = b.dataset.f; if (k === 'veg') { S.vegOnly = !S.vegOnly; if (S.vegOnly) S.f.non = false; save(); } else { S.f[k] = !S.f[k]; if (k === 'non' && S.f.non) { S.vegOnly = false; save(); } } render(); });
  $app.querySelectorAll('[data-veg]').forEach(b => b.onclick = () => { S.vegOnly = !S.vegOnly; save(); render(); toast(S.vegOnly ? 'Showing veg dishes only' : 'Showing all dishes'); });
  $app.querySelectorAll('[data-run]').forEach(b => b.onclick = () => { S.runAt = +b.dataset.run; save(); render(); });
  $app.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { S.sortAsc = !S.sortAsc; save(); render(); });
  const ex = document.getElementById('exam'); if (ex) ex.onchange = () => { S.exam = ex.checked; save(); render(); };
  const sb = document.getElementById('sugbtn'); if (sb) sb.onclick = () => { const v = document.getElementById('sugg').value.trim(); if (v.length < 3) return toast('Type a dish name'); S.suggested = [...(S.suggested || []), v].slice(-5); save(); render(); toast('Sent to the mess committee'); };
  $app.querySelectorAll('[data-bill]').forEach(b => b.onclick = () => { S.billOpen = !S.billOpen; render(); });
  const ms = document.getElementById('msearch');
  if (ms) { const run = () => { const v = ms.value.trim().toLowerCase(); $app.querySelectorAll('.dish[data-name]').forEach(r => r.style.display = !v || r.dataset.name.includes(v) ? '' : 'none'); }; ms.oninput = run; run(); if (route().q.get('focus')) ms.focus(); }
  const place = document.getElementById('place'); if (place) place.onclick = () => { place.disabled = true; placeOrder(); };
  const ac = document.getElementById('addcampus');
  if (ac) ac.onclick = async () => { ac.disabled = true; ac.textContent = 'Adding…'; try { const j = await (await fetch('/api/campus-address', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: document.getElementById('cname').value.trim(), userPhone: document.getElementById('cphone').value.replace(/\D/g, '') }) })).json(); toast(j.message); if (j.ok) setTimeout(() => location.reload(), 900); else { ac.disabled = false; ac.textContent = 'Try again'; } } catch (e) { toast('Could not reach the local server'); ac.disabled = false; } };
  $app.querySelectorAll('[data-tour]').forEach(b => b.onclick = () => { S.tourDone = true; save(); render(); });
  const auto = document.getElementById('auto');
  if (auto) auto.onclick = () => { S.autoplay = !S.autoplay; render(); };
  clearTimeout(render._auto);
  if (S.autoplay && p0 === 'track') { const o = S.orders.find(x => x.id === p1); if (o && o.stage < o.steps.length - 1) render._auto = setTimeout(() => { o.stage++; save(); if (o.stage >= o.steps.length - 1) S.autoplay = false; render(); }, 2500); else S.autoplay = false; }
  const adv = document.getElementById('adv'); if (adv) adv.onclick = () => { const o = S.orders.find(x => x.id === p1); if (o && o.stage < o.steps.length - 1) { o.stage++; save(); render(); } };
  const rep = document.getElementById('report'); if (rep) rep.onclick = () => toast('Reported. Refund started and kitchen notified.');
  const can = document.getElementById('cancel'); if (can) can.onclick = () => toast('Sent to the rescue shelf. You get 50% of the resale price as Swiggy credit.');
}
boot();
