# Kvartýr

Web pro mobil, kde studenti v Brně hledají pokoj nebo spolubydlící. Umí inzeráty, shodu podle návyků a kontakt přes Instagram nebo Facebook.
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
- Vlastní SMTP pro přihlašovací e-maily (vestavěné odesílání Supabase je jen na zkoušení).
- Doplnit provozovatele a kontakt do stránky Soukromí a pravidla (`src/views.js`, funkce `rules`) a nechat ji zkontrolovat.
- Určit, kdo čte tabulku `reports` s nahlášenými inzeráty.
- Ověřit přiřazení škol ke čtvrtím v `src/constants.js`.

Zatím chybí fotky pokojů, místo nich se kreslí obrázek.
