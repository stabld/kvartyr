// Vymyšlené inzeráty, aby bylo vidět, jak aplikace vypadá plná. Nejsou v databázi a mají štítek Ukázka.
// Před spuštěním pro veřejnost stačí v netlify.toml smazat VITE_SAMPLES.
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const base = { sample: true, contact: { instagram: true, facebook: true }, owner_id: null, expires_at: '2999-01-01T00:00:00Z' };
// Podle id se kreslí tváře a pokoje, proto jsou vybraná ručně.
const flat = (id, name, age, school, title, area, rent, fees, dep, m2, mates, days, hab, description) =>
  ({ ...base, kind: 'byty', id, name, title, area, rent, fees, dep, m2, mates, available_from: day(days), hab, description, age, school });
const person = (id, name, age, school, area, rent, days, hab, description) =>
  ({ ...base, kind: 'lide', id, name, age, school, area, rent, available_from: day(days), hab, description, title: '', fees: 0, dep: 0, m2: null, mates: null });

export const SAMPLES = [
  flat('00000000-0000-4000-8000-000000000003', 'Marek a Ondra', 22, 'VUT', 'Pokoj u VUT se dvěma strojaři', 'Královo Pole', 6200, 1400, 12400, 14, 2, 20, [1, 2, 1, 0, 1],
    'Byt 3+1 kousek od Technologického parku, tramvaj do centra jede 15 minut. Vaříme spolu asi dvakrát týdně, jinak si každý žije po svém. Pokoj je zařízený, postel i stůl zůstávají.'),
  flat('00000000-0000-4000-8000-0000000001a6', 'Klára a Eliška', 21, 'MENDELU', 'Světlý pokoj u Mendelky', 'Černá Pole', 5700, 1200, 11400, 15, 2, 10, [2, 0, 1, 0, 1],
    'Hledáme třetí do klidného bytu ve druhém patře. Na úklid máme rozpis a držíme ho. Přes zkouškové je tu opravdu ticho.'),
  flat('00000000-0000-4000-8000-0000000001a7', 'Vojta', 23, 'MU', 'Tichý pokoj u kampusu', 'Bohunice', 6900, 1400, 13800, 16, 1, 15, [1, 0, 0, 0, 0],
    'Studuju medicínu, takže doma hlavně spím a učím se. Do kampusu je to deset minut pěšky. V pokoji je velká skříň a vlastní balkon.'),
  flat('00000000-0000-4000-8000-0000000001a9', 'Tereza', 24, 'VUT', 'Pokoj s balkonem a kočkou', 'Žabovřesky', 5900, 1200, 5900, 12, 2, 0, [1, 1, 1, 1, 2],
    'K bytu patří kočka Micka, která si vás nejspíš najde sama. Kouří se jen na balkoně. Volné je to hned.'),
  flat('00000000-0000-4000-8000-000000005f6d', 'Jakub, Petr a Lucie', 22, 'MU', 'Velký pokoj s vysokými stropy', 'Veveří', 7400, 1500, 14800, 19, 3, 25, [0, 2, 2, 1, 1],
    'Starší cihlový byt a pořád se tu něco děje. Občas někdo zahraje na kytaru, o víkendu chodí návštěvy. Na přednášky dojdete pěšky.'),
  flat('00000000-0000-4000-8000-000000005f77', 'Adéla a Nikol', 20, 'MENDELU', 'Pokoj pro milovníky zvířat', 'Husovice', 5200, 1100, 5200, 13, 2, 40, [1, 0, 1, 0, 2],
    'Máme psa z útulku a hledáme někoho, komu to udělá radost. Hned za domem je park a k Mendelce to jezdí přímo.'),
  flat('00000000-0000-4000-8000-000000005f7b', 'Filip', 19, 'MENDELU', 'Levný pokoj na Lesné', 'Lesná', 4500, 1000, 4500, 11, 1, 5, [1, 1, 1, 0, 1],
    'Menší pokoj v paneláku se zelení za okny. Vybavení je jednoduché, internet rychlý.'),
  flat('00000000-0000-4000-8000-000000005f7c', 'Honza a Míša', 25, 'JAMU', 'Pokoj v centru, všude pěšky', 'Střed', 8300, 1600, 16600, 17, 2, 30, [2, 1, 1, 0, 0],
    'Byt po rekonstrukci s myčkou i sušičkou. Oba už při škole pracujeme, takže přes den tu většinou nikdo není.'),
  person('00000000-0000-4000-8000-000000005f7e', 'Barbora', 20, 'MU', 'Veveří', 7000, 20, [2, 0, 1, 0, 1],
    'Studuju psychologii a hledám klidný byt, kde se dá v neděli společně uvařit.'),
  person('00000000-0000-4000-8000-000000005f7f', 'Tomáš', 22, 'VUT', 'Královo Pole', 7500, 10, [1, 2, 1, 0, 1],
    'Informatika, sluchátka a večerní směny. Uklízím po sobě a rád něco upeču.'),
  person('00000000-0000-4000-8000-000000005f80', 'Natálie', 19, 'MENDELU', 'Černá Pole', 6000, 35, [1, 1, 1, 0, 2],
    'Jdu do prváku a beru s sebou morče. Kolej už mi nestačí.'),
  person('00000000-0000-4000-8000-000000005f81', 'Daniel', 23, 'JAMU', 'Střed', 8000, 0, [0, 2, 2, 1, 1],
    'Hraju na violoncello, cvičím ale ve škole. Hledám byt, kde se dá večer posedět.'),
  person('00000000-0000-4000-8000-000000005f82', 'Kristýna', 24, 'MU', 'Bohunice', 9000, 15, [2, 0, 0, 0, 0],
    'Poslední rok medicíny. Potřebuju hlavně ticho a postel blízko nemocnice.'),
];
