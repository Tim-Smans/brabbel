# Brabbel

Woorden leggen met je vrienden: een multiplayer woordspel met lobbies, realtime spelen, chat, vrienden, bots, ratings en een Brabbelboek met door de groep goedgekeurde woorden.

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind 4 · Supabase (Postgres, Auth met Discord, Realtime) · Drizzle ORM · Vitest · Vercel.

## Structuur

| Map | Wat |
|---|---|
| `src/engine/` | Spelregels als pure TypeScript: bord, zak, validatie, score, betwisten, bot. Geen React, geen database. |
| `src/lib/` | Serverlogica: lobbies, spellen, statistieken, vrienden, realtime-pings, woordenlijsten. |
| `src/app/` | Pagina's en server actions. |
| `src/components/` | UI: bord, rek, speltafel, chat, menu. |
| `data/words/` | Genormaliseerde woordenlijsten (zie `data/words/LICENSE.md`). |
| `drizzle/` | Databasemigraties. |

De server is de baas: alle spelstatus (zak, rekken) staat alleen in Postgres. Na elke wijziging stuurt de server een realtime-ping met alleen een versienummer; elke speler haalt daarna zijn eigen afgeschermde beeld op.

## Lokaal draaien

```bash
cp .env.example .env.local   # en vul in
npm install
npm run db:migrate
npm run dev
```

In `npm run dev` draait de app op een **lokale in-memory database** (PGlite) in plaats van Supabase-Postgres: elke herstart begint leeg, en `db:migrate` is dan niet nodig. Inloggen met Discord en realtime lopen nog wel via Supabase. Zet `DEV_DB=remote` in `.env.local` om in dev toch `DATABASE_URL` te gebruiken.

Op de loginpagina staat in dev een knop **Log in als Tester**: een vast testaccount (alleen in development), handig om in een incognitovenster tegen jezelf te spelen.

Handige scripts: `npm test`, `npm run typecheck`, `npm run lint`, `npm run db:generate` (na een schemawijziging), `npm run db:studio`.

Woordenlijsten opnieuw bouwen (alleen bij een nieuwe bronversie):

```bash
node scripts/build-wordlists.mts nl=<opentaal-wordlist.txt> en=<enable1.txt> de=<words> fr=<index.json> it=<280000_parole_italiane.txt> sv=<swe_wordlist> ja=<jmdict-eng-*.json>
```

Elke subset van talen kan los opnieuw gebouwd worden; de bronnen staan bovenaan het script.

## Deployen (Vercel)

1. Importeer de repo in Vercel. `vercel.json` zet de functies in Frankfurt (`fra1`), naast de Supabase-database.
2. Zet de environment variables uit `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL` (transaction pooler, poort 6543).
3. Supabase → Authentication → URL Configuration: Site URL = productie-URL, en voeg `https://<domein>/**` toe aan Redirect URLs.
4. Nieuwe migraties draai je lokaal met `npm run db:migrate` (de database is dezelfde).

## Credits

Nederlandse woorden: [OpenTaal](https://opentaal.org) (BSD / CC BY 3.0). Engelse woorden: ENABLE (publiek domein). Duitse, Franse, Italiaanse, Zweedse en Japanse woorden: zie [data/words/LICENSE.md](data/words/LICENSE.md) (Japans: JMdict © EDRDG, CC BY-SA 4.0).
