/* =========================================================
   MODA — Adressen zoeken in het Vlaamse adressenregister
   ---------------------------------------------------------
   Gedeeld door de prijscalculator (calculator.js) en het
   boekingsformulier (address.js).

   Bron: Geolocation API van Digitaal Vlaanderen
   (geo.api.vlaanderen.be), gebaseerd op het officiële
   adressenregister. Gratis, geen sleutel nodig, en snel
   (meestal 0,1 tot 0,2 seconden).

   Dekt Vlaanderen en Brussel (Nederlandse straatnamen).
   Adressen in Wallonië of het buitenland staan er niet in.

   Wacht nooit lang: een suggestie die na 3 seconden nog niet
   binnen is, wordt opgegeven.
   ========================================================= */
(function () {
  var BASE = "https://geo.api.vlaanderen.be/geolocation/v4";
  var SUGGEST_TIMEOUT = 3000;
  var LOCATE_TIMEOUT = 4000;

  function getJson(url, ms) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (res) { if (!res.ok) throw new Error("network"); return res.json(); })
      .finally(function () { clearTimeout(timer); });
  }

  // Busnummers staan in het register als "14_4": toon dat als "14 bus 4".
  function niceNumber(nr) {
    return (nr || "").replace(/_/g, " bus ");
  }

  /* Eén suggestie van het register uit elkaar halen.
     "Paalseweg 10, 3980 Tessenderlo-Ham"  -> volledig adres
     "Stationsstraat, Hasselt"             -> alleen straat (nog geen nummer)
     "Heusden-Zolder"                      -> alleen gemeente */
  function parseSuggestion(text) {
    var comma = text.lastIndexOf(", ");
    var left = comma >= 0 ? text.slice(0, comma) : "";
    var right = comma >= 0 ? text.slice(comma + 2) : text;

    var pc = right.match(/^(\d{4})\s+(.+)$/);
    var postcode = pc ? pc[1] : "";
    var city = pc ? pc[2] : right;

    // Alleen een volledig adres heeft een postcode; dan staat het
    // huisnummer achteraan de straat.
    var street = left, housenumber = "";
    if (postcode) {
      var m = left.match(/^(.*?)\s+(\d+\S*)$/);
      if (m) { street = m[1]; housenumber = m[2]; }
    }

    var kind = !left ? "gemeente" : (postcode ? "adres" : "straat");
    var line1 = kind === "gemeente" ? city : [street, niceNumber(housenumber)].filter(Boolean).join(" ");
    var line2 = kind === "gemeente" ? "Gemeente" : [postcode, city].filter(Boolean).join(" ");

    return {
      kind: kind,
      query: text,            // precies zoals het register het schrijft, voor locate()
      street: street,
      housenumber: niceNumber(housenumber),
      postcode: postcode,
      city: city,
      line1: line1,
      line2: line2,
      full: kind === "gemeente" ? city : line1 + ", " + [postcode, city].filter(Boolean).join(" ")
    };
  }

  /* Suggesties terwijl de bezoeker typt. Geeft een lijst terug, of
     gooit een fout als het register niet (op tijd) antwoordt. */
  function suggest(q) {
    return getJson(BASE + "/Suggestion?c=6&q=" + encodeURIComponent(q), SUGGEST_TIMEOUT)
      .then(function (data) {
        return (data.SuggestionResult || []).map(parseSuggestion);
      });
  }

  /* De exacte plaats van één adres: coördinaten en postcode.
     Geeft null als het adres niet gevonden wordt. */
  function locate(text) {
    return getJson(BASE + "/Location?c=1&q=" + encodeURIComponent(text), LOCATE_TIMEOUT)
      .then(function (data) {
        var r = (data.LocationResult || [])[0];
        if (!r || !r.Location) return null;
        return {
          lat: r.Location.Lat_WGS84,
          lon: r.Location.Lon_WGS84,
          postcode: r.Zipcode || "",
          city: r.Municipality || "",
          street: r.Thoroughfarename || "",
          housenumber: niceNumber(r.Housenumber || ""),
          formatted: (r.FormattedAddress || "").replace(/(\d)_(\w)/g, "$1 bus $2")
        };
      });
  }

  /* Kiest de bezoeker een straat zonder huisnummer, zet dan
     "Straat , Gemeente" in het veld met de cursor vóór de komma,
     zodat het nummer meteen ingetypt kan worden. Typte de bezoeker
     al een nummer, dan wordt dat meteen ingevuld. */
  function fillStreet(input, s, typedNumber) {
    var before = s.street + " " + (typedNumber || "");
    input.value = before + ", " + s.city;
    var pos = typedNumber ? input.value.length : before.length;
    try { input.setSelectionRange(pos, pos); } catch (e) { /* niet elk veld */ }
    input.focus();
  }

  window.ModaAdres = { suggest: suggest, locate: locate, fillStreet: fillStreet };
})();
