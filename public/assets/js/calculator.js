/* =========================================================
   MODA — Prijscalculator + adres-autocomplete
   (adressen via het Vlaamse adressenregister, zie adresregister.js)
   ---------------------------------------------------------
   👉 HIER PAS JE DE PRIJZEN & INSTELLINGEN AAN.
   Alle bedragen staan in het CONFIG-blok hieronder.
   ========================================================= */

/* Hoe de prijs berekend wordt (afgesproken met Moda, december 2026):
   - Elke rit begint bij Moda (Beringersteenweg 14, Heusden-Zolder).
   - Elke luchthaven heeft een vaste prijs voor 2 personen.
   - Omweg = de snelste route Moda → klant → luchthaven, min de snelste
     route Moda → luchthaven (bij ophalen omgekeerd). Google rekent
     zonder live verkeer, dus file verandert de prijs nooit.
   - Tot 15 km omweg: de vaste prijs. Daarboven € 1 per km.
   - € 5 per extra persoon, per rit.
   - Tussenstop € 10, of € 5 als die dezelfde postcode heeft als het
     ophaaladres. De km via de tussenstop tellen mee in de omweg.
   - Heen en terug = twee ritten, zonder korting.
   - Geen afstandsgrens.
   - Het totaal wordt afgerond op € 5 (122 → 120, 123 → 125). */
const MODA_CALC = {
  // Vestiging (Beringersteenweg 14, 3550 Heusden-Zolder)
  company:  { lat: 51.0271799, lon: 5.2654197 },

  // Basisprijs geldt voor dit aantal personen; elke extra persoon kost extra
  basePersons:         2,
  extraPersonFee:      5,    // euro per extra persoon, per rit
  stopFee:             10,   // euro per tussenstop
  stopFeeSamePostcode: 5,    // euro per tussenstop met dezelfde postcode als het ophaaladres
  freeDetourKm:        15,   // zoveel km omweg zit in de vaste prijs
  perExtraKm:          1,    // euro per km boven de gratis omweg
  roundTo:             5,    // totaal afronden op dit bedrag

  // Luchthavens: vaste basisprijs (enkele rit, 2 personen) en de plaats
  // van de vertrekhal (voor de km-berekening)
  airports: [
    { value: "zaventem",   label: "Brussels Airport (Zaventem)", price: 110, lat: 50.8985,  lon: 4.4842 },
    { value: "luik",       label: "Luik (Liège)",                price: 100, lat: 50.6358,  lon: 5.45196 },
    { value: "antwerpen",  label: "Antwerpen",                   price: 100, lat: 51.18874, lon: 4.46169 },
    { value: "eindhoven",  label: "Eindhoven",                   price: 100, lat: 51.45,    lon: 5.3745 },
    { value: "charleroi",  label: "Brussels South (Charleroi)",  price: 160, lat: 50.47118, lon: 4.47378 },
    { value: "dusseldorf", label: "Düsseldorf",                  price: 160, lat: 51.2795,  lon: 6.766 },
    { value: "amsterdam",  label: "Amsterdam (Schiphol)",        price: 240, lat: 52.30911, lon: 4.76203 },
    { value: "weeze",      label: "Luchthaven Weeze",            price: 140, lat: 51.60276, lon: 6.14165 },
  ],

  // Contactgegevens die in de resultaten getoond worden
  phone:       "+3211243003",
  phoneNice:   "011 24 30 03",
};

/* =========================================================
   Vanaf hier hoef je niets meer aan te passen.
   ---------------------------------------------------------
   De prijzen hierboven zijn de terugval. Staan er prijzen in
   content/prices.json (aan te passen in public/content/), dan worden die
   gebruikt. Lukt dat niet, dan blijft de config hierboven gelden.
   ========================================================= */
(function bootCalc() {
  fetch("/content/prices.json", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("prices " + r.status); return r.json(); })
    .then(applyPrices)
    .catch(function (e) { console.warn("[Moda] content/prices.json niet geladen, vaste prijzen blijven gelden:", e); })
    .then(initCalc);

  function applyPrices(p) {
    var num = function (v) { return typeof v === "number" && isFinite(v); };
    if (num(p.basisprijs_personen)) MODA_CALC.basePersons = p.basisprijs_personen;
    if (num(p.supplement_per_extra_persoon)) MODA_CALC.extraPersonFee = p.supplement_per_extra_persoon;
    if (num(p.supplement_per_tussenstop)) MODA_CALC.stopFee = p.supplement_per_tussenstop;
    if (num(p.supplement_tussenstop_zelfde_postcode)) MODA_CALC.stopFeeSamePostcode = p.supplement_tussenstop_zelfde_postcode;
    if (num(p.vrije_omweg_km)) MODA_CALC.freeDetourKm = p.vrije_omweg_km;
    if (num(p.prijs_per_extra_km)) MODA_CALC.perExtraKm = p.prijs_per_extra_km;
    if (num(p.afronden_op) && p.afronden_op > 0) MODA_CALC.roundTo = p.afronden_op;
    if (Array.isArray(p.luchthavens) && p.luchthavens.length) {
      var fallback = {};
      MODA_CALC.airports.forEach(function (a) { fallback[a.value] = a; });
      MODA_CALC.airports = p.luchthavens
        .filter(function (a) { return a && a.value && a.label && num(a.price); })
        .map(function (a) {
          // "50.8985, 4.4842" uit /admin, anders de plaats hierboven
          var m = String(a.coordinaten || "").match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
          var f = fallback[a.value] || {};
          return {
            value: a.value, label: a.label, price: a.price,
            lat: m ? parseFloat(m[1]) : f.lat,
            lon: m ? parseFloat(m[2]) : f.lon
          };
        });
    }
  }
})();

function initCalc() {
  const form     = document.getElementById("calcForm");
  const select   = document.getElementById("calc-airport");
  const returnSelect = document.getElementById("calc-airport-return");
  const returnField  = document.getElementById("calc-airport-return-field");
  const address  = document.getElementById("calc-address");
  const acList   = document.getElementById("calc-ac-list");
  const paxIn    = document.getElementById("calc-pax");
  const result   = document.getElementById("calcResult");
  const stopsBox = document.getElementById("calcStops");
  const addStop  = document.getElementById("addStop");
  if (!form || !select || !result) return;

  /* -- Vul beide luchthaven-dropdowns uit de config -- */
  MODA_CALC.airports.forEach(a => {
    const opt = document.createElement("option");
    opt.value = a.value;
    opt.textContent = a.label;
    select.appendChild(opt);
    if (returnSelect) returnSelect.appendChild(opt.cloneNode(true));
  });

  /* -- Type rit: naar / van / heen-en-terug -- */
  const airportLabel = document.getElementById("calc-airport-label");
  const addressLabel = document.getElementById("calc-address-label");
  const returnLabel  = document.getElementById("calc-airport-return-label");
  const TRIP_LABELS = {
    naar:   { airport: "Naar welke luchthaven?",         address: "Ophaaladres" },
    van:    { airport: "Van welke luchthaven?",          address: "Afzetadres (waar zetten we u af?)" },
    retour: { airport: "Naar welke luchthaven? (heenreis)",  address: "Uw adres (ophalen én terugbrengen)",
              airportReturn: "Van welke luchthaven? (terugreis)" }
  };
  function getTripType() {
    const r = form.querySelector("input[name='triptype']:checked");
    return r ? r.value : "naar";
  }
  function syncTripLabels() {
    const type = getTripType();
    const t = TRIP_LABELS[type] || TRIP_LABELS.naar;
    if (airportLabel) airportLabel.textContent = t.airport;
    if (addressLabel) addressLabel.textContent = t.address;
    // Tweede luchthaven enkel tonen (en verplichten) bij heen-én-terug
    const isRetour = type === "retour";
    if (returnField) returnField.hidden = !isRetour;
    if (returnSelect) {
      if (isRetour) returnSelect.setAttribute("required", "");
      else returnSelect.removeAttribute("required");
    }
    if (returnLabel && t.airportReturn) returnLabel.textContent = t.airportReturn;
  }
  form.querySelectorAll("input[name='triptype']").forEach(r => r.addEventListener("change", syncTripLabels));
  syncTripLabels();

  /* -- Route bij Google via ons eigen script (worker/index.js) --
     Geeft de km van de vaste rit (Moda ↔ luchthaven), van de rit langs de
     klant, en de omweg. dir "out" = Moda → via → luchthaven,
     "back" = luchthaven → via → Moda. */
  async function fetchRoute(airport, via, dir) {
    const pts = via.map(p => `${p.lat},${p.lon}`).join("|");
    const url = `/api/route?airport=${airport.lat},${airport.lon}&via=${encodeURIComponent(pts)}&dir=${dir}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const err = new Error(data.error || "route");
        err.code = data.error || "route";
        throw err;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ===================== GEOCODING ===================== */

  // Een huisnummer dat de bezoeker zelf typte ("Paalseweg 30" → "30").
  // Vier cijfers op zich zijn eerder een postcode dan een huisnummer.
  function extractHouseNumber(text) {
    const m = text.match(/\b(\d+\s?[a-zA-Z]?(?:\s?bus\s?\w+)?)\b/i);
    if (!m) return "";
    const nr = m[1].trim();
    return /^\d{4}$/.test(nr) ? "" : nr;
  }

  // Adressuggesties via het Vlaamse adressenregister (adresregister.js)
  function searchAddresses(query) {
    return window.ModaAdres.suggest(query);
  }

  // Vrij getypt adres (niet uit de lijst gekozen): opzoeken in hetzelfde
  // register, desnoods zonder busletter of huisnummer.
  async function geocodeRobust(text) {
    const variants = [];
    const add = v => { v = (v || "").trim().replace(/\s{2,}/g, " ").replace(/^,|,$/g, "").trim(); if (v && !variants.includes(v)) variants.push(v); };
    add(text);
    add(text.replace(/(\d+)\s?[a-zA-Z]\b/, "$1"));         // 30A → 30
    add(text.replace(/\b\d+\s?[a-zA-Z]?\b\s*,?\s*/, ""));  // huisnummer weglaten
    for (const q of variants) {
      try {
        const loc = await window.ModaAdres.locate(q);
        if (loc) return { lat: loc.lat, lon: loc.lon, postcode: loc.postcode || "" };
      } catch (e) { /* register antwoordt niet: volgende proberen */ }
    }
    return null;
  }

  // Plaats + postcode van een veld: eerst de gekozen suggestie, anders opzoeken
  async function resolveLocation(input) {
    if (input._locating) { try { await input._locating; } catch (e) { /* zie hieronder */ } }
    if (input._coords) return { ...input._coords, postcode: input._postcode || "" };
    const found = await geocodeRobust(input.value.trim());
    if (found && !input._postcode) input._postcode = found.postcode;
    return found;
  }

  /* ===================== HERBRUIKBARE AUTOCOMPLETE ===================== */
  function makeAutocomplete(input, list) {
    let activeIndex = -1;
    let suggestions = [];
    let debounce;
    input._coords = null;

    function close() {
      list.hidden = true;
      list.innerHTML = "";
      activeIndex = -1;
      suggestions = [];
      input.setAttribute("aria-expanded", "false");
    }
    // Een melding in de lijst ("Zoeken…", "Geen adres gevonden…"), niet aanklikbaar.
    function status(text) {
      suggestions = [];
      activeIndex = -1;
      list.innerHTML = `<li class="autocomplete__status" role="status">${text}</li>`;
      list.hidden = false;
      input.setAttribute("aria-expanded", "false");
    }
    function render(items) {
      suggestions = items;
      activeIndex = -1;
      if (!items.length) { close(); return; }
      list.innerHTML = items.map((s, i) => `
        <li class="autocomplete__item" role="option" data-i="${i}">
          <span class="autocomplete__line1">${s.line1}</span>
          <span class="autocomplete__line2">${s.line2}</span>
        </li>`).join("");
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }
    function pick(i) {
      const s = suggestions[i];
      if (!s) return;

      // Alleen een straat gekozen: het huisnummer moet er nog bij. De
      // cursor komt op de plaats van het nummer; typte de bezoeker het al,
      // dan zoeken we meteen het volledige adres.
      if (s.kind === "straat") {
        const nr = extractHouseNumber(input.value);
        close();
        window.ModaAdres.fillStreet(input, s, nr);
        if (nr) input.dispatchEvent(new Event("input"));
        return;
      }

      input.value = s.full;
      input._postcode = s.postcode || "";
      // Nette adresregel ZONDER postcode (voor het boekingsformulier):
      // "straat huisnummer, gemeente".
      input._cleanAddress = s.kind === "gemeente" ? s.city : `${s.line1}, ${s.city}`;
      input._coords = null;
      close();

      // De exacte plaats ophalen. resolveLocation() wacht hierop.
      const picked = input.value;
      input._locating = window.ModaAdres.locate(s.query).then(loc => {
        if (loc && input.value === picked) {
          input._coords = { lat: loc.lat, lon: loc.lon };
          if (!input._postcode && loc.postcode) input._postcode = loc.postcode;
        }
      });
    }
    function setActive(i) {
      const els = list.querySelectorAll(".autocomplete__item");
      els.forEach(el => el.classList.remove("is-active"));
      if (i >= 0 && els[i]) { els[i].classList.add("is-active"); els[i].scrollIntoView({ block: "nearest" }); }
      activeIndex = i;
    }

    input.addEventListener("input", () => {
      input._coords = null;
      input._postcode = null;
      input._cleanAddress = null;
      input._locating = null;
      const q = input.value.trim();
      clearTimeout(debounce);
      if (q.length < 3) { close(); return; }
      debounce = setTimeout(async () => {
        // "Zoeken…" alleen tonen als het register niet meteen antwoordt.
        const slow = setTimeout(() => { if (input.value.trim() === q) status("Zoeken…"); }, 400);
        try {
          const items = await searchAddresses(q);
          if (input.value.trim() !== q) return;
          if (items.length) render(items);
          else status("Geen adres gevonden. We vinden adressen in Vlaanderen en Brussel.");
        } catch (e) {
          if (input.value.trim() === q) status("Adressen zoeken lukt nu niet. Typ je volledige adres, dan zoeken we het op bij het berekenen.");
        } finally {
          clearTimeout(slow);
        }
      }, 200);
    });
    input.addEventListener("keydown", (e) => {
      if (list.hidden) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(activeIndex + 1, suggestions.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(activeIndex - 1, 0)); }
      else if (e.key === "Enter" && activeIndex >= 0) { e.preventDefault(); pick(activeIndex); }
      else if (e.key === "Escape") { close(); }
    });
    list.addEventListener("mousedown", (e) => {
      const item = e.target.closest(".autocomplete__item");
      if (item) { e.preventDefault(); pick(parseInt(item.dataset.i, 10)); }
    });
    document.addEventListener("click", (e) => {
      if (!list.hidden && !e.target.closest(".autocomplete") ) close();
    });

    return { close };
  }

  // Hoofd-ophaaladres
  makeAutocomplete(address, acList);

  /* ===================== TUSSENSTOPPEN ===================== */
  function addStopRow() {
    const row = document.createElement("div");
    row.className = "calc__stop";
    row.innerHTML = `
      <div class="autocomplete calc__stop-ac">
        <input type="text" class="calc__stop-input" placeholder="Adres tussenstop…" autocomplete="off"
               role="combobox" aria-autocomplete="list" aria-expanded="false" />
        <ul class="autocomplete__list" role="listbox" hidden></ul>
      </div>
      <span class="calc__stop-fee">+€${MODA_CALC.stopFee}</span>
      <button type="button" class="calc__stop-remove" aria-label="Tussenstop verwijderen">×</button>`;
    stopsBox.appendChild(row);

    const input = row.querySelector(".calc__stop-input");
    const list  = row.querySelector(".autocomplete__list");
    makeAutocomplete(input, list);
    input.focus();

    row.querySelector(".calc__stop-remove").addEventListener("click", () => {
      row.style.animation = "calc-out .2s var(--ease) forwards";
      setTimeout(() => row.remove(), 180);
    });
  }
  if (addStop) addStop.addEventListener("click", addStopRow);

  function getStopInputs() {
    return [...stopsBox.querySelectorAll(".calc__stop-input")].filter(i => i.value.trim());
  }

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scrollBehavior = prefersReduced ? "auto" : "smooth";

  /* ===================== ZOEKBALK IN DE HERO ===================== */
  // Vult de calculator hieronder in en rekent meteen.
  const quick = document.getElementById("quickForm");
  if (quick) {
    const qAirport   = document.getElementById("q-airport");
    const qAddress   = document.getElementById("q-address");
    const qList      = document.getElementById("q-ac-list");
    const qPax       = document.getElementById("q-pax");
    const qAddrLabel = document.getElementById("q-address-label");
    const Q_LABELS   = { naar: "Ophaaladres", van: "Afzetadres", retour: "Uw adres" };

    makeAutocomplete(qAddress, qList);

    const qTrip = () => (quick.querySelector("input[name='qtrip']:checked") || {}).value || "naar";
    quick.querySelectorAll("input[name='qtrip']").forEach(r => r.addEventListener("change", () => {
      if (qAddrLabel) qAddrLabel.textContent = Q_LABELS[qTrip()] || Q_LABELS.naar;
    }));

    // Personen: knoppen − en +, altijd tussen 1 en 8
    const clampPax = v => Math.min(8, Math.max(1, parseInt(v, 10) || 1));
    const stepBtns = quick.querySelectorAll(".quick__step");
    function syncPax() {
      qPax.value = clampPax(qPax.value);
      stepBtns.forEach(b => {
        const n = +qPax.value;
        b.disabled = (b.dataset.step === "-1" && n <= 1) || (b.dataset.step === "1" && n >= 8);
      });
    }
    stepBtns.forEach(b => b.addEventListener("click", () => {
      qPax.value = clampPax(+qPax.value + +b.dataset.step);
      syncPax();
    }));
    qPax.addEventListener("change", syncPax);
    syncPax();

    quick.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!qAirport.value || !qAddress.value.trim()) { quick.reportValidity(); return; }

      // Alles overnemen in de calculator
      const trip  = qTrip();
      const radio = form.querySelector(`input[name='triptype'][value='${trip}']`);
      if (radio) { radio.checked = true; syncTripLabels(); }
      select.value = qAirport.value;
      if (returnSelect) returnSelect.value = qAirport.value;
      address.value = qAddress.value;
      // Wat de suggestielijst al wist (coördinaten, postcode) gaat mee.
      ["_coords", "_postcode", "_cleanAddress", "_locating"].forEach(k => { address[k] = qAddress[k] || null; });
      paxIn.value = clampPax(qPax.value);

      form.requestSubmit();

      // Naar de uitkomst. Op een smal scherm staat die onder het formulier.
      const narrow = window.matchMedia("(max-width: 720px)").matches;
      const target = narrow ? result : (form.closest(".calc") || form);
      target.scrollIntoView({ behavior: scrollBehavior, block: "start" });
    });
  }

  /* ===================== VERTREKBORD ===================== */
  const board = document.querySelector("[data-board]");
  if (board) {
    // Een klik kiest de luchthaven in de calculator, of (op aanvraag)
    // in het aanvraagformulier.
    board.addEventListener("click", (e) => {
      const row = e.target.closest(".board__row");
      if (!row) return;
      const later = fn => setTimeout(fn, prefersReduced ? 0 : 750);

      if (row.dataset.airport) {
        select.value = row.dataset.airport;
        if (returnSelect && !returnSelect.value) returnSelect.value = row.dataset.airport;
        const q = document.getElementById("q-airport");
        if (q) q.value = row.dataset.airport;
        document.getElementById("prijs").scrollIntoView({ behavior: scrollBehavior, block: "start" });
        later(() => address.focus({ preventScroll: true }));
      } else if (row.dataset.request) {
        const to = document.getElementById("to");
        if (to) to.value = row.dataset.request;
        document.getElementById("reserveer").scrollIntoView({ behavior: scrollBehavior, block: "start" });
        later(() => { const f = document.getElementById("from"); if (f) f.focus({ preventScroll: true }); });
      }
    });

    // Klok rechtsboven, zoals op een echt vertrekbord (Belgische tijd)
    const clock = board.querySelector("[data-board-clock]");
    if (clock) {
      const fmt = new Intl.DateTimeFormat("nl-BE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
      const tick = () => { clock.textContent = fmt.format(new Date()); };
      tick();
      setInterval(tick, 15000);
    }

    // De codes klappen één keer om als het bord in beeld komt: rij na
    // rij, letter na letter. Niet bij "minder beweging".
    if (!prefersReduced && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        if (!entries.some(en => en.isIntersecting)) return;
        io.disconnect();
        flipBoard();
      }, { threshold: 0.3 });
      io.observe(board);
    }

    function flipBoard() {
      const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const plan = [];
      board.querySelectorAll(".flap").forEach((flap, r) => {
        [...flap.children].forEach((el, c) => plan.push({ el, final: el.dataset.ch, end: 360 + r * 70 + c * 120 }));
      });
      const start = performance.now();
      const turn = el => {
        if (el.animate) el.animate([{ transform: "rotateX(0)" }, { transform: "rotateX(70deg)" }, { transform: "rotateX(0)" }], { duration: 70 });
      };
      const timer = setInterval(() => {
        const t = performance.now() - start;
        let busy = false;
        plan.forEach(p => {
          if (p.done) return;
          if (t >= p.end) { p.el.textContent = p.final; p.done = true; }
          else { p.el.textContent = ABC[Math.floor(Math.random() * ABC.length)]; busy = true; }
          turn(p.el);
        });
        if (!busy) clearInterval(timer);
      }, 70);
    }
  }

  /* ===================== RESULTAAT-WEERGAVE ===================== */
  // € 110, of € 4,50 als er centen zijn (bv. € 0,50 per km in /admin)
  const euro = n => "€" + (Number.isInteger(n)
    ? n.toLocaleString("nl-BE")
    : n.toLocaleString("nl-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  function showLoading() {
    result.innerHTML = `
      <div class="calc__state">
        <span class="calc__spinner" aria-hidden="true"></span>
        <p>Even je adres controleren…</p>
      </div>`;
  }
  function showError() {
    result.innerHTML = `
      <div class="calc__state calc__state--warn">
        <span class="calc__emoji">🤔</span>
        <h3>Adres niet gevonden</h3>
        <p>Kies je adres uit de suggestielijst terwijl je typt. We vinden adressen in Vlaanderen en Brussel. Woon je elders, of lukt het niet? Bel ons gerust even.</p>
        <div class="calc__actions">
          <a href="tel:${MODA_CALC.phone}" class="btn btn--primary">📞 Bel ${MODA_CALC.phoneNice}</a>
        </div>
      </div>`;
  }
  // Ophaaladres opsplitsen in een nette adresregel (zonder postcode) + de
  // postcode apart — voor het boekingsformulier. Gebruikt bij voorkeur de
  // gekozen suggestie; typte de bezoeker vrij, dan halen we de postcode
  // (4 cijfers) uit de tekst en strippen die eruit.
  function splitPickup() {
    if (address._cleanAddress) {
      return { addr: address._cleanAddress, postcode: address._postcode || "" };
    }
    const raw = address.value.trim();
    const m = raw.match(/\b(\d{4})\b/);
    const pc = m ? m[1] : "";
    let addr = raw;
    if (pc) {
      addr = raw.replace(pc, "")
                .replace(/\s{2,}/g, " ")
                .replace(/,\s*,/g, ",")
                .replace(/^[\s,]+|[\s,]+$/g, "")
                .trim();
    }
    return { addr: addr, postcode: pc };
  }

  // Google of ons script antwoordt niet, of er bestaat geen autoroute.
  function showProblem(code) {
    const noRoute = code === "geen_route";
    result.innerHTML = `
      <div class="calc__state calc__state--warn">
        <span class="calc__emoji">${noRoute ? "📍" : "📞"}</span>
        <h3>${noRoute ? "Geen route gevonden" : "Prijs berekenen lukt nu even niet"}</h3>
        <p>${noRoute
          ? "We vinden geen autoroute naar dit adres. Bel ons gerust, dan maken we een prijs op maat."
          : "Probeer het zo meteen nog eens, of bel ons: we geven je meteen een prijs."}</p>
        <div class="calc__actions">
          <a href="tel:${MODA_CALC.phone}" class="btn btn--primary">📞 Bel ${MODA_CALC.phoneNice}</a>
          <a href="#reserveer" class="btn btn--ghost">Prijs aanvragen</a>
        </div>
      </div>`;
  }

  const km = n => n.toLocaleString("nl-BE", { maximumFractionDigits: 1 });
  const row = (label, amount, cls = "") =>
    `<div class="calc__row${cls}"><span>${label}</span><span>${amount}</span></div>`;

  function showPrice(q) {
    const { triptype, airport, airportReturn, rides, stopLines, pax, rounded, roundDiff, addressText, stopTexts } = q;
    const isRetour = triptype === "retour";

    // Route-tekst en badge volgens de richting
    let routeText, badge;
    if (triptype === "van") {
      routeText = `${airport.label} → ${addressText}`;
      badge = "Richtprijs · enkele rit";
    } else if (isRetour) {
      routeText = airport.value === airportReturn.value
        ? `${addressText} ⇄ ${airport.label}`
        : `${airport.label} → ${addressText} → ${airportReturn.label}`;
      badge = "Richtprijs · heen en terug";
    } else {
      routeText = `${addressText} → ${airport.label}`;
      badge = "Richtprijs · enkele rit";
    }
    const via = stopTexts.length ? `<p class="calc__route calc__route--via">via ${stopTexts.join(" · ")}</p>` : "";

    // Prijsopbouw: per rit de vaste prijs, de omweg en extra personen,
    // dan de tussenstops en de afronding.
    const free = MODA_CALC.freeDetourKm;
    let rows = "";
    rides.forEach(r => {
      const head = rides.length > 1 ? `${r.label}: ${r.airport.label}` : r.airport.label;
      rows += row(`${head}<small>vaste prijs t.e.m. ${MODA_CALC.basePersons} pers.</small>`, euro(r.base));
      if (r.detourRounded > 0) {
        rows += r.extraKm > 0
          ? row(`Omweg ${r.detourRounded} km<small>${free} km inbegrepen, ${r.extraKm} km × ${euro(MODA_CALC.perExtraKm)}</small>`, "+ " + euro(r.kmCost))
          : row(`Omweg ${r.detourRounded} km<small>tot ${free} km inbegrepen</small>`, "inbegrepen");
      }
      if (r.extraPersons > 0) {
        rows += row(`${r.extraPersons} extra pers.<small>${euro(MODA_CALC.extraPersonFee)} per persoon</small>`, "+ " + euro(r.paxCost));
      }
    });
    stopLines.forEach((s, i) => {
      const name = `Tussenstop${stopLines.length > 1 ? " " + (i + 1) : ""}${isRetour ? " (heenrit)" : ""}`;
      rows += row(`${name}<small>${s.samePostcode ? "zelfde postcode als je adres" : s.text}</small>`, "+ " + euro(s.fee));
    });
    if (roundDiff !== 0) {
      rows += row(`Afgerond op ${euro(MODA_CALC.roundTo)}`, (roundDiff > 0 ? "+ " : "− ") + euro(Math.abs(roundDiff)));
    }
    rows += row(`Totaal (${pax} pers.)`, euro(rounded), " calc__row--total");

    result.innerHTML = `
      <div class="calc__state calc__state--ok">
        <span class="calc__badge">${badge}</span>
        <div class="calc__price">${euro(rounded)}</div>
        <p class="calc__route">${routeText}</p>
        ${via}
        <div class="calc__breakdown">${rows}</div>
        <p class="calc__fineprint">Berekend over de snelste route vanuit Heusden-Zolder, zonder file. Richtprijs, je krijgt steeds een definitieve bevestiging.</p>
        <button type="button" class="btn btn--primary btn--lg btn--block" id="calcToBooking">Reserveer deze rit →</button>
      </div>`;

    // Samenvatting voor de e-mail aan Moda: de km en de opbouw van de prijs.
    const parts = [];
    rides.forEach(r => {
      const p = [`${r.label.toLowerCase()} ${r.airport.label}: vaste prijs ${euro(r.base)}`];
      if (r.extraKm > 0) p.push(`omweg ${r.extraKm} km × ${euro(MODA_CALC.perExtraKm)} = ${euro(r.kmCost)}`);
      if (r.extraPersons > 0) p.push(`${r.extraPersons} extra pers. = ${euro(r.paxCost)}`);
      parts.push(p.join(", ") + ` (rit via klant ${km(r.routeKm)} km, rechtstreeks ${km(r.directKm)} km, omweg ${km(r.detourKm)} km)`);
    });
    stopLines.forEach(s => parts.push(`tussenstop ${s.text}: ${euro(s.fee)}${s.samePostcode ? " (zelfde postcode)" : ""}`));
    if (roundDiff !== 0) parts.push(`afgerond ${roundDiff > 0 ? "+" : "−"}${euro(Math.abs(roundDiff))}`);
    const summary = `${euro(rounded)} voor ${pax} pers. | ` + parts.join(" | ");

    document.getElementById("calcToBooking").addEventListener("click", () => {
      const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
      if (triptype === "van") {
        // Ophaling op de luchthaven, afzetten op het adres
        set("from", airport.label);
        set("to", addressText);
        set("postcode", "");
      } else {
        // Ophaling op het adres → postcode netjes in het aparte veld
        const pickup = splitPickup();
        set("from", pickup.addr);
        set("postcode", pickup.postcode);
        set("to", isRetour && airport.value !== airportReturn.value
          ? `${airport.label} (heen) / ${airportReturn.label} (terug)`
          : airport.label);
      }
      set("pax", pax);
      set("calcSummary", summary);
      const extraNotes = [];
      if (isRetour) {
        extraNotes.push(airport.value === airportReturn.value
          ? `Rit: heen én terug (${airport.label})`
          : `Rit: heen via ${airport.label}, terug via ${airportReturn.label}`);
      }
      if (stopTexts.length) extraNotes.push(`Tussenstop(pen): ${stopTexts.join("; ")}`);
      extraNotes.push(`Richtprijs calculator: ${euro(rounded)}`);
      const notes = document.getElementById("notes");
      if (notes) notes.value = extraNotes.join(" · ") + (notes.value ? `\n${notes.value}` : "");
      document.getElementById("reserveer").scrollIntoView({ behavior: "smooth" });
    });
  }

  /* ===================== BEREKENING ===================== */
  let runId = 0;   // alleen de laatste berekening mag het resultaat tonen

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }

    const triptype = getTripType();
    const airport  = MODA_CALC.airports.find(a => a.value === select.value);
    if (!airport) { form.reportValidity(); return; }

    // Terug-luchthaven kan verschillen van de heen-luchthaven (heen-én-terug).
    let airportReturn = airport;
    if (triptype === "retour") {
      airportReturn = MODA_CALC.airports.find(a => a.value === returnSelect.value) || airport;
    }

    const pax         = Math.min(Math.max(parseInt(paxIn.value, 10) || 1, 1), 8);
    const stopInputs  = getStopInputs();
    const addressText = address.value.trim();
    const stopTexts   = stopInputs.map(i => i.value.trim());

    showLoading();
    const myRun = ++runId;

    try {
      // 1. Adres en tussenstops opzoeken (plaats + postcode)
      const home = await resolveLocation(address);
      if (myRun !== runId) return;
      if (!home) { showError(); return; }
      const stops = [];
      for (const inp of stopInputs) {
        const loc = await resolveLocation(inp);
        if (myRun !== runId) return;
        if (!loc) { showError(); return; }
        stops.push(loc);
      }

      // 2. De ritten. Tussenstops horen bij de rit naar de luchthaven
      //    (bij "van" tussen luchthaven en adres).
      const plan = triptype === "van"
        ? [{ label: "Rit", airport, dir: "back", via: [...stops, home] }]
        : triptype === "retour"
          ? [{ label: "Heenrit",  airport,                dir: "out",  via: [home, ...stops] },
             { label: "Terugrit", airport: airportReturn, dir: "back", via: [home] }]
          : [{ label: "Rit", airport, dir: "out", via: [home, ...stops] }];
      if (plan.some(r => !Number.isFinite(r.airport.lat) || !Number.isFinite(r.airport.lon))) {
        showProblem(); return;
      }
      const routes = await Promise.all(plan.map(r => fetchRoute(r.airport, r.via, r.dir)));
      if (myRun !== runId) return;

      // 3. Prijs per rit: vaste prijs + km boven de gratis omweg + extra personen
      const extraPersons = Math.max(0, pax - MODA_CALC.basePersons);
      const rides = plan.map((r, i) => {
        const d = routes[i];
        const detourRounded = Math.round(d.detour_km);
        const extraKm = Math.max(0, detourRounded - MODA_CALC.freeDetourKm);
        const kmCost  = extraKm * MODA_CALC.perExtraKm;
        const paxCost = extraPersons * MODA_CALC.extraPersonFee;
        return {
          ...r, routeKm: d.route_km, directKm: d.direct_km, detourKm: d.detour_km,
          detourRounded, extraKm, kmCost, base: r.airport.price, extraPersons, paxCost,
          total: r.airport.price + kmCost + paxCost,
        };
      });

      // 4. Tussenstops: goedkoper met dezelfde postcode als het adres
      const homePc = home.postcode || "";
      const stopLines = stops.map((s, i) => {
        const same = !!homePc && s.postcode === homePc;
        return { text: stopTexts[i], samePostcode: same, fee: same ? MODA_CALC.stopFeeSamePostcode : MODA_CALC.stopFee };
      });
      const stopsFee = stopLines.reduce((t, s) => t + s.fee, 0);

      // 5. Totaal, afgerond op € 5 (of wat er in /admin staat)
      const subtotal  = rides.reduce((t, r) => t + r.total, 0) + stopsFee;
      const rounded   = Math.round(subtotal / MODA_CALC.roundTo) * MODA_CALC.roundTo;
      const roundDiff = Math.round((rounded - subtotal) * 100) / 100;

      showPrice({ triptype, airport, airportReturn, rides, stopLines, pax, rounded, roundDiff, addressText, stopTexts });
    } catch (err) {
      if (myRun !== runId) return;
      showProblem(err && err.code);
    }
  });
}
