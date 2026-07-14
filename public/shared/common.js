/* ============================================================================
   common.js: window.NB, the shared frontend helper for every surface.
   No framework. Plain fetch + DOM. Load with a normal <script src>.

   Surface: window.NB = {
     api(path, opts)      fetch wrapper, parses JSON, surfaces {error} as throw
     getMeta()            cached GET /api/meta  ->  {now, analysis_month, demo_ids}
     session(persona)     POST /api/session {persona}  (buyer|seller|ops|rider)
     getSession()         GET /api/session (echo current persona), null if none
     money(n)             1190       -> "Tk 1,190"
     fmtDate(iso)         "2026-07-10 10:00:00" -> "10 Jul 2026"
     fmtDateTime(iso)     -> "10 Jul 2026, 10:00"
     applyNoMotion()      reads ?nomotion=1, adds .nomotion to <html>. Call on
                          every page (safe to call more than once).
     el(tag, attrs, kids) tiny DOM builder. attrs: {class, text, html, onclick,
                          dataset:{}, or any attribute}. kids: node | string |
                          array of same.
     statusPill(status)   -> <span class="nb-pill" data-status> element
     qs(name)             read a query-string param
     mountLogin(opts)     fake full-screen login (see login.js; re-exported here)
   }

   Note: this file must not call new Date() on any server data path. Date
   formatting here is presentation only, parsing fixed ISO strings the server
   already froze at FROZEN_NOW. No Math.random anywhere.
   ============================================================================ */
(function () {
  "use strict";

  var API_BASE = "/api";
  var STATUS_LABELS = {
    placed: "Placed",
    seller_accepted: "Accepted",
    handed_over: "Handed over",
    assigned: "Assigned",
    picked_up: "Picked up",
    in_transit: "In transit",
    delivered: "Delivered",
    cancelled: "Cancelled"
  };
  // Map any order status to one of the five pill colors (data-status values).
  var STATUS_TO_PILL = {
    placed: "placed",
    seller_accepted: "accepted",
    handed_over: "accepted",
    assigned: "transit",
    picked_up: "transit",
    in_transit: "transit",
    delivered: "delivered",
    cancelled: "cancelled"
  };

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // -------- query string --------
  function qs(name) {
    var m = new RegExp("[?&]" + name + "=([^&]*)").exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : null;
  }

  // -------- nomotion --------
  function applyNoMotion() {
    if (qs("nomotion") === "1") {
      document.documentElement.classList.add("nomotion");
    }
  }

  // -------- fetch wrapper --------
  function api(path, opts) {
    opts = opts || {};
    var url = path.charAt(0) === "/" ? path : API_BASE + "/" + path;
    var init = {
      method: opts.method || (opts.body ? "POST" : "GET"),
      headers: { "Accept": "application/json" },
      credentials: "same-origin"
    };
    if (opts.body !== undefined && opts.body !== null) {
      init.headers["Content-Type"] = "application/json";
      init.body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
    }
    if (opts.headers) {
      for (var k in opts.headers) { init.headers[k] = opts.headers[k]; }
    }
    return fetch(url, init).then(function (res) {
      var ct = res.headers.get("content-type") || "";
      var parse = ct.indexOf("application/json") !== -1
        ? res.json()
        : res.text().then(function (t) { return { _text: t }; });
      return parse.then(function (data) {
        if (!res.ok) {
          var msg = (data && data.error) ? data.error : ("Request failed (" + res.status + ")");
          var err = new Error(msg);
          err.status = res.status;
          err.detail = data;
          throw err;
        }
        return data;
      });
    });
  }

  // -------- meta (cached) --------
  var _metaPromise = null;
  function getMeta() {
    if (!_metaPromise) {
      _metaPromise = api("/api/meta").catch(function (e) {
        _metaPromise = null; // allow retry after a failure
        throw e;
      });
    }
    return _metaPromise;
  }

  // -------- session --------
  function session(persona) {
    return api("/api/session", { method: "POST", body: { persona: persona } });
  }
  function getSession() {
    return api("/api/session").catch(function () { return null; });
  }

  // -------- money --------
  function groupThousands(intStr) {
    // "1190" -> "1,190". Bangladeshi grouping stays 3-3-3 here (Tk display).
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function money(n) {
    var v = Math.round(Number(n) || 0);
    var neg = v < 0;
    var s = groupThousands(String(Math.abs(v)));
    return (neg ? "Tk -" : "Tk ") + s;
  }

  // -------- dates (presentation only, fixed ISO strings) --------
  function parseIso(iso) {
    // Expect "YYYY-MM-DD" or "YYYY-MM-DD HH:MM:SS". Manual parse, no Date math.
    if (!iso || typeof iso !== "string") { return null; }
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(iso);
    if (!m) { return null; }
    return {
      y: +m[1], mo: +m[2], d: +m[3],
      hh: m[4] !== undefined ? m[4] : null,
      mm: m[5] !== undefined ? m[5] : null
    };
  }
  function fmtDate(iso) {
    var p = parseIso(iso);
    if (!p) { return iso || ""; }
    return p.d + " " + MONTHS[p.mo - 1] + " " + p.y;
  }
  function fmtDateTime(iso) {
    var p = parseIso(iso);
    if (!p) { return iso || ""; }
    var base = p.d + " " + MONTHS[p.mo - 1] + " " + p.y;
    if (p.hh !== null) { base += ", " + p.hh + ":" + p.mm; }
    return base;
  }

  // -------- DOM builder --------
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) { continue; }
        var v = attrs[k];
        if (v === null || v === undefined || v === false) { continue; }
        if (k === "class" || k === "className") { node.className = v; }
        else if (k === "text") { node.textContent = v; }
        else if (k === "html") { node.innerHTML = v; }
        else if (k === "dataset") {
          for (var dk in v) { node.dataset[dk] = v[dk]; }
        }
        else if (k === "style" && typeof v === "object") {
          for (var sk in v) { node.style[sk] = v[sk]; }
        }
        else if (k.slice(0, 2) === "on" && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        }
        else { node.setAttribute(k, v); }
      }
    }
    appendKids(node, kids);
    return node;
  }
  function appendKids(node, kids) {
    if (kids === null || kids === undefined) { return; }
    if (Array.isArray(kids)) {
      kids.forEach(function (c) { appendKids(node, c); });
    } else if (typeof kids === "string" || typeof kids === "number") {
      node.appendChild(document.createTextNode(String(kids)));
    } else {
      node.appendChild(kids);
    }
  }

  // -------- icon helper (uses the shared sprite) --------
  function icon(name, cls) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", cls || "nb-icon");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    // href resolves against the page; sprite lives at /shared/icons.svg
    use.setAttribute("href", "/shared/icons.svg#icon-" + name);
    svg.appendChild(use);
    return svg;
  }

  // -------- status pill --------
  function statusPill(status) {
    var pillType = STATUS_TO_PILL[status] || "placed";
    var label = STATUS_LABELS[status] || status;
    return el("span", {
      "class": "nb-pill",
      dataset: { status: pillType },
      text: label
    });
  }

  window.NB = {
    api: api,
    getMeta: getMeta,
    session: session,
    getSession: getSession,
    money: money,
    fmtDate: fmtDate,
    fmtDateTime: fmtDateTime,
    applyNoMotion: applyNoMotion,
    el: el,
    icon: icon,
    statusPill: statusPill,
    qs: qs,
    STATUS_LABELS: STATUS_LABELS,
    STATUS_TO_PILL: STATUS_TO_PILL
  };

  // Auto-apply nomotion as early as possible so first paint is already still.
  applyNoMotion();
})();
