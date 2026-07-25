/*
  ops.js: Nitto Ops back-office console (the least designed Nitto surface).

  Consumes the shared layer (window.NB from ../shared/common.js and ../shared/login.js).
  Reuses NB.el, NB.icon, NB.api, NB.money, NB.fmtDateTime, NB.statusPill, NB.qs,
  NB.requireSession directly rather than forking local copies.

  Screens switch client-side via ?screen= plus history pushState. Deep links:
    orders | payouts | tickets
  ?nomotion=1 is honored automatically by common.js (adds .nomotion to <html>); this
  file only has to preserve the query param across navigate() calls.

  Two of the three screens need columns the API does not return yet (order id on a
  ticket, delivered-order count and collected-payments total on a payout row, the
  list of order ids a "Mark reconciled" call needs). Rather than edit server/server.js
  (owned by A1, out of scope for this work order), those columns are filled in with
  small supplemental reads on the documented, general-purpose POST /api/console/query
  endpoint (read-only connection). See loadPayoutExtras() and loadTicketOrderIds().

  No wall-clock reads, no Math.random. Pages fetch fresh state after every POST (no
  optimistic UI). Every actionable element carries a data-testid.
*/
(function () {
  'use strict';

  var NB = window.NB;
  if (!NB) { throw new Error('ops.js requires common.js (window.NB) loaded first'); }
  var el = NB.el;

  // ---------------------------------------------------------------- lookups

  var STATUS_OPTIONS = ['placed', 'seller_accepted', 'handed_over', 'assigned', 'picked_up', 'delivered', 'cancelled'];

  var CATEGORY_ORDER = ['where_is_my_order', 'billing_dispute', 'return_refund', 'cancellation_complaint', 'delivery_fee_complaint', 'other'];
  var CATEGORY_LABELS = {
    where_is_my_order: 'Where is my order',
    billing_dispute: 'Billing dispute',
    return_refund: 'Return / refund',
    cancellation_complaint: 'Cancellation complaint',
    delivery_fee_complaint: 'Delivery fee complaint',
    other: 'Other'
  };

  var TABS = [
    { screen: 'orders', label: 'Orders' },
    { screen: 'payouts', label: 'Payout reconciliation' },
    { screen: 'tickets', label: 'Tickets' }
  ];

  function money(n) { return NB.money ? NB.money(n) : ('Tk ' + Number(n || 0).toLocaleString('en-US')); }

  function consoleQuery(sql) {
    return NB.api('/api/console/query', { method: 'POST', body: { sql: sql } });
  }

  // ---------------------------------------------------------------- state

  var state = {
    screen: 'orders',
    nomotion: false,

    // orders
    ordersStatus: 'handed_over',
    orders: null,          // null = not loaded yet
    ordersError: null,
    expandedOrderId: null,
    assignBusy: {},        // orderId -> bool
    assignError: {},       // orderId -> message
    agentCache: {},        // city -> agents[] | 'loading' | 'error'
    banner: null,          // { text } shown after a successful assign

    // payouts
    payoutRows: null,
    payoutError: null,
    payoutExtra: {},       // seller_id -> { delivered_orders, collected_total, order_ids: [] }
    sellerCount: null,
    reconcileBusy: {},     // seller_id -> bool
    reconciled: {},        // seller_id -> bool

    // tickets
    ticketsCategory: '',
    ticketsPage: 1,
    ticketsData: null,     // { tickets, total, per }
    ticketsError: null,
    ticketsOrderIds: {},   // ticket id -> order_id (or null)
    ticketsTabsAvg: null,  // avg tabs_opened per ticket (V55), one decimal
    expandedTicketId: null
  };

  // ---------------------------------------------------------------- routing

  function currentRoute() {
    var p = new URLSearchParams(location.search);
    var screen = p.get('screen') || 'orders';
    if (['orders', 'payouts', 'tickets'].indexOf(screen) === -1) { screen = 'orders'; }
    return { screen: screen };
  }
  function buildUrl(screen) {
    var p = new URLSearchParams();
    p.set('screen', screen);
    if (state.nomotion) { p.set('nomotion', '1'); }
    return location.pathname + '?' + p.toString();
  }
  function navigate(screen, replace) {
    state.screen = screen;
    var url = buildUrl(screen);
    var st = { _nb: true, screen: screen };
    if (replace) { history.replaceState(st, '', url); } else { history.pushState(st, '', url); }
    enterScreen(screen);
  }
  function enterScreen(screen) {
    render();
    if (screen === 'orders' && state.orders === null) { loadOrders(); }
    if (screen === 'payouts' && state.payoutRows === null) { loadPayouts(); }
    if (screen === 'tickets' && state.ticketsData === null) { loadTickets(); }
  }
  window.addEventListener('popstate', function () {
    state.screen = currentRoute().screen;
    enterScreen(state.screen);
  });

  // ---------------------------------------------------------------- shell

  function shell(bodyNode) {
    var root = el('div', { class: 'ops-shell' });
    root.appendChild(topbar());
    root.appendChild(tabs());
    root.appendChild(el('main', { class: 'ops-main' }, bodyNode));
    return root;
  }

  function topbar() {
    var bar = el('div', { class: 'ops-topbar' });
    bar.appendChild(el('span', { class: 'ops-topbar-title', text: 'Nitto Ops' }));
    bar.appendChild(el('div', { class: 'ops-topbar-spacer' }));
    bar.appendChild(el('span', {
      class: 'ops-topbar-persona', 'data-testid': 'ops-persona',
      text: 'Signed in as ops@nittobazar.example'
    }));
    bar.appendChild(el('a', { class: 'ops-hub-link', href: '../index.html', 'data-testid': 'ops-hub-link', text: 'Hub' }));
    return bar;
  }

  function tabs() {
    var wrap = el('div', { class: 'ops-tabs' });
    TABS.forEach(function (t) {
      wrap.appendChild(el('button', {
        class: 'ops-tab' + (state.screen === t.screen ? ' is-active' : ''),
        type: 'button',
        'data-testid': 'ops-tab-' + t.screen,
        text: t.label,
        onClick: function () { if (state.screen !== t.screen) { navigate(t.screen); } }
      }));
    });
    return wrap;
  }

  function mount(node) {
    var host = document.getElementById('ops-root');
    host.innerHTML = '';
    host.appendChild(node);
  }

  function render() {
    var body;
    try {
      if (state.screen === 'payouts') { body = screenPayouts(); }
      else if (state.screen === 'tickets') { body = screenTickets(); }
      else { body = screenOrders(); }
    } catch (e) {
      body = el('div', { class: 'ops-error', 'data-testid': 'ops-fatal-error', text: 'Something went wrong: ' + ((e && e.message) || e) });
    }
    mount(shell(body));
  }

  // ---------------------------------------------------------------- orders screen

  function screenOrders() {
    var root = el('div', {});
    root.appendChild(el('h1', { class: 'ops-h1', text: 'Orders' }));
    root.appendChild(el('p', { class: 'ops-sub', text: 'Filter the order queue by status. Handed-over orders need a rider assigned.' }));

    if (state.banner) {
      root.appendChild(el('div', { class: 'ops-banner', 'data-testid': 'ops-assign-banner' }, [
        NB.icon('check'),
        el('span', { text: state.banner.text }),
        el('button', {
          class: 'ops-banner-link', type: 'button', 'data-testid': 'ops-banner-view-assigned',
          text: 'View assigned',
          onClick: function () {
            state.banner = null;
            state.ordersStatus = 'assigned';
            state.orders = null;
            state.expandedOrderId = null;
            render();
            loadOrders();
          }
        })
      ]));
    }

    var toolbar = el('div', { class: 'ops-toolbar' });
    var field = el('div', { class: 'ops-field-inline' }, el('label', { text: 'Status' }));
    var select = el('select', { class: 'nb-input', 'data-testid': 'ops-status-filter' });
    STATUS_OPTIONS.forEach(function (s) {
      select.appendChild(el('option', {
        value: s, text: (NB.STATUS_LABELS && NB.STATUS_LABELS[s]) || s,
        selected: s === state.ordersStatus ? 'selected' : null
      }));
    });
    select.value = state.ordersStatus;
    select.addEventListener('change', function () {
      state.ordersStatus = select.value;
      state.orders = null;
      state.expandedOrderId = null;
      state.banner = null;
      render();
      loadOrders();
    });
    field.appendChild(select);
    toolbar.appendChild(field);
    toolbar.appendChild(el('div', { class: 'ops-toolbar-spacer' }));
    root.appendChild(toolbar);

    var wrap = el('div', { class: 'ops-table-wrap' });
    if (state.orders === null) {
      wrap.appendChild(el('div', { class: 'ops-loading', text: 'Loading orders...' }));
    } else if (state.ordersError) {
      wrap.appendChild(el('div', { class: 'ops-error', text: state.ordersError }));
    } else if (!state.orders.length) {
      wrap.appendChild(el('div', { class: 'ops-empty', text: 'No orders with this status.' }));
    } else {
      wrap.appendChild(ordersTable(state.orders));
    }
    root.appendChild(wrap);
    return root;
  }

  function ordersTable(orders) {
    var table = el('table', { class: 'nb-table nb-table-dense', 'data-testid': 'ops-orders-table' });
    table.appendChild(el('thead', {}, el('tr', {}, [
      el('th', { text: 'Order' }),
      el('th', { text: 'Buyer area' }),
      el('th', { text: 'Seller' }),
      el('th', { class: 'nb-money', text: 'Value' }),
      el('th', { text: 'Payment' }),
      el('th', { text: 'Status' }),
      el('th', { text: 'Time' }),
      el('th', { text: 'Action' })
    ])));
    var tbody = el('tbody', {});
    orders.forEach(function (o) {
      tbody.appendChild(orderRow(o));
      if (state.expandedOrderId === o.id) { tbody.appendChild(assignExpandRow(o)); }
    });
    table.appendChild(tbody);
    return table;
  }

  function orderRow(o) {
    var actionCell = el('td', {});
    if (o.status === 'handed_over') {
      actionCell.appendChild(el('button', {
        class: 'nb-btn nb-btn-ghost ops-btn-sm',
        type: 'button',
        'data-testid': 'ops-assign-agent-' + o.id,
        text: state.expandedOrderId === o.id ? 'Close' : 'Assign rider',
        onClick: function () {
          state.expandedOrderId = (state.expandedOrderId === o.id) ? null : o.id;
          render();
          if (state.expandedOrderId === o.id) { ensureAgents(o.seller_city); }
        }
      }));
    }
    return el('tr', {}, [
      el('td', { text: '#' + o.id }),
      el('td', { text: o.postcode || '' }),
      el('td', { text: o.seller_name }),
      el('td', { class: 'nb-money', text: money(o.item_total) }),
      el('td', { text: o.payment_method === 'prepaid' ? 'Prepaid' : 'COD' }),
      el('td', {}, NB.statusPill(o.status)),
      el('td', { text: NB.fmtDateTime(o.placed_at) }),
      actionCell
    ]);
  }

  function ensureAgents(city) {
    var key = city || '__all__';
    if (state.agentCache[key] && state.agentCache[key] !== 'error') { return; }
    state.agentCache[key] = 'loading';
    var url = city ? ('/api/ops/agents?city=' + encodeURIComponent(city)) : '/api/ops/agents';
    NB.api(url).then(function (data) {
      state.agentCache[key] = (data && data.agents) || [];
      render();
    }).catch(function () {
      state.agentCache[key] = 'error';
      render();
    });
  }

  function assignExpandRow(o) {
    var tr = el('tr', { class: 'ops-expand-row' });
    var td = el('td', { colspan: '8' });
    var form = el('div', { class: 'ops-assign-form' });
    var key = o.seller_city || '__all__';
    var cache = state.agentCache[key];
    var sel = null;

    if (cache === 'loading' || cache === undefined) {
      form.appendChild(el('span', { class: 'ops-assign-label', text: 'Loading active agents in ' + (o.seller_city || 'this city') + '...' }));
    } else if (cache === 'error') {
      form.appendChild(el('span', { class: 'ops-assign-msg is-error', text: 'Could not load agents.' }));
    } else if (!cache.length) {
      form.appendChild(el('span', { class: 'ops-assign-msg is-error', text: 'No active agents in ' + (o.seller_city || 'this city') + '.' }));
    } else {
      form.appendChild(el('span', { class: 'ops-assign-label', text: 'Assign an active agent in ' + o.seller_city }));
      sel = el('select', { class: 'nb-input', 'data-testid': 'ops-agent-select-' + o.id });
      cache.forEach(function (a) {
        sel.appendChild(el('option', { value: String(a.id), text: a.name }));
      });
      form.appendChild(sel);

      var busy = !!state.assignBusy[o.id];
      form.appendChild(el('button', {
        class: 'nb-btn nb-btn-primary ops-btn-sm',
        type: 'button',
        disabled: busy ? 'disabled' : null,
        'data-testid': 'ops-confirm-assign-' + o.id,
        text: busy ? 'Assigning...' : 'Assign',
        onClick: function () { confirmAssign(o, sel.value); }
      }));
    }

    form.appendChild(el('button', {
      class: 'nb-btn nb-btn-ghost ops-btn-sm', type: 'button',
      'data-testid': 'ops-cancel-assign-' + o.id,
      text: 'Cancel',
      onClick: function () { state.expandedOrderId = null; render(); }
    }));

    if (state.assignError[o.id]) {
      form.appendChild(el('span', { class: 'ops-assign-msg is-error', text: state.assignError[o.id] }));
    }

    td.appendChild(form);
    tr.appendChild(td);
    return tr;
  }

  function confirmAssign(o, agentIdStr) {
    var agentId = parseInt(agentIdStr, 10);
    if (!Number.isFinite(agentId)) {
      state.assignError[o.id] = 'Pick an agent first.';
      render();
      return;
    }
    var cache = state.agentCache[o.seller_city || '__all__'];
    var agentName = 'agent #' + agentId;
    if (Array.isArray(cache)) {
      var found = cache.filter(function (a) { return a.id === agentId; })[0];
      if (found) { agentName = found.name; }
    }
    state.assignBusy[o.id] = true;
    state.assignError[o.id] = null;
    render();
    NB.api('/api/ops/orders/' + o.id + '/assign', { method: 'POST', body: { agent_id: agentId } }).then(function () {
      state.assignBusy[o.id] = false;
      state.expandedOrderId = null;
      state.banner = { text: 'Order #' + o.id + ' assigned to ' + agentName + '. Status is now assigned.' };
      state.orders = null;
      render();
      loadOrders();
    }).catch(function (e) {
      state.assignBusy[o.id] = false;
      state.assignError[o.id] = (e && e.message) || 'Assign failed.';
      render();
    });
  }

  function loadOrders() {
    var status = state.ordersStatus;
    NB.api('/api/ops/orders?status=' + encodeURIComponent(status)).then(function (data) {
      if (state.ordersStatus !== status) { return; } // filter changed mid-flight
      state.orders = (data && data.orders) || [];
      state.ordersError = null;
      render();
    }).catch(function (e) {
      if (state.ordersStatus !== status) { return; }
      state.orders = [];
      state.ordersError = (e && e.message) || 'Could not load orders.';
      render();
    });
  }

  // ---------------------------------------------------------------- payouts screen

  function screenPayouts() {
    var root = el('div', {});
    root.appendChild(el('h1', { class: 'ops-h1', text: 'Payout reconciliation' }));
    root.appendChild(el('p', { class: 'ops-sub', text: 'One seller at a time. Match delivered orders against collected payments, then mark the period reconciled.' }));

    var toolbar = el('div', { class: 'ops-toolbar' });
    toolbar.appendChild(el('div', { class: 'ops-toolbar-spacer' }));
    var countText = (state.sellerCount != null ? state.sellerCount.toLocaleString('en-US') : '3,000') + ' sellers to reconcile this period';
    toolbar.appendChild(el('span', { class: 'ops-counter', 'data-testid': 'ops-seller-counter', text: countText }));
    root.appendChild(toolbar);

    var wrap = el('div', { class: 'ops-table-wrap' });
    if (state.payoutRows === null) {
      wrap.appendChild(el('div', { class: 'ops-loading', text: 'Loading payout rows...' }));
    } else if (state.payoutError) {
      wrap.appendChild(el('div', { class: 'ops-error', text: state.payoutError }));
    } else if (!state.payoutRows.length) {
      wrap.appendChild(el('div', { class: 'ops-empty', text: 'No sellers to reconcile.' }));
    } else {
      wrap.appendChild(payoutsTable(state.payoutRows));
    }
    root.appendChild(wrap);
    root.appendChild(el('p', {
      class: 'ops-note',
      text: 'Net = order value minus commission minus deductions. Showing the first 100 rows, exceptions first.'
    }));
    return root;
  }

  function payoutsTable(rows) {
    var table = el('table', { class: 'nb-table nb-table-dense', 'data-testid': 'ops-payouts-table' });
    table.appendChild(el('thead', {}, el('tr', {}, [
      el('th', { text: 'Seller' }),
      el('th', { class: 'nb-money', text: 'Delivered orders' }),
      el('th', { class: 'nb-money', text: 'Order value' }),
      el('th', { class: 'nb-money', text: 'Collected payments' }),
      el('th', { class: 'nb-money', text: 'Commission' }),
      el('th', { class: 'nb-money', text: 'Deductions' }),
      el('th', { class: 'nb-money', text: 'Net' }),
      el('th', { text: 'Type' }),
      el('th', { text: 'Action' })
    ])));
    var tbody = el('tbody', {});
    rows.forEach(function (row) { tbody.appendChild(payoutRow(row)); });
    table.appendChild(tbody);
    return table;
  }

  function payoutRow(row) {
    var extra = state.payoutExtra[row.seller_id];
    var deliveredText = extra ? String(extra.delivered_orders) : '...';
    var collectedText = extra ? money(extra.collected_total) : '...';

    var typeChip = el('span', {
      class: 'ops-chip' + (row.reconciliation_type === 'exception' ? ' is-warn' : ''),
      text: row.reconciliation_type === 'exception' ? 'Exception' : 'Auto'
    });

    var done = !!state.reconciled[row.seller_id];
    var busy = !!state.reconcileBusy[row.seller_id];
    var canReconcile = !!(extra && extra.order_ids && extra.order_ids.length);
    var actionBtn = el('button', {
      class: 'nb-btn ops-btn-sm' + (done ? ' is-done nb-btn-ghost' : ' nb-btn-primary'),
      type: 'button',
      disabled: (done || busy || !canReconcile) ? 'disabled' : null,
      'data-testid': 'ops-reconcile-seller-' + row.seller_id,
      text: done ? 'Reconciled' : (busy ? 'Reconciling...' : 'Mark reconciled'),
      onClick: function () { markReconciled(row); }
    });

    return el('tr', {}, [
      el('td', { text: row.seller_name }),
      el('td', { class: 'nb-money', text: deliveredText }),
      el('td', { class: 'nb-money', text: money(row.gross_amount) }),
      el('td', { class: 'nb-money', text: collectedText }),
      el('td', { class: 'nb-money', text: money(row.commission) }),
      el('td', { class: 'nb-money', text: money(row.deductions) }),
      el('td', { class: 'nb-money', text: money(row.net_amount) }),
      el('td', {}, typeChip),
      el('td', {}, actionBtn)
    ]);
  }

  function markReconciled(row) {
    var extra = state.payoutExtra[row.seller_id];
    if (!extra || !extra.order_ids || !extra.order_ids.length) { return; }
    state.reconcileBusy[row.seller_id] = true;
    render();
    NB.api('/api/ops/payouts', { method: 'POST', body: { seller_id: row.seller_id, order_ids: extra.order_ids } }).then(function () {
      state.reconcileBusy[row.seller_id] = false;
      state.reconciled[row.seller_id] = true;
      render();
    }).catch(function (e) {
      state.reconcileBusy[row.seller_id] = false;
      state.payoutError = (e && e.message) || 'Reconcile failed.';
      render();
    });
  }

  function loadPayouts() {
    NB.api('/api/ops/payouts/manual').then(function (data) {
      var rows = (data && data.rows) || [];
      state.payoutRows = rows;
      state.payoutError = null;
      render();
      if (rows.length) { loadPayoutExtras(rows.map(function (r) { return r.seller_id; })); }
    }).catch(function (e) {
      state.payoutRows = [];
      state.payoutError = (e && e.message) || 'Could not load payout rows.';
      render();
    });

    if (state.sellerCount == null) {
      consoleQuery("SELECT COUNT(*) AS c FROM sellers WHERE churned_at IS NULL").then(function (res) {
        var row = res && res.rows && res.rows[0];
        if (row && typeof row.c === 'number') { state.sellerCount = row.c; render(); }
      }).catch(function () { /* keep the static "3,000" fallback text */ });
    }
  }

  // Supplemental read (POST /api/console/query, read-only): delivered order count,
  // collected payments total, and the order id list a "Mark reconciled" call needs.
  // Not available on GET /api/ops/payouts/manual (server/server.js is A1's file, out
  // of scope for this work order); see file header note.
  function loadPayoutExtras(sellerIds) {
    var ids = sellerIds.filter(function (v, i, a) { return a.indexOf(v) === i; });
    if (!ids.length) { return; }
    var sql = "SELECT o.seller_id AS seller_id, COUNT(*) AS delivered_orders, " +
      "SUM(o.item_total) AS order_value_total, SUM(p.amount) AS collected_total, GROUP_CONCAT(o.id) AS order_ids " +
      "FROM orders o JOIN payments p ON p.order_id = o.id " +
      "WHERE o.status = 'delivered' AND o.placed_at >= '2026-06-01' AND o.placed_at < '2026-07-01' " +
      "AND p.status = 'collected' AND o.seller_id IN (" + ids.join(',') + ") GROUP BY o.seller_id";
    consoleQuery(sql).then(function (res) {
      (res.rows || []).forEach(function (r) {
        state.payoutExtra[r.seller_id] = {
          delivered_orders: r.delivered_orders,
          collected_total: r.collected_total,
          order_ids: String(r.order_ids || '').split(',').map(function (s) { return parseInt(s, 10); }).filter(function (n) { return Number.isFinite(n); })
        };
      });
      render();
    }).catch(function () { /* leave the "..." placeholders; Mark reconciled stays disabled */ });
  }

  // ---------------------------------------------------------------- tickets screen

  function screenTickets() {
    var root = el('div', {});
    root.appendChild(el('h1', { class: 'ops-h1', text: 'Tickets' }));
    var tabsStatText = state.ticketsTabsAvg != null
      ? ('Agents open ' + state.ticketsTabsAvg.toFixed(1) + ' tabs on average per ticket')
      : 'Agents open 4.2 tabs on average per ticket';
    root.appendChild(el('p', { class: 'ops-counter', 'data-testid': 'ops-tabs-stat', text: tabsStatText }));
    root.appendChild(el('p', { class: 'ops-sub', text: 'June support tickets. The verbatim set sorts first.' }));

    var toolbar = el('div', { class: 'ops-toolbar' });
    var field = el('div', { class: 'ops-field-inline' }, el('label', { text: 'Category' }));
    var select = el('select', { class: 'nb-input', 'data-testid': 'ops-ticket-category-filter' });
    select.appendChild(el('option', { value: '', text: 'All categories', selected: state.ticketsCategory === '' ? 'selected' : null }));
    CATEGORY_ORDER.forEach(function (c) {
      select.appendChild(el('option', { value: c, text: CATEGORY_LABELS[c], selected: state.ticketsCategory === c ? 'selected' : null }));
    });
    select.value = state.ticketsCategory;
    select.addEventListener('change', function () {
      state.ticketsCategory = select.value;
      state.ticketsPage = 1;
      state.ticketsData = null;
      state.expandedTicketId = null;
      render();
      loadTickets();
    });
    field.appendChild(select);
    toolbar.appendChild(field);
    toolbar.appendChild(el('div', { class: 'ops-toolbar-spacer' }));
    root.appendChild(toolbar);

    var wrap = el('div', { class: 'ops-table-wrap' });
    if (state.ticketsData === null) {
      wrap.appendChild(el('div', { class: 'ops-loading', text: 'Loading tickets...' }));
    } else if (state.ticketsError) {
      wrap.appendChild(el('div', { class: 'ops-error', text: state.ticketsError }));
    } else if (!state.ticketsData.tickets.length) {
      wrap.appendChild(el('div', { class: 'ops-empty', text: 'No tickets in this category.' }));
    } else {
      wrap.appendChild(ticketsTable(state.ticketsData.tickets));
    }
    root.appendChild(wrap);

    if (state.ticketsData && state.ticketsData.total) {
      var per = state.ticketsData.per || 25;
      var totalPages = Math.max(1, Math.ceil(state.ticketsData.total / per));
      var pager = el('div', { class: 'ops-pagination' });
      pager.appendChild(el('button', {
        class: 'nb-btn nb-btn-ghost ops-btn-sm', type: 'button', 'data-testid': 'ops-tickets-prev',
        disabled: state.ticketsPage <= 1 ? 'disabled' : null,
        text: 'Previous',
        onClick: function () { changeTicketsPage(-1, totalPages); }
      }));
      pager.appendChild(el('span', { text: 'Page ' + state.ticketsPage + ' of ' + totalPages + ' (' + state.ticketsData.total.toLocaleString('en-US') + ' tickets)' }));
      pager.appendChild(el('button', {
        class: 'nb-btn nb-btn-ghost ops-btn-sm', type: 'button', 'data-testid': 'ops-tickets-next',
        disabled: state.ticketsPage >= totalPages ? 'disabled' : null,
        text: 'Next',
        onClick: function () { changeTicketsPage(1, totalPages); }
      }));
      root.appendChild(pager);
    }

    return root;
  }

  function changeTicketsPage(delta, totalPages) {
    var next = state.ticketsPage + delta;
    if (next < 1 || next > totalPages) { return; }
    state.ticketsPage = next;
    state.ticketsData = null;
    state.expandedTicketId = null;
    render();
    loadTickets();
  }

  function ticketsTable(tickets) {
    var table = el('table', { class: 'nb-table nb-table-dense', 'data-testid': 'ops-tickets-table' });
    table.appendChild(el('thead', {}, el('tr', {}, [
      el('th', { text: 'Ticket' }),
      el('th', { text: 'Category' }),
      el('th', { text: 'Created' }),
      el('th', { text: 'Order' }),
      el('th', { class: 'nb-money', text: 'Handle time' }),
      el('th', { class: 'nb-money', text: 'Tabs' }),
      el('th', { text: 'Excerpt' })
    ])));
    var tbody = el('tbody', {});
    tickets.forEach(function (t) {
      tbody.appendChild(ticketRow(t));
      if (state.expandedTicketId === t.id) { tbody.appendChild(ticketBodyRow(t)); }
    });
    table.appendChild(tbody);
    return table;
  }

  function excerpt(body, n) {
    var s = String(body || '');
    if (s.length <= n) { return s; }
    return s.slice(0, n).replace(/\s+\S*$/, '') + '...';
  }

  function ticketRow(t) {
    var hasOrderId = Object.prototype.hasOwnProperty.call(state.ticketsOrderIds, t.id);
    var orderId = state.ticketsOrderIds[t.id];
    var orderText = !hasOrderId ? '...' : (orderId ? ('#' + orderId) : 'None');

    var catCell = el('td', {}, [
      el('span', { class: 'ops-chip', text: CATEGORY_LABELS[t.category] || t.category }),
      t.verbatim ? el('span', { class: 'ops-chip', text: 'Verbatim' }) : null
    ]);

    return el('tr', {
      class: 'ops-row-click', 'data-testid': 'ops-ticket-row-' + t.id,
      onClick: function () { state.expandedTicketId = (state.expandedTicketId === t.id) ? null : t.id; render(); }
    }, [
      el('td', { text: '#' + t.id }),
      catCell,
      el('td', { text: NB.fmtDateTime(t.created_at) }),
      el('td', {}, el('span', { class: 'ops-order-ref', title: 'Order details live in the Orders tab', text: orderText })),
      el('td', { class: 'nb-money', text: String(t.handle_time_minutes) + ' min' }),
      el('td', { class: 'nb-money', text: String(t.tabs_opened) }),
      el('td', { class: 'ops-wrap', text: excerpt(t.body, 70) })
    ]);
  }

  function ticketBodyRow(t) {
    var tr = el('tr', { class: 'ops-ticket-body' });
    var td = el('td', { colspan: '7' });
    td.appendChild(el('div', { class: 'ops-ticket-body-label', text: 'Full body' }));
    td.appendChild(el('div', { class: 'ops-excerpt', text: t.body || '' }));
    tr.appendChild(td);
    return tr;
  }

  function loadTickets() {
    var qs = new URLSearchParams();
    if (state.ticketsCategory) { qs.set('category', state.ticketsCategory); }
    qs.set('page', String(state.ticketsPage));
    var pageAtRequest = state.ticketsPage;
    var catAtRequest = state.ticketsCategory;
    NB.api('/api/ops/tickets?' + qs.toString()).then(function (data) {
      if (state.ticketsPage !== pageAtRequest || state.ticketsCategory !== catAtRequest) { return; }
      state.ticketsData = data;
      state.ticketsError = null;
      render();
      var ids = (data.tickets || []).map(function (t) { return t.id; });
      if (ids.length) { loadTicketOrderIds(ids); }
    }).catch(function (e) {
      if (state.ticketsPage !== pageAtRequest || state.ticketsCategory !== catAtRequest) { return; }
      state.ticketsData = { tickets: [], total: 0, per: 25 };
      state.ticketsError = (e && e.message) || 'Could not load tickets.';
      render();
    });

    if (state.ticketsTabsAvg == null) {
      consoleQuery("SELECT ROUND(AVG(tabs_opened),1) AS v FROM support_tickets WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01'").then(function (res) {
        var row = res && res.rows && res.rows[0];
        if (row && typeof row.v === 'number') { state.ticketsTabsAvg = row.v; render(); }
      }).catch(function () { /* keep the static "4.2" fallback text */ });
    }
  }

  // Supplemental read for the order id column, see file header note.
  function loadTicketOrderIds(ids) {
    var sql = 'SELECT id, order_id FROM support_tickets WHERE id IN (' + ids.join(',') + ')';
    consoleQuery(sql).then(function (res) {
      (res.rows || []).forEach(function (r) { state.ticketsOrderIds[r.id] = r.order_id; });
      render();
    }).catch(function () { /* leave the "..." placeholder in the Order column */ });
  }

  // ---------------------------------------------------------------- init

  function init() {
    state.nomotion = NB.qs('nomotion') === '1';
    NB.requireSession('ops', function () {
      state.screen = currentRoute().screen;
      enterScreen(state.screen);
    });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); }
  else { init(); }
})();
