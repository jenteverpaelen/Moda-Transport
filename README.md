# Moda — Website

De volledige online aanwezigheid van **Moda** uit Heusden-Zolder, met één overzichtspagina
en drie onderdelen: luchthavenvervoer, transport en travel.

Gebouwd met **[Astro](https://astro.build)** en gehost op **Cloudflare**. De site
wordt vooraf omgezet naar gewone HTML-bestanden: er draait geen server, er is geen
database en er is geen CMS. Dus niets dat kan stukgaan, en gratis te hosten.

> *"Reizen zonder zorgen"*

> **Welke versie is dit?** Dit is de site zoals ze er op 4 augustus 2026 uitzag. Het
> latere herontwerp (de luchthavensite rond de terugrekening, eind augustus) staat
> bewaard op de branch **`herbouw-29-augustus`**.

---

## 🚀 Lokaal werken

Eén keer de onderdelen installeren:

```bash
npm install
```

Daarna de site starten terwijl je eraan werkt (past zich meteen aan bij elke wijziging):

```bash
npm run dev
```

Open het adres dat in je scherm verschijnt, meestal <http://localhost:4321>.

| Commando | Wat het doet |
| --- | --- |
| `npm run dev` | Start de site lokaal terwijl je eraan werkt |
| `npm run build` | Bouwt de kant-en-klare site naar `dist/` |
| `npm run preview` | Toont de gebouwde site zoals hij online komt |
| `npm run deploy` | Bouwt de site en zet hem meteen online bij Cloudflare |

> Dubbelklikken op een HTML-bestand werkt niet, en dat hoort zo:
> gebruik `npm run dev`.

## ✏️ Waar pas je wat aan?

De teksten en opmaak staan in de pagina's zelf. De gegevens die het vaakst wijzigen staan
apart in **`public/content/`**, zodat je daarvoor niet in de HTML hoeft:

| Bestand | Wat erin staat |
| --- | --- |
| `public/content/settings.json` | Telefoon, e-mail, WhatsApp-nummer en adres |
| `public/content/prices.json` | Luchthavens, tarieven, supplementen en korting |
| `public/content/reviews.json` | Klantenreviews |
| `public/content/travel-posts.json` | De reizen in de galerij op `/travel` |

Pas je zo'n bestand aan en push je het, dan zet Cloudflare de site vanzelf opnieuw online.

Prijzen, contactgegevens en reviews kan je ook zonder code aanpassen, via het beheerscherm
op **`/admin/`**. Hoe je daar inlogt, staat in **[ADMIN.md](ADMIN.md)**.

> **Let op:** blijf bij geldige JSON — dubbele aanhalingstekens rond tekst, en geen komma
> achter het laatste item. Klopt een bestand niet, dan valt de site netjes terug op de
> waarden die in de code staan; er gaat dus niets stuk, maar je wijziging is niet zichtbaar.

## 📁 Structuur

```
Moda-Transport/
├── src/pages/                 ← de pagina's van de site
│   ├── index.astro            ← het overzicht (de hoofdpagina)
│   ├── luchthaven/index.astro ← luchthavenvervoer
│   ├── transport/index.astro  ← transport & sneltransport
│   └── travel/index.astro     ← Moda Travel (reisbureau)
├── public/                    ← wordt onaangeroerd meegekopieerd
│   ├── content/               ← 👈 de gegevens hierboven
│   ├── assets/css|js|images/  ← vormgeving, scripts en foto's
│   ├── _redirects             ← doorstuurregels
│   ├── robots.txt
│   └── sitemap.xml
├── astro.config.mjs           ← instellingen van de bouwstap
├── wrangler.jsonc             ← instellingen voor Cloudflare
├── .nvmrc                     ← Node-versie voor Cloudflare
└── dist/                      ← het bouwresultaat (staat niet in de repo)
```

De adressen op de site volgen de mappen in `src/pages/`:
`/` · `/luchthaven/` · `/transport/` · `/travel/`

## ☁️ Online zetten (Cloudflare)

De site staat bij Cloudflare onder de naam **`moda-transport`**. Elke push naar de branch
`claude/moda-transport-website-xo8e61` zet hem vanzelf opnieuw online.

Cloudflare doet daarbij twee dingen:

1. **Bouwen** met `npm run build`, wat de kant-en-klare bestanden in `dist/` zet.
2. **Online zetten** met `npx wrangler deploy`, dat enkel die bestanden uploadt.

Wat waar staat, ligt vast in **`wrangler.jsonc`**. Dit bestand moet blijven staan:
ontbreekt het, dan gaat Cloudflare het project zelf proberen in te stellen en bouwt het de
site om naar een draaiende server. Dat werkt hier niet, en dan faalt de bouwstap.

### Routeberekening (Google)

Eén klein script draait wel bij Cloudflare: **`worker/index.js`**, op het adres
`/api/route`. Het vraagt bij Google de snelste route met de auto op, **zonder live
verkeer**, zodat file de prijs nooit verandert. Elke rit begint bij Moda,
Beringersteenweg 14. Al de rest van de site blijft gewone bestanden uit `dist/`.

Het script heeft een Google-sleutel nodig (Routes API). Die staat **nooit** in deze repo,
alleen bij Cloudflare: Worker **`moda-transport`** → **Settings** → **Variables and
Secrets** → **Add** → type **Secret**, naam **`GOOGLE_MAPS_API_KEY`**. Zonder sleutel
antwoordt `/api/route` met `geen_sleutel`. Beperk de sleutel bij Google met **API
restriction** tot alleen de **Routes API** (geen "Websites"- of "IP addresses"-beperking:
de sleutel wordt vanuit Cloudflare gebruikt, niet vanuit de browser).

Om zeker onder de 10.000 gratis routes per maand van Google te blijven:

- **Maandteller:** hoogstens `MONTHLY_GOOGLE_LIMIT` vragen per maand (standaard 9.500),
  geteld in Amerikaanse westkusttijd zoals Google. Drukke zomerdagen mogen zo meer
  gebruiken dan rustige.
- **Dagrem tegen misbruik:** hoogstens `DAILY_GOOGLE_LIMIT` per dag (standaard 1.000).
  Is een van beide op, dan vraagt het script niets meer aan Google en antwoordt het
  `maximum_bereikt`; de calculator verwijst dan naar de telefoon.
- **Geheugen:** de vaste rit Moda ↔ luchthaven wordt een week onthouden, elke rit langs
  een klant 30 dagen. Opnieuw rekenen voor hetzelfde adres kost dus niets en geeft
  dezelfde km.

Alles zit in een Durable Object (`RouteBudget`), zodat de tellers overal exact kloppen.

### Hoe de prijs berekend wordt

Afgesproken met Moda (december 2026), uitgewerkt in `public/assets/js/calculator.js`.
De bedragen staan in `public/content/prices.json` en zijn aan te passen in `/admin/`.

1. Elke rit begint bij Moda. Elke luchthaven heeft een vaste prijs voor 2 personen.
2. **Omweg** = snelste route Moda → klant → luchthaven, min de snelste route Moda →
   luchthaven. Bij ophalen aan de luchthaven omgekeerd (luchthaven → klant → Moda).
3. Tot **15 km** omweg blijft het de vaste prijs; elke km daarboven kost **€ 1**.
4. **€ 5 per extra persoon**, per rit.
5. **Tussenstop € 10**, of **€ 5** met dezelfde postcode als het adres. De km via de
   tussenstop tellen mee in de omweg (bij heen en terug op de heenrit).
6. **Heen en terug** = twee ritten opgeteld, zonder korting.
7. Geen afstandsgrens. Het **totaal wordt afgerond op € 5** (122 → 120, 123 → 125).

De km en de opbouw van de prijs gaan mee in de aanvraagmail.

Bij een overdracht maakt de nieuwe eigenaar een eigen Google-project en sleutel aan, en
vervang je alleen die ene waarde in Cloudflare. Aan de code verandert niets.

Lokaal testen met de echte Cloudflare-opstelling: `npm run cloudflare`. Zet de sleutel
dan in een bestand `.dev.vars` (`GOOGLE_MAPS_API_KEY=...`); dat bestand wordt nooit
meegepusht.

De juiste Node-versie staat in `.nvmrc`, en `public/_redirects` wordt automatisch
opgepikt. Een eigen domein koppel je in Cloudflare bij de site onder **Domains & Routes**.

## ✉️ Formulieren

De contact- en offerteformulieren versturen via **Web3Forms** (gratis, geen server nodig).
Lukt dat niet, dan opent de site automatisch het e-mailprogramma van de bezoeker als
terugvaloptie.

## 📸 Foto's vervangen

Zet je nieuwe foto in `public/assets/images/` en verwijs ernaar met een pad dat begint
met `/assets/images/…`.

---

Gemaakt met oog voor snelheid, toegankelijkheid en eenvoud in onderhoud.
