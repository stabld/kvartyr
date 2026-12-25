export const SCHOOLS = ['MU', 'VUT', 'MENDELU', 'JAMU', 'UNOB'];
export const NO_SCHOOL = 'Jiná nebo nestuduji';

// Orientační přiřazení škol ke čtvrtím podle sídel fakult.
export const NEAR = {
  'Střed': ['MU', 'JAMU', 'VUT'],
  'Staré Brno': ['MU', 'VUT'],
  'Veveří': ['MU', 'VUT', 'UNOB'],
  'Ponava': ['MU', 'VUT'],
  'Královo Pole': ['VUT', 'MU'],
  'Žabovřesky': ['VUT', 'MU'],
  'Černá Pole': ['MENDELU', 'MU'],
  'Husovice': ['MENDELU'],
  'Lesná': ['MENDELU'],
  'Bohunice': ['MU'],
  'Starý Lískovec': ['MU'],
  'Nový Lískovec': ['MU'],
  'Bystrc': [],
  'Židenice': [],
  'Líšeň': [],
};
export const AREAS = Object.keys(NEAR);

// [název, váha ve shodě, tři možnosti]
export const HABITS = [
  ['Úklid', 25, ['Nepořádek neřeším', 'Úklid jednou týdně', 'Pořádek každý den']],
  ['Režim', 20, ['Vstávám brzy', 'Jak kdy', 'Ponocuji']],
  ['Návštěvy', 20, ['Raději bez návštěv', 'Občas', 'Často']],
  ['Kouření', 20, ['Nekuřácky', 'Jen na balkoně', 'Kouření nevadí']],
  ['Zvířata', 15, ['Bez zvířat', 'Zvíře nevadí', 'Se zvířetem']],
];
export const DEFAULT_HAB = [1, 1, 1, 0, 1];

export const REASONS = [['podvod', 'Vypadá to na podvod'], ['nevhodne', 'Nevhodný obsah'], ['neaktualni', 'Už neplatí']];

// Shoda dvou lidí v procentech.
export const fit = (a, b) =>
  Math.round(100 - HABITS.reduce((sum, h, i) => sum + (h[1] * Math.abs(a[i] - b[i])) / 2, 0));
