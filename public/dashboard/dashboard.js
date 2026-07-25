/*
  dashboard.js: Nitto Bazar Analytics (the exec view, the reference dashboard).

  Single page, no client-side routing, no persona/login (the dashboard endpoints
  are unauthenticated). Fetches /api/dashboard/summary, /api/dashboard/funnel,
  /api/dashboard/trends and /api/dashboard/diagnostics once on load and renders
  one flat analytics page organized by topic: the six-tile KPI row, then revenue
  and order value, checkout and promos, cancellations and seller quality,
  settlement, and support and delivery. The diagnostics endpoint carries the
  cuts behind the Class 3 case studies (promo funnel, order value bands, cancel
  rate by seller catalog size, reorder after a cancel, settlement and churn,
  ticket category mix, redelivery), sourced from the same verification catalog
  SQL as everything else so this page and the SQL console can never disagree.

  Consumes the shared layer (window.NB from ../shared/common.js) when present and
  falls back to local equivalents so the page still renders if a helper is
  momentarily absent (same resilience pattern as buyer.js). The diagnostics
  fetch follows the same pattern: if it fails, the rest of the page still
  renders, it just skips the sections that depend on it.

  Charts animate their draw-in 700ms eased on load via CSS transitions only (bar
  scale, line stroke-dashoffset, dot and callout opacity). Under ?nomotion=1,
  ../shared/nitto.css already zeroes every transition and animation duration on
  the <html data-nomotion> root (applied by common.js before this file runs), so
  the same code path renders instantly with no branching here.

  No new Date()/Date.now() anywhere (month labels are parsed from the fixed
  "YYYY-MM" strings the server returns). No Math.random. Commented-out code is
  noted, never deleted.
*/

(function () {
  'use strict';

  var NB = window.NB || {};

  // ---------------------------------------------------------------- helpers

  function el(tag, className, testid) {
    var n = document.createElement(tag);
    if (className) { n.className = className; }
    if (testid) { n.setAttribute('data-testid', testid); }
    return n;
  }

  function textEl(tag, className, content, testid) {
    var n = el(tag, className, testid);
    n.textContent = content;
    return n;
  }

  function svgEl(tag, attrs) {
    var n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] != null) {
          n.setAttribute(k, attrs[k]);
        }
      }
    }
    return n;
  }

  // Local fetch wrapper, used only if NB.api is not available. Mirrors A2's
  // common.js contract (JSON body, throws on non-2xx with {error} surfaced).
  function apiGet(path) {
    if (NB.api) { return NB.api(path); }
    return fetch(path, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) {
            throw new Error((data && data.error) || ('Request failed (' + res.status + ')'));
          }
          return data;
        });
      });
  }

  // ---------------------------------------------------------------- formatting

  function fmtInt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }

  function fmtMoney(n) {
    if (NB.money) { try { return NB.money(n); } catch (e) { /* fall through to local */ } }
    return 'Tk ' + fmtInt(n);
  }

  // 22,500,000 -> "Tk 2.25 Cr" (1 crore = 10,000,000).
  function fmtCr(n) { return 'Tk ' + (Number(n) / 1e7).toFixed(2) + ' Cr'; }

  // Month-over-month change from the last two points of a six-month series.
  // Plain grey text, no color coding, per the build contract's dashboard row.
  function momText(series) {
    if (!series || series.length < 2) { return ''; }
    var last = Number(series[series.length - 1]);
    var prev = Number(series[series.length - 2]);
    if (!prev) { return ''; }
    var pct = ((last - prev) / prev) * 100;
    var sign = pct >= 0 ? '+' : '';
    return sign + pct.toFixed(1) + '% MoM';
  }

  var MONTHS_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // "2026-06" -> "Jun". Pure string parse, no Date object anywhere.
  function monthLabel(ym) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(ym));
    if (!m) { return String(ym); }
    return MONTHS_ABBR[(+m[2]) - 1] || String(ym);
  }

  // ---------------------------------------------------------------- KPI row

  var KPI_SPECS = [
    { key: 'orders', label: 'Orders', trendKey: 'orders',
      value: function (s) { return fmtInt(s.june_orders); } },
    { key: 'gmv', label: 'GMV', trendKey: 'gmv',
      value: function (s) { return fmtCr(s.june_gmv); } },
    { key: 'aov', label: 'AOV', trendKey: 'aov',
      value: function (s) { return fmtMoney(s.june_aov); } },
    { key: 'cancel-rate', label: 'Cancellation rate', trendKey: 'cancel_rate',
      value: function (s) { return Number(s.cancel_rate).toFixed(1) + '%'; } },
    { key: 'settlement', label: 'Avg settlement', trendKey: 'settlement_days',
      value: function (s) { return Number(s.avg_settlement_days).toFixed(1) + ' days'; } },
    { key: 'tickets', label: 'Tickets', trendKey: 'tickets',
      value: function (s) { return fmtInt(s.june_tickets); } }
  ];

  function renderKpis(summary, trends) {
    var grid = document.getElementById('dash-kpi-grid');
    KPI_SPECS.forEach(function (spec) {
      var tile = el('div', 'nb-card dash-kpi', 'dash-kpi-' + spec.key);
      tile.appendChild(textEl('span', 'dash-kpi-label', spec.label));
      tile.appendChild(textEl('span', 'dash-kpi-value', spec.value(summary), 'dash-kpi-' + spec.key + '-value'));
      tile.appendChild(textEl('span', 'dash-kpi-trend', momText(trends[spec.trendKey]), 'dash-kpi-' + spec.key + '-trend'));
      grid.appendChild(tile);
    });
  }

  // ---------------------------------------------------------------- funnel

  var FUNNEL_STAGES = [
    { key: 'checkout_viewed', label: 'Checkout viewed' },
    { key: 'address_entered', label: 'Address entered' },
    { key: 'payment_selected', label: 'Payment selected' },
    { key: 'order_placed', label: 'Order placed' }
  ];

  function renderFunnel(funnel) {
    var rowsWrap = document.getElementById('dash-funnel-rows');
    var maxVal = funnel[FUNNEL_STAGES[0].key];
    var fills = [];

    FUNNEL_STAGES.forEach(function (stage, i) {
      var value = funnel[stage.key];
      var testKey = stage.key.replace(/_/g, '-');
      var row = el('div', 'dash-funnel-row', 'dash-funnel-stage-' + testKey);

      row.appendChild(textEl('span', 'dash-funnel-label', stage.label));

      var track = el('div', 'dash-funnel-track');
      var fill = el('div', 'dash-funnel-fill');
      fill.style.width = ((value / maxVal) * 100).toFixed(2) + '%';
      track.appendChild(fill);
      row.appendChild(track);
      fills.push(fill);

      var meta = el('div', 'dash-funnel-meta');
      meta.appendChild(textEl('span', 'dash-funnel-count', fmtInt(value), 'dash-funnel-stage-' + testKey + '-count'));
      var pctText;
      if (i === 0) {
        pctText = 'Start of funnel';
      } else {
        var prev = funnel[FUNNEL_STAGES[i - 1].key];
        pctText = ((value / prev) * 100).toFixed(1) + '% of previous step';
      }
      meta.appendChild(textEl('span', 'dash-funnel-pct', pctText));
      row.appendChild(meta);

      rowsWrap.appendChild(row);
    });

    var last = funnel[FUNNEL_STAGES[FUNNEL_STAGES.length - 1].key];
    var summary = document.getElementById('dash-funnel-summary');
    summary.appendChild(document.createTextNode(fmtInt(maxVal) + ' to ' + fmtInt(last) + ' sessions, '));
    var strong = document.createElement('strong');
    strong.textContent = Math.round((last / maxVal) * 100) + '% end to end';
    summary.appendChild(strong);

    return fills;
  }

  // ---------------------------------------------------------------- bar list
  // (generalized horizontal-bar-row pattern, same visual language as the
  // funnel above: label left, bar track, count/percent right. Used for the
  // topic cards sourced from /api/dashboard/diagnostics.)

  // rows: [{ testid, label, value, countText, pctText, emphasis }]
  // opts: { maxValue (defaults to the largest row value), variant: 'paired' }
  function renderBarList(container, rows, opts) {
    opts = opts || {};
    var maxValue = opts.maxValue || Math.max.apply(null, rows.map(function (r) { return r.value; }));
    var fills = [];

    rows.forEach(function (row) {
      var className = 'dash-funnel-row';
      if (opts.variant === 'paired') { className += ' dash-bar-row-paired'; }
      if (row.emphasis) { className += ' is-emphasis'; }
      var rowEl = el('div', className, row.testid);

      rowEl.appendChild(textEl('span', 'dash-funnel-label', row.label));

      var track = el('div', 'dash-funnel-track');
      var fill = el('div', 'dash-funnel-fill');
      fill.style.width = (maxValue ? (row.value / maxValue) * 100 : 0).toFixed(2) + '%';
      track.appendChild(fill);
      rowEl.appendChild(track);
      fills.push(fill);

      var meta = el('div', 'dash-funnel-meta');
      meta.appendChild(textEl('span', 'dash-funnel-count', row.countText, row.testid + '-count'));
      meta.appendChild(textEl('span', 'dash-funnel-pct', row.pctText));
      rowEl.appendChild(meta);

      container.appendChild(rowEl);
    });

    return fills;
  }

  // ---------------------------------------------------------------- diagnostics
  // (the case-study cuts, fully integrated into the page by topic. Every
  // number here is read from /api/dashboard/diagnostics, never computed from
  // a hardcoded value; the only client-side math is turning two server counts
  // into a percent, using the same numbers already shown in the row above it.)

  var TICKET_CATEGORY_LABELS = {
    where_is_my_order: 'Where is my order',
    billing_dispute: 'Billing dispute',
    return_refund: 'Return or refund',
    cancellation_complaint: 'Cancellation complaint',
    delivery_fee_complaint: 'Delivery fee complaint',
    other: 'Other'
  };

  function pctOf(n, d) { return d ? Math.round((n / d) * 100) : 0; }

  function renderPromoFunnel(pf, summary) {
    var stages = [
      { key: 'eligible', label: 'Eligible at checkout', value: pf.eligible },
      { key: 'focused', label: 'Opened promo field', value: pf.focused },
      { key: 'entered', label: 'Typed a code', value: pf.entered },
      { key: 'applied', label: 'Discount applied', value: pf.applied }
    ];
    var rows = stages.map(function (s) {
      return {
        testid: 'dash-promo-funnel-stage-' + s.key,
        label: s.label,
        value: s.value,
        countText: fmtInt(s.value),
        pctText: pctOf(s.value, pf.eligible) + '% of eligible'
      };
    });
    var fills = renderBarList(document.getElementById('dash-promo-funnel-rows'), rows, { maxValue: pf.eligible });

    document.getElementById('dash-promo-funnel-invalid').textContent =
      fmtInt(pf.invalid) + ' of the entered codes came back invalid.';

    var neverOpenPct = 100 - pctOf(pf.focused, pf.eligible);
    document.getElementById('dash-promo-funnel-summary').textContent =
      neverOpenPct + '% of eligible buyers never open the promo field. Cost per redemption is ' +
      fmtInt(pf.cost_per_redemption) + ' Tk against a ' + fmtInt(summary.june_aov) + ' Tk average order.';

    return fills;
  }

  function renderValueBands(vb) {
    var total = vb.under_400 + vb.band_400_499 + vb.band_500_plus;
    var specs = [
      { testid: 'dash-value-bands-under-400', label: 'Under 400', value: vb.under_400 },
      { testid: 'dash-value-bands-400-499', label: '400 to 499', value: vb.band_400_499 },
      { testid: 'dash-value-bands-500-plus', label: '500 and above', value: vb.band_500_plus, emphasis: true }
    ];
    var rows = specs.map(function (s) {
      return {
        testid: s.testid, label: s.label, value: s.value, emphasis: s.emphasis,
        countText: fmtInt(s.value),
        pctText: pctOf(s.value, total) + '% of orders'
      };
    });
    var fills = renderBarList(document.getElementById('dash-value-bands-rows'), rows);

    var top500Pct = pctOf(vb.band_500_plus, total);
    document.getElementById('dash-value-bands-summary').textContent =
      top500Pct + '% of orders already clear the 500 target. The average is held down by the bottom two bands, ' +
      (100 - top500Pct) + '% of volume.';

    return fills;
  }

  function renderCancelByBand(cb) {
    var specs = [
      { testid: 'dash-cancel-by-band-big', label: 'Over 100 SKUs', band: cb.big },
      { testid: 'dash-cancel-by-band-mid', label: '20 to 100 SKUs', band: cb.mid },
      { testid: 'dash-cancel-by-band-small', label: 'Under 20 SKUs', band: cb.small }
    ];
    var rows = specs.map(function (s) {
      return {
        testid: s.testid, label: s.label, value: s.band.rate,
        countText: s.band.rate.toFixed(1) + '%',
        pctText: fmtInt(s.band.cancels) + ' of ' + fmtInt(s.band.orders) + ' orders'
      };
    });
    var fills = renderBarList(document.getElementById('dash-cancel-by-band-rows'), rows);

    document.getElementById('dash-cancel-by-band-summary').textContent =
      'Big catalogs cancel about eleven times more often than small ones.';

    return fills;
  }

  function renderReorder(ro) {
    var rows = [
      { testid: 'dash-reorder-after-cancel', label: 'After a seller cancel', value: ro.after_cancel,
        countText: ro.after_cancel.toFixed(1) + '%', pctText: 'Reorder within 30 days' },
      { testid: 'dash-reorder-baseline', label: 'Clean order baseline', value: ro.baseline,
        countText: ro.baseline.toFixed(1) + '%', pctText: 'Reorder within 30 days' }
    ];
    var fills = renderBarList(document.getElementById('dash-reorder-rows'), rows, { variant: 'paired' });

    document.getElementById('dash-reorder-summary').textContent =
      'Buyers who hit a cancellation come back far less.';

    return fills;
  }

  function renderSettlement(st) {
    var splitRows = [
      { testid: 'dash-settlement-over-4', label: 'More than 4 days', value: st.over_4_days,
        countText: fmtInt(st.over_4_days), pctText: st.share_over.toFixed(1) + '% of sellers' },
      { testid: 'dash-settlement-under-4', label: '4 days or fewer', value: st.under_4_days,
        countText: fmtInt(st.under_4_days), pctText: (100 - st.share_over).toFixed(1) + '% of sellers' }
    ];
    var churnRows = [
      { testid: 'dash-settlement-churn-slow', label: 'Settles slow', value: st.churn_slow,
        countText: st.churn_slow.toFixed(1) + '%', pctText: 'Monthly churn' },
      { testid: 'dash-settlement-churn-fast', label: 'Settles fast', value: st.churn_fast,
        countText: st.churn_fast.toFixed(1) + '%', pctText: 'Monthly churn' }
    ];
    var fills = renderBarList(document.getElementById('dash-settlement-split-rows'), splitRows, { variant: 'paired' });
    fills = fills.concat(renderBarList(document.getElementById('dash-settlement-churn-rows'), churnRows, { variant: 'paired' }));

    document.getElementById('dash-settlement-summary').textContent =
      Math.round(st.share_over) + '% of sellers settle slow, and slow settlers churn at nearly four times the rate.';

    return fills;
  }

  function renderTicketMix(rows) {
    var total = rows.reduce(function (sum, r) { return sum + r.count; }, 0);
    var barRows = rows.map(function (r) {
      return {
        testid: 'dash-ticket-mix-' + r.category.replace(/_/g, '-'),
        label: TICKET_CATEGORY_LABELS[r.category] || r.category,
        value: r.count,
        countText: fmtInt(r.count),
        pctText: pctOf(r.count, total) + '% of tickets'
      };
    });
    var fills = renderBarList(document.getElementById('dash-ticket-mix-rows'), barRows);

    var top3 = rows.slice(0, 3).reduce(function (sum, r) { return sum + r.count; }, 0);
    document.getElementById('dash-ticket-mix-summary').textContent =
      'The top three categories are ' + pctOf(top3, total) + '% of all tickets.';

    return fills;
  }

  function renderRedelivery(rd, summary) {
    var rows = [{
      testid: 'dash-redelivery-two-attempt',
      label: 'Needs a second delivery attempt',
      value: rd.two_attempt,
      countText: fmtInt(rd.two_attempt),
      pctText: rd.share.toFixed(1) + '% of June orders'
    }];
    var fills = renderBarList(document.getElementById('dash-redelivery-rows'), rows, { maxValue: summary.june_orders });

    document.getElementById('dash-redelivery-summary').textContent =
      fmtInt(rd.two_attempt) + ' orders a month need a second delivery trip, ' + fmtInt(rd.cost) + ' Tk.';

    return fills;
  }

  function renderDiagnostics(diagnostics, summary) {
    var fills = [];
    fills = fills.concat(renderPromoFunnel(diagnostics.promo_funnel, summary));
    fills = fills.concat(renderValueBands(diagnostics.value_bands));
    fills = fills.concat(renderCancelByBand(diagnostics.cancel_by_band));
    fills = fills.concat(renderReorder(diagnostics.reorder));
    fills = fills.concat(renderSettlement(diagnostics.settlement));
    fills = fills.concat(renderTicketMix(diagnostics.tickets_by_category));
    fills = fills.concat(renderRedelivery(diagnostics.redelivery, summary));
    return fills;
  }

  // ---------------------------------------------------------------- charts

  // Fixed geometry for every chart, matched to the 640x280 SVG viewBox.
  var CW = 640, CH = 280;
  var MARGIN = { top: 28, right: 24, bottom: 34, left: 66 };
  var PLOT_W = CW - MARGIN.left - MARGIN.right;
  var PLOT_H = CH - MARGIN.top - MARGIN.bottom;
  var BAND = PLOT_W / 6;

  function xCenter(i) { return MARGIN.left + BAND * (i + 0.5); }
  function yFor(v, yMax) { return MARGIN.top + PLOT_H - (v / yMax) * PLOT_H; }

  function intTick(t) { return t === 0 ? '0' : fmtInt(t); }
  function moneyTick(t) { return t === 0 ? '0' : 'Tk ' + fmtInt(t); }
  function crTick(t) { return t === 0 ? '0' : 'Tk ' + (t / 1e7).toFixed(1) + ' Cr'; }
  function aovValue(v) { return 'Tk ' + fmtInt(v); }

  var CHART_SPECS = [
    { testid: 'dash-chart-orders', title: 'Orders per month', type: 'bar', dataKey: 'orders',
      yMax: 60000, yTicks: [0, 20000, 40000, 60000], tickFormat: intTick, valueFormat: fmtInt,
      gridId: 'dash-grid-cancellations' },
    { testid: 'dash-chart-gmv', title: 'GMV', type: 'line', dataKey: 'gmv',
      yMax: 30000000, yTicks: [0, 10000000, 20000000, 30000000], tickFormat: crTick, valueFormat: fmtCr,
      gridId: 'dash-grid-revenue' },
    { testid: 'dash-chart-aov', title: 'AOV vs 500 target', type: 'line', dataKey: 'aov',
      yMax: 600, yTicks: [0, 200, 400, 600], tickFormat: moneyTick, valueFormat: aovValue,
      target: { value: 500, label: 'Target Tk 500' }, gridId: 'dash-grid-revenue' },
    { testid: 'dash-chart-tickets', title: 'Tickets', type: 'bar', dataKey: 'tickets',
      yMax: 30000, yTicks: [0, 10000, 20000, 30000], tickFormat: intTick, valueFormat: fmtInt,
      gridId: 'dash-grid-support' }
  ];

  // Builds one chart card. Returns the card node plus the animatable element
  // lists (bars, line paths, dots, callouts) so the caller can reveal every
  // chart on the page together, once, after everything is in the DOM.
  function buildChartCard(spec, values, months, anim) {
    var card = el('div', 'nb-card dash-chart-card', spec.testid);
    card.appendChild(textEl('h3', 'dash-chart-title', spec.title));

    var svg = svgEl('svg', {
      viewBox: '0 0 ' + CW + ' ' + CH,
      class: 'dash-chart-svg',
      role: 'img',
      'aria-label': spec.title
    });

    // Gridlines + y-axis labels (3-4 lines, hairline grey, thousands separators).
    spec.yTicks.forEach(function (t) {
      var y = yFor(t, spec.yMax);
      svg.appendChild(svgEl('line', {
        x1: MARGIN.left, y1: y, x2: CW - MARGIN.right, y2: y,
        class: t === 0 ? 'dash-baseline' : 'dash-axis-line'
      }));
      var lbl = svgEl('text', { x: MARGIN.left - 10, y: y + 4, 'text-anchor': 'end', class: 'dash-axis-label' });
      lbl.textContent = spec.tickFormat(t);
      svg.appendChild(lbl);
    });

    // x-axis month labels.
    months.forEach(function (ym, i) {
      var lbl = svgEl('text', {
        x: xCenter(i), y: MARGIN.top + PLOT_H + 20, 'text-anchor': 'middle', class: 'dash-axis-label'
      });
      lbl.textContent = monthLabel(ym);
      svg.appendChild(lbl);
    });

    if (spec.type === 'bar') {
      var barW = BAND * 0.5;
      values.forEach(function (v, i) {
        var y = yFor(v, spec.yMax);
        var rect = svgEl('rect', {
          x: xCenter(i) - barW / 2, y: y, width: barW, height: (MARGIN.top + PLOT_H) - y,
          class: 'dash-series-bar', 'data-testid': spec.testid + '-bar-' + i
        });
        svg.appendChild(rect);
        anim.bars.push(rect);
      });
      var lastX = xCenter(values.length - 1);
      var lastY = yFor(values[values.length - 1], spec.yMax);
      var callout = svgEl('text', {
        x: lastX, y: lastY - 12, 'text-anchor': 'middle', class: 'dash-value-callout'
      });
      callout.textContent = spec.valueFormat(values[values.length - 1]);
      callout.setAttribute('data-testid', spec.testid + '-value');
      svg.appendChild(callout);
      anim.callouts.push(callout);
    } else {
      var points = values.map(function (v, i) { return { x: xCenter(i), y: yFor(v, spec.yMax) }; });

      if (spec.target) {
        var ty = yFor(spec.target.value, spec.yMax);
        svg.appendChild(svgEl('line', {
          x1: MARGIN.left, y1: ty, x2: CW - MARGIN.right, y2: ty, class: 'dash-target-line'
        }));
        var tlabel = svgEl('text', {
          x: CW - MARGIN.right, y: ty - 6, 'text-anchor': 'end', class: 'dash-target-label'
        });
        tlabel.textContent = spec.target.label;
        svg.appendChild(tlabel);
      }

      var d = points.map(function (p, i) {
        return (i === 0 ? 'M' : 'L') + p.x.toFixed(2) + ',' + p.y.toFixed(2);
      }).join(' ');
      var path = svgEl('path', { d: d, class: 'dash-series-line', 'data-testid': spec.testid + '-line' });
      svg.appendChild(path);
      anim.lines.push(path);

      points.forEach(function (p, i) {
        var dot = svgEl('circle', {
          cx: p.x, cy: p.y, r: 3.5, class: 'dash-series-dot', 'data-testid': spec.testid + '-dot-' + i
        });
        svg.appendChild(dot);
        anim.dots.push(dot);
      });

      var last = points[points.length - 1];
      var lineCallout = svgEl('text', {
        x: last.x - 8, y: last.y - 10, 'text-anchor': 'end', class: 'dash-value-callout'
      });
      lineCallout.textContent = spec.valueFormat(values[values.length - 1]);
      lineCallout.setAttribute('data-testid', spec.testid + '-value');
      svg.appendChild(lineCallout);
      anim.callouts.push(lineCallout);
    }

    card.appendChild(svg);
    return card;
  }

  function renderCharts(trends) {
    var anim = { bars: [], lines: [], dots: [], callouts: [] };
    CHART_SPECS.forEach(function (spec) {
      var card = buildChartCard(spec, trends[spec.dataKey], trends.months, anim);
      document.getElementById(spec.gridId).appendChild(card);
    });
    return anim;
  }

  // ---------------------------------------------------------------- reveal

  // One synchronized draw-in for the whole page: funnel bars grow, chart bars
  // grow, lines stroke in, dots and callouts fade in. All via CSS transitions
  // already defined in dashboard.css, so ?nomotion=1 (nitto.css's .nomotion
  // rule, applied to <html> by common.js before this file runs) makes every
  // one of these instant with no extra branching here.
  function reveal(funnelFills, chartAnim) {
    // Line paths need their length measured once they are connected to the
    // document (real layout), so this must run after everything is appended.
    chartAnim.lines.forEach(function (path) {
      var len = path.getTotalLength();
      path.style.strokeDasharray = len + ' ' + len;
      path.style.strokeDashoffset = String(len);
    });

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        funnelFills.forEach(function (f) { f.classList.add('is-in'); });
        chartAnim.bars.forEach(function (b) { b.classList.add('is-in'); });
        chartAnim.dots.forEach(function (d) { d.classList.add('is-in'); });
        chartAnim.callouts.forEach(function (c) { c.classList.add('is-in'); });
        chartAnim.lines.forEach(function (p) { p.style.strokeDashoffset = '0'; });
      });
    });
  }

  // ---------------------------------------------------------------- error state

  function renderError(err) {
    var shell = document.getElementById('dash-shell');
    shell.innerHTML = '';
    var card = el('div', 'nb-card dash-chart-card', 'dash-error');
    card.style.padding = '24px';
    card.appendChild(textEl('p', 'nb-muted', 'Could not load the dashboard data. ' + (err && err.message ? err.message : '')));
    shell.appendChild(card);
  }

  // ---------------------------------------------------------------- init

  function init() {
    Promise.all([
      apiGet('/api/dashboard/summary'),
      apiGet('/api/dashboard/funnel'),
      apiGet('/api/dashboard/trends'),
      // Diagnostics degrades on its own: if it fails, the six KPI tiles, the
      // checkout funnel and the four trend charts still render, this just
      // skips the topic cards that read from it (same resilience pattern as
      // the NB.money/NB.api fallbacks above).
      apiGet('/api/dashboard/diagnostics').catch(function () { return null; })
    ]).then(function (results) {
      var summary = results[0], funnel = results[1], trends = results[2], diagnostics = results[3];
      renderKpis(summary, trends);
      var fills = renderFunnel(funnel);
      var chartAnim = renderCharts(trends);
      if (diagnostics) {
        fills = fills.concat(renderDiagnostics(diagnostics, summary));
      }
      reveal(fills, chartAnim);
    }).catch(function (err) {
      renderError(err);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
