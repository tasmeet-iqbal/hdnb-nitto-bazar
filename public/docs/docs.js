/* ============================================================================
   docs.js: tiny shared behavior for the documents tile. No API calls, no
   framework, same shape as ../cases/cases.js. Handles ?nomotion=1 and wires
   every print button on the page by class (not a single hardcoded testid),
   so it keeps working no matter how many print buttons a page has.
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

  // -------- print buttons --------
  document.addEventListener("DOMContentLoaded", function () {
    var btns = document.querySelectorAll(".doc-print");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () { window.print(); });
    }
  });
})();
