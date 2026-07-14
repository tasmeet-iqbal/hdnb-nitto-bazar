/* ============================================================================
   login.js: the reusable fake login pattern for the four Nitto apps.
   Depends on common.js (window.NB) and nitto.css. Load after both.

   These login screens are visual props. There is no password check: the one
   button calls POST /api/session with the surface's persona, then reveals the
   app. Persona and copy are parameters so each surface configures its own.

   Usage:
     NB.mountLogin({
       persona: "buyer",              // buyer | seller | ops | rider
       lang: "bn",                    // "bn" -> Bangla primary label; default "en"
       title: "NittoBazar",           // wordmark text
       subtitle: "Shop as a customer",// small line under the wordmark
       identifier: "01712 345 678",   // pre-filled phone or email shown in field
       identifierLabel: "Phone",      // field label
       onEnter: function () { ... }   // called after session is set; reveal app
     });

   If a session cookie is already present the caller should skip mountLogin and
   render the app directly (see NB.requireSession helper below).

   NB.requireSession(persona, renderApp):
     GET /api/session. If it already matches, calls renderApp(). Otherwise mounts
     the login for that persona and calls renderApp() after the button click.
     Copy defaults per persona are baked in; override by passing a config object
     instead of a bare persona string.
   ============================================================================ */
(function () {
  "use strict";

  if (!window.NB) {
    throw new Error("login.js requires common.js (window.NB) loaded first");
  }
  var NB = window.NB;
  var el = NB.el;

  var LOGIN_STRINGS = {
    en: { enter: "Log in", caption: "Demo login, credentials pre-filled", pw: "Password" },
    bn: { enter: "লগ ইন করুন", caption: "Demo login, credentials pre-filled", pw: "পাসওয়ার্ড" }
  };

  // Per-persona defaults so a bare persona name is enough to get a sensible screen.
  var PERSONA_DEFAULTS = {
    buyer:  { lang: "bn", title: "NittoBazar", subtitle: "Shop as a customer",
              identifier: "01712 345 678", identifierLabel: "ফোন নম্বর", frame: true },
    rider:  { lang: "bn", title: "NittoBazar Rider", subtitle: "Deliver orders",
              identifier: "01822 900 300", identifierLabel: "ফোন নম্বর", frame: true },
    seller: { lang: "en", title: "NittoBazar Seller", subtitle: "Run your shop",
              identifier: "shop@nittobazar.example", identifierLabel: "Email", frame: false },
    ops:    { lang: "en", title: "NittoBazar Ops", subtitle: "Back office console",
              identifier: "ops@nittobazar.example", identifierLabel: "Email", frame: false }
  };

  function basketWordmark(text) {
    var span = el("span", { "class": "nb-wordmark" });
    span.innerHTML =
      '<svg class="nb-wordmark-mark" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 8h16l-1.6 9.2a1.6 1.6 0 0 1-1.58 1.3H7.18a1.6 1.6 0 0 1-1.58-1.3Z"/>' +
      '<path d="M8.5 8 10 4.2M15.5 8 14 4.2M9.5 11.5v3M14.5 11.5v3"/></svg>';
    span.appendChild(el("span", { "class": "nb-wordmark-text", text: text }));
    return span;
  }

  function buildCard(opts) {
    var s = LOGIN_STRINGS[opts.lang === "bn" ? "bn" : "en"];
    var primaryClass = "nb-btn nb-btn-primary nb-btn-block nb-btn-lg" +
      (opts.lang === "bn" ? " nb-bn" : "");

    var idField = el("div", { "class": "nb-field" }, [
      el("label", { text: opts.identifierLabel || "Phone" }),
      el("input", {
        "class": "nb-input",
        type: "text",
        value: opts.identifier || "",
        readonly: "readonly",
        "data-testid": "login-identifier"
      })
    ]);

    // Password prop: dots only, not a real check.
    var pwField = el("div", { "class": "nb-field" }, [
      el("label", { text: s.pw }),
      el("input", {
        "class": "nb-input",
        type: "password",
        value: "demopass1",
        readonly: "readonly",
        "data-testid": "login-password"
      })
    ]);

    var btn = el("button", {
      "class": primaryClass,
      type: "button",
      "data-testid": "login-enter",
      text: s.enter
    });

    var card = el("div", { "class": "nb-card nb-login-card" }, [
      el("div", { "class": "nb-login-head" }, [
        basketWordmark(opts.title || "NittoBazar"),
        opts.subtitle ? el("p", { "class": "nb-login-sub", text: opts.subtitle }) : null
      ]),
      idField,
      pwField,
      btn,
      el("p", { "class": "nb-login-caption", text: s.caption })
    ]);

    return { card: card, btn: btn };
  }

  function ensureStyles() {
    if (document.getElementById("nb-login-styles")) { return; }
    var css =
      ".nb-login-stage{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--nb-bg);}" +
      ".nb-login-card{width:100%;max-width:360px;padding:28px;display:flex;flex-direction:column;gap:16px;}" +
      ".nb-login-head{display:flex;flex-direction:column;gap:6px;margin-bottom:4px;}" +
      ".nb-login-sub{margin:0;font-size:14px;color:var(--nb-grey);}" +
      ".nb-login-caption{margin:2px 0 0;font-size:12px;color:var(--nb-grey-light);text-align:center;}";
    var style = el("style", { id: "nb-login-styles", type: "text/css" });
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
  }

  function mountLogin(opts) {
    opts = opts || {};
    ensureStyles();
    var built = buildCard(opts);

    var mount = opts.mount || document.body;
    var stage = el("div", { "class": "nb-login-stage", "data-testid": "login-screen" }, built.card);
    mount.appendChild(stage);

    built.btn.addEventListener("click", function () {
      built.btn.disabled = true;
      NB.session(opts.persona).then(function () {
        stage.remove();
        if (typeof opts.onEnter === "function") { opts.onEnter(); }
      }).catch(function (err) {
        built.btn.disabled = false;
        // Surface the error inline rather than silently failing.
        var existing = built.card.querySelector(".nb-login-error");
        if (existing) { existing.remove(); }
        built.card.appendChild(el("p", {
          "class": "nb-login-error nb-login-caption",
          style: { color: "var(--nb-status-cancelled)" },
          text: "Could not start session: " + err.message
        }));
      });
    });

    return stage;
  }

  // requireSession: skip login if the cookie already matches this persona.
  function requireSession(personaOrConfig, renderApp) {
    var persona = typeof personaOrConfig === "string" ? personaOrConfig : personaOrConfig.persona;
    var overrides = typeof personaOrConfig === "string" ? {} : personaOrConfig;
    var defaults = PERSONA_DEFAULTS[persona] || {};
    var opts = Object.assign({ persona: persona }, defaults, overrides);
    opts.onEnter = renderApp;

    NB.getSession().then(function (sess) {
      if (sess && sess.persona === persona) {
        renderApp();
      } else {
        mountLogin(opts);
      }
    });
  }

  NB.mountLogin = mountLogin;
  NB.requireSession = requireSession;
  NB.LOGIN_PERSONA_DEFAULTS = PERSONA_DEFAULTS;
})();
