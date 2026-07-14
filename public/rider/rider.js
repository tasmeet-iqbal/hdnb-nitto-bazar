/*
  rider.js: NittoBazar rider app. Rugged, not pretty.

  Consumes the shared layer (window.NB from ../shared/common.js) when present and
  falls back to local equivalents so the surface still renders if a helper is
  momentarily absent. Tokens and component look come from ../shared/nitto.css;
  nothing here forks token values. Icons are hand-authored inline SVG (same
  approach as buyer.js), so the page needs zero extra requests to render.

  Screens switch client-side via ?screen= plus history pushState. Deep links:
    deliveries (default, requires the rider session) | onboarding&step=1..5
  (onboarding needs no session: a prospective rider has no account yet).
  ?nomotion=1 is preserved across navigation and zeroes all motion.

  No wall-clock reads anywhere, no Math.random anywhere. The delivery list from
  GET /api/rider/deliveries only carries seller_name, item_total and the buyer's
  postcode, so this file enriches each card with one GET /api/orders/:id (for the
  drop area from the buyer's saved address and the exact COD amount to collect)
  and, when that succeeds, one GET /api/products/:id (for the pickup seller's
  city). Both are documented, unauthenticated read endpoints; enrichment failures
  degrade gracefully to the base fields instead of blocking the card.
*/

(function () {
  'use strict';

  var NB = window.NB || {};

  // ---------------------------------------------------------------- dom helpers

  function append(node, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(node, c); }); return; }
    if (child instanceof Node) { node.appendChild(child); return; }
    node.appendChild(document.createTextNode(String(child)));
  }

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
    'arrow-left': '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    bike: '<circle cx="5.5" cy="17.5" r="3.2"/><circle cx="18.5" cy="17.5" r="3.2"/><path d="M8.5 17.5h6l-3.5-8H8"/><path d="M14 9.5h3l1.5 8"/><path d="M13.5 6.5h2.2"/>',
    basket: '<path d="M5 8h14l-1.2 10.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/><path d="M8.5 8 12 3l3.5 5"/>',
    store: '<path d="M4.5 4h15l1.3 4.2a2.3 2.3 0 0 1-4.5.8 2.3 2.3 0 0 1-4.6 0 2.3 2.3 0 0 1-4.6 0 2.3 2.3 0 0 1-4.4-.8z"/><path d="M5.5 10.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-8.5"/><path d="M10 20v-4.5h4V20"/>',
    'map-pin': '<path d="M12 21s7-6.4 7-11a7 7 0 1 0-14 0c0 4.6 7 11 7 11Z"/><circle cx="12" cy="10" r="2.4"/>',
    banknote: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.4"/><path d="M6 9.3v.01M18 14.7v.01"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 9.5h19"/><path d="M6 15h4"/>',
    building: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/><path d="M10 21v-4h4v4"/>',
    'clipboard-check': '<rect x="5" y="4" width="14" height="17" rx="1.5"/><path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1"/><path d="M8.5 12.5l2 2 4.5-4.5"/>',
    'file-text': '<path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v5h5"/><path d="M8.5 13h7"/><path d="M8.5 16.5h7"/><path d="M8.5 9.5h3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20v-1.5A4.5 4.5 0 0 1 7.5 14h3A4.5 4.5 0 0 1 15 18.5V20"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2A4 4 0 0 1 21 18v2"/>',
    'alert-triangle': '<path d="M12 3.2 2.6 20.5h18.8z"/><path d="M12 10v4.2"/><path d="M12 17.4h.01"/>',
    package: '<path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9z"/><path d="M3.5 7.5 12 12l8.5-4.5"/><path d="M12 12v9"/>'
  };
  function icon(name, size) {
    var s = size || 22;
    var tpl = document.createElement('template');
    tpl.innerHTML = '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
    return tpl.content.firstElementChild;
  }

  // ---------------------------------------------------------------- fetch + helpers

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

  function sessionSet(persona) {
    if (NB.session) { return Promise.resolve().then(function () { return NB.session(persona); }); }
    return api('/api/session', { method: 'POST', body: { persona: persona } });
  }
  function sessionGet() { return api('/api/session'); }

  function applyNoMotion() {
    var on = new URLSearchParams(location.search).get('nomotion') === '1';
    if (on) document.documentElement.classList.add('nomotion');
    if (NB.applyNoMotion) { try { NB.applyNoMotion(); } catch (e) { /* ignore */ } }
    return on;
  }

  function money(n) {
    if (NB.money) { try { return NB.money(n); } catch (e) { /* fall through */ } }
    return 'Tk ' + Number(n || 0).toLocaleString('en-US');
  }

  function normList(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.deliveries)) return data.deliveries;
    return [];
  }

  // ---------------------------------------------------------------- state

  var state = {
    loggedIn: false,
    nomotion: false,
    deliveries: [],   // enriched active deliveries, last fetch
    doneRows: []       // completed this session (server no longer returns them)
  };

  // ---------------------------------------------------------------- routing

  function currentRoute() {
    var p = new URLSearchParams(location.search);
    return {
      screen: p.get('screen') || 'deliveries',
      step: p.get('step'),
      nomotion: p.get('nomotion') === '1'
    };
  }
  function buildUrl(screen, params) {
    var p = new URLSearchParams();
    p.set('screen', screen);
    if (params && params.step != null) p.set('step', params.step);
    if (state.nomotion) p.set('nomotion', '1');
    return location.pathname + '?' + p.toString();
  }
  function navigate(screen, params, replace) {
    var url = buildUrl(screen, params);
    var st = { _rd: true, screen: screen, params: params || null };
    if (replace) history.replaceState(st, '', url); else history.pushState(st, '', url);
    render();
  }
  function goBack(fallback) {
    if (window.history.state && window.history.state._rd) history.back();
    else navigate(fallback || 'deliveries', null, true);
  }

  // ---------------------------------------------------------------- shared UI bits

  function header(titleBn, titleEn, opts) {
    opts = opts || {};
    var hd = el('div', { class: 'rd-hd' });
    if (opts.back !== false) {
      hd.appendChild(el('button', {
        class: 'rd-iconbtn', 'data-testid': opts.backTestid || 'rider-back', 'aria-label': 'Back',
        onClick: function () { goBack(opts.backTo); }
      }, icon('arrow-left', 24)));
    }
    var t = el('div', { style: 'flex:1;min-width:0' });
    t.appendChild(el('div', { class: 'rd-hd-title rd-bn', text: titleBn }));
    if (titleEn) t.appendChild(el('div', { class: 'rd-hd-sub', text: titleEn }));
    hd.appendChild(t);
    if (opts.right) hd.appendChild(opts.right);
    return hd;
  }

  function mount(node) {
    var app = document.getElementById('rd-app');
    app.innerHTML = '';
    app.appendChild(node);
    var body = node.querySelector('.rd-body');
    if (body) body.scrollTop = 0;
  }
  function screenRoot() { return el('div', { class: 'rd-screen rd-screen-anim' }); }
  function loadingNode() { return el('div', { class: 'rd-loading', text: 'Loading...' }); }
  function errNode(msg) { return el('div', { class: 'rd-err', text: msg }); }

  // ---------------------------------------------------------------- login

  function screenLogin() {
    var root = screenRoot();
    var wrap = el('div', { class: 'rd-login' });

    var brand = el('div', { class: 'rd-login-brand' });
    var wm = el('div', { class: 'rd-wordmark' });
    wm.appendChild(icon('bike', 30));
    wm.appendChild(document.createTextNode('NittoBazar Rider'));
    brand.appendChild(wm);
    brand.appendChild(el('div', { class: 'rd-login-tag rd-bn', text: 'অর্ডার ডেলিভারি করুন' }));
    wrap.appendChild(brand);

    var form = el('div', { class: 'rd-login-form' });
    form.appendChild(el('div', { class: 'rd-field' }, [
      el('label', { text: 'ফোন নম্বর', class: 'rd-bn' }),
      el('input', { type: 'tel', value: '01822-900300', 'data-testid': 'login-phone', readonly: 'readonly' })
    ]));
    form.appendChild(el('div', { class: 'rd-field' }, [
      el('label', { text: 'পাসওয়ার্ড', class: 'rd-bn' }),
      el('input', { type: 'password', value: 'demopass1', 'data-testid': 'login-password', readonly: 'readonly' })
    ]));

    var btn = el('button', { class: 'rd-btn rd-btn-primary rd-btn-block rd-btn-stack', 'data-testid': 'login-enter' }, [
      el('span', { class: 'rd-bn', text: 'লগ ইন করুন' }),
      el('span', { class: 'rd-btn-sub', text: 'Log in' })
    ]);
    btn.addEventListener('click', function () {
      btn.disabled = true;
      sessionSet('rider').then(function () {
        state.loggedIn = true;
        var r = currentRoute();
        navigate(r.screen && r.screen !== 'login' ? r.screen : 'deliveries', { step: r.step }, true);
      }).catch(function () {
        // Even if the session call fails (server not up), reveal the app for the visual demo.
        state.loggedIn = true;
        navigate('deliveries', null, true);
      });
    });
    form.appendChild(btn);
    form.appendChild(el('div', { class: 'rd-login-cap', text: 'Demo login, credentials pre-filled' }));
    wrap.appendChild(form);

    wrap.appendChild(el('button', {
      class: 'rd-login-onboard-link', 'data-testid': 'rider-login-onboarding-link',
      onClick: function () { navigate('onboarding', { step: 1 }); }
    }, [document.createTextNode('নতুন রাইডার? নিবন্ধন প্রক্রিয়া দেখুন')]));

    root.appendChild(wrap);
    return root;
  }

  // ---------------------------------------------------------------- deliveries

  var STATE_META = {
    assigned: { pc: 'var(--nb-status-transit)', bn: 'নির্ধারিত', en: 'Assigned' },
    picked_up: { pc: 'var(--nb-status-accepted)', bn: 'পিকআপ হয়েছে', en: 'Picked up' }
  };
  function statePill(status) {
    var m = STATE_META[status] || { pc: 'var(--nb-grey)', bn: status || '', en: status || '' };
    return el('span', { class: 'rd-pill', style: '--pc:' + m.pc }, [
      el('span', { class: 'rd-bn', text: m.bn }), document.createTextNode(' · ' + m.en)
    ]);
  }

  function screenDeliveries() {
    var root = screenRoot();

    var topbar = el('div', { class: 'rd-topbar' });
    var wm = el('div', { class: 'rd-wordmark' });
    wm.appendChild(icon('bike', 22));
    wm.appendChild(document.createTextNode('NittoBazar Rider'));
    topbar.appendChild(wm);
    topbar.appendChild(el('button', {
      class: 'rd-navlink', 'data-testid': 'rider-nav-onboarding',
      onClick: function () { navigate('onboarding', { step: 1 }); }
    }, [icon('file-text', 17), el('span', { class: 'rd-bn', text: 'নিবন্ধন তথ্য' })]));
    root.appendChild(topbar);

    var body = el('div', { class: 'rd-body' });
    root.appendChild(body);

    loadDeliveries(body);
    return root;
  }

  function loadDeliveries(body) {
    body.innerHTML = '';
    body.appendChild(loadingNode());
    api('/api/rider/deliveries?active=1').then(function (data) {
      var list = normList(data);
      return Promise.all(list.map(enrichDelivery));
    }).then(function (enriched) {
      state.deliveries = enriched;
      paintDeliveries(body);
    }).catch(function (e) {
      body.innerHTML = '';
      body.appendChild(errNode('Could not load deliveries. ' + (e.message || '')));
    });
  }

  // Enrich one base delivery row (delivery_id, order_id, attempt_no, order_status,
  // item_total, payment_method, postcode, seller_name) with the drop area from the
  // buyer's saved address, the exact COD collection amount and the pickup seller's
  // city. Every enrichment step degrades to the base fields on failure.
  function enrichDelivery(d) {
    d.collect_amount = d.item_total + 60;
    d.drop_area = null;
    d.drop_city = null;
    d.pickup_city = null;
    return api('/api/orders/' + encodeURIComponent(d.order_id)).then(function (resp) {
      var order = resp.order || {};
      var payment = resp.payment || null;
      var items = resp.items || [];
      var meta = null;
      try { meta = order.meta ? JSON.parse(order.meta) : null; } catch (e) { meta = null; }
      var addr = meta && meta.address ? meta.address : null;
      if (addr && addr.area) d.drop_area = addr.area;
      if (addr && addr.city) d.drop_city = addr.city;
      if (payment && payment.amount != null) d.collect_amount = payment.amount;
      if (order.seller_name) d.seller_name = order.seller_name;
      var firstProductId = items.length ? items[0].product_id : null;
      if (firstProductId == null) return d;
      return api('/api/products/' + encodeURIComponent(firstProductId)).then(function (presp) {
        var p = presp.product || presp;
        if (p && p.seller_city) d.pickup_city = p.seller_city;
        return d;
      }).catch(function () { return d; });
    }).catch(function () { return d; });
  }

  function paintDeliveries(body) {
    body.innerHTML = '';
    if (!state.deliveries.length && !state.doneRows.length) {
      body.appendChild(el('div', { class: 'rd-empty' }, [
        icon('bike', 48),
        el('p', { class: 'rd-bn', text: 'কোনো ডেলিভারি নেই' }),
        el('p', { class: 'rd-empty-en', text: 'No deliveries assigned right now' })
      ]));
      return;
    }
    if (state.deliveries.length) {
      var listEl = el('div', { class: 'rd-list' });
      state.deliveries.forEach(function (d) { listEl.appendChild(deliveryCard(d, body)); });
      body.appendChild(listEl);
    }
    if (state.doneRows.length) {
      body.appendChild(el('div', { class: 'rd-section-label', style: 'margin-top:16px', text: 'Completed today' }));
      var doneList = el('div', { class: 'rd-list' });
      state.doneRows.slice().reverse().forEach(function (row) { doneList.appendChild(doneRow(row)); });
      body.appendChild(doneList);
    }
  }

  function stopRow(iconName, labelBn, labelEn, valueText, subText) {
    var main = el('div', { class: 'rd-stop-main' }, [
      el('div', { class: 'rd-stop-label' }, [el('span', { class: 'rd-bn', text: labelBn }), document.createTextNode(' · ' + labelEn)]),
      el('div', { class: 'rd-stop-value', text: valueText })
    ]);
    if (subText) main.appendChild(el('div', { class: 'rd-stop-sub', text: subText }));
    return el('div', { class: 'rd-stop' }, [
      el('div', { class: 'rd-stop-icon' }, icon(iconName, 18)),
      main
    ]);
  }

  function deliveryCard(d, body) {
    var card = el('div', { class: 'rd-card', 'data-testid': 'rider-delivery-card-' + d.delivery_id });

    card.appendChild(el('div', { class: 'rd-card-hd' }, [
      el('div', { class: 'rd-card-oid', text: '#' + d.order_id }),
      statePill(d.order_status)
    ]));

    var pickupValue = d.seller_name || 'Seller';
    var pickupSub = d.pickup_city || null;
    card.appendChild(stopRow('store', 'পিকআপ', 'Pickup', pickupValue, pickupSub));

    var dropValue = d.drop_area || (d.postcode ? ('Postcode ' + d.postcode) : 'Area not specified');
    var dropSub = d.drop_city || null;
    card.appendChild(stopRow('map-pin', 'গন্তব্য', 'Drop', dropValue, dropSub));

    if (d.payment_method === 'cod') {
      card.appendChild(el('div', { class: 'rd-pay-block' }, [
        el('span', { class: 'rd-pay-icon' }, icon('banknote', 24)),
        el('div', { class: 'rd-pay-main' }, [
          el('div', { class: 'rd-cod-amount' }, [document.createTextNode(money(d.collect_amount) + ' '), el('span', { class: 'rd-bn', text: 'নগদ নিন' })]),
          el('div', { class: 'rd-cod-sub', text: 'Collect cash on delivery' })
        ])
      ]));
    } else {
      card.appendChild(el('div', { class: 'rd-pay-block' }, [
        el('span', { class: 'rd-pay-icon' }, icon('card', 24)),
        el('div', { class: 'rd-pay-main' }, [
          el('div', { class: 'rd-prepaid-label rd-bn', text: 'প্রিপেইড' }),
          el('div', { class: 'rd-prepaid-sub', text: 'Prepaid, no cash to collect' })
        ])
      ]));
    }

    var actionHost = el('div', { class: 'rd-card-action' });
    card.appendChild(actionHost);
    paintAction(d, actionHost, body);

    return card;
  }

  function paintAction(d, actionHost, body) {
    actionHost.innerHTML = '';
    var btn;
    if (d.order_status === 'assigned') {
      btn = el('button', { class: 'rd-btn rd-btn-primary rd-btn-block rd-btn-stack', 'data-testid': 'rider-pickup-' + d.delivery_id }, [
        el('span', { class: 'rd-bn', text: 'পিকআপ করেছি' }),
        el('span', { class: 'rd-btn-sub', text: 'Picked up' })
      ]);
      btn.addEventListener('click', function () { runAction(d, btn, actionHost, body, 'pickup'); });
    } else {
      btn = el('button', { class: 'rd-btn rd-btn-primary rd-btn-block rd-btn-stack', 'data-testid': 'rider-deliver-' + d.delivery_id }, [
        el('span', { class: 'rd-bn', text: 'ডেলিভারি সম্পন্ন' }),
        el('span', { class: 'rd-btn-sub', text: 'Delivered' })
      ]);
      btn.addEventListener('click', function () { runAction(d, btn, actionHost, body, 'deliver'); });
    }
    actionHost.appendChild(btn);
  }

  function runAction(d, btn, actionHost, body, action) {
    btn.disabled = true;
    var existingErr = actionHost.querySelector('.rd-card-err');
    if (existingErr) existingErr.remove();
    api('/api/rider/deliveries/' + encodeURIComponent(d.delivery_id) + '/' + action, { method: 'POST' }).then(function (resp) {
      if (action === 'deliver') {
        var order = (resp && resp.order) || {};
        state.doneRows.push({
          order_id: d.order_id,
          collect_amount: d.collect_amount,
          payment_method: order.payment_method || d.payment_method
        });
      }
      // Post then refetch: always trust fresh server state, no optimistic UI.
      loadDeliveries(body);
    }).catch(function (e) {
      btn.disabled = false;
      actionHost.appendChild(errNode((e && e.error === 'invalid_transition')
        ? 'This delivery already moved on. Refreshing.'
        : 'Could not update the delivery. ' + (e.message || '')));
      if (e && (e.error === 'invalid_transition' || e.status === 403)) loadDeliveries(body);
    });
  }

  function doneRow(row) {
    var sub = row.payment_method === 'cod'
      ? ('Cash collected: ' + money(row.collect_amount))
      : 'Prepaid order';
    return el('div', { class: 'rd-done-row', 'data-testid': 'rider-done-row-' + row.order_id }, [
      el('span', { class: 'rd-done-check' }, icon('check', 17)),
      el('div', { class: 'rd-done-main' }, [
        el('div', { class: 'rd-done-oid' }, [document.createTextNode('#' + row.order_id + ' '), el('span', { class: 'rd-bn', text: 'ডেলিভারড' })]),
        el('div', { class: 'rd-done-sub', text: sub })
      ])
    ]);
  }

  // ---------------------------------------------------------------- onboarding (P4 prop)

  var ONBOARD_STEPS = [
    {
      icon: 'building',
      bn: 'মিরপুর ফিল্ড অফিসে যান',
      en: 'Visit the Mirpur field office',
      bodyBn: 'রবিবার থেকে বৃহস্পতিবার, সকাল ১০টা থেকে বিকাল ৪টা। মূল কাগজপত্র সঙ্গে আনতে হবে, ফটোকপি গ্রহণযোগ্য নয়।',
      bodyEn: 'Sunday to Thursday, 10am to 4pm. Bring original documents, photocopies are not accepted.'
    },
    {
      icon: 'clipboard-check',
      bn: 'ডকুমেন্ট চেকলিস্ট',
      en: 'Documents checklist',
      bodyBn: 'আবেদনের সময় নিচের কাগজপত্র সঙ্গে আনুন।',
      bodyEn: 'Bring these documents to the office.',
      checklist: [
        { bn: 'জাতীয় পরিচয়পত্র, এনআইডি', en: 'National ID (NID)' },
        { bn: 'ড্রাইভিং লাইসেন্স', en: 'Driving licence' },
        { bn: 'পাসপোর্ট সাইজ ছবি, ২ কপি', en: '2 passport size photos' },
        { bn: 'ইউটিলিটি বিলের কপি', en: 'Utility bill copy' },
        { bn: 'জামিনদারের এনআইডি ফটোকপি', en: 'Guarantor’s NID photocopy' }
      ]
    },
    {
      icon: 'file-text',
      bn: 'কাগজের ফর্ম',
      en: 'Paper form',
      bodyBn: 'ফর্মটি হাতে পূরণ করে অফিসে জমা দিতে হবে।',
      bodyEn: 'The form is filled by hand and submitted at the office.',
      paper: true
    },
    {
      icon: 'clock',
      bn: 'যাচাইকরণ',
      en: 'Verification',
      bodyBn: 'আপনার ডকুমেন্ট ৫ থেকে ৭ কার্যদিবসের মধ্যে যাচাই করা হবে।',
      bodyEn: 'Your documents will be checked within 5 to 7 working days.'
    },
    {
      icon: 'users',
      bn: 'প্রশিক্ষণ',
      en: 'Training',
      bodyBn: 'ডাকা হলে ফিল্ড অফিসে অর্ধদিনের প্রশিক্ষণ সেশনে যোগ দিতে হবে।',
      bodyEn: 'Attend a half day training session at the field office when called.'
    }
  ];

  function pf(labelBn, labelEn, wide, digits) {
    var f = el('div', { class: 'rd-paper-field' + (wide ? ' is-wide' : '') });
    f.appendChild(el('div', { class: 'rd-paper-label' }, [
      el('span', { class: 'rd-paper-label-bn', text: labelBn }), document.createTextNode(' ' + labelEn)
    ]));
    if (digits) {
      var row = el('div', { class: 'rd-paper-digits' });
      for (var i = 0; i < digits; i++) row.appendChild(el('span', { class: 'rd-paper-digit' }));
      f.appendChild(row);
    } else {
      f.appendChild(el('div', { class: 'rd-paper-blank' }));
    }
    return f;
  }
  function pfCheckGroup(labelBn, labelEn, options) {
    var f = el('div', { class: 'rd-paper-field is-wide' });
    f.appendChild(el('div', { class: 'rd-paper-label' }, [
      el('span', { class: 'rd-paper-label-bn', text: labelBn }), document.createTextNode(' ' + labelEn)
    ]));
    var row = el('div', { class: 'rd-paper-check-row' });
    options.forEach(function (o) {
      row.appendChild(el('span', { class: 'rd-paper-check-opt' }, [el('span', { class: 'rd-paper-check-box' }), document.createTextNode(o)]));
    });
    f.appendChild(row);
    return f;
  }

  function paperFormMock() {
    var wrap = el('div', { class: 'rd-paper' });
    wrap.appendChild(el('div', { class: 'rd-paper-hd' }, [
      el('div', { class: 'rd-paper-title-bn', text: 'রাইডার নিবন্ধন ফর্ম' }),
      el('div', { class: 'rd-paper-title-en', text: 'Rider registration form, NittoBazar field office' })
    ]));

    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('নাম', 'Applicant name', true)]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('পিতার নাম', 'Father’s name'), pf('মাতার নাম', 'Mother’s name')]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('জন্ম তারিখ', 'DOB, DD MM YYYY', false, 8), pf('রক্তের গ্রুপ', 'Blood group')]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('জাতীয় পরিচয়পত্র নম্বর', 'NID number', true, 17)]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('বর্তমান ঠিকানা', 'Present address', true)]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('স্থায়ী ঠিকানা', 'Permanent address', true)]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('মোবাইল নম্বর', 'Phone', false, 11), pf('জরুরি যোগাযোগ', 'Emergency contact', false, 11)]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pfCheckGroup('যানবাহনের ধরন', 'Vehicle type', ['মোটরসাইকেল / Motorcycle', 'বাইসাইকেল / Bicycle'])]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('গাড়ির নিবন্ধন নম্বর', 'Vehicle registration no'), pf('লাইসেন্স নম্বর', 'Licence number')]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('জামিনদারের নাম', 'Guarantor name'), pf('জামিনদারের এনআইডি', 'Guarantor NID')]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('জামিনদারের মোবাইল', 'Guarantor phone'), pf('সম্পর্ক', 'Relation')]));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [pf('ব্যাংক হিসাব নম্বর', 'Bank account no'), pf('ব্যাংক ও শাখা', 'Bank and branch')]));

    var photoField = el('div', { class: 'rd-paper-field' });
    photoField.appendChild(el('div', { class: 'rd-paper-label' }, [el('span', { class: 'rd-paper-label-bn', text: 'ছবি' }), document.createTextNode(' Photo')]));
    photoField.appendChild(el('div', { class: 'rd-paper-photobox', text: '2x2' }));
    var sigField = el('div', { class: 'rd-paper-field' });
    sigField.appendChild(el('div', { class: 'rd-paper-label' }, [el('span', { class: 'rd-paper-label-bn', text: 'স্বাক্ষর' }), document.createTextNode(' Signature')]));
    sigField.appendChild(el('div', { class: 'rd-paper-blank' }));
    wrap.appendChild(el('div', { class: 'rd-paper-row' }, [photoField, sigField, pf('তারিখ', 'Date', false, 8)]));

    var office = el('div', { class: 'rd-paper-office' });
    office.appendChild(el('div', { class: 'rd-paper-title-en', text: 'For office use only' }));
    office.appendChild(el('div', { class: 'rd-paper-row' }, [pf('যাচাইকারী', 'Verified by'), pf('অনুমোদনকারী', 'Approved by')]));
    office.appendChild(el('div', { class: 'rd-paper-row' }, [pf('তারিখ', 'Date', false, 8), pf('সিল', 'Office stamp')]));
    wrap.appendChild(office);

    return wrap;
  }

  function screenOnboarding(stepParam) {
    var step = Math.min(5, Math.max(1, parseInt(stepParam, 10) || 1));
    var root = screenRoot();
    root.appendChild(header('নতুন রাইডার নিবন্ধন', 'New rider registration', {
      backTo: 'deliveries', backTestid: 'rider-onboarding-close'
    }));

    var body = el('div', { class: 'rd-body' });

    var stepsWrap = el('div', { class: 'rd-steps' });
    for (var i = 1; i <= 5; i++) stepsWrap.appendChild(el('span', { class: 'rd-step-seg' + (i <= step ? ' is-done' : '') }));
    body.appendChild(stepsWrap);
    body.appendChild(el('div', { class: 'rd-step-count', text: 'ধাপ ' + step + ' এর ৫  Step ' + step + ' of 5' }));

    var data = ONBOARD_STEPS[step - 1];
    var panel = el('div', { class: 'rd-step-panel' });
    panel.appendChild(el('div', { class: 'rd-step-icon' }, icon(data.icon, 28)));
    panel.appendChild(el('div', { class: 'rd-step-title-bn rd-bn', text: data.bn }));
    panel.appendChild(el('div', { class: 'rd-step-title-en', text: data.en }));
    panel.appendChild(el('p', { class: 'rd-step-body-bn rd-bn', text: data.bodyBn }));
    panel.appendChild(el('p', { class: 'rd-step-body-en', text: data.bodyEn }));

    if (data.checklist) {
      var list = el('div', { class: 'rd-checklist' });
      data.checklist.forEach(function (item) {
        list.appendChild(el('div', { class: 'rd-check-row' }, [
          el('span', { class: 'rd-check-box' }),
          el('div', { class: 'rd-check-text' }, [
            el('div', { class: 'rd-check-bn rd-bn', text: item.bn }),
            el('div', { class: 'rd-check-en', text: item.en })
          ])
        ]));
      });
      panel.appendChild(list);
    }

    if (data.paper) panel.appendChild(paperFormMock());

    body.appendChild(panel);
    root.appendChild(body);

    var isLast = step === 5;
    var backBtn = el('button', {
      class: 'rd-btn rd-btn-ghost', 'data-testid': 'rider-onboarding-back',
      disabled: step === 1 ? 'disabled' : null
    }, [el('span', { class: 'rd-bn', text: 'পেছনে' }), el('span', { class: 'rd-btn-sub', text: 'Back' })]);
    backBtn.addEventListener('click', function () { if (step > 1) navigate('onboarding', { step: step - 1 }); });

    var nextBtn = el('button', { class: 'rd-btn rd-btn-primary', 'data-testid': 'rider-onboarding-next' }, [
      el('span', { class: 'rd-bn', text: isLast ? 'সম্পন্ন' : 'পরবর্তী' }),
      el('span', { class: 'rd-btn-sub', text: isLast ? 'Done' : 'Next' })
    ]);
    nextBtn.addEventListener('click', function () {
      if (isLast) navigate('deliveries', null, true);
      else navigate('onboarding', { step: step + 1 });
    });

    root.appendChild(el('div', { class: 'rd-foot rd-foot-split' }, [backBtn, nextBtn]));
    return root;
  }

  // ---------------------------------------------------------------- render dispatch

  function errorScreen(e) {
    var root = screenRoot();
    root.appendChild(header('ত্রুটি', 'Error', { backTo: 'deliveries' }));
    root.appendChild(el('div', { class: 'rd-body' }, errNode((e && e.message) || 'Something went wrong.')));
    return root;
  }

  function render() {
    var r = currentRoute();
    if (r.nomotion) state.nomotion = true;
    try {
      if (r.screen === 'onboarding') { mount(screenOnboarding(r.step)); return; }
      if (!state.loggedIn) { mount(screenLogin()); return; }
      switch (r.screen) {
        case 'deliveries': mount(screenDeliveries()); break;
        default: mount(screenDeliveries());
      }
    } catch (e) { mount(errorScreen(e)); }
  }

  window.addEventListener('popstate', function () { render(); });

  // ---------------------------------------------------------------- init

  function init() {
    state.nomotion = applyNoMotion();
    sessionGet().then(function (s) {
      var persona = s && (s.persona || (s.session && s.session.persona));
      if (persona === 'rider') state.loggedIn = true;
      render();
    }).catch(function () { render(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
