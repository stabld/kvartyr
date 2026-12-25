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
- V Supabase vypnout Confirm email (Authentication > Sign In / Providers > Email), jinak nové účty čekají na e-mail, který cizím lidem nepřijde.
- Později vlastní SMTP, bez něj nejde obnovit zapomenuté heslo.

## Správa

Kdo je v tabulce `admins`, vidí v profilu odkaz Nahlášené inzeráty. Po třech nahlášeních se inzerát sám skryje.
Fotky se před nahráním zmenší v prohlížeči a ukládají se do úložiště `fotky`. Pokoj musí mít aspoň jednu fotku, hlídá to formulář. Ukázky mají kreslený obrázek.
