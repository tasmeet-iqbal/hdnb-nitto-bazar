/*
  console.js: SQL console behavior (work order B5).

  Fetches presets from GET /api/console/presets, runs queries against
  POST /api/console/query, renders results as a table plus (for 1x1 results) a
  large stat readout. Choosing a preset fills the editor but never auto-runs;
  the instructor hits Run deliberately. Ctrl+Enter runs from the editor.

  Deep link params (read once on load, via NB.qs):
    ?preset=<id>          preselect that preset and fill the editor, do not run
    ?preset=<id>&run=1    also execute it immediately (slide-deck live reveals)

  No new Date()/Date.now(), no Math.random. NB.applyNoMotion() already ran (it
  self-invokes at the bottom of common.js) so ?nomotion=1 is honored by the time
  this file executes.
*/
(function () {
  'use strict';

  var NB = window.NB || {};

  // ---- local fetch fallback (mirrors NB.api; used only if common.js failed to load) ----
  function api(path, opts) {
    if (NB.api) { return NB.api(path, opts); }
    opts = opts || {};
    var init = {
      method: opts.method || (opts.body ? 'POST' : 'GET'),
      headers: { 'Accept': 'application/json' },
      credentials: 'same-origin'
    };
    if (opts.body != null) {
      init.headers['Content-Type'] = 'application/json';
      init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    }
    return fetch(path, init).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error((data && data.error) || ('Request failed (' + res.status + ')'));
          err.status = res.status;
          err.detail = data;
          throw err;
        }
        return data;
      });
    });
  }

  function qs(name) {
    if (NB.qs) { return NB.qs(name); }
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
  }

  // -------- number formatting (presentation only; groups thousands) --------
  function formatNumber(v) {
    if (typeof v !== 'number' || !isFinite(v)) { return String(v); }
    var neg = v < 0;
    var abs = Math.abs(v);
    var parts = String(abs).split('.');
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var out = intPart + (parts[1] ? '.' + parts[1] : '');
    return (neg ? '-' : '') + out;
  }

  // -------- elements --------
  var presetSelect = document.getElementById('console-preset-select');
  var editor = document.getElementById('console-editor');
  var runBtn = document.getElementById('console-run-btn');
  var statBox = document.getElementById('console-stat');
  var statCaption = document.getElementById('console-stat-caption');
  var statNumber = document.getElementById('console-stat-number');
  var errorBox = document.getElementById('console-error');
  var errorMessage = document.getElementById('console-error-message');
  var metaLine = document.getElementById('console-results-meta');
  var truncNote = document.getElementById('console-truncated-note');
  var tableHead = document.getElementById('console-table-head');
  var tableBody = document.getElementById('console-table-body');
  var tableEl = document.getElementById('console-table');
  var tableWrap = document.getElementById('console-table-wrap');
  var emptyNote = document.getElementById('console-empty-note');
  var placeholder = document.getElementById('console-placeholder');

  var presets = [];
  var byId = {};

  function presetOptionLabel(p) {
    if (typeof p.expected === 'number' && isFinite(p.expected)) {
      return p.id + ': ' + p.label + ' (' + formatNumber(p.expected) + ')';
    }
    return p.id + ': ' + p.label;
  }

  function loadPresets() {
    return api('/api/console/presets').then(function (data) {
      var verified = (data && data.presets) || [];
      var big = (data && data.bigPicture) || [];
      var groups = (data && data.groups) || [];
      presets = verified.concat(big);
      presets.forEach(function (p) { byId[p.id] = p; });

      groups.forEach(function (group) {
        var groupPresets = group.key === 'big'
          ? big
          : verified.filter(function (p) { return (p.group || 'baseline') === group.key; });
        if (groupPresets.length === 0) { return; }
        var og = document.createElement('optgroup');
        og.label = group.label;
        groupPresets.forEach(function (p) {
          var opt = document.createElement('option');
          opt.value = p.id;
          opt.textContent = presetOptionLabel(p);
          og.appendChild(opt);
        });
        presetSelect.appendChild(og);
      });
    });
  }

  // Selecting a preset fills the editor. It never runs automatically: the
  // instructor hits Run deliberately in front of the class.
  function applyPreset(id, run) {
    var p = byId[id];
    if (!p) { return; }
    presetSelect.value = id;
    editor.value = p.sql;
    if (run) { runQuery(); }
  }

  presetSelect.addEventListener('change', function () {
    if (presetSelect.value) { applyPreset(presetSelect.value, false); }
  });

  // -------- rendering --------
  function clearResults() {
    statBox.hidden = true;
    errorBox.hidden = true;
    truncNote.hidden = true;
    metaLine.textContent = '';
    tableHead.innerHTML = '';
    tableBody.innerHTML = '';
    tableEl.hidden = true;
    emptyNote.hidden = true;
    tableWrap.hidden = true;
    placeholder.hidden = false;
  }

  function renderCell(v) {
    var td = document.createElement('td');
    if (v === null || v === undefined) {
      var span = document.createElement('span');
      span.className = 'cx-null';
      span.textContent = 'NULL';
      td.appendChild(span);
    } else {
      td.textContent = String(v);
      if (typeof v === 'number') { td.classList.add('nb-money'); }
    }
    return td;
  }

  function renderResults(data) {
    errorBox.hidden = true;
    placeholder.hidden = true;
    tableWrap.hidden = false;

    var columns = data.columns || [];
    var rows = data.rows || [];

    // Row count + elapsed ms line, e.g. "1 row, 12 ms".
    var rowWord = rows.length === 1 ? 'row' : 'rows';
    metaLine.textContent = formatNumber(rows.length) + ' ' + rowWord + ', ' + formatNumber(Math.round(data.elapsed_ms)) + ' ms';
    truncNote.hidden = !data.truncated;

    // Table
    tableHead.innerHTML = '';
    columns.forEach(function (c) {
      var th = document.createElement('th');
      th.textContent = c;
      tableHead.appendChild(th);
    });
    tableBody.innerHTML = '';
    rows.forEach(function (row) {
      var tr = document.createElement('tr');
      columns.forEach(function (c) { tr.appendChild(renderCell(row[c])); });
      tableBody.appendChild(tr);
    });
    var hasRows = rows.length > 0;
    tableEl.hidden = !hasRows;
    emptyNote.hidden = hasRows;

    // Single big number: 1x1 results also render as a large stat readout,
    // legible from the back of the room.
    if (rows.length === 1 && columns.length === 1) {
      var v = row0Value(rows[0], columns[0]);
      statNumber.textContent = (v === null || v === undefined)
        ? 'NULL'
        : (typeof v === 'number' ? formatNumber(v) : String(v));
      var selectedId = presetSelect.value;
      var p = selectedId ? byId[selectedId] : null;
      statCaption.textContent = p ? (p.id + ': ' + p.label) : '';
      statCaption.hidden = !p;
      statBox.hidden = false;
    } else {
      statBox.hidden = true;
    }
  }
  function row0Value(row, col) { return row[col]; }

  function renderError(message) {
    statBox.hidden = true;
    truncNote.hidden = true;
    metaLine.textContent = '';
    tableHead.innerHTML = '';
    tableBody.innerHTML = '';
    tableEl.hidden = true;
    emptyNote.hidden = true;
    tableWrap.hidden = true;
    placeholder.hidden = true;
    errorMessage.textContent = message;
    errorBox.hidden = false;
  }

  var running = false;
  function runQuery() {
    if (running) { return; }
    var sql = editor.value.trim();
    if (!sql) { return; }
    running = true;
    runBtn.disabled = true;
    api('/api/console/query', { method: 'POST', body: { sql: sql } })
      .then(function (data) {
        renderResults(data);
      })
      .catch(function (err) {
        var msg = (err && err.detail && err.detail.error) ? err.detail.error : (err && err.message) || 'Query failed';
        renderError(msg);
      })
      .then(function () {
        running = false;
        runBtn.disabled = false;
      });
  }

  runBtn.addEventListener('click', runQuery);
  editor.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      runQuery();
    }
  });

  // -------- boot: load presets, then apply deep link --------
  clearResults();
  loadPresets().then(function () {
    var presetId = qs('preset');
    var shouldRun = qs('run') === '1';
    if (presetId && byId[presetId]) {
      applyPreset(presetId, shouldRun);
    }
  }).catch(function (err) {
    renderError('Could not load presets: ' + ((err && err.message) || String(err)));
  });
})();
