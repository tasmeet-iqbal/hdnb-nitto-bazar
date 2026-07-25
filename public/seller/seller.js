/*
  seller.js: NittoBazar seller portal (B1).

  Desktop, workmanlike, table-heavy. Built on window.NB (../shared/common.js) and the
  shared login pattern (../shared/login.js). Uses NB.api / NB.money / NB.fmtDate /
  NB.fmtDateTime / NB.statusPill / NB.el directly rather than re-implementing them
  (login.js already hard-requires common.js to be loaded first, so NB is guaranteed
  present here).

  Screens switch client-side via ?screen= plus history pushState. Deep links:
    orders | products | payouts
  ?nomotion=1 is preserved across navigation.

  No wall-clock reads anywhere: relative time ("stock updated 3 days ago") and the
  requested/settled payout dates are computed from FROZEN_NOW (via /api/meta) and
  stored ISO strings using manual calendar arithmetic only, never new Date()/Date.now().
  No randomness anywhere. Commented-out code is noted with a one-line reason.
*/

(function () {
  'use strict';

  var NB = window.NB;
  var el = NB.el;

  // ---------------------------------------------------------------- icons
  // Hand-authored inline SVG (24x24, stroke currentColor). No emojis, no sprite
  // dependency: kept local so this surface has zero extra network requests.
  var ICONS = {
    cart: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2 3h3l2.3 12a1 1 0 0 0 1 .8h9.1a1 1 0 0 0 1-.8L20.5 7H6"/>',
    package: '<path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9z"/><path d="M3.5 7.5 12 12l8.5-4.5"/><path d="M12 12v9"/>',
    banknote: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6 9.3v.01M18 14.7v.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    'chevron-left': '<path d="M15 6l-6 6 6 6"/>',
    'chevron-right': '<path d="M9 6l6 6-6 6"/>'
  };
  function icon(name, size) {
    var s = size || 18;
    var tpl = document.createElement('template');
    tpl.innerHTML = '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true" ' +
      'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || '') + '</svg>';
    return tpl.content.firstElementChild;
  }

  // ---------------------------------------------------------------- date helpers
  // Static epoch math on fixed ISO strings only, same pattern as the buyer app.
  // Never reads the live clock; every "now" comes from GET /api/meta (FROZEN_NOW).
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function parseIso(s) {
    if (!s) return null;
    var m = String(s).match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (m) return { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5], s: +m[6] };
    var d = String(s).match(/(\d{4})-(\d{2})-(\d{2})/);
    if (d) return { y: +d[1], mo: +d[2], d: +d[3], h: 0, mi: 0, s: 0 };
    return null;
  }
  function epoch(p) { return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) / 1000; }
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

  // Manual calendar-day addition (no Date object involved at all) for the
  // requested/settled payout columns: requested = period_end, settled = period_end
  // + settlement_days. Both are derived from data already returned by the API.
  var DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, mo) { return (mo === 2 && isLeap(y)) ? 29 : DAYS_IN_MONTH[mo - 1]; }
  function addDaysIso(iso, days) {
    var p = parseIso(iso);
    if (!p) return null;
    var y = p.y, mo = p.mo, d = p.d + days;
    while (d > daysInMonth(y, mo)) { d -= daysInMonth(y, mo); mo++; if (mo > 12) { mo = 1; y++; } }
    while (d < 1) { mo--; if (mo < 1) { mo = 12; y--; } d += daysInMonth(y, mo); }
    return { y: y, mo: mo, d: d };
  }
  function fmtYmd(p) { return p ? (p.d + ' ' + MONTHS[p.mo - 1] + ' ' + p.y) : ''; }
  function fmtPeriod(periodStartIso) {
    var p = parseIso(periodStartIso);
    return p ? (MONTHS[p.mo - 1] + ' ' + p.y) : (periodStartIso || '');
  }

  var PAY_LABEL = { cod: 'Cash on delivery', prepaid: 'Prepaid' };

  // ---------------------------------------------------------------- state + routing

  var state = { screen: 'orders', nomotion: false, productsPage: 1, productsSearch: '' };

  var NAV_ITEMS = [
    { screen: 'orders', label: 'Orders', icon: 'cart' },
    { screen: 'products', label: 'Products', icon: 'package' },
    { screen: 'payouts', label: 'Payouts', icon: 'banknote' }
  ];

  function currentRoute() {
    var p = new URLSearchParams(location.search);
    var screen = p.get('screen') || 'orders';
    if (['orders', 'products', 'payouts'].indexOf(screen) === -1) screen = 'orders';
    return { screen: screen, nomotion: p.get('nomotion') === '1' };
  }
  function buildUrl(screen) {
    var p = new URLSearchParams();
    p.set('screen', screen);
    if (state.nomotion) p.set('nomotion', '1');
    return location.pathname + '?' + p.toString();
  }
  function navigate(screen, replace) {
    var url = buildUrl(screen);
    var st = { _sc: true, screen: screen };
    if (replace) history.replaceState(st, '', url); else history.pushState(st, '', url);
    state.screen = screen;
    syncNavActive();
    renderScreen();
  }
  window.addEventListener('popstate', function () {
    var r = currentRoute();
    state.screen = r.screen;
    syncNavActive();
    renderScreen();
  });

  // ---------------------------------------------------------------- shell

  function wordmark() {
    var span = el('span', { class: 'nb-wordmark' });
    span.innerHTML = '<svg class="nb-wordmark-mark" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 8h16l-1.6 9.2a1.6 1.6 0 0 1-1.58 1.3H7.18a1.6 1.6 0 0 1-1.58-1.3Z"/>' +
      '<path d="M8.5 8 10 4.2M15.5 8 14 4.2M9.5 11.5v3M14.5 11.5v3"/></svg>';
    span.appendChild(el('span', { class: 'nb-wordmark-text', text: 'NittoBazar' }));
    return span;
  }

  function buildShell() {
    var app = document.getElementById('sc-app');
    app.innerHTML = '';
    app.classList.add('sc-ready'); // enables the 100vh shell (see seller.css)

    var top = el('header', { class: 'nb-topbar', 'data-testid': 'seller-topbar' }, [
      wordmark(),
      el('span', { class: 'sc-portal-label', text: 'Seller Center' }),
      el('span', { class: 'nb-topbar-spacer' }),
      el('span', { class: 'sc-seller-name', 'data-testid': 'seller-name' }, [
        document.createTextNode('Logged in as '),
        el('strong', { id: 'sc-seller-name-value', text: 'Seller' })
      ]),
      el('a', { class: 'sc-hub-link', href: '../index.html', 'data-testid': 'seller-hub-link', text: 'Hub' })
    ]);
    app.appendChild(top);

    var body = el('div', { class: 'sc-body' });
    var nav = el('nav', { class: 'sc-nav', 'data-testid': 'seller-nav' });
    NAV_ITEMS.forEach(function (item) {
      var btn = el('button', {
        class: 'sc-nav-item', type: 'button', 'data-testid': 'seller-nav-' + item.screen
      }, [icon(item.icon, 18), el('span', { text: item.label })]);
      btn.dataset.screen = item.screen;
      btn.addEventListener('click', function () { navigate(item.screen); });
      nav.appendChild(btn);
    });
    body.appendChild(nav);

    var main = el('main', { class: 'sc-main', id: 'sc-main' });
    body.appendChild(main);
    app.appendChild(body);

    syncNavActive();
  }

  function syncNavActive() {
    var nav = document.querySelector('.sc-nav');
    if (!nav) return;
    Array.prototype.forEach.call(nav.children, function (b) {
      b.classList.toggle('is-active', b.dataset.screen === state.screen);
    });
  }

  function mainEl() { return document.getElementById('sc-main'); }

  function pageHeader(title, sub) {
    var wrap = el('div', { class: 'sc-page-head' });
    wrap.appendChild(el('h1', { class: 'sc-page-title', text: title }));
    if (sub) wrap.appendChild(el('p', { class: 'sc-page-sub', text: sub }));
    return wrap;
  }
  function emptyState(iconName, text) {
    return el('div', { class: 'sc-empty' }, [icon(iconName, 32), el('p', { text: text })]);
  }

  // ---------------------------------------------------------------- seller name
  // No "my profile" endpoint exists for the seller persona. The seller's business
  // name only comes back joined onto product/order rows, so resolve it once from
  // this seller's own first product (every seller has at least one, per the seed
  // design) and cache it for the life of the page.
  var sellerNamePromise = null;
  function resolveSellerName() {
    if (sellerNamePromise) return sellerNamePromise;
    sellerNamePromise = NB.api('/api/seller/products?page=1').then(function (resp) {
      var list = (resp && resp.products) || [];
      if (!list.length) return null;
      return NB.api('/api/products/' + list[0].id).then(function (pd) {
        var p = (pd && pd.product) ? pd.product : pd;
        return p.seller_name || null;
      });
    }).catch(function () { return null; });
    return sellerNamePromise;
  }

  // ---------------------------------------------------------------- screen router

  function renderScreen() {
    var main = mainEl();
    if (!main) return;
    main.innerHTML = '';
    if (state.screen === 'products') renderProducts(main);
    else if (state.screen === 'payouts') renderPayouts(main);
    else renderOrders(main);
  }

  // ================================================================== Orders

  function renderOrders(main) {
    main.appendChild(pageHeader('Orders', 'Incoming orders for your shop.'));
    var host = el('div', {});
    main.appendChild(host);
    loadOrders(host);
  }

  function loadOrders(host) {
    host.innerHTML = '';
    host.appendChild(el('div', { class: 'sc-loading', text: 'Loading orders...' }));
    Promise.all([
      NB.api('/api/seller/orders?status=placed'),
      NB.api('/api/seller/orders?status=seller_accepted')
    ]).then(function (results) {
      var placed = (results[0] && results[0].orders) || [];
      var accepted = (results[1] && results[1].orders) || [];
      var rows = placed.concat(accepted);
      rows.sort(function (a, b) {
        var t = String(b.placed_at).localeCompare(String(a.placed_at));
        return t !== 0 ? t : (b.id - a.id);
      });
      if (!rows.length) {
        host.innerHTML = '';
        host.appendChild(emptyState('cart', 'No incoming orders right now.'));
        return;
      }
      // Items summary isn't on the list endpoint; fetch each order's detail
      // (public /api/orders/:id) to build a one-line summary per row.
      Promise.all(rows.map(function (o) {
        return NB.api('/api/orders/' + o.id).then(function (d) { return (d && d.items) || []; }).catch(function () { return []; });
      })).then(function (itemsPerRow) {
        host.innerHTML = '';
        host.appendChild(buildOrdersTable(rows, itemsPerRow, host));
      });
    }).catch(function (e) {
      host.innerHTML = '';
      host.appendChild(el('div', { class: 'sc-err', text: 'Could not load orders. ' + (e.message || '') }));
    });
  }

  function itemsSummary(items) {
    if (!items.length) return 'No items';
    var first = items[0].name || items[0].name_bn || ('Product ' + items[0].product_id);
    var firstLabel = first + (items[0].qty > 1 ? ' (x' + items[0].qty + ')' : '');
    if (items.length === 1) return firstLabel;
    return firstLabel + ' + ' + (items.length - 1) + ' more';
  }

  function buildOrdersTable(rows, itemsPerRow, host) {
    var table = el('table', { class: 'nb-table nb-table-dense' });
    table.appendChild(el('thead', {}, el('tr', {}, [
      el('th', { text: 'Order' }),
      el('th', { text: 'Items' }),
      el('th', { text: 'Value', class: 'nb-money' }),
      el('th', { text: 'Payment' }),
      el('th', { text: 'Placed' }),
      el('th', { text: 'Status' }),
      el('th', { text: 'Action' })
    ])));
    var tbody = el('tbody', {});
    rows.forEach(function (o, idx) {
      var tr = el('tr', { 'data-testid': 'seller-order-row-' + o.id });
      tr.appendChild(el('td', { text: '#' + o.id }));
      tr.appendChild(el('td', { text: itemsSummary(itemsPerRow[idx] || []) }));
      tr.appendChild(el('td', { class: 'nb-money', text: NB.money(o.item_total) }));
      tr.appendChild(el('td', { text: PAY_LABEL[o.payment_method] || o.payment_method }));
      tr.appendChild(el('td', { text: NB.fmtDateTime(o.placed_at) }));
      tr.appendChild(el('td', {}, NB.statusPill(o.status)));

      var actionTd = el('td', {});
      if (o.status === 'placed') {
        var acceptBtn = el('button', {
          class: 'nb-btn nb-btn-primary sc-row-btn', type: 'button',
          'data-testid': 'seller-accept-order-' + o.id, text: 'Accept'
        });
        acceptBtn.addEventListener('click', function () { doTransition(o.id, 'accept', acceptBtn, host); });
        actionTd.appendChild(acceptBtn);
      } else if (o.status === 'seller_accepted') {
        var handoverBtn = el('button', {
          class: 'nb-btn sc-row-btn', type: 'button',
          'data-testid': 'seller-handover-order-' + o.id, text: 'Mark handed over'
        });
        handoverBtn.addEventListener('click', function () { doTransition(o.id, 'handover', handoverBtn, host); });
        actionTd.appendChild(handoverBtn);
      } else {
        actionTd.appendChild(el('span', { style: 'color:var(--nb-grey-light);font-size:12.5px', text: 'No action' }));
      }
      tr.appendChild(actionTd);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return el('div', { class: 'nb-card sc-table-scroll' }, table);
  }

  function doTransition(orderId, action, btn, host) {
    btn.disabled = true;
    var original = btn.textContent;
    btn.textContent = action === 'accept' ? 'Accepting...' : 'Marking...';
    var path = '/api/seller/orders/' + orderId + '/' + action;
    NB.api(path, { method: 'POST', body: {} }).then(function () {
      loadOrders(host); // refetch, no optimistic UI (build contract convention)
    }).catch(function (e) {
      btn.disabled = false;
      btn.textContent = original;
      var existing = host.querySelector('.sc-err');
      if (existing) existing.remove();
      host.insertBefore(el('div', { class: 'sc-err', text: 'Could not update the order. ' + (e.message || '') }), host.firstChild);
    });
  }

  // ================================================================== Products

  function renderProducts(main) {
    main.appendChild(pageHeader('Products', 'Stock levels for your catalog. Edit one item at a time.'));

    var toolbar = el('div', { class: 'sc-toolbar' });
    var searchInput = el('input', {
      type: 'search', 'data-testid': 'seller-product-search',
      placeholder: 'Search products', 'aria-label': 'Search products', value: state.productsSearch
    });
    var searchWrap = el('div', { class: 'sc-search' }, [icon('search', 16), searchInput]);
    toolbar.appendChild(searchWrap);
    main.appendChild(toolbar);

    var host = el('div', {});
    main.appendChild(host);

    var debounce;
    searchInput.addEventListener('input', function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () {
        state.productsSearch = searchInput.value.trim();
        state.productsPage = 1;
        loadProducts(host);
      }, 280);
    });
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { clearTimeout(debounce); state.productsSearch = searchInput.value.trim(); state.productsPage = 1; loadProducts(host); }
    });

    loadProducts(host);
  }

  function loadProducts(host) {
    host.innerHTML = '';
    host.appendChild(el('div', { class: 'sc-loading', text: 'Loading products...' }));
    NB.getMeta().then(function (meta) {
      var qs = new URLSearchParams();
      qs.set('page', String(state.productsPage));
      if (state.productsSearch) qs.set('search', state.productsSearch);
      return NB.api('/api/seller/products?' + qs.toString()).then(function (resp) {
        host.innerHTML = '';
        var rows = (resp && resp.products) || [];
        if (!rows.length) {
          host.appendChild(emptyState('package', 'No products match.'));
          return;
        }
        host.appendChild(buildProductsTable(rows, meta && meta.now, host));
        host.appendChild(buildPagination(resp, host));
      });
    }).catch(function (e) {
      host.innerHTML = '';
      host.appendChild(el('div', { class: 'sc-err', text: 'Could not load products. ' + (e.message || '') }));
    });
  }

  function buildProductsTable(rows, nowIso, host) {
    var table = el('table', { class: 'nb-table nb-table-dense' });
    table.appendChild(el('thead', {}, el('tr', {}, [
      el('th', { text: 'Product' }),
      el('th', { text: 'Price', class: 'nb-money' }),
      el('th', { text: 'Stock', class: 'nb-money' }),
      el('th', { text: 'Stock updated' }),
      el('th', { text: 'Action' })
    ])));
    var tbody = el('tbody', {});
    rows.forEach(function (p) {
      var tr = el('tr', { 'data-testid': 'seller-product-row-' + p.id });
      tr.appendChild(el('td', { text: p.name || ('Product ' + p.id) }));
      tr.appendChild(el('td', { class: 'nb-money', text: NB.money(p.price) }));
      tr.appendChild(el('td', { class: 'nb-money', text: String(p.stock_qty) }));
      var stockTd = el('td', { text: (p.stock_last_updated_at && nowIso) ? relTime(p.stock_last_updated_at, nowIso) : 'Unknown' });
      if (p.stock_last_updated_at && nowIso && isStale(p.stock_last_updated_at, nowIso)) stockTd.classList.add('sc-stale');
      tr.appendChild(stockTd);
      var actionTd = el('td', {});
      var editBtn = el('button', {
        class: 'nb-btn sc-row-btn', type: 'button', 'data-testid': 'seller-edit-stock-' + p.id, text: 'Edit stock'
      });
      editBtn.addEventListener('click', function () { openStockModal(p, host); });
      actionTd.appendChild(editBtn);
      tr.appendChild(actionTd);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return el('div', { class: 'nb-card sc-table-scroll' }, table);
  }

  function buildPagination(resp, host) {
    var per = resp.per || 20;
    var total = resp.total || 0;
    var page = resp.page || state.productsPage;
    var pages = Math.max(1, Math.ceil(total / per));
    var from = total === 0 ? 0 : (page - 1) * per + 1;
    var to = Math.min(total, page * per);

    var bar = el('div', { class: 'sc-pagination' });
    bar.appendChild(el('span', { text: total ? ('Showing ' + from + ' to ' + to + ' of ' + total) : 'No products' }));
    var prevBtn = el('button', {
      class: 'nb-btn nb-btn-ghost sc-row-btn', type: 'button', 'data-testid': 'seller-products-prev',
      'aria-label': 'Previous page', disabled: page <= 1 ? 'disabled' : null
    }, icon('chevron-left', 15));
    var nextBtn = el('button', {
      class: 'nb-btn nb-btn-ghost sc-row-btn', type: 'button', 'data-testid': 'seller-products-next',
      'aria-label': 'Next page', disabled: page >= pages ? 'disabled' : null
    }, icon('chevron-right', 15));
    prevBtn.addEventListener('click', function () { if (state.productsPage > 1) { state.productsPage--; loadProducts(host); } });
    nextBtn.addEventListener('click', function () { if (state.productsPage < pages) { state.productsPage++; loadProducts(host); } });
    bar.appendChild(prevBtn);
    bar.appendChild(nextBtn);
    return bar;
  }

  // ---- stock-edit modal: single SKU per call, by design (P3 friction) ----

  var stockModalEl = null;
  var stockModalKeydown = null;

  function closeStockModal() {
    if (!stockModalEl) return;
    if (stockModalKeydown) document.removeEventListener('keydown', stockModalKeydown);
    stockModalEl.remove();
    stockModalEl = null;
    stockModalKeydown = null;
  }

  function openStockModal(product, host) {
    closeStockModal();

    var input = el('input', {
      class: 'nb-input', type: 'number', min: '0', step: '1',
      value: String(product.stock_qty), 'data-testid': 'seller-stock-input', 'aria-label': 'New stock quantity'
    });
    var errBox = el('div', { class: 'sc-modal-err' });
    var saveBtn = el('button', { class: 'nb-btn nb-btn-primary', type: 'button', 'data-testid': 'seller-save-stock', text: 'Save' });
    var cancelBtn = el('button', { class: 'nb-btn nb-btn-ghost', type: 'button', 'data-testid': 'seller-stock-cancel', text: 'Cancel' });

    var modal = el('div', { class: 'sc-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Edit stock' }, [
      el('h2', { text: 'Edit stock' }),
      el('p', { class: 'sc-modal-sub', text: product.name || ('Product ' + product.id) }),
      el('div', { class: 'sc-modal-row' }, [el('span', { text: 'Current quantity' }), el('strong', { text: String(product.stock_qty) })]),
      el('div', { class: 'nb-field' }, [el('label', { text: 'New quantity' }), input]),
      errBox,
      el('div', { class: 'sc-modal-actions' }, [cancelBtn, saveBtn])
    ]);

    var scrim = el('div', { class: 'sc-modal-scrim is-open', 'data-testid': 'seller-stock-modal' }, modal);
    scrim.addEventListener('click', function (e) { if (e.target === scrim) closeStockModal(); });
    document.body.appendChild(scrim);
    stockModalEl = scrim;
    input.focus();
    input.select();

    stockModalKeydown = function (e) { if (e.key === 'Escape') closeStockModal(); };
    document.addEventListener('keydown', stockModalKeydown);

    cancelBtn.addEventListener('click', closeStockModal);

    saveBtn.addEventListener('click', function () {
      var qty = parseInt(input.value, 10);
      if (!Number.isFinite(qty) || qty < 0 || String(input.value).trim() === '') {
        errBox.textContent = 'Enter a whole number, zero or more.';
        errBox.style.display = 'block';
        return;
      }
      errBox.style.display = 'none';
      saveBtn.disabled = true;
      cancelBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      NB.api('/api/seller/products/' + product.id + '/stock', { method: 'PATCH', body: { stock_qty: qty } }).then(function () {
        closeStockModal();
        loadProducts(host); // refetch, no optimistic UI: the row's stock + relative time both come from the server
      }).catch(function (e) {
        saveBtn.disabled = false;
        cancelBtn.disabled = false;
        saveBtn.textContent = 'Save';
        errBox.textContent = 'Could not save. ' + (e.message || '');
        errBox.style.display = 'block';
      });
    });
  }

  // ================================================================== Payouts

  function renderPayouts(main) {
    main.appendChild(pageHeader('Payouts', 'Payout history and pending settlement.'));
    var host = el('div', {});
    main.appendChild(host);
    host.appendChild(el('div', { class: 'sc-loading', text: 'Loading payouts...' }));

    NB.api('/api/seller/payouts').then(function (resp) {
      host.innerHTML = '';
      var payouts = (resp && resp.payouts) || [];
      var pending = (resp && resp.pending) || { gross: 0, orders: 0, estimated_commission: 0 };
      host.appendChild(buildPendingCard(pending));

      if (!payouts.length) {
        host.appendChild(emptyState('banknote', 'No payout history yet.'));
        return;
      }
      var avg = payouts.reduce(function (s, p) { return s + (p.settlement_days || 0); }, 0) / payouts.length;
      host.appendChild(el('p', {
        class: 'sc-avg-line', 'data-testid': 'seller-avg-settlement',
        text: 'Average settlement this period: ' + avg.toFixed(1) + ' days'
      }));
      host.appendChild(buildPayoutsTable(payouts));
    }).catch(function (e) {
      host.innerHTML = '';
      host.appendChild(el('div', { class: 'sc-err', text: 'Could not load payouts. ' + (e.message || '') }));
    });
  }

  function buildPendingCard(pending) {
    var net = Math.max(0, (pending.gross || 0) - (pending.estimated_commission || 0));
    return el('div', { class: 'nb-card sc-pending', 'data-testid': 'seller-pending-payout' }, [
      el('div', { class: 'sc-pending-item' }, [
        el('span', { class: 'sc-pending-label', text: 'Delivered orders awaiting payout' }),
        el('span', { class: 'sc-pending-value', text: String(pending.orders || 0) })
      ]),
      el('div', { class: 'sc-pending-item' }, [
        el('span', { class: 'sc-pending-label', text: 'Estimated net' }),
        el('span', { class: 'sc-pending-value', text: NB.money(net) })
      ])
    ]);
  }

  function buildPayoutsTable(rows) {
    var table = el('table', { class: 'nb-table nb-table-dense' });
    table.appendChild(el('thead', {}, el('tr', {}, [
      el('th', { text: 'Period' }),
      el('th', { text: 'Gross', class: 'nb-money' }),
      el('th', { text: 'Commission', class: 'nb-money' }),
      el('th', { text: 'Deductions', class: 'nb-money' }),
      el('th', { text: 'Net', class: 'nb-money' }),
      el('th', { text: 'Requested' }),
      el('th', { text: 'Settled' }),
      el('th', { text: 'Days to settle', class: 'nb-money' })
    ])));
    var tbody = el('tbody', {});
    rows.forEach(function (p) {
      var tr = el('tr', { 'data-testid': 'seller-payout-row-' + p.period_start });
      tr.appendChild(el('td', { text: fmtPeriod(p.period_start) }));
      tr.appendChild(el('td', { class: 'nb-money', text: NB.money(p.gross_amount) }));
      tr.appendChild(el('td', { class: 'nb-money', text: NB.money(p.commission) }));
      tr.appendChild(el('td', { class: 'nb-money', text: NB.money(p.deductions) }));
      tr.appendChild(el('td', { class: 'nb-money', text: NB.money(p.net_amount) }));
      tr.appendChild(el('td', { text: NB.fmtDate(p.period_end) }));
      var settled = addDaysIso(p.period_end, p.settlement_days);
      tr.appendChild(el('td', { text: fmtYmd(settled) }));
      var daysTd = el('td', { class: 'nb-money', text: String(p.settlement_days) });
      if (p.settlement_days > 4) daysTd.classList.add('sc-days-slow');
      tr.appendChild(daysTd);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return el('div', { class: 'nb-card sc-table-scroll' }, table);
  }

  // ---------------------------------------------------------------- boot

  function boot() {
    state.nomotion = new URLSearchParams(location.search).get('nomotion') === '1';
    NB.requireSession('seller', function () {
      var r = currentRoute();
      state.screen = r.screen;
      buildShell();
      renderScreen();
      resolveSellerName().then(function (name) {
        var nameEl = document.getElementById('sc-seller-name-value');
        if (nameEl) nameEl.textContent = name || 'Seller account';
      });
    });
  }
  boot();
})();
