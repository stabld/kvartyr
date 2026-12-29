# Naprivátě

Web pro mobil, kde studenti v Brně a Olomouci hledají pokoj nebo spolubydlící. Umí inzeráty, shodu podle návyků a kontakt přes Instagram nebo Facebook.
Frontend je Vite a čistý JavaScript, účty a databázi obstará Supabase.

## Spuštění

1. V projektu Supabase spusťte postupně všechny soubory z `supabase/migrations` (SQL Editor nebo `supabase db push`).
2. V Authentication > URL Configuration nastavte adresu webu jako Site URL i Redirect URL.
3. Zkopírujte `.env.example` do `.env.local` a doplňte adresu projektu a veřejný klíč.
4. `npm install` a `npm run dev`. Pro hosting `npm run build`, výsledek je ve složce `dist`.

## Testy databáze

`PGHOST=... PGUSER=... npm run test:db` založí v běžném PostgreSQL databázi `kvartyr_test`
a ověří pravidla přístupu. Existující databázi toho jména smaže.

## Před spuštěním pro veřejnost

- Vypnout ukázkové inzeráty: smazat `VITE_SAMPLES` v `netlify.toml` (a případně `src/samples.js`).
- V Supabase vypnout Confirm email (Authentication > Sign In / Providers > Email), jinak nové účty čekají na e-mail, který cizím lidem nepřijde.
- Později vlastní SMTP, bez něj nejde obnovit zapomenuté heslo.

## Mapa, vzdálenosti a jazyky

- Mapu kreslí Leaflet nad dlaždicemi OpenStreetMap (zdarma, bez klíče, [podmínky](https://operations.osmfoundation.org/policies/tiles/)). Při velkém provozu je potřeba jiný zdroj dlaždic: adresa je v `src/map.js` a v CSP v `netlify.toml`.
- Poloha pokoje se ukládá na tři desetinná místa, asi 100 metrů. Zaokrouhluje prohlížeč i databáze.
- Zastávky, obchody a fakulty jsou v `public/geo`. Obnoví je `scripts/geo.py`, návod je v něm. Shrnutí pokoje se skládá z těchto dat, není v něm AI.
- Texty se píšou česky v kódu přes `tr()`, překlady jsou v `src/texts.js`. `npm run test:lang` ohlídá, že žádný nechybí.

## Shoda

- Kouření a zvířata jsou stopka: když se v nich dva lidé rozcházejí úplně, místo procent se ukáže „Nesedí“ a nabídka je na konci. Pravidla jsou v `src/constants.js`.
- Dokud člověk neodpoví na všech pět otázek, procenta se neukazují. V inzerátu jsou otázky povinné.

## Obnova hesla

- `#zapomenute-heslo` pošle odkaz, `#obnova-<kód>` nebo `#nove-heslo` nastaví nové heslo. Ostatní zařízení se přitom odhlásí.
- Bez vlastního SMTP (Supabase, Authentication > Emails > SMTP Settings) dojde e-mail jen členům týmu v Supabase.
- Po zapnutí SMTP vložte `supabase/templates/recovery.html` do šablony Reset Password (Authentication > Emails). Funguje i výchozí šablona, ale její odkaz může spotřebovat antivirová kontrola pošty.

## Správa

Kdo je v tabulce `admins`, vidí v profilu odkaz Nahlášené inzeráty. Po třech nahlášeních se inzerát sám skryje.
Kdo takový inzerát smaže, 30 dní nepřidá nový. Omezení zruší `delete from reports where owner_id = '...' and listing_id is null`.
Cizí kontakt vydává funkce `listing_contact`, nejvýš 60 lidí za den na účet. Jeden účet nahlásí nejvýš 10 inzerátů denně.
Fotky se před nahráním zmenší v prohlížeči a ukládají se do úložiště `fotky`. Pokoj musí mít aspoň jednu fotku, hlídá to formulář. Ukázky mají kreslený obrázek.
