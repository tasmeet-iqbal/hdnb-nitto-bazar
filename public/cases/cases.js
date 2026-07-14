/* ============================================================================
   cases.js: tiny shared behavior for the document world. No API calls, no
   framework. The business cases are static prose citing locked numbers, so
   this only handles ?nomotion=1 and the print button.
   ============================================================================ */
(function () {
  "use strict";

  // -------- nomotion --------
  function qs(name) {
    var m = new RegExp("[?&]" + name + "=([^&]*)").exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : null;
  }
  if (qs("nomotion") === "1") {
    document.documentElement.classList.add("nomotion");
  }

  // -------- print button --------
  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.querySelector("[data-testid='case-print']");
    if (btn) {
      btn.addEventListener("click", function () { window.print(); });
    }
  });
})();
