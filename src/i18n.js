// Klíčem každého textu je jeho česká podoba. Ostatní jazyky jsou v texts.js a načítají se, až když jsou potřeba.
export const LANGS = [['cs', 'Čeština'], ['en', 'English'], ['sk', 'Slovenčina'], ['uk', 'Українська']];
const LOCALES = { cs: 'cs-CZ', en: 'en-GB', sk: 'sk-SK', uk: 'uk-UA' };
export const PLURALS = {
  cs: { mates: ['{n} spolubydlící', '{n} spolubydlící', '{n} spolubydlících'], more: ['{n} další', '{n} další', '{n} dalších'], age: ['{n} rok', '{n} roky', '{n} let'] },
  en: { mates: ['{n} flatmate', '{n} flatmates', '{n} flatmates'], more: ['{n} more', '{n} more', '{n} more'], age: ['{n} years', '{n} years', '{n} years'] },
  sk: { mates: ['{n} spolubývajúci', '{n} spolubývajúci', '{n} spolubývajúcich'], more: ['{n} ďalší', '{n} ďalší', '{n} ďalších'], age: ['{n} rok', '{n} roky', '{n} rokov'] },
  uk: { mates: ['{n} сусід', '{n} сусіди', '{n} сусідів'], more: ['ще {n}', 'ще {n}', 'ще {n}'], age: ['{n} рік', '{n} роки', '{n} років'] },
};

export let lang = 'cs';
let texts = null;
let index = 0;

export const locale = () => LOCALES[lang];
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
export const tr = (text, values = {}) => fill((index && texts[text]?.[index - 1]) || text, values);
export const plural = (key, n) => {
  const rule = new Intl.PluralRules(locale()).select(n);
  return fill(PLURALS[lang][key][{ one: 0, few: 1 }[rule] ?? 2], { n });
};

export const guessLang = () =>
  (navigator.languages ?? [navigator.language]).map((l) => l.slice(0, 2)).find((l) => l in LOCALES) ?? 'cs';
export async function setLang(next) {
  const code = next in LOCALES ? next : 'cs';
  if (code !== 'cs') texts ??= (await import('./texts.js')).default;
  lang = code;
  index = LANGS.findIndex(([k]) => k === code);
  document.documentElement.lang = code;
}
