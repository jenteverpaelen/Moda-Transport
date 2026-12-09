/* =========================================================
   MODA — Adres-autocomplete voor het boekingsformulier
   ---------------------------------------------------------
   Terwijl de bezoeker het ophaaladres typt, verschijnen echte
   adressen uit het Vlaamse adressenregister (zie
   adresregister.js). Kiest men een adres, dan wordt de
   POSTCODE automatisch ingevuld.
   ========================================================= */
(function () {
  function extractHouseNumber(text) {
    var m = text.match(/\b(\d+\s?[a-zA-Z]?(?:\s?bus\s?\w+)?)\b/i);
    if (!m) return "";
    var nr = m[1].trim();
    return /^\d{4}$/.test(nr) ? "" : nr;   // vier cijfers = eerder een postcode
  }

  function attach(input, list, onSelect) {
    var items = [], active = -1, debounce;

    function close() {
      list.hidden = true; list.innerHTML = ""; active = -1; items = [];
      input.setAttribute("aria-expanded", "false");
    }
    // Een melding in de lijst ("Zoeken…", "Geen adres gevonden…"), niet aanklikbaar.
    function status(text) {
      items = []; active = -1;
      list.innerHTML = '<li class="autocomplete__status" role="status">' + text + '</li>';
      list.hidden = false;
      input.setAttribute("aria-expanded", "false");
    }
    function render(arr) {
      items = arr; active = -1;
      if (!arr.length) { close(); return; }
      list.innerHTML = arr.map(function (s, i) {
        return '<li class="autocomplete__item" role="option" data-i="' + i + '">' +
               '<span class="autocomplete__line1">' + s.line1 + '</span>' +
               '<span class="autocomplete__line2">' + s.line2 + '</span></li>';
      }).join("");
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }
    function pick(i) {
      var s = items[i]; if (!s) return;

      // Alleen een straat gekozen: het huisnummer moet er nog bij.
      if (s.kind === "straat") {
        var nr = extractHouseNumber(input.value);
        close();
        window.ModaAdres.fillStreet(input, s, nr);
        if (nr) input.dispatchEvent(new Event("input"));
        return;
      }

      // Adresregel zonder postcode: die komt in een apart veld.
      input.value = s.kind === "gemeente" ? s.city : s.line1 + ", " + s.city;
      close();
      if (typeof onSelect === "function") onSelect(s);
    }
    function setActive(i) {
      var els = list.querySelectorAll(".autocomplete__item");
      for (var k = 0; k < els.length; k++) els[k].classList.remove("is-active");
      if (i >= 0 && els[i]) { els[i].classList.add("is-active"); els[i].scrollIntoView({ block: "nearest" }); }
      active = i;
    }

    input.addEventListener("input", function () {
      var q = input.value.trim();
      clearTimeout(debounce);
      if (q.length < 3) { close(); return; }
      debounce = setTimeout(function () {
        // "Zoeken…" alleen tonen als het register niet meteen antwoordt.
        var slow = setTimeout(function () { if (input.value.trim() === q) status("Zoeken…"); }, 400);
        window.ModaAdres.suggest(q)
          .then(function (r) {
            if (input.value.trim() !== q) return;
            if (r.length) render(r);
            else status("Geen adres gevonden. We vinden adressen in Vlaanderen en Brussel.");
          })
          .catch(function () {
            if (input.value.trim() === q) status("Adressen zoeken lukt nu niet. Typ je adres gewoon volledig.");
          })
          .then(function () { clearTimeout(slow); });
      }, 200);
    });
    input.addEventListener("keydown", function (e) {
      if (list.hidden) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(active + 1, items.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
      else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(active); }
      else if (e.key === "Escape") { close(); }
    });
    list.addEventListener("mousedown", function (e) {
      var it = e.target.closest(".autocomplete__item");
      if (it) { e.preventDefault(); pick(parseInt(it.dataset.i, 10)); }
    });
    document.addEventListener("click", function (e) {
      if (!list.hidden && !e.target.closest(".autocomplete")) close();
    });
  }

  window.ModaAddress = { attach: attach };

  document.addEventListener("DOMContentLoaded", function () {
    var from = document.getElementById("from");
    var list = document.getElementById("from-ac-list");
    var postcode = document.getElementById("postcode");
    if (from && list) {
      attach(from, list, function (s) {
        if (!postcode) return;
        if (s.postcode) { postcode.value = s.postcode; return; }
        // Gemeente zonder postcode in de suggestie: even opzoeken.
        window.ModaAdres.locate(s.query)
          .then(function (loc) { if (loc && loc.postcode) postcode.value = loc.postcode; })
          .catch(function () { /* postcode dan zelf in te vullen */ });
      });
    }
  });
})();
