// Ověří, že každý text aplikace má překlad do všech jazyků a že v překladech nic nepřebývá.
import { readFileSync } from 'node:fs';
import texts from '../src/texts.js';
import { LANGS } from '../src/i18n.js';
import { CITIES, HABITS, NO_SCHOOL, QUESTIONS, REASONS } from '../src/constants.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
// Názvy čtvrtí se nepřekládají, kromě středu města.
const keys = new Set([...CITIES, 'Střed', 'Centrum', NO_SCHOOL, ...QUESTIONS, ...REASONS.map(([, t]) => t), ...HABITS.flatMap(([name, , o]) => [name, ...o])]);
const views = read('src/views.js');
for (const code of [views, read('src/main.js'), read('src/map.js'), read('src/api.js')]) for (const m of code.matchAll(/\btr\('([^']+)'/g)) keys.add(m[1]);
// Popisky formuláře a sítě se překládají až v pomocných funkcích.
for (const m of views.matchAll(/\b(?:input|pick|select)\('\w+', (?:flat \? )?'([^']+)'(?: : '([^']+)')?/g)) [m[1], m[2]].filter(Boolean).forEach((k) => keys.add(k));
for (const m of views.match(/const NETS = .*/)[0].matchAll(/'([^']+ [^']+)'/g)) keys.add(m[1]);
for (const m of read('src/api.js').match(/MESSAGES = \{[\s\S]*?\n\};/)[0].matchAll(/: '([^']+)'/g)) keys.add(m[1]);
for (const m of read('index.html').matchAll(/data-t="([^"]+)"/g)) keys.add(m[1]);

const marks = (t) => (t.match(/\{\w+\}|<[^>]+>/g) ?? []).sort().join();
const bad = [
  ...[...keys].filter((k) => !texts[k]).map((k) => `chybí: ${k}`),
  ...Object.keys(texts).filter((k) => !keys.has(k)).map((k) => `navíc: ${k}`),
  ...Object.entries(texts).filter(([k, v]) => v.length !== LANGS.length - 1 || v.some((t) => !t || marks(t) !== marks(k))).map(([k]) => `nesedí: ${k}`),
];
console.log(bad.length ? bad.join('\n') : `Všech ${keys.size} textů je přeloženo.`);
process.exitCode = bad.length ? 1 : 0;
