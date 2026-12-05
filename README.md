# WormoCid

Topnička igra s crvima za mobitel: razoriv teren, bazuke, meteori, kiselina, 8 mapa.
Igra se protiv računala, udvoje na istom mobitelu ili **online** – svatko na svom mobitelu, spajanje po kodu od 4 znaka.

## Kako radi

- `server.js` (Node 18+, bez vanjskih paketa) poslužuje igru iz `public/` i spaja dva igrača u sobu preko WebSocketa.
- Igra se instalira kao aplikacija (PWA): na mobitelu „Dodaj na početni zaslon” / „Instaliraj”.
- **Ažuriranje je automatsko:** svaka nova verzija u ovom repozitoriju sama se objavi na Renderu, a igra je povuče pri sljedećem otvaranju (u izborniku se pojavi gumb „Osvježi”).

## Objava (jednom)

**Igra:** https://nifurdi.github.io/WormoCid/ (GitHub Pages, grana `gh-pages` se puni sama iz `public/`). Online igra ide preko besplatnog javnog MQTT posrednika (HiveMQ, rezerva EMQX), pa vlastiti poslužitelj nije potreban. `server.js` i `render.yaml` ostaju kao rezerva (`?ws`).

## Lokalno

```bash
node server.js
# otvori http://localhost:3000
```

## Android aplikacija (.apk)

Najnoviji APK: **https://github.com/nifurdi/WormoCid/releases/download/apk/WormoCid.apk**

GitHub ga sam izradi (`.github/workflows/apk.yml`) kad se promijeni mapa `android/`. Aplikacija učitava igru s Rendera, pa se igra u njoj ažurira sama.
