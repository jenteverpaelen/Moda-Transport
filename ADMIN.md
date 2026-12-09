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

### "Sign In with GitHub" — nog in te stellen

Deze knop heeft een klein inlogscriptje op Cloudflare nodig, met de naam
**`sveltia-cms-auth`** op het adres `https://sveltia-cms-auth.jenteverpaelen2.workers.dev`
(dat adres staat al in `public/admin/config.yml`). Dat scriptje bestaat nog niet. Zolang
het er niet is, geeft deze knop een foutmelding; gebruik dan de token hierboven.

Instellen gaat zo:

1. **Het scriptje plaatsen:** op <https://github.com/sveltia/sveltia-cms-auth> op
   **Deploy to Cloudflare Workers** klikken, met het Cloudflare-account waar ook
   `moda-transport` op staat. Geef het de naam `sveltia-cms-auth`.
2. **Een inlogapp bij GitHub:** GitHub → **Settings → Developer settings → OAuth Apps →
   New OAuth App**:
   - **Application name:** `Moda beheerscherm`
   - **Homepage URL:** `https://transportdemo.vpsites.be`
   - **Authorization callback URL:** `https://sveltia-cms-auth.jenteverpaelen2.workers.dev/callback`

   Daarna **Generate a new client secret** en de Client ID en het secret noteren.
3. **De sleutels bij het scriptje zetten:** in Cloudflare bij de Worker
   `sveltia-cms-auth` → **Settings → Variables and Secrets**:

   | Naam | Waarde |
   | --- | --- |
   | `GITHUB_CLIENT_ID` | de Client ID |
   | `GITHUB_CLIENT_SECRET` | het client secret (als **Secret**) |
   | `ALLOWED_DOMAINS` | `transportdemo.vpsites.be, moda-transport.jenteverpaelen2.workers.dev, moda-sneltransport.be, www.moda-sneltransport.be` |

   `ALLOWED_DOMAINS` zorgt dat enkel deze sites het scriptje kunnen gebruiken. Komt de
   site later op een ander adres, voeg dat adres hier toe.

---

## Goed om te weten

- **Lokaal uitproberen:** `npm run dev`, dan naar <http://localhost:4321/admin/> en
  **Work with Local Repository** kiezen (enkel in Chrome of Edge). Dan bewerk je de
  bestanden op je eigen computer, zonder GitHub.
- **Velden toevoegen of hernoemen:** de velden staan in `public/admin/config.yml` en moeten
  overeenkomen met de JSON-bestanden in `public/content/` die de site leest.
- **Interne code van een luchthaven** (`zaventem`, `charleroi`, …) liefst niet wijzigen bij
  een bestaande luchthaven: de prijscalculator gebruikt die code.
