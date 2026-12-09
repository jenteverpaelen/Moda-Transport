# Prijzen en gegevens aanpassen — het beheerscherm op /admin/

Op **`/admin/`** (nu: <https://transportdemo.vpsites.be/admin/>) pas je zonder code aan:

| Onderdeel | Wat |
| --- | --- |
| **Prijzen** | Luchthavens en hun prijs, supplement per extra persoon en per tussenstop, korting op heen én terug, de straal van de vaste prijs |
| **Contactgegevens** | Telefoon, e-mail, WhatsApp-nummer en -startbericht, adres |
| **Reviews** | Klantenreviews: naam, sterren, datum, tekst |

Wat je opslaat, gaat als gewoon bestand naar GitHub (`public/content/*.json`). Cloudflare
zet de site daarna binnen een paar minuten vanzelf opnieuw online. Er is geen database
of server bij nodig.

---

## Inloggen

Wie inlogt, heeft een GitHub-account nodig met schrijfrechten op
**jenteverpaelen/Moda-Transport**. Iemand anders toegang geven: in de repo
**Settings → Collaborators → Add people**, rol **Write**.

Er zijn twee knoppen.

### "Sign In Using Access Token" — werkt meteen

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens
   → Generate new token**.
2. **Repository access:** *Only select repositories* → `jenteverpaelen/Moda-Transport`.
3. **Permissions → Repository permissions → Contents:** *Read and write*.
4. Kies een vervaldatum, klik **Generate token** en kopieer de token.
5. Op `/admin/` op **Sign In Using Access Token** klikken en de token plakken.

Een token is zoals een wachtwoord: niet doorsturen en nergens anders invullen.

### "Sign In with GitHub" — één klik

Deze knop gebruikt een klein inlogscriptje op Cloudflare: de Worker
**`sveltia-cms-auth`** op `https://sveltia-cms-auth.jenteverpaelen2.workers.dev` (dat adres
staat in `public/admin/config.yml`). Het is de officiële code van
<https://github.com/sveltia/sveltia-cms-auth> (`src/index.js`, ongewijzigd), op 9 december
2026 met `wrangler deploy` geplaatst, met `ALLOWED_DOMAINS` als gewone variabele.

Ben je in je browser al aangemeld bij GitHub, dan is het één klik. De eerste keer vraagt
GitHub nog één keer om **Authorize**. Daarna onthoudt het beheerscherm je: de volgende keer
zit je er meteen in.

Het scriptje heeft daarvoor een inlogapp bij GitHub nodig:

1. **De inlogapp bij GitHub:** GitHub → **Settings → Developer settings → OAuth Apps →
   New OAuth App** (<https://github.com/settings/applications/new>):
   - **Application name:** `Moda beheerscherm`
   - **Homepage URL:** `https://transportdemo.vpsites.be`
   - **Authorization callback URL:** `https://sveltia-cms-auth.jenteverpaelen2.workers.dev/callback`

   Daarna **Generate a new client secret** en de Client ID en het secret noteren.
2. **De twee sleutels bij het scriptje zetten:** in Cloudflare bij de Worker
   `sveltia-cms-auth` → **Settings → Variables and Secrets → Add**, allebei van het type
   **Secret** (een gewone variabele wordt bij een volgende `wrangler deploy` gewist):

   | Naam | Waarde |
   | --- | --- |
   | `GITHUB_CLIENT_ID` | de Client ID |
   | `GITHUB_CLIENT_SECRET` | het client secret |

   Daarna **Deploy** klikken.

`ALLOWED_DOMAINS` staat er al: `transportdemo.vpsites.be, moda-transport.jenteverpaelen2.workers.dev,
moda-sneltransport.be, www.moda-sneltransport.be`. Zo kunnen enkel deze sites het scriptje
gebruiken. Komt de site later op een ander adres, voeg dat adres hier toe.

---

## Goed om te weten

- **Lokaal uitproberen:** `npm run dev`, dan naar <http://localhost:4321/admin/> en
  **Work with Local Repository** kiezen (enkel in Chrome of Edge). Dan bewerk je de
  bestanden op je eigen computer, zonder GitHub.
- **Velden toevoegen of hernoemen:** de velden staan in `public/admin/config.yml` en moeten
  overeenkomen met de JSON-bestanden in `public/content/` die de site leest.
- **Interne code van een luchthaven** (`zaventem`, `charleroi`, …) liefst niet wijzigen bij
  een bestaande luchthaven: de prijscalculator gebruikt die code.
