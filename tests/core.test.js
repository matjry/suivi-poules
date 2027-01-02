import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  INITIAL_ENTRIES,
  INITIAL_PURCHASES,
  addDays,
  calculateAnnualSummary,
  calculateCumulativePurchaseSummary,
  calculateEntryView,
  calculatePurchaseTotals,
  calculateReminder,
  calculateSummary,
  createCsv,
  createInitialState,
  deleteEntry,
  diffDays,
  formatDateFr,
  formatMonthFr,
  getCalendarDays,
  isDateKey,
  normalizeEntry,
  parseCsv,
  parseState,
  pricePerKg,
  shiftMonth,
  todayKey,
  upsertEntry,
  validateEntry,
  validatePurchase,
  validateSettings
} from '../core.js';

const closeTo = (actual, expected, tolerance = 1e-9) => {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
};

test('les données initiales reprennent le tableur', () => {
  const state = createInitialState();
  assert.deepEqual(state.settings, DEFAULT_SETTINGS);
  assert.deepEqual(state.entries, INITIAL_ENTRIES);
  assert.deepEqual(state.purchases, INITIAL_PURCHASES);
  closeTo(pricePerKg(state.settings), 0.9995);
  assert.notEqual(state.entries, INITIAL_ENTRIES);
  assert.notEqual(state.entries[0], INITIAL_ENTRIES[0]);
  assert.notEqual(state.purchases, INITIAL_PURCHASES);
  assert.notEqual(state.purchases[0], INITIAL_PURCHASES[0]);
});

test('les achats initiaux produisent un second ratio annuel distinct', () => {
  const state = createInitialState();
  const totals = calculatePurchaseTotals(state.purchases);
  closeTo(totals.totalCost, 39.98);
  assert.equal(totals.totalSacks, 2);
  assert.equal(totals.totalKg, 40);

  const annual = calculateAnnualSummary(state.entries, state.purchases, '2026');
  assert.equal(annual.totalEggs, 6);
  closeTo(annual.purchaseCostPerEgg, 39.98 / 6);
  const currentConsumedCost = calculateSummary(state.entries, state.settings, '2027-01-01').costPerEgg;
  closeTo(currentConsumedCost, 4.9975 / 6);
  assert.notEqual(annual.purchaseCostPerEgg, currentConsumedCost);

  const emptyYear = calculateAnnualSummary(state.entries, state.purchases, '2027');
  assert.equal(emptyYear.totalCost, 0);
  assert.equal(emptyYear.totalEggs, 0);
  assert.equal(emptyYear.purchaseCostPerEgg, null);
  assert.equal(calculateCumulativePurchaseSummary([], []).purchaseCostPerEgg, null);
});

test('le coût annuel filtre les achats et les œufs par année civile', () => {
  const entries = [...INITIAL_ENTRIES, { date: '2027-01-15', feed: null, eggs: 10, comment: '' }];
  const purchases = [
    ...INITIAL_PURCHASES,
    { id: 'purchase-2027-a', date: '2027-01-10', sacks: 1, unitPrice: 21, weight: 25 },
    { id: 'purchase-2027-b', date: '2027-02-01', sacks: 2, unitPrice: 20, weight: 20 }
  ];
  const annual = calculateAnnualSummary(entries, purchases, '2027');
  closeTo(annual.totalCost, 61);
  assert.equal(annual.totalSacks, 3);
  assert.equal(annual.totalKg, 65);
  assert.equal(annual.totalEggs, 10);
  closeTo(annual.purchaseCostPerEgg, 6.1);
  closeTo(calculateAnnualSummary(entries, purchases, '2026').totalCost, 39.98);

  const cumulative = calculateCumulativePurchaseSummary(entries, purchases);
  closeTo(cumulative.totalCost, 100.98);
  assert.equal(cumulative.totalSacks, 5);
  assert.equal(cumulative.totalKg, 105);
  assert.equal(cumulative.totalEggs, 16);
  closeTo(cumulative.purchaseCostPerEgg, 100.98 / 16);
  assert.notEqual(cumulative.purchaseCostPerEgg, annual.purchaseCostPerEgg);
});

test('la validation des achats contrôle la date, les sacs, le prix et le poids', () => {
  const valid = { date: '2027-01-10', sacks: '2', unitPrice: '19,99', weight: '20' };
  assert.deepEqual(validatePurchase(valid), []);
  assert.match(validatePurchase({ ...valid, date: '2027-02-30' }).join(' '), /date d’achat/);
  assert.match(validatePurchase({ ...valid, sacks: '0' }).join(' '), /nombre de sacs/);
  assert.match(validatePurchase({ ...valid, sacks: '1.5' }).join(' '), /nombre de sacs/);
  assert.match(validatePurchase({ ...valid, unitPrice: '-1' }).join(' '), /prix du sac/);
  assert.match(validatePurchase({ ...valid, weight: '0' }).join(' '), /poids du sac/);
});

test('la synthèse au 1er janvier 2027 correspond aux valeurs du tableur', () => {
  const summary = calculateSummary(INITIAL_ENTRIES, DEFAULT_SETTINGS, '2027-01-01');
  assert.equal(summary.startDate, '2026-12-29');
  assert.equal(summary.daysElapsed, 4);
  assert.equal(summary.totalFeed, 5);
  assert.equal(summary.stockRemaining, 40);
  assert.equal(summary.stockAlert, 'Stock OK');
  assert.equal(summary.totalEggs, 6);
  assert.equal(summary.feedDays, 1);
  assert.equal(summary.eggDays, 1);
  closeTo(summary.feedCost, 4.9975);
  closeTo(summary.costPerEgg, 0.8329166667);
  closeTo(summary.averageConsumption, 250);
  closeTo(summary.averageLaying, 1.2);
  assert.equal(summary.marginPerEgg, null);
});

test('le stock faible et la marge sont calculés avec les réglages', () => {
  const settings = { ...DEFAULT_SETTINGS, initialStock: 10, salePrice: 2 };
  const entries = [{ date: '2027-01-01', feed: 6, eggs: 3, comment: '' }];
  const summary = calculateSummary(entries, settings, '2027-01-01');
  assert.equal(summary.stockRemaining, 4);
  assert.match(summary.stockAlert, /Stock faible/);
  closeTo(summary.costPerEgg, 1.999);
  closeTo(summary.marginPerEgg, 0.001);
});

test('la ponte moyenne utilise les jours de ramassage et non tous les jours écoulés', () => {
  const entries = [
    { date: '2027-01-01', feed: 1, eggs: null, comment: '' },
    { date: '2027-01-02', feed: null, eggs: 5, comment: '' },
    { date: '2027-01-03', feed: null, eggs: 5, comment: '' }
  ];
  const summary = calculateSummary(entries, DEFAULT_SETTINGS, '2027-01-03');
  assert.equal(summary.daysElapsed, 3);
  assert.equal(summary.eggDays, 2);
  closeTo(summary.averageLaying, 1);
  closeTo(summary.averageConsumption, 1000 / 15);
});

test('les moyennes journalières restent vides sans distribution', () => {
  const summary = calculateSummary([{ date: '2027-01-01', feed: null, eggs: 5, comment: '' }], DEFAULT_SETTINGS, '2027-01-01');
  assert.equal(summary.daysElapsed, null);
  assert.equal(summary.averageConsumption, null);
  assert.equal(summary.averageLaying, 1);
});

test('la prévisualisation calcule le coût, le stock et les œufs par poule sans double comptage', () => {
  const candidate = { date: '2027-01-01', feed: 1, eggs: 5, comment: '' };
  const view = calculateEntryView(candidate, INITIAL_ENTRIES, DEFAULT_SETTINGS);
  closeTo(view.cost, 0.9995);
  assert.equal(view.stockAfter, 39);
  assert.equal(view.eggsPerHen, 1);

  const replacement = calculateEntryView({ date: '2026-12-29', feed: 2, eggs: null, comment: '' }, INITIAL_ENTRIES, DEFAULT_SETTINGS);
  assert.equal(replacement.stockAfter, 43);
});

test('le rappel se déclenche à 5 jours et se réinitialise après une distribution', () => {
  const settings = { ...DEFAULT_SETTINGS, reminderDays: 5 };
  const before = calculateReminder(INITIAL_ENTRIES, settings, '2027-01-02');
  assert.equal(before.daysSinceFeed, 4);
  assert.equal(before.shouldRemind, false);

  const due = calculateReminder(INITIAL_ENTRIES, settings, '2027-01-03');
  assert.equal(due.daysSinceFeed, 5);
  assert.equal(due.shouldRemind, true);
  assert.equal(due.lastFeedDate, '2026-12-29');

  const entries = upsertEntry(INITIAL_ENTRIES, { date: '2027-01-03', feed: 0.5, eggs: null, comment: '' });
  const reset = calculateReminder(entries, settings, '2027-01-03');
  assert.equal(reset.daysSinceFeed, 0);
  assert.equal(reset.shouldRemind, false);
  assert.equal(reset.lastFeedDate, '2027-01-03');
});

test('une distribution à zéro et une date future ne réinitialisent pas le rappel', () => {
  let entries = upsertEntry(INITIAL_ENTRIES, { date: '2027-01-02', feed: 0, eggs: null, comment: '' });
  entries = upsertEntry(entries, { date: '2027-01-10', feed: 2, eggs: null, comment: '' });
  const reminder = calculateReminder(entries, DEFAULT_SETTINGS, '2027-01-03');
  assert.equal(reminder.lastFeedDate, '2026-12-29');
  assert.equal(reminder.daysSinceFeed, 5);
  assert.equal(reminder.shouldRemind, true);
});

test('sans distribution positive, le rappel utilise la première journée suivie', () => {
  const entries = [{ date: '2027-01-01', feed: null, eggs: 2, comment: '' }];
  const reminder = calculateReminder(entries, DEFAULT_SETTINGS, '2027-01-06');
  assert.equal(reminder.lastFeedDate, null);
  assert.equal(reminder.referenceDate, '2027-01-01');
  assert.equal(reminder.daysSinceFeed, 5);
  assert.equal(reminder.shouldRemind, true);
});

test('aucun rappel n’est calculé sans journée ni date valide', () => {
  const empty = calculateReminder([], DEFAULT_SETTINGS, '2027-01-06');
  assert.equal(empty.daysSinceFeed, null);
  assert.equal(empty.shouldRemind, false);
  assert.equal(calculateReminder(INITIAL_ENTRIES, DEFAULT_SETTINGS, 'date-invalide').shouldRemind, false);
});

test('les anciennes sauvegardes récupèrent le rappel de 5 jours sans perdre de données', () => {
  const legacySettings = { ...DEFAULT_SETTINGS };
  delete legacySettings.reminderDays;
  const state = parseState({ version: 1, settings: legacySettings, entries: INITIAL_ENTRIES });
  assert.equal(state.settings.reminderDays, 5);
  assert.equal(state.entries.length, 2);
  assert.equal(state.purchases.length, 1);
  assert.equal(state.purchases[0].date, '2026-12-29');
  closeTo(calculatePurchaseTotals(state.purchases).totalCost, 39.98);
});

test('les dates gèrent les années bissextiles et les changements de mois', () => {
  assert.equal(isDateKey('2028-02-29'), true);
  assert.equal(isDateKey('2027-02-29'), false);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(diffDays('2027-01-01', '2026-12-29'), 3);
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(todayKey(new Date('2027-01-01T23:30:00-05:00')), '2027-01-02');
});

test('l’agenda contient 42 jours et commence un lundi', () => {
  const january = getCalendarDays('2027-01');
  assert.equal(january.length, 42);
  assert.equal(january[0], '2026-12-28');
  assert.equal(january[41], '2027-02-07');
  assert.equal(new Date(`${january[0]}T00:00:00Z`).getUTCDay(), 1);
  assert.equal(getCalendarDays('2027-02')[0], '2027-02-01');
});

test('les dates françaises sont formatées en UTC', () => {
  assert.match(formatDateFr('2027-01-01'), /1 janvier 2027/);
  assert.equal(formatMonthFr('2027-01'), 'janvier 2027');
  assert.equal(formatDateFr('2027-02-30'), 'Date invalide');
});

test('la validation accepte zéro et les commentaires seuls', () => {
  assert.deepEqual(validateEntry({ date: '2027-01-01', feed: 0, eggs: 0, comment: '' }), []);
  assert.deepEqual(validateEntry({ date: '2027-01-01', feed: '', eggs: '', comment: 'Nids refaits' }), []);
});

test('la validation refuse les valeurs invalides', () => {
  assert.match(validateEntry({ date: '2027-02-30', feed: 1, eggs: 1, comment: '' }).join(' '), /date valide/);
  assert.match(validateEntry({ date: '2027-01-01', feed: -1, eggs: 1, comment: '' }).join(' '), /négatifs/);
  assert.match(validateEntry({ date: '2027-01-01', feed: 1, eggs: 1.5, comment: '' }).join(' '), /entier/);
  assert.match(validateEntry({ date: '2027-01-01', feed: '', eggs: '', comment: '' }).join(' '), /Saisissez/);
  assert.match(validateEntry({ date: '2027-01-01', feed: '', eggs: '', comment: 'x'.repeat(501) }).join(' '), /500/);
});

test('l’insertion remplace une date et trie les journées', () => {
  let entries = upsertEntry(INITIAL_ENTRIES, { date: '2027-01-02', feed: 0.5, eggs: 4, comment: '' });
  entries = upsertEntry(entries, { date: '2026-12-31', feed: null, eggs: 7, comment: 'Sept' });
  assert.deepEqual(entries.map((entry) => entry.date), ['2026-12-29', '2026-12-31', '2027-01-02']);
  assert.equal(entries[1].eggs, 7);
  assert.equal(entries[1].comment, 'Sept');
  assert.deepEqual(deleteEntry(entries, '2026-12-31').map((entry) => entry.date), ['2026-12-29', '2027-01-02']);
});

test('les réglages acceptent les saisies texte et refusent les valeurs incohérentes', () => {
  const raw = {
    hens: '5',
    initialStock: '45',
    sackPrice: '19,99',
    sackWeight: '20',
    sacksBought: '2',
    salePrice: '',
    lowStockThreshold: '5',
    reminderDays: '5'
  };
  assert.deepEqual(validateSettings(raw), []);
  assert.match(validateSettings({ ...raw, salePrice: 'abc' }).join(' '), /prix de vente/);
  assert.match(validateSettings({ ...raw, hens: '0' }).join(' '), /supérieur à zéro/);
  assert.match(validateSettings({ ...raw, sackWeight: '0' }).join(' '), /supérieur à zéro/);
  assert.match(validateSettings({ ...raw, sacksBought: '1.5' }).join(' '), /entier/);
  assert.match(validateSettings({ ...raw, reminderDays: '0' }).join(' '), /délai de rappel/);
  assert.match(validateSettings({ ...raw, reminderDays: '1.5' }).join(' '), /délai de rappel/);
});

test('une sauvegarde JSON est validée et normalisée', () => {
  const state = parseState({
    version: 1,
    settings: { ...DEFAULT_SETTINGS, hens: '6', salePrice: '0,50' },
    entries: [
      { date: '2027-01-02', feed: '1,5', eggs: '6', comment: '  Bonjour  ' },
      { date: '2027-01-02', feed: '2', eggs: '5', comment: '' }
    ]
  });
  assert.equal(state.settings.hens, 6);
  assert.equal(state.settings.salePrice, 0.5);
  assert.equal(state.entries.length, 1);
  assert.deepEqual(state.entries[0], { date: '2027-01-02', feed: 2, eggs: 5, comment: '' });
  assert.throws(() => parseState({ settings: { ...DEFAULT_SETTINGS, salePrice: 'abc' }, entries: [] }), /prix de vente/);
  assert.throws(() => parseState({ settings: DEFAULT_SETTINGS, entries: [{ date: 'bad', feed: 1, eggs: null }] }), /date valide/);
});

test('les achats sont conservés dans les sauvegardes et leurs identifiants sont uniques', () => {
  const initial = createInitialState();
  const restored = parseState(JSON.parse(JSON.stringify(initial)));
  assert.deepEqual(restored.purchases, initial.purchases);
  assert.throws(() => parseState({ ...initial, purchases: [initial.purchases[0], initial.purchases[0]] }), /dupliqué/);
  assert.throws(() => parseState({ ...initial, purchases: [{ ...initial.purchases[0], sacks: 0 }] }), /nombre de sacs/);
});

test('l’export CSV reprend les colonnes et valeurs du tableur', () => {
  const csv = createCsv(INITIAL_ENTRIES, DEFAULT_SETTINGS).replace(/^\uFEFF/, '');
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'Date;Granulés distribués (kg);Œufs ramassés;Coût aliment du jour (€);Stock restant (kg);Œufs / poule;Commentaires');
  assert.equal(lines[1], '2026-12-29;5;;4,9975;40;;');
  assert.equal(lines[2], '2026-12-31;;6;;40;1,2;');
});

test('l’export CSV échappe les commentaires et neutralise les formules', () => {
  const csv = createCsv([{ date: '2027-01-01', feed: 1, eggs: 2, comment: '=1+1; "note"' }], DEFAULT_SETTINGS);
  assert.match(csv, /'=1\+1; ""note""/);
});

test('un export CSV peut être réimporté sans perte', () => {
  const imported = parseCsv(createCsv(INITIAL_ENTRIES, DEFAULT_SETTINGS));
  assert.deepEqual(imported, INITIAL_ENTRIES.map(normalizeEntry));
});

test('un CSV Google Sheets avec titres, virgules et lignes vides est importé', () => {
  const csv = [
    'Suivi de mes poules pondeuses',
    '',
    ',Date,Granulés distribués (kg),Œufs ramassés,Coût aliment du jour (€),Stock restant (kg),Œufs / poule,Commentaires',
    ',2026-12-29 00:00:00,5,,4.9975,40,,',
    ',2026-12-30 00:00:00,,,,40,,',
    ',"31/12/2026",,6,,,1.2,"Première, récolte"'
  ].join('\n');
  const imported = parseCsv(csv);
  assert.equal(imported.length, 2);
  assert.deepEqual(imported[0], { date: '2026-12-29', feed: 5, eggs: null, comment: '' });
  assert.deepEqual(imported[1], { date: '2026-12-31', feed: null, eggs: 6, comment: 'Première, récolte' });
});

test('les CSV invalides ou vides sont refusés avec un message utile', () => {
  assert.throws(() => parseCsv('Date;Granulés\nnot-a-date;1'), /date invalide/);
  assert.throws(() => parseCsv('Date;Granulés\n2027-01-01;'), /Aucune journée/);
  assert.throws(() => parseCsv('pas un suivi'), /en-tête/);
});
