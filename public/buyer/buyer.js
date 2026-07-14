/*
  buyer.js: NittoBazar buyer app (the reference surface).

  Consumes the shared layer (window.NB from ../shared/common.js) when present and falls
  back to local equivalents so the surface still renders if a helper is momentarily absent.
  Tokens and component look come from ../shared/nitto.css; nothing here forks token values.

  Screens switch client-side via ?screen= plus history pushState. Deep links:
    home | product&id= | cart | checkout | payment | address | confirm&id= | orders | track&id=
  ?nomotion=1 is preserved across navigation and zeroes all motion.

  No wall-clock reads anywhere: relative time is computed from the server FROZEN_NOW value
  (via /api/meta) and the product timestamp using Date.UTC arithmetic only (a static parse,
  never a read of the live clock). No seeded or unseeded randomness. Commented-out code is noted.
*/

(function () {
  'use strict';

  var NB = window.NB || {};

  // ---------------------------------------------------------------- helpers

  function append(node, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(node, c); }); return; }
    if (child instanceof Node) { node.appendChild(child); return; }
    node.appendChild(document.createTextNode(String(child)));
  }

  // Tiny DOM helper (local; a private utility, not a shared token).
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k === 'dataset') { for (var d in v) n.dataset[d] = v[d]; }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
        else n.setAttribute(k, v);
      }
    }
    append(n, children);
    return n;
  }

  // ---- icons (hand-authored inline SVG, lucide-like, 24x24, currentColor). No emojis. ----
  var ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    cart: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2 3h3l2.3 12a1 1 0 0 0 1 .8h9.1a1 1 0 0 0 1-.8L20.5 7H6"/>',
    basket: '<path d="M5 8h14l-1.2 10.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/><path d="M8.5 8 12 3l3.5 5"/>',
    'arrow-left': '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    star: '<path d="M12 2.6l2.85 5.9 6.5.9-4.7 4.55 1.12 6.45L12 18.9 6.13 21.3l1.12-6.45-4.7-4.55 6.5-.9z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    'chevron-right': '<path d="M9 6l6 6-6 6"/>',
    store: '<path d="M4.5 4h15l1.3 4.2a2.3 2.3 0 0 1-4.5.8 2.3 2.3 0 0 1-4.6 0 2.3 2.3 0 0 1-4.6 0 2.3 2.3 0 0 1-4.4-.8z"/><path d="M5.5 10.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-8.5"/><path d="M10 20v-4.5h4V20"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    'alert-triangle': '<path d="M12 3.2 2.6 20.5h18.8z"/><path d="M12 10v4.2"/><path d="M12 17.4h.01"/>',
    package: '<path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9z"/><path d="M3.5 7.5 12 12l8.5-4.5"/><path d="M12 12v9"/>',
    truck: '<path d="M3 6.5h11v9.5H3z"/><path d="M14 9.5h4l3 3v3.5h-7z"/><circle cx="7" cy="18" r="1.7"/><circle cx="17.5" cy="18" r="1.7"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h5"/>',
    home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9"/>',
    banknote: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6 9.3v.01M18 14.7v.01"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 9.5h19"/><path d="M6 15h4"/>',
    login: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>'
  };
  var FILLED = { star: 1 };

  function icon(name, size) {
    var s = size || 20;
    var attrs = FILLED[name]
      ? 'fill="currentColor"'
      : 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
    var tpl = document.createElement('template');
    tpl.innerHTML = '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true" ' + attrs + '>' + (ICONS[name] || '') + '</svg>';
    return tpl.content.firstElementChild;
  }

  // Category tile geometry (matches scripts/fetch-assets.js so inline fallbacks and the
  // generated p<id>.svg files read identically).
  var CAT_ICON = {
    'Electronics': '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/>',
    'Fashion': '<path d="M16 3l4 3-2 3-2-1v11H8V8L6 9 4 6l4-3 2 2a2 2 0 0 0 4 0z"/>',
    'Home & Kitchen': '<path d="M3 10l9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/>',
    'Grocery': '<path d="M6 8h12l-1 12H7z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    'Beauty': '<path d="M12 3s5 5 5 9a5 5 0 0 1-10 0c0-4 5-9 5-9z"/>',
    'Kids': '<circle cx="12" cy="9" r="5"/><path d="M8 20a4 4 0 0 1 8 0"/><path d="M9 8h.01M15 8h.01"/>',
    'Sports': '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18M3 12a9 9 0 0 0 18 0"/>',
    'Books': '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h12"/>'
  };
  function catTile(category) {
    var inner = CAT_ICON[category] || CAT_ICON['Grocery'];
    return el('div', { class: 'bx-tile', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>' });
  }

  // Featured image manifest (id -> actual file), emitted by scripts/fetch-assets.js and
  // committed with the assets. It is the source of truth for the featured file extensions
  // (some fell back to .svg). Preferring it means the buyer surface renders correctly even
  // if the server stored a stale .jpg path for a fallback item, with zero 404 noise.
  var imgManifest = null;
  function loadManifest() {
    return fetch('/assets/products/manifest.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) { imgManifest = m; })
      .catch(function () { imgManifest = null; });
  }
  function resolveImagePath(p) {
    if (!p) return null;
    var id = p.id != null ? p.id : p.product_id;
    if (imgManifest && id != null && imgManifest[id]) return imgManifest[id];
    return p.image || null;
  }

  function productImg(p, extraClass) {
    var wrap = el('div', { class: 'bx-imgwrap' + (extraClass ? ' ' + extraClass : '') });
    var path = resolveImagePath(p);
    if (path) {
      var img = el('img', { class: 'bx-pimg', src: '/' + String(path).replace(/^\/+/, ''), alt: enName(p), loading: 'lazy' });
      // Any load failure degrades to the neutral category tile (keeps composition intact).
      img.addEventListener('error', function () { wrap.innerHTML = ''; wrap.appendChild(catTile(p.category)); });
      wrap.appendChild(img);
    } else {
      wrap.appendChild(catTile(p ? p.category : ''));
    }
    return wrap;
  }

  function enName(p) { return (p && (p.name || p.name_en)) || ''; }
  function bnName(p) { return (p && (p.name_bn || p.name || p.name_en)) || ''; }

  function money(n) {
    if (NB.money) { try { return NB.money(n); } catch (e) { /* fall through */ } }
    return 'Tk ' + Number(n || 0).toLocaleString('en-US');
  }
  function moneySpan(n) { return el('span', { class: 'bx-money', text: money(n) }); }

  // Local fetch wrapper. Deterministic body/JSON handling. Endpoints are fixed by
  // docs/api-contract.md, so this stays compatible with A1's server.
  function api(path, opts) {
    var o = Object.assign({ headers: {} }, opts || {});
    if (o.body != null && typeof o.body !== 'string') {
      o.body = JSON.stringify(o.body);
      o.headers['Content-Type'] = 'application/json';
    }
    return fetch(path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || ('HTTP ' + r.status)); Object.assign(e, d); throw e; }
        return d;
      });
    });
  }

  var _meta = null;
  function getMeta() {
    if (_meta) return Promise.resolve(_meta);
    if (NB.getMeta) { return Promise.resolve().then(NB.getMeta).then(function (m) { _meta = m; return m; }).catch(function () { return api('/api/meta').then(function (m) { _meta = m; return m; }); }); }
    return api('/api/meta').then(function (m) { _meta = m; return m; });
  }

  function sessionSet(persona) {
    if (NB.session) { return Promise.resolve().then(function () { return NB.session(persona); }); }
    return api('/api/session', { method: 'POST', body: { persona: persona } });
  }
  function sessionGet() { return api('/api/session'); }

  function applyNoMotion() {
    var on = new URLSearchParams(location.search).get('nomotion') === '1';
    // A2's common.js auto-applies .nomotion on load; add it too for the standalone case.
    if (on) document.documentElement.classList.add('nomotion');
    if (NB.applyNoMotion) { try { NB.applyNoMotion(); } catch (e) { /* ignore */ } }
    return on;
  }

  // ---- date helpers: parse and diff using static Date.UTC epoch math, no live clock ----
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function parseIso(s) {
    if (!s) return null;
    var m = String(s).match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (m) return { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5], s: +m[6] };
    var d = String(s).match(/(\d{4})-(\d{2})-(\d{2})/);
    if (d) return { y: +d[1], mo: +d[2], d: +d[3], h: 0, mi: 0, s: 0 };
    return null;
  }
  // Date.UTC is a static epoch computation, not a wall-clock read.
  function epoch(p) { return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) / 1000; }
  function fmtDate(s) { var p = parseIso(s); return p ? (p.d + ' ' + MONTHS[p.mo - 1] + ' ' + p.y) : ''; }
  function fmtDateTime(s) {
    var p = parseIso(s); if (!p) return '';
    return p.d + ' ' + MONTHS[p.mo - 1] + ', ' + String(p.h).padStart(2, '0') + ':' + String(p.mi).padStart(2, '0');
  }
  function diffSec(fromIso, nowIso) {
    var a = parseIso(fromIso), b = parseIso(nowIso);
    if (!a || !b) return null;
    var d = epoch(b) - epoch(a);
    return d < 0 ? 0 : d;
  }
  function relTime(fromIso, nowIso) {
    var d = diffSec(fromIso, nowIso);
    if (d == null) return '';
    var MIN = 60, HR = 3600, DAY = 86400, WK = 604800;
    if (d < MIN) return 'just now';
    if (d < HR) { var n = Math.round(d / MIN); return n + ' minute' + (n > 1 ? 's' : '') + ' ago'; }
    if (d < DAY) { var h = Math.round(d / HR); return h + ' hour' + (h > 1 ? 's' : '') + ' ago'; }
    if (d < WK) { var dd = Math.round(d / DAY); return dd + ' day' + (dd > 1 ? 's' : '') + ' ago'; }
    if (d < WK * 8) { var w = Math.round(d / WK); return w + ' week' + (w > 1 ? 's' : '') + ' ago'; }
    var mo = Math.round(d / (DAY * 30)); return mo + ' month' + (mo > 1 ? 's' : '') + ' ago';
  }
  // Stale when the stock timestamp is more than 7 days before FROZEN_NOW (P3 prop).
  function isStale(fromIso, nowIso) { var d = diffSec(fromIso, nowIso); return d != null && d > 7 * 86400; }

  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''); }

  // ---------------------------------------------------------------- state

  var CART_KEY = 'nb_buyer_cart';
  function loadCart() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } }
  function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) { /* ignore */ } }
  function cartCount() { return state.cart.reduce(function (s, i) { return s + i.qty; }, 0); }
  function cartItemTotal() { return state.cart.reduce(function (s, i) { return s + i.price * i.qty; }, 0); }

  var DELIVERY_FEE = 60;

  var CATEGORIES = [
    { en: 'Electronics', bn: 'ইলেকট্রনিক্স' },
    { en: 'Fashion', bn: 'ফ্যাশন' },
    { en: 'Home & Kitchen', bn: 'হোম ও কিচেন' },
    { en: 'Grocery', bn: 'গ্রোসারি' },
    { en: 'Beauty', bn: 'বিউটি' },
    { en: 'Kids', bn: 'কিডস' },
    { en: 'Sports', bn: 'স্পোর্টস' },
    { en: 'Books', bn: 'বই' }
  ];
  var AREAS = ['Dhanmondi', 'Mohammadpur', 'Mirpur', 'Uttara', 'Gulshan', 'Banani', 'Bashundhara', 'Mohakhali', 'Motijheel', 'Badda', 'Agrabad, Chattogram', 'Zindabazar, Sylhet'];

  var state = {
    loggedIn: false,
    cart: loadCart(),
    nomotion: false,
    homeCat: '',
    homeQuery: '',
    payment: 'cod',
    promo: null,             // {code, discount_amount} when applied
    address: { name: 'Rahim Uddin', phone: '01712-345678', area: 'Dhanmondi', street: 'House 42, Road 9/A', city: 'Dhaka', postcode: '1207' },
    lastOrder: null,
    trackSeen: {}            // orderId -> last seen status index (for advance animation)
  };

  // ---------------------------------------------------------------- routing

  function currentRoute() {
    var p = new URLSearchParams(location.search);
    return { screen: p.get('screen') || 'home', id: p.get('id'), nomotion: p.get('nomotion') === '1' };
  }
  function buildUrl(screen, params) {
    var p = new URLSearchParams();
    p.set('screen', screen);
    if (params && params.id != null) p.set('id', params.id);
    if (state.nomotion) p.set('nomotion', '1');
    return location.pathname + '?' + p.toString();
  }
  function navigate(screen, params, replace) {
    var url = buildUrl(screen, params);
    var st = { _nb: true, screen: screen, params: params || null };
    if (replace) history.replaceState(st, '', url); else history.pushState(st, '', url);
    render();
  }
  function goBack(fallback) {
    if (window.history.state && window.history.state._nb) history.back();
    else navigate(fallback || 'home', null, true);
  }

  // ---------------------------------------------------------------- shared UI bits

  function header(titleBn, titleEn, opts) {
    opts = opts || {};
    var hd = el('div', { class: 'bx-hd' });
    if (opts.back !== false) {
      hd.appendChild(el('button', {
        class: 'bx-iconbtn is-bare', 'data-testid': 'buyer-back', 'aria-label': 'Back',
        onClick: function () { goBack(opts.backTo); }
      }, icon('arrow-left', 20)));
    }
    var t = el('div', { style: 'flex:1;min-width:0' });
    t.appendChild(el('div', { class: 'bx-hd-title bx-bn', text: titleBn }));
    if (titleEn) t.appendChild(el('div', { class: 'bx-hd-sub', text: titleEn }));
    hd.appendChild(t);
    if (opts.right) hd.appendChild(opts.right);
    return hd;
  }

  function cartButton() {
    var b = el('button', { class: 'bx-iconbtn bx-cartbtn', 'data-testid': 'buyer-cart-open', 'aria-label': 'Cart', onClick: function () { navigate('cart'); } }, icon('cart', 20));
    var c = cartCount();
    if (c > 0) b.appendChild(el('span', { class: 'bx-badge', text: String(c) }));
    return b;
  }

  var STATUS_META = {
    placed: { pc: 'var(--nb-status-placed)', bn: 'অর্ডার হয়েছে', en: 'Placed' },
    seller_accepted: { pc: 'var(--nb-status-accepted)', bn: 'গৃহীত', en: 'Accepted' },
    handed_over: { pc: 'var(--nb-status-transit)', bn: 'হ্যান্ডওভার', en: 'Handed over' },
    assigned: { pc: 'var(--nb-status-transit)', bn: 'রাইডার নির্ধারিত', en: 'Assigned' },
    picked_up: { pc: 'var(--nb-status-transit)', bn: 'পিকআপ', en: 'Picked up' },
    delivered: { pc: 'var(--nb-status-delivered)', bn: 'ডেলিভারড', en: 'Delivered' },
    cancelled: { pc: 'var(--nb-status-cancelled)', bn: 'বাতিল', en: 'Cancelled' }
  };
  function statusPill(status) {
    if (NB.statusPill) { try { var n = NB.statusPill(status); if (n instanceof Node) return n; } catch (e) { /* fall through */ } }
    var m = STATUS_META[status] || { pc: 'var(--nb-grey)', en: status || '' };
    return el('span', { class: 'bx-pill', style: '--pc:' + m.pc, text: m.en });
  }

  function mount(node) {
    var app = document.getElementById('bx-app');
    app.innerHTML = '';
    app.appendChild(node);
    var body = node.querySelector('.bx-body');
    if (body) body.scrollTop = 0;
  }
  function screenRoot() { return el('div', { class: 'bx-screen bx-screen-anim' }); }
  function loadingBody() { return el('div', { class: 'bx-body' }, el('div', { class: 'bx-loading', text: 'Loading...' })); }

  // ---------------------------------------------------------------- login

  function screenLogin() {
    var root = screenRoot();
    var wrap = el('div', { class: 'bx-login' });

    var brand = el('div', { class: 'bx-login-brand' });
    var wm = el('div', { class: 'bx-wordmark' });
    wm.appendChild(icon('basket', 30));
    wm.appendChild(document.createTextNode('NittoBazar'));
    brand.appendChild(wm);
    brand.appendChild(el('div', { class: 'bx-login-tag bx-bn', text: 'গ্রাহক অ্যাপ, কেনাকাটা করুন' }));
    wrap.appendChild(brand);

    var form = el('div', { class: 'bx-login-form' });
    form.appendChild(el('div', { class: 'bx-field' }, [
      el('label', { text: 'ফোন নম্বর', class: 'bx-bn' }),
      el('input', { type: 'tel', value: '01712-345678', 'data-testid': 'login-phone', readonly: 'readonly' })
    ]));
    form.appendChild(el('div', { class: 'bx-field' }, [
      el('label', { text: 'পাসওয়ার্ড', class: 'bx-bn' }),
      el('input', { type: 'password', value: 'demopass1', 'data-testid': 'login-password', readonly: 'readonly' })
    ]));

    var btn = el('button', { class: 'bx-btn bx-btn-primary bx-btn-block bx-btn-stack', 'data-testid': 'login-enter' }, [
      el('span', { class: 'bx-bn', text: 'লগ ইন করুন' }),
      el('span', { class: 'bx-btn-sub', text: 'Log in' })
    ]);
    btn.addEventListener('click', function () {
      btn.disabled = true;
      sessionSet('buyer').then(function () {
        state.loggedIn = true;
        var r = currentRoute();
        navigate(r.screen && r.screen !== 'login' ? r.screen : 'home', { id: r.id }, true);
      }).catch(function () {
        // Even if the session call fails (server not up), reveal the app for the visual demo.
        state.loggedIn = true;
        navigate('home', null, true);
      });
    });
    form.appendChild(btn);
    form.appendChild(el('div', { class: 'bx-login-cap', text: 'Demo login, credentials pre-filled' }));
    wrap.appendChild(form);

    root.appendChild(wrap);
    return root;
  }

  // ---------------------------------------------------------------- home

  function screenHome() {
    var root = screenRoot();

    // Topbar: wordmark + cart
    var topbar = el('div', { class: 'bx-topbar' });
    var wm = el('div', { class: 'bx-wordmark' });
    wm.appendChild(icon('basket', 22));
    wm.appendChild(document.createTextNode('NittoBazar'));
    topbar.appendChild(wm);
    topbar.appendChild(cartButton());
    root.appendChild(topbar);

    // Search
    var searchInput = el('input', {
      type: 'search', 'data-testid': 'buyer-search-input',
      placeholder: 'পণ্য খুঁজুন', 'aria-label': 'Search products', value: state.homeQuery, class: 'bx-bn'
    });
    var searchBox = el('div', { class: 'bx-search' }, [icon('search', 18), searchInput]);
    root.appendChild(searchBox);

    // Category chips
    var chips = el('div', { class: 'bx-chips' });
    function makeChip(label, catEn) {
      var active = state.homeCat === catEn;
      var c = el('button', {
        class: 'bx-chip bx-bn' + (active ? ' is-active' : ''),
        'data-testid': 'buyer-cat-chip-' + (catEn ? slug(catEn) : 'all'),
        text: label,
        onClick: function () { state.homeCat = catEn; refresh(); }
      });
      return c;
    }
    chips.appendChild(makeChip('সব', ''));
    CATEGORIES.forEach(function (c) { chips.appendChild(makeChip(c.bn, c.en)); });
    root.appendChild(chips);

    // Section + grid body
    var body = el('div', { class: 'bx-body' });
    var section = el('div', { class: 'bx-section' }, [el('h2', { class: 'bx-bn', text: 'নির্বাচিত পণ্য' }), el('span', { class: 'bx-count' })]);
    var gridHost = el('div', {});
    body.appendChild(section);
    body.appendChild(gridHost);
    root.appendChild(body);

    var debounce;
    searchInput.addEventListener('input', function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () { state.homeQuery = searchInput.value.trim(); refresh(); }, 280);
    });
    searchInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(debounce); state.homeQuery = searchInput.value.trim(); refresh(); } });

    function refresh() {
      // Update chip active states
      Array.prototype.forEach.call(chips.children, function (ch) { ch.classList.remove('is-active'); });
      var activeSlug = state.homeCat ? slug(state.homeCat) : 'all';
      var activeChip = chips.querySelector('[data-testid="buyer-cat-chip-' + activeSlug + '"]');
      if (activeChip) activeChip.classList.add('is-active');

      var filtered = state.homeCat || state.homeQuery;
      section.querySelector('h2').textContent = filtered ? 'ফলাফল' : 'নির্বাচিত পণ্য';
      gridHost.innerHTML = '';
      gridHost.appendChild(el('div', { class: 'bx-loading', text: 'Loading...' }));

      var qs = new URLSearchParams();
      if (state.homeCat) qs.set('category', state.homeCat);
      if (state.homeQuery) qs.set('search', state.homeQuery);
      var url = '/api/products' + (qs.toString() ? ('?' + qs.toString()) : '');

      api(url).then(function (data) {
        var products = normList(data);
        if (!filtered) {
          var featured = products.filter(function (p) { return Number(p.id) >= 1 && Number(p.id) <= 16; });
          products = featured.length ? featured.sort(function (a, b) { return Number(a.id) - Number(b.id); }) : products.slice(0, 16);
        }
        section.querySelector('.bx-count').textContent = products.length + (products.length === 1 ? ' item' : ' items');
        gridHost.innerHTML = '';
        if (!products.length) {
          gridHost.appendChild(emptyState('package', 'কোনো পণ্য পাওয়া যায়নি', 'No products found'));
          return;
        }
        var grid = el('div', { class: 'bx-grid' });
        products.forEach(function (p) { grid.appendChild(productCard(p)); });
        gridHost.appendChild(grid);
      }).catch(function (e) {
        gridHost.innerHTML = '';
        gridHost.appendChild(el('div', { class: 'bx-err', text: 'Could not load products. ' + (e.message || '') }));
      });
    }

    refresh();

    // Bottom tabs
    root.appendChild(tabbar('home'));
    return root;
  }

  function normList(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.products)) return data.products;
    if (data && Array.isArray(data.orders)) return data.orders;
    if (data && Array.isArray(data.items)) return data.items;
    if (data && Array.isArray(data.rows)) return data.rows;
    return [];
  }

  function productCard(p) {
    var card = el('button', {
      class: 'bx-pcard', 'data-testid': 'buyer-product-card-' + p.id,
      onClick: function () { navigate('product', { id: p.id }); }
    });
    card.appendChild(productImg(p));
    card.appendChild(el('div', { class: 'bx-pinfo' }, [
      el('div', { class: 'bx-pname-bn bx-bn', text: bnName(p) }),
      el('div', { class: 'bx-pname-en', text: enName(p) }),
      el('div', { class: 'bx-price' }, moneySpan(p.price))
    ]));
    return card;
  }

  function tabbar(active) {
    var bar = el('div', { class: 'bx-tabbar' });
    bar.appendChild(el('button', {
      class: 'bx-tab' + (active === 'home' ? ' is-active' : ''), 'data-testid': 'buyer-tab-home',
      onClick: function () { navigate('home'); }
    }, [icon('home', 21), el('span', { class: 'bx-bn', text: 'হোম' })]));
    bar.appendChild(el('button', {
      class: 'bx-tab' + (active === 'orders' ? ' is-active' : ''), 'data-testid': 'buyer-tab-orders',
      onClick: function () { navigate('orders'); }
    }, [icon('receipt', 21), el('span', { class: 'bx-bn', text: 'অর্ডার' })]));
    return bar;
  }

  function emptyState(iconName, bnText, enText) {
    return el('div', { class: 'bx-empty' }, [
      icon(iconName, 44),
      el('p', { class: 'bx-bn', text: bnText }),
      enText ? el('p', { style: 'font-size:12px', text: enText }) : null
    ]);
  }

  // ---------------------------------------------------------------- product

  function screenProduct(id) {
    var root = screenRoot();
    root.appendChild(header('পণ্যের বিবরণ', 'Product', { backTo: 'home', right: cartButton() }));
    var body = el('div', { class: 'bx-body' }, el('div', { class: 'bx-loading', text: 'Loading...' }));
    root.appendChild(body);

    api('/api/products/' + encodeURIComponent(id)).then(function (resp) {
      // Server nests as {product, reviews}; tolerate a flat product too.
      var p = (resp && resp.product) ? resp.product : resp;
      var reviewsData = (resp && resp.reviews) ? resp.reviews : (p.reviews || []);
      body.innerHTML = '';
      body.appendChild(productImg(p, 'bx-hero'));

      var pd = el('div', { class: 'bx-pd' });

      pd.appendChild(el('div', { class: 'bx-pd-head' }, [
        el('div', { class: 'bx-pd-bn bx-bn', text: bnName(p) }),
        el('div', { class: 'bx-pd-en', text: enName(p) })
      ]));
      pd.appendChild(el('div', { class: 'bx-pd-price' }, moneySpan(p.price)));

      // Seller + rating
      var sellerName = p.seller_name || (p.seller && p.seller.name) || '';
      var rating = p.seller_rating != null ? p.seller_rating : (p.seller && p.seller.rating != null ? p.seller.rating : (p.rating != null ? p.rating : null));
      var sellerMeta = el('div', { class: 'bx-seller' }, [
        el('span', { class: 'bx-pay-icon' }, icon('store', 20)),
        el('div', { style: 'flex:1;min-width:0' }, [
          el('div', { class: 'bx-seller-name', text: sellerName || 'Seller' }),
          el('div', { class: 'bx-seller-meta', text: 'Sold by NittoBazar seller' })
        ]),
        rating != null ? el('span', { class: 'bx-rating' }, [icon('star', 14), document.createTextNode(Number(rating).toFixed(1))]) : null
      ]);
      pd.appendChild(sellerMeta);

      // Stock + staleness (P3 prop)
      var inStock = Number(p.stock_qty) > 0;
      var stockLine = el('div', { class: 'bx-stockline' });
      stockLine.appendChild(inStock
        ? el('span', { class: 'bx-instock' }, [icon('check', 15), el('span', { class: 'bx-bn', text: 'স্টকে আছে' })])
        : el('span', { class: 'bx-outstock' }, [icon('x', 15), el('span', { class: 'bx-bn', text: 'স্টকে নেই' })]));

      getMeta().then(function (meta) {
        var now = meta && meta.now;
        var when = p.stock_last_updated_at || p.stock_updated_at;
        if (when && now) {
          var warn = isStale(when, now);
          var line = el('span', { class: 'bx-stale' + (warn ? ' is-warn' : '') });
          if (warn) line.appendChild(icon('alert-triangle', 14));
          line.appendChild(document.createTextNode('Stock updated ' + relTime(when, now)));
          stockLine.appendChild(line);
        }
      });
      pd.appendChild(stockLine);

      // Quantity stepper
      var maxQty = inStock ? Math.max(1, Number(p.stock_qty)) : 1;
      var qty = 1;
      var qtyVal = el('span', { class: 'bx-qty-val', text: '1' });
      var decBtn = el('button', { 'data-testid': 'buyer-qty-dec', 'aria-label': 'Decrease', disabled: 'disabled' }, icon('minus', 18));
      var incBtn = el('button', { 'data-testid': 'buyer-qty-inc', 'aria-label': 'Increase' }, icon('plus', 18));
      function syncQty() {
        qtyVal.textContent = String(qty);
        if (qty <= 1) decBtn.setAttribute('disabled', 'disabled'); else decBtn.removeAttribute('disabled');
        if (qty >= maxQty) incBtn.setAttribute('disabled', 'disabled'); else incBtn.removeAttribute('disabled');
      }
      decBtn.addEventListener('click', function () { if (qty > 1) { qty--; syncQty(); } });
      incBtn.addEventListener('click', function () { if (qty < maxQty) { qty++; syncQty(); } });
      syncQty();
      pd.appendChild(el('div', { class: 'bx-qty-row' }, [
        el('div', { class: 'bx-l bx-bn', text: 'পরিমাণ' }),
        el('div', { class: 'bx-stepper' }, [decBtn, qtyVal, incBtn])
      ]));

      // Reviews (seeded, when present)
      var reviews = normReviews({ reviews: reviewsData });
      if (reviews.length) {
        var rv = el('div', { class: 'bx-reviews' });
        rv.appendChild(el('h3', { class: 'bx-bn', text: 'রিভিউ (' + reviews.length + ')' }));
        reviews.forEach(function (r) { rv.appendChild(reviewCard(r)); });
        pd.appendChild(rv);
      }

      body.appendChild(pd);

      // Footer: add to cart
      var addBtn = el('button', {
        class: 'bx-btn bx-btn-primary bx-btn-block bx-btn-stack', 'data-testid': 'buyer-add-to-cart',
        disabled: inStock ? null : 'disabled'
      }, [
        el('span', { class: 'bx-bn', text: inStock ? 'কার্টে যোগ করুন' : 'স্টকে নেই' }),
        el('span', { class: 'bx-btn-sub', text: inStock ? 'Add to cart' : 'Out of stock' })
      ]);
      addBtn.addEventListener('click', function () {
        addToCart(p, qty);
        navigate('cart');
      });
      root.appendChild(el('div', { class: 'bx-foot' }, addBtn));
    }).catch(function (e) {
      body.innerHTML = '';
      body.appendChild(el('div', { class: 'bx-err', text: 'Could not load product. ' + (e.message || '') }));
    });

    return root;
  }

  function normReviews(p) {
    var arr = p.reviews || p.app_reviews || [];
    if (!Array.isArray(arr)) return [];
    return arr.map(function (r) {
      return {
        author: r.author_name || r.author || r.user_name || r.name || 'Verified buyer',
        rating: r.rating != null ? Number(r.rating) : null,
        body: r.body || r.comment || r.text || r.review || '',
        at: r.created_at || r.at || null
      };
    });
  }
  function stars(n) {
    var wrap = el('span', { class: 'bx-stars' });
    var v = Math.round(Number(n) || 0);
    for (var i = 1; i <= 5; i++) { var s = icon('star', 13); if (i > v) s.classList.add('is-off'); wrap.appendChild(s); }
    return wrap;
  }
  function reviewCard(r) {
    var top = el('div', { class: 'bx-rv-top' }, [el('span', { class: 'bx-rv-author', text: r.author })]);
    if (r.rating != null) top.appendChild(stars(r.rating));
    return el('div', { class: 'bx-review' }, [top, r.body ? el('div', { class: 'bx-rv-body', text: r.body }) : null]);
  }

  function addToCart(p, qty) {
    // One order carries one seller (server enforces it too): adding from a second
    // shop offers to clear the cart first, the standard marketplace pattern.
    var pSeller = p.seller_id != null ? String(p.seller_id) : null;
    if (pSeller && state.cart.length && state.cart[0].seller_id != null && String(state.cart[0].seller_id) !== pSeller) {
      var swap = window.confirm('আপনার কার্টে অন্য দোকানের পণ্য আছে। কার্ট খালি করে এই পণ্যটি যোগ করবেন?\nYour cart has items from another shop. Clear it and add this item?');
      if (!swap) return;
      state.cart = [];
    }
    var existing = null;
    for (var i = 0; i < state.cart.length; i++) { if (String(state.cart[i].product_id) === String(p.id)) { existing = state.cart[i]; break; } }
    if (existing) { existing.qty = Math.min(existing.qty + qty, existing.stock_qty || 99); }
    else {
      state.cart.push({
        product_id: p.id, seller_id: p.seller_id != null ? p.seller_id : null, name_bn: bnName(p), name_en: enName(p), price: Number(p.price) || 0,
        image: resolveImagePath(p) || '', category: p.category || '', seller_name: p.seller_name || '', stock_qty: Number(p.stock_qty) || 99, qty: qty
      });
    }
    saveCart();
  }

  // ---------------------------------------------------------------- cart

  function screenCart() {
    var root = screenRoot();
    root.appendChild(header('কার্ট', 'Cart', { backTo: 'home' }));
    var body = el('div', { class: 'bx-body' });
    root.appendChild(body);
    var footHost = el('div', {});
    root.appendChild(footHost);

    // One repaint function drives list, summary and footer from state.cart.
    function paint() {
      body.innerHTML = '';
      footHost.innerHTML = '';
      if (!state.cart.length) {
        body.appendChild(el('div', { class: 'bx-empty' }, [
          icon('cart', 44),
          el('p', { class: 'bx-bn', text: 'আপনার কার্ট খালি' }),
          el('button', { class: 'bx-btn bx-btn-ghost', 'data-testid': 'buyer-continue-shopping', onClick: function () { navigate('home'); } }, el('span', { class: 'bx-bn', text: 'কেনাকাটা করুন' }))
        ]));
        return;
      }
      var list = el('div', { class: 'bx-list' });
      state.cart.forEach(function (item) { list.appendChild(cartRow(item, paint)); });
      body.appendChild(list);

      var itemTotal = cartItemTotal();
      body.appendChild(el('div', { class: 'bx-summary' }, [
        el('h3', { class: 'bx-bn', text: 'সারসংক্ষেপ' }),
        row('Item total', money(itemTotal)),
        row('Delivery fee', money(DELIVERY_FEE)),
        totalRow('Total', money(itemTotal + DELIVERY_FEE))
      ]));

      var checkoutBtn = el('button', { class: 'bx-btn bx-btn-primary bx-btn-stack', 'data-testid': 'buyer-checkout', onClick: function () { navigate('checkout'); } }, [
        el('span', { class: 'bx-bn', text: 'চেকআউট' }),
        el('span', { class: 'bx-btn-sub', text: 'Checkout' })
      ]);
      footHost.appendChild(el('div', { class: 'bx-foot' }, el('div', { class: 'bx-foot-split' }, [
        el('div', { class: 'bx-foot-total' }, [el('div', { class: 'bx-l', text: 'Total' }), el('div', { class: 'bx-v' }, moneySpan(itemTotal + DELIVERY_FEE))]),
        checkoutBtn
      ])));
    }
    paint();
    return root;
  }

  function cartRow(item, repaint) {
    var row = el('div', { class: 'bx-citem', 'data-testid': 'buyer-cart-item-' + item.product_id });
    row.appendChild(productImg({ image: item.image, category: item.category, name: item.name_en }));

    var qtyVal = el('span', { class: 'bx-qty-val', text: String(item.qty) });
    var dec = el('button', { 'data-testid': 'buyer-cart-dec-' + item.product_id, 'aria-label': 'Decrease', disabled: item.qty <= 1 ? 'disabled' : null }, icon('minus', 16));
    var inc = el('button', { 'data-testid': 'buyer-cart-inc-' + item.product_id, 'aria-label': 'Increase', disabled: item.qty >= (item.stock_qty || 99) ? 'disabled' : null }, icon('plus', 16));
    dec.addEventListener('click', function () { if (item.qty > 1) { item.qty--; saveCart(); repaint(); } });
    inc.addEventListener('click', function () { if (item.qty < (item.stock_qty || 99)) { item.qty++; saveCart(); repaint(); } });

    var remove = el('button', {
      class: 'bx-linkbtn', 'data-testid': 'buyer-cart-remove-' + item.product_id,
      onClick: function () {
        state.cart = state.cart.filter(function (x) { return String(x.product_id) !== String(item.product_id); });
        saveCart();
        repaint();
      }
    }, [icon('x', 14), 'Remove']);

    row.appendChild(el('div', { class: 'bx-citem-main' }, [
      el('div', { class: 'bx-citem-name bx-bn', text: item.name_bn }),
      el('div', { class: 'bx-citem-price' }, moneySpan(item.price)),
      el('div', { class: 'bx-citem-foot' }, [el('div', { class: 'bx-stepper' }, [dec, qtyVal, inc]), el('span', { class: 'bx-mini-price' }, moneySpan(item.price * item.qty))])
    ]));
    row.appendChild(remove);
    return row;
  }

  // small row helpers
  function row(label, value) { return el('div', { class: 'bx-row' }, [el('span', { class: 'bx-l', text: label }), el('span', { class: 'bx-v' }, valNode(value))]); }
  function rowNode(label, value) { return row(label, value); }
  function totalRow(label, value) { return el('div', { class: 'bx-row is-total' }, [el('span', { class: 'bx-l', text: label }), el('span', { class: 'bx-v' }, valNode(value))]); }
  function totalRowNode(label, value) { return totalRow(label, value); }
  function discountRow(label, value) { return el('div', { class: 'bx-row is-discount' }, [el('span', { class: 'bx-l', text: label }), el('span', { class: 'bx-v' }, valNode('- ' + value))]); }
  function valNode(value) { return el('span', { class: 'bx-money', text: value }); }

  // ---------------------------------------------------------------- checkout (P1 prop)

  function screenCheckout() {
    var root = screenRoot();
    root.appendChild(header('চেকআউট', 'Checkout', { backTo: 'cart' }));
    var body = el('div', { class: 'bx-body' });
    root.appendChild(body);

    if (!state.cart.length) {
      // Deep-linked checkout (slides open ?screen=checkout as the P1 prop): an empty
      // cart here would kill the teaching moment, so carry one featured item and
      // re-render as a real checkout instead of a dead end.
      body.appendChild(el('div', { class: 'bx-loading', text: 'Loading...' }));
      api('/api/products/1').then(function (p) {
        addToCart(p.product || p, 1);
        navigate('checkout', null, true);
      }).catch(function () {
        body.innerHTML = '';
        body.appendChild(el('div', { class: 'bx-empty' }, [
          icon('cart', 44),
          el('p', { class: 'bx-bn', text: 'আপনার কার্ট খালি' }),
          el('button', { class: 'bx-btn bx-btn-ghost', onClick: function () { navigate('home'); } }, el('span', { class: 'bx-bn', text: 'কেনাকাটা করুন' }))
        ]));
      });
      return root;
    }

    // Order summary card
    var summaryCard = el('div', { class: 'bx-card' });
    summaryCard.appendChild(el('div', { class: 'bx-card-hd' }, el('h3', { class: 'bx-bn', text: 'অর্ডার সারসংক্ষেপ' })));
    var summaryBd = el('div', { class: 'bx-card-bd' });
    summaryCard.appendChild(summaryBd);
    body.appendChild(summaryCard);

    function renderSummary() {
      summaryBd.innerHTML = '';
      state.cart.forEach(function (i) {
        summaryBd.appendChild(el('div', { class: 'bx-mini' }, [
          productImg({ image: i.image, category: i.category, name: i.name_en }),
          el('div', { class: 'bx-mini-main' }, [
            el('div', { class: 'bx-mini-name bx-bn', text: i.name_bn }),
            el('div', { class: 'bx-mini-qty', text: 'Qty ' + i.qty })
          ]),
          el('div', { class: 'bx-mini-price' }, moneySpan(i.price * i.qty))
        ]));
      });
      summaryBd.appendChild(el('div', { class: 'bx-spacer' }));
      var itemTotal = cartItemTotal();
      summaryBd.appendChild(row('Item total', money(itemTotal)));
      summaryBd.appendChild(row('Delivery fee', money(DELIVERY_FEE)));
      var discount = state.promo ? Number(state.promo.discount_amount) || 0 : 0;
      if (discount) summaryBd.appendChild(discountRow('Discount (' + state.promo.code + ')', money(discount)));
      summaryBd.appendChild(totalRow('Payable', money(itemTotal + DELIVERY_FEE - discount)));
      syncFooter();
    }

    // Address card
    var addrCard = el('div', { class: 'bx-card' });
    var changeLink = el('button', { class: 'bx-textlink', 'data-testid': 'buyer-address-change', onClick: function () { navigate('address'); } }, 'Change');
    addrCard.appendChild(el('div', { class: 'bx-card-hd' }, [el('h3', { class: 'bx-bn', text: 'ডেলিভারি ঠিকানা' }), changeLink]));
    var a = state.address;
    addrCard.appendChild(el('div', { class: 'bx-card-bd is-tight bx-addr' }, [
      el('div', { class: 'bx-addr-name', text: a.name + '  ' + a.phone }),
      el('div', { class: 'bx-addr-line', text: a.street + ', ' + a.area + ', ' + a.city + (a.postcode ? ' ' + a.postcode : '') })
    ]));
    body.appendChild(addrCard);

    // Payment selector
    var payCard = el('div', { class: 'bx-card' });
    payCard.appendChild(el('div', { class: 'bx-card-hd' }, el('h3', { class: 'bx-bn', text: 'পেমেন্ট মাধ্যম' })));
    var payWrap = el('div', { class: 'bx-pay' });
    function payOpt(value, iconName, nameBn, nameEn, subEn) {
      var opt = el('div', { class: 'bx-pay-opt' + (state.payment === value ? ' is-sel' : ''), 'data-testid': 'buyer-pay-' + value });
      opt.appendChild(el('span', { class: 'bx-pay-radio' }));
      opt.appendChild(el('span', { class: 'bx-pay-icon' }, icon(iconName, 20)));
      opt.appendChild(el('div', { class: 'bx-pay-main' }, [
        el('div', { class: 'bx-pay-name bx-bn', text: nameBn }),
        el('div', { class: 'bx-pay-sub', text: subEn })
      ]));
      opt.addEventListener('click', function () {
        state.payment = value;
        Array.prototype.forEach.call(payWrap.children, function (c) { c.classList.remove('is-sel'); });
        opt.classList.add('is-sel');
      });
      return opt;
    }
    payWrap.appendChild(payOpt('cod', 'banknote', 'ক্যাশ অন ডেলিভারি', 'Cash on delivery', 'Pay when it arrives'));
    payWrap.appendChild(payOpt('prepaid', 'card', 'অনলাইন পেমেন্ট', 'Online payment', 'Card or mobile banking'));
    payCard.appendChild(payWrap);
    body.appendChild(payCard);

    /*
      Promo, buried on purpose (P1). A plain grey text link below payment, collapsed.
      No banner, no hint, no autofocus. Expanding reveals a small input + Apply.
    */
    var promo = el('div', { class: 'bx-promo' });
    var promoMsg = el('div', { class: 'bx-promo-msg' });
    var promoInput = el('input', { 'data-testid': 'buyer-promo-input', 'aria-label': 'Promo code', maxlength: '24' });
    var applyBtn = el('button', { class: 'bx-btn bx-btn-ghost', 'data-testid': 'buyer-promo-apply', style: 'padding:9px 14px;font-size:13px' }, 'Apply');
    var panel = el('div', { class: 'bx-promo-panel', style: 'display:none' }, [promoInput, applyBtn]);
    var toggle = el('button', { class: 'bx-promo-toggle', 'data-testid': 'buyer-promo-toggle', text: 'Have a code?' });
    var expanded = false;
    function setExpanded(v) { expanded = v; panel.style.display = v ? 'flex' : 'none'; }
    toggle.addEventListener('click', function () { setExpanded(!expanded); });
    if (state.promo) { setExpanded(true); promoInput.value = state.promo.code; promoMsg.className = 'bx-promo-msg is-ok'; promoMsg.textContent = 'Code applied'; }
    applyBtn.addEventListener('click', function () {
      var code = (promoInput.value || '').trim();
      if (!code) { return; }
      applyBtn.disabled = true;
      api('/api/promo/validate', { method: 'POST', body: { code: code } }).then(function (res) {
        applyBtn.disabled = false;
        if (res && res.valid) {
          state.promo = { code: code.toUpperCase(), discount_amount: res.discount_amount != null ? res.discount_amount : 50 };
          promoMsg.className = 'bx-promo-msg is-ok';
          promoMsg.textContent = 'Code applied';
        } else {
          state.promo = null;
          promoMsg.className = 'bx-promo-msg is-err';
          promoMsg.textContent = 'Invalid code';
        }
        renderSummary();
      }).catch(function () {
        applyBtn.disabled = false;
        state.promo = null;
        promoMsg.className = 'bx-promo-msg is-err';
        promoMsg.textContent = 'Invalid code';
        renderSummary();
      });
    });
    promoInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') applyBtn.click(); });
    promo.appendChild(toggle);
    promo.appendChild(panel);
    promo.appendChild(promoMsg);
    body.appendChild(promo);

    body.appendChild(el('div', { style: 'height:8px' }));

    renderSummary();

    // Footer: place order
    var placeBtn = el('button', { class: 'bx-btn bx-btn-primary bx-btn-stack', 'data-testid': 'buyer-place-order' }, [
      el('span', { class: 'bx-bn', text: 'অর্ডার করুন' }),
      el('span', { class: 'bx-btn-sub', text: 'Place order' })
    ]);
    var footTotalV = el('div', { class: 'bx-v' });
    function syncFooter() {
      if (!footTotalV) return; // renderSummary may run before the footer node exists
      var discount = state.promo ? Number(state.promo.discount_amount) || 0 : 0;
      footTotalV.innerHTML = '';
      footTotalV.appendChild(moneySpan(cartItemTotal() + DELIVERY_FEE - discount));
    }
    placeBtn.addEventListener('click', function () { placeOrder(placeBtn); });
    root.appendChild(el('div', { class: 'bx-foot' }, el('div', { class: 'bx-foot-split' }, [
      el('div', { class: 'bx-foot-total' }, [el('div', { class: 'bx-l', text: 'Payable' }), footTotalV]),
      placeBtn
    ])));
    syncFooter();

    return root;
  }

  function placeOrder(btn) {
    btn.disabled = true;
    var items = state.cart.map(function (i) { return { product_id: i.product_id, qty: i.qty }; });
    var payload = { items: items, payment_method: state.payment, address: state.address };
    if (state.promo) payload.promo_code = state.promo.code;

    var snapshot = {
      item_total: cartItemTotal(),
      delivery_fee: DELIVERY_FEE,
      discount: state.promo ? (Number(state.promo.discount_amount) || 0) : 0,
      payment_method: state.payment,
      items: state.cart.map(function (i) { return { name_bn: i.name_bn, name_en: i.name_en, qty: i.qty, price: i.price, image: i.image, category: i.category }; })
    };

    api('/api/orders', { method: 'POST', body: payload }).then(function (resp) {
      // Server nests as {order, items, ...}; tolerate a flat order too.
      var order = (resp && resp.order) ? resp.order : resp;
      var oid = order.id != null ? order.id : order.order_id;
      state.lastOrder = {
        id: oid,
        item_total: order.item_total != null ? order.item_total : snapshot.item_total,
        delivery_fee: order.delivery_fee != null ? order.delivery_fee : DELIVERY_FEE,
        discount: order.discount_amount != null ? order.discount_amount : snapshot.discount,
        payment_method: order.payment_method || snapshot.payment_method,
        status: order.status || 'placed',
        items: snapshot.items
      };
      state.cart = [];
      saveCart();
      state.promo = null;
      navigate('confirm', { id: oid }, true);
    }).catch(function (e) {
      btn.disabled = false;
      var body = document.querySelector('#bx-app .bx-body');
      if (body) {
        var existing = body.querySelector('.bx-err');
        if (existing) existing.remove();
        body.insertBefore(el('div', { class: 'bx-err', text: 'Could not place order. ' + (e.message || '') }), body.firstChild);
      }
    });
  }

  // ---------------------------------------------------------------- address

  function screenAddress() {
    var root = screenRoot();
    root.appendChild(header('ঠিকানা', 'Delivery address', { backTo: 'checkout' }));
    var body = el('div', { class: 'bx-body' });
    root.appendChild(body);

    var a = state.address;
    var nameI = el('input', { 'data-testid': 'buyer-address-name', value: a.name });
    var phoneI = el('input', { 'data-testid': 'buyer-address-phone', type: 'tel', value: a.phone });
    var areaSel = el('select', { 'data-testid': 'buyer-address-area' });
    AREAS.forEach(function (ar) { areaSel.appendChild(el('option', { value: ar, text: ar, selected: ar === a.area ? 'selected' : null })); });
    var streetI = el('input', { 'data-testid': 'buyer-address-street', value: a.street });

    var form = el('div', { class: 'bx-form' }, [
      field('নাম', 'Name', nameI),
      field('ফোন নম্বর', 'Phone', phoneI),
      field('এলাকা', 'Area', areaSel),
      field('ঠিকানা', 'Street address', streetI)
    ]);
    body.appendChild(form);

    var save = el('button', { class: 'bx-btn bx-btn-primary bx-btn-block bx-btn-stack', 'data-testid': 'buyer-address-save' }, [
      el('span', { class: 'bx-bn', text: 'ঠিকানা সংরক্ষণ করুন' }),
      el('span', { class: 'bx-btn-sub', text: 'Save address' })
    ]);
    save.addEventListener('click', function () {
      state.address = {
        name: nameI.value.trim() || a.name,
        phone: phoneI.value.trim() || a.phone,
        area: areaSel.value,
        street: streetI.value.trim() || a.street,
        city: /Chattogram/.test(areaSel.value) ? 'Chattogram' : (/Sylhet/.test(areaSel.value) ? 'Sylhet' : 'Dhaka'),
        postcode: a.postcode
      };
      navigate('checkout', null, true);
    });
    root.appendChild(el('div', { class: 'bx-foot' }, save));
    return root;
  }
  function field(bn, en, input) {
    return el('div', { class: 'bx-field' }, [
      el('label', {}, [el('span', { class: 'bx-bn', text: bn }), en ? el('span', { style: 'color:var(--nb-grey);font-weight:500', text: '  ' + en }) : null]),
      input
    ]);
  }

  // ---------------------------------------------------------------- confirmation

  function screenConfirm(id) {
    var order = state.lastOrder && String(state.lastOrder.id) === String(id) ? state.lastOrder : null;
    if (order) { return buildConfirm(order); }
    // Fallback: fetch it.
    var root = screenRoot();
    root.appendChild(loadingBody());
    api('/api/orders/' + encodeURIComponent(id)).then(function (resp) {
      // Server nests as {order, items, ...}; tolerate a flat order too.
      var o = (resp && resp.order) ? resp.order : resp;
      var itemsData = (resp && resp.items) ? resp.items : normList(o.items || o);
      var built = {
        id: o.id != null ? o.id : id,
        item_total: o.item_total || 0,
        delivery_fee: o.delivery_fee != null ? o.delivery_fee : DELIVERY_FEE,
        discount: o.discount_amount || 0,
        payment_method: o.payment_method || 'cod',
        status: o.status || 'placed',
        items: itemsData.map(function (it) { return { product_id: it.product_id, name_bn: it.name_bn || it.name, name_en: it.name, qty: it.qty || it.quantity || 1, price: it.unit_price || it.price || 0, image: it.image, category: it.category }; })
      };
      mount(buildConfirm(built));
    }).catch(function () {
      mount(buildConfirm({ id: id, item_total: 0, delivery_fee: DELIVERY_FEE, discount: 0, payment_method: 'cod', status: 'placed', items: [] }));
    });
    return root;
  }

  function buildConfirm(order) {
    var root = screenRoot();
    var body = el('div', { class: 'bx-body' });
    root.appendChild(body);

    var check = el('div', { class: 'bx-check' }, icon('check', 34));
    body.appendChild(el('div', { class: 'bx-confirm' }, [
      check,
      el('h2', { class: 'bx-bn', text: 'অর্ডার সম্পন্ন হয়েছে' }),
      el('div', { style: 'font-size:13px;color:var(--nb-grey)', text: 'Order placed' }),
      el('div', { class: 'bx-oid' }, [document.createTextNode('Order '), el('strong', { text: '#' + order.id })])
    ]));

    if (order.items && order.items.length) {
      var card = el('div', { class: 'bx-card' });
      card.appendChild(el('div', { class: 'bx-card-hd' }, el('h3', { class: 'bx-bn', text: 'আইটেম' })));
      var bd = el('div', { class: 'bx-card-bd' });
      order.items.forEach(function (i) {
        bd.appendChild(el('div', { class: 'bx-mini' }, [
          productImg({ image: i.image, category: i.category, name: i.name_en }),
          el('div', { class: 'bx-mini-main' }, [el('div', { class: 'bx-mini-name bx-bn', text: i.name_bn }), el('div', { class: 'bx-mini-qty', text: 'Qty ' + i.qty })]),
          el('div', { class: 'bx-mini-price' }, moneySpan(i.price * i.qty))
        ]));
      });
      bd.appendChild(el('div', { class: 'bx-spacer' }));
      bd.appendChild(row('Item total', money(order.item_total)));
      bd.appendChild(row('Delivery fee', money(order.delivery_fee)));
      if (order.discount) bd.appendChild(discountRow('Discount', money(order.discount)));
      bd.appendChild(totalRow(order.payment_method === 'cod' ? 'Payable on delivery' : 'Paid', money(order.item_total + order.delivery_fee - (order.discount || 0))));
      card.appendChild(bd);
      body.appendChild(card);
    }

    var trackBtn = el('button', { class: 'bx-btn bx-btn-primary bx-btn-block bx-btn-stack', 'data-testid': 'buyer-track-order', onClick: function () { navigate('track', { id: order.id }); } }, [
      el('span', { class: 'bx-bn', text: 'অর্ডার ট্র্যাক করুন' }),
      el('span', { class: 'bx-btn-sub', text: 'Track order' })
    ]);
    var shopBtn = el('button', { class: 'bx-btn bx-btn-ghost bx-btn-block', 'data-testid': 'buyer-continue-shopping', style: 'margin-top:10px', onClick: function () { navigate('home'); } }, el('span', { class: 'bx-bn', text: 'আরও কেনাকাটা করুন' }));
    body.appendChild(el('div', { style: 'padding:4px 16px 20px' }, [trackBtn, shopBtn]));

    return root;
  }

  // ---------------------------------------------------------------- tracking (P7 prop, no map)

  var TRACK_STEPS = [
    { key: 'placed', bn: 'অর্ডার হয়েছে', en: 'Order placed' },
    { key: 'seller_accepted', bn: 'বিক্রেতা গ্রহণ করেছে', en: 'Accepted by seller' },
    { key: 'handed_over', bn: 'কুরিয়ারে হস্তান্তর', en: 'Handed to courier' },
    { key: 'assigned', bn: 'রাইডার নির্ধারিত', en: 'Rider assigned' },
    { key: 'picked_up', bn: 'পিকআপ হয়েছে', en: 'Picked up' },
    { key: 'delivered', bn: 'ডেলিভার হয়েছে', en: 'Delivered' }
  ];
  function stepIndex(status) { for (var i = 0; i < TRACK_STEPS.length; i++) if (TRACK_STEPS[i].key === status) return i; return 0; }

  function screenTrack(id) {
    var root = screenRoot();
    root.appendChild(header('অর্ডার ট্র্যাক', 'Track order', { backTo: 'orders', right: cartButton() }));
    var body = el('div', { class: 'bx-body' });
    root.appendChild(body);
    body.appendChild(el('div', { class: 'bx-loading', text: 'Loading...' }));

    api('/api/orders/' + encodeURIComponent(id)).then(function (resp) {
      body.innerHTML = '';
      // Server nests as {order, timeline, deliveries, ...}; tolerate a flat order too.
      var o = (resp && resp.order) ? resp.order : resp;
      var status = o.status || 'placed';
      var cancelled = status === 'cancelled';
      var curIdx = cancelled ? 0 : stepIndex(status);

      // times per status (real timeline carries done flags; some carry timestamps)
      var times = {};
      if (o.placed_at) times.placed = o.placed_at;
      var tl = resp.timeline || o.timeline || resp.status_timeline || o.statuses || resp.events;
      if (Array.isArray(tl)) tl.forEach(function (t) { var k = t.status || t.state || t.name; var at = t.at || t.timestamp || t.created_at || t.occurred_at; if (k && at) times[k] = at; });

      // Head
      var head = el('div', { class: 'bx-track-head' });
      head.appendChild(el('div', { class: 'bx-oid' }, [document.createTextNode('Order '), el('strong', { text: '#' + (o.id != null ? o.id : id), style: 'color:var(--nb-ink)' })]));
      var etaText, etaIcon = 'clock';
      if (cancelled) { etaText = 'Order cancelled'; }
      else if (status === 'delivered') { etaText = times.delivered ? ('Delivered on ' + fmtDate(times.delivered)) : 'Delivered'; etaIcon = 'check'; }
      else { etaText = 'Expected within 2 to 3 days'; }
      head.appendChild(el('div', { class: 'bx-eta' }, [icon(etaIcon, 16), el('span', {}, [document.createTextNode(etaText + '  '), statusPill(status)])]));
      body.appendChild(head);

      if (cancelled) {
        body.appendChild(el('div', { style: 'padding:18px 16px;color:var(--nb-grey);font-size:13px' }, el('span', { class: 'bx-bn', text: 'এই অর্ডারটি বাতিল করা হয়েছে।' })));
      } else {
        // Timeline with advance animation
        var timeline = el('div', { class: 'bx-timeline' });
        var stepEls = [];
        TRACK_STEPS.forEach(function (s, i) {
          var dot = el('div', { class: 'bx-step-dot' }, i <= curIdx ? icon('check', 12) : null);
          var bar = el('div', { class: 'bx-step-bar' });
          var stepEl = el('div', { class: 'bx-step', 'data-testid': 'buyer-track-step-' + s.key }, [
            el('div', { class: 'bx-step-rail' }, [dot, bar]),
            el('div', { class: 'bx-step-body' }, [
              el('div', { class: 'bx-step-name bx-bn', text: s.bn }),
              el('div', { class: 'bx-step-en', text: s.en }),
              times[s.key] ? el('div', { class: 'bx-step-time', text: fmtDateTime(times[s.key]) }) : null
            ])
          ]);
          stepEls.push({ stepEl: stepEl, dot: dot });
          timeline.appendChild(stepEl);
        });
        body.appendChild(timeline);

        function apply(upto) {
          stepEls.forEach(function (o2, i) {
            o2.stepEl.classList.toggle('is-done', i < upto);
            o2.stepEl.classList.toggle('is-current', i === upto);
            if (i <= upto && !o2.dot.firstChild) o2.dot.appendChild(icon('check', 12));
          });
        }
        var prev = state.trackSeen[String(id)];
        var animate = !state.nomotion && prev != null && curIdx > prev;
        if (animate) { apply(prev); requestAnimationFrame(function () { requestAnimationFrame(function () { apply(curIdx); }); }); }
        else { apply(curIdx); }
        state.trackSeen[String(id)] = curIdx;

        // Delivery attempts (if any); server exposes them at the top level.
        var attempts = resp.deliveries || o.deliveries || resp.delivery_attempts || o.attempts || [];
        if (Array.isArray(attempts) && attempts.length) {
          var box = el('div', { class: 'bx-attempts' });
          box.appendChild(el('div', { style: 'font-size:12px;font-weight:700', text: 'Delivery attempts' }));
          attempts.forEach(function (at, i) {
            var no = at.attempt_no || at.attempt || (i + 1);
            var outcome = at.outcome || at.status || '';
            var reason = at.failure_reason || at.reason || '';
            var when = at.attempted_at || at.at || at.created_at;
            var txt = 'Attempt ' + no + ': ' + (outcome || 'pending');
            if (reason) txt += ' (' + String(reason).replace(/_/g, ' ') + ')';
            if (when) txt += ' - ' + fmtDate(when);
            box.appendChild(el('div', { class: 'bx-attempt' }, el('span', { html: txt.replace(/^(Attempt \d+:)/, '<strong>$1</strong>') })));
          });
          body.appendChild(box);
        }

        // Explicit note: status only, no live map (P7's teaching point).
        body.appendChild(el('div', { style: 'padding:0 16px 20px;font-size:12px;color:var(--nb-grey-light)', text: 'Status updates only. Live rider location is not available.' }));
      }
    }).catch(function (e) {
      body.innerHTML = '';
      body.appendChild(el('div', { class: 'bx-err', text: 'Could not load order. ' + (e.message || '') }));
    });

    return root;
  }

  // ---------------------------------------------------------------- orders list

  function screenOrders() {
    var root = screenRoot();
    root.appendChild(header('আমার অর্ডার', 'My orders', { back: false }));
    var body = el('div', { class: 'bx-body' });
    root.appendChild(body);
    body.appendChild(el('div', { class: 'bx-loading', text: 'Loading...' }));

    api('/api/my/orders').then(function (data) {
      body.innerHTML = '';
      var orders = normList(data);
      if (!orders.length) {
        body.appendChild(emptyState('receipt', 'কোনো অর্ডার নেই', 'No orders yet'));
      } else {
        var list = el('div', { class: 'bx-list' });
        orders.forEach(function (o) { list.appendChild(orderRow(o)); });
        body.appendChild(list);
      }
      root.appendChild(tabbar('orders'));
    }).catch(function (e) {
      body.innerHTML = '';
      body.appendChild(el('div', { class: 'bx-err', text: 'Could not load orders. ' + (e.message || '') }));
      root.appendChild(tabbar('orders'));
    });

    return root;
  }

  function orderRow(o) {
    var oid = o.id != null ? o.id : o.order_id;
    var total = o.total != null ? o.total : ((o.item_total || 0) + (o.delivery_fee != null ? o.delivery_fee : DELIVERY_FEE) - (o.discount_amount || 0));
    var count = o.item_count != null ? o.item_count : (Array.isArray(o.items) ? o.items.length : null);
    var date = o.placed_at || o.created_at;
    var meta = fmtDate(date) + (count != null ? ('  ' + count + (count === 1 ? ' item' : ' items')) : '');
    return el('button', {
      class: 'bx-order', 'data-testid': 'buyer-order-row-' + oid,
      onClick: function () { navigate('track', { id: oid }); }
    }, [
      el('span', { class: 'bx-pay-icon' }, icon('package', 22)),
      el('div', { class: 'bx-order-main' }, [
        el('div', { class: 'bx-order-id', text: '#' + oid }),
        el('div', { class: 'bx-order-meta', text: meta })
      ]),
      el('div', { class: 'bx-order-right' }, [el('div', { class: 'bx-order-total' }, moneySpan(total)), statusPill(o.status)])
    ]);
  }

  // ---------------------------------------------------------------- render dispatch

  function errorScreen(e) {
    var root = screenRoot();
    root.appendChild(header('ত্রুটি', 'Error', { backTo: 'home' }));
    root.appendChild(el('div', { class: 'bx-body' }, el('div', { class: 'bx-err', text: (e && e.message) || 'Something went wrong.' })));
    return root;
  }

  function render() {
    var r = currentRoute();
    if (r.nomotion) state.nomotion = true;
    if (!state.loggedIn) { mount(screenLogin()); return; }
    try {
      switch (r.screen) {
        case 'home': mount(screenHome()); break;
        case 'product': mount(screenProduct(r.id)); break;
        case 'cart': mount(screenCart()); break;
        case 'checkout':
        case 'payment': mount(screenCheckout()); break;
        case 'address': mount(screenAddress()); break;
        case 'confirm': mount(screenConfirm(r.id)); break;
        case 'track': mount(screenTrack(r.id)); break;
        case 'orders': mount(screenOrders()); break;
        default: mount(screenHome());
      }
    } catch (e) { mount(errorScreen(e)); }
  }

  window.addEventListener('popstate', function () { render(); });

  // ---------------------------------------------------------------- init

  function init() {
    state.nomotion = applyNoMotion();
    // Prime meta cache (also validates FROZEN_NOW is reachable). Non-blocking.
    getMeta().catch(function () { /* server may be down; login still reveals the app */ });

    // Load the featured image manifest before first render so featured products resolve
    // to their real files (jpg or svg) with no 404. Then check session and render.
    loadManifest().then(function () {
      return sessionGet().then(function (s) {
        var persona = s && (s.persona || (s.session && s.session.persona));
        if (persona === 'buyer' || (s && s.buyer)) { state.loggedIn = true; }
        render();
      });
    }).catch(function () { render(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
