export const CITIES = ['Brno', 'Olomouc'];
export const NO_SCHOOL = 'Jiná nebo nestuduji';

// Čtvrť: [školy poblízku, střed čtvrti na mapě]. Školy podle adres fakult, středy z Overture Maps (2026-12).
const PLACES = {
  Brno: {
    'Střed': [['MU', 'JAMU', 'VUT'], 49.195, 16.608],
    'Staré Brno': [['MU', 'VUT'], 49.188, 16.599],
    'Veveří': [['MU', 'VUT', 'UNOB'], 49.202, 16.595],
    'Ponava': [['MU', 'VUT', 'VETUNI'], 49.212, 16.597],
    'Královo Pole': [['VUT', 'VETUNI', 'MU'], 49.227, 16.592],
    'Žabovřesky': [['VUT', 'VETUNI', 'MU'], 49.214, 16.579],
    'Černá Pole': [['MENDELU', 'MU'], 49.208, 16.614],
    'Husovice': [['MENDELU'], 49.212, 16.631],
    'Lesná': [['MENDELU'], 49.226, 16.627],
    'Bohunice': [['MU'], 49.170, 16.579],
    'Starý Lískovec': [['MU'], 49.170, 16.561],
    'Nový Lískovec': [['MU'], 49.182, 16.561],
    'Bystrc': [[], 49.226, 16.530],
    'Židenice': [[], 49.198, 16.644],
    'Líšeň': [[], 49.208, 16.687],
  },
  Olomouc: {
    'Centrum': [['UP'], 49.594, 17.252],
    'Nová Ulice': [['UP'], 49.584, 17.234],
    'Tabulový Vrch': [['UP'], 49.589, 17.232],
    'Neředín': [['UP'], 49.591, 17.221],
    'Hejčín': [['UP'], 49.604, 17.235],
    'Řepčín': [[], 49.608, 17.233],
    'Lazce': [['UP'], 49.604, 17.256],
    'Klášterní Hradisko': [['UP'], 49.607, 17.264],
    'Bělidla': [['UP'], 49.598, 17.282],
    'Hodolany': [['UP'], 49.593, 17.284],
    'Nový Svět': [['UP'], 49.580, 17.275],
    'Povel': [['UP'], 49.579, 17.245],
    'Nové Sady': [[], 49.574, 17.258],
    'Slavonín': [[], 49.569, 17.236],
    'Holice': [[], 49.573, 17.297],
    'Chválkovice': [[], 49.611, 17.289],
  },
};
export const SCHOOLS = { Brno: ['MU', 'VUT', 'MENDELU', 'VETUNI', 'JAMU', 'UNOB'], Olomouc: ['UP'] };
export const ALL_SCHOOLS = Object.values(SCHOOLS).flat();
export const areas = (city) => Object.keys(PLACES[city]);
export const near = (city, area) => PLACES[city]?.[area]?.[0] ?? [];
export const areaCenter = (city, area) => (PLACES[city][area] ?? Object.values(PLACES[city])[0]).slice(1);

// [název, váha ve shodě, tři možnosti]
export const HABITS = [
  ['Úklid', 25, ['Nepořádek neřeším', 'Úklid jednou týdně', 'Pořádek každý den']],
  ['Režim', 20, ['Vstávám brzy', 'Jak kdy', 'Ponocuji']],
  ['Návštěvy', 20, ['Raději bez návštěv', 'Občas', 'Často']],
  ['Kouření', 20, ['Nekuřácky', 'Jen na balkoně', 'Kouření nevadí']],
  ['Zvířata', 15, ['Bez zvířat', 'Zvíře nevadí', 'Se zvířetem']],
];
// Otázky v úvodu, ve stejném pořadí jako HABITS.
export const QUESTIONS = ['Jak to máš s úklidem?', 'Jaký máš režim?', 'Jak často chceš návštěvy?', 'Co kouření v bytě?', 'A co zvířata?'];
// Dokud člověk neodpoví na všechny otázky, je na místě odpovědi null a shoda se neukazuje.
export const noHabits = () => HABITS.map(() => null);
export const answered = (hab) => !hab.includes(null);

export const REASONS = [['podvod', 'Vypadá to na podvod'], ['nevhodne', 'Nevhodný obsah'], ['neaktualni', 'Už neplatí']];

// Z odkazu, @jména nebo holého jména udělá jméno účtu. '' = prázdné, null = nejde poznat.
export const socialName = (net, text) => {
  let t = text.trim();
  if (!t) return '';
  const site = net === 'instagram' ? /^(https?:\/\/)?(www\.|m\.)?instagram\.com\//i : /^(https?:\/\/)?([a-z-]+\.)?(facebook|fb)\.com\//i;
  const isLink = site.test(t);
  t = t.replace(site, '').replace(/^@/, '');
  if (net === 'facebook' && isLink) {
    t = t.match(/^profile\.php\?(?:.*&)?id=(\d+)/)?.[1] ?? t.match(/^people\/[^/]+\/(\d+)/)?.[1] ?? t;
  }
  if (isLink) t = t.replace(/[?#].*$/, '').replace(/\/+$/, '');
  const valid = net === 'instagram' ? /^[A-Za-z0-9._]{1,30}$/ : /^(share\/)?[A-Za-z0-9.]{3,60}$/;
  return valid.test(t) ? t : null;
};
export const socialLink = (net, name) => (net === 'instagram' ? 'https://www.instagram.com/' : 'https://www.facebook.com/') + name;

// Rozdíl v jednom návyku: 0 shoda, 1 skoro, 2 rozdíl. Komu zvíře nevadí, ten si rozumí s oběma stranami.
const SMOKING = 3;
const PETS = 4;
export const gap = (i, a, b) => (i === PETS && (a[i] === 1 || b[i] === 1) ? 0 : Math.abs(a[i] - b[i]));
// Kouření a zvířata nejde vyvážit shodou jinde. Vrací návyky, kvůli kterým spolu dva lidé bydlet nemůžou.
export const clashes = (a, b) => HABITS.filter((_, i) => (i === SMOKING || i === PETS) && gap(i, a, b) === 2);
// Shoda dvou lidí v procentech.
export const fit = (a, b) =>
  Math.round(100 - HABITS.reduce((sum, h, i) => sum + (h[1] * gap(i, a, b)) / 2, 0));
