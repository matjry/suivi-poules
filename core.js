export const STORAGE_KEY = 'suivi-poules:v1';

export const DEFAULT_SETTINGS = Object.freeze({
  hens: 5,
  initialStock: 45,
  sackPrice: 19.99,
  sackWeight: 20,
  sacksBought: 2,
  salePrice: null,
  lowStockThreshold: 5,
  reminderDays: 5
});

export const INITIAL_ENTRIES = Object.freeze([
  Object.freeze({ date: '2026-12-29', feed: 5, eggs: null, comment: '' }),
  Object.freeze({ date: '2026-12-31', feed: null, eggs: 6, comment: '' })
]);

export const INITIAL_PURCHASES = Object.freeze([
  Object.freeze({ id: 'initial-2026-12-29', date: '2026-12-29', sacks: 2, unitPrice: 19.99, weight: 20 })
]);

const DAY_MS = 86400000;

export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseDateKey(value) {
  return isDateKey(value) ? new Date(`${value}T00:00:00Z`) : null;
}

export function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function addDays(value, amount) {
  const date = parseDateKey(value);
  if (!date) {
    return null;
  }
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function diffDays(later, earlier) {
  const laterDate = parseDateKey(later);
  const earlierDate = parseDateKey(earlier);
  if (!laterDate || !earlierDate) {
    return null;
  }
  return Math.round((laterDate - earlierDate) / DAY_MS);
}

export function shiftMonth(monthKey, amount) {
  if (typeof monthKey !== 'string' || !/^\d{4}-\d{2}$/.test(monthKey)) {
    return null;
  }
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}

export function getCalendarDays(monthKey) {
  const firstDate = parseDateKey(`${monthKey}-01`);
  if (!firstDate) {
    return [];
  }
  const mondayOffset = (firstDate.getUTCDay() + 6) % 7;
  const start = addDays(`${monthKey}-01`, -mondayOffset);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function formatDateFr(value, options = {}) {
  const date = parseDateKey(value);
  if (!date) {
    return 'Date invalide';
  }
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
    ...options
  }).format(date);
}

export function formatMonthFr(monthKey) {
  const date = parseDateKey(`${monthKey}-01`);
  if (!date) {
    return '';
  }
  return new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
}

function hasRawValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

export function parseOptionalNumber(value) {
  if (!hasRawValue(value)) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const normalized = String(value).trim().replace(/\s/g, '').replace(',', '.');
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return null;
  }
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

export function normalizeEntry(entry) {
  return {
    date: String(entry?.date ?? ''),
    feed: parseOptionalNumber(entry?.feed),
    eggs: parseOptionalNumber(entry?.eggs),
    comment: String(entry?.comment ?? '').trim()
  };
}

export function validateEntry(entry) {
  const errors = [];
  const feed = parseOptionalNumber(entry?.feed);
  const eggs = parseOptionalNumber(entry?.eggs);
  const comment = String(entry?.comment ?? '').trim();

  if (!isDateKey(entry?.date)) {
    errors.push('Choisissez une date valide.');
  }
  if (hasRawValue(entry?.feed) && feed === null) {
    errors.push('Les granulés doivent être un nombre valide.');
  } else if (feed !== null && feed < 0) {
    errors.push('Les granulés ne peuvent pas être négatifs.');
  }
  if (hasRawValue(entry?.eggs) && eggs === null) {
    errors.push('Les œufs doivent être un nombre valide.');
  } else if (eggs !== null && eggs < 0) {
    errors.push('Les œufs ne peuvent pas être négatifs.');
  } else if (eggs !== null && !Number.isInteger(eggs)) {
    errors.push('Le nombre d’œufs doit être entier.');
  }
  if (comment.length > 500) {
    errors.push('Le commentaire ne peut pas dépasser 500 caractères.');
  }
  if (errors.length === 0 && feed === null && eggs === null && !comment) {
    errors.push('Saisissez des granulés, des œufs ou un commentaire.');
  }
  return errors;
}

export function normalizePurchase(purchase) {
  return {
    id: String(purchase?.id ?? ''),
    date: String(purchase?.date ?? ''),
    sacks: parseOptionalNumber(purchase?.sacks),
    unitPrice: parseOptionalNumber(purchase?.unitPrice),
    weight: parseOptionalNumber(purchase?.weight)
  };
}

export function validatePurchase(purchase) {
  const normalized = normalizePurchase(purchase);
  const errors = [];
  if (!isDateKey(normalized.date)) {
    errors.push('Choisissez une date d’achat valide.');
  }
  if (!hasRawValue(purchase?.sacks) || normalized.sacks === null) {
    errors.push('Le nombre de sacs est obligatoire.');
  } else if (!Number.isInteger(normalized.sacks) || normalized.sacks <= 0) {
    errors.push('Le nombre de sacs doit être un entier supérieur à zéro.');
  }
  if (!hasRawValue(purchase?.unitPrice) || normalized.unitPrice === null) {
    errors.push('Le prix du sac est obligatoire.');
  } else if (normalized.unitPrice < 0) {
    errors.push('Le prix du sac ne peut pas être négatif.');
  }
  if (!hasRawValue(purchase?.weight) || normalized.weight === null) {
    errors.push('Le poids du sac est obligatoire.');
  } else if (normalized.weight <= 0) {
    errors.push('Le poids du sac doit être supérieur à zéro.');
  }
  return errors;
}

export function normalizeSettings(settings) {
  return {
    hens: parseOptionalNumber(settings?.hens),
    initialStock: parseOptionalNumber(settings?.initialStock),
    sackPrice: parseOptionalNumber(settings?.sackPrice),
    sackWeight: parseOptionalNumber(settings?.sackWeight),
    sacksBought: parseOptionalNumber(settings?.sacksBought),
    salePrice: parseOptionalNumber(settings?.salePrice),
    lowStockThreshold: parseOptionalNumber(settings?.lowStockThreshold),
    reminderDays: parseOptionalNumber(settings?.reminderDays)
  };
}

export function validateSettings(settings) {
  const normalized = normalizeSettings(settings);
  const errors = [];
  const required = [
    ['hens', 'Le nombre de poules'],
    ['initialStock', 'Le stock initial'],
    ['sackPrice', 'Le prix du sac'],
    ['sackWeight', 'Le poids du sac'],
    ['sacksBought', 'Le nombre de sacs'],
    ['lowStockThreshold', 'Le seuil d’alerte'],
    ['reminderDays', 'Le délai de rappel']
  ];

  for (const [key, label] of required) {
    if (!hasRawValue(settings?.[key]) || normalized[key] === null) {
      errors.push(`${label} est obligatoire.`);
    } else if (normalized[key] < 0) {
      errors.push(`${label} ne peut pas être négatif.`);
    }
  }
  if (Number.isFinite(normalized.hens) && (!Number.isInteger(normalized.hens) || normalized.hens <= 0)) {
    errors.push('Le nombre de poules doit être un entier supérieur à zéro.');
  }
  if (Number.isFinite(normalized.sacksBought) && !Number.isInteger(normalized.sacksBought)) {
    errors.push('Le nombre de sacs doit être entier.');
  }
  if (Number.isFinite(normalized.sackWeight) && normalized.sackWeight <= 0) {
    errors.push('Le poids du sac doit être supérieur à zéro.');
  }
  if (Number.isFinite(normalized.reminderDays) && (!Number.isInteger(normalized.reminderDays) || normalized.reminderDays <= 0)) {
    errors.push('Le délai de rappel doit être un entier supérieur à zéro.');
  }
  if (hasRawValue(settings?.salePrice) && normalized.salePrice === null) {
    errors.push('Le prix de vente doit être un nombre valide.');
  } else if (Number.isFinite(normalized.salePrice) && normalized.salePrice < 0) {
    errors.push('Le prix de vente ne peut pas être négatif.');
  }
  return errors;
}

export function upsertEntry(entries, entry) {
  const normalized = normalizeEntry(entry);
  return [...entries.filter((item) => item.date !== normalized.date), normalized]
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function deleteEntry(entries, date) {
  return entries.filter((entry) => entry.date !== date);
}

export function createInitialState() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    entries: INITIAL_ENTRIES.map((entry) => ({ ...entry })),
    purchases: INITIAL_PURCHASES.map((purchase) => ({ ...purchase }))
  };
}

export function parseState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('La sauvegarde ne contient pas un état valide.');
  }
  const rawSettings = { ...DEFAULT_SETTINGS, ...(value.settings ?? {}) };
  const settingsErrors = validateSettings(rawSettings);
  if (settingsErrors.length > 0) {
    throw new Error(settingsErrors.join(' '));
  }
  const settings = normalizeSettings(rawSettings);
  if (!Array.isArray(value.entries)) {
    throw new Error('La liste des journées est absente.');
  }
  if (value.purchases !== undefined && !Array.isArray(value.purchases)) {
    throw new Error('La liste des achats est invalide.');
  }
  let entries = [];
  for (const rawEntry of value.entries) {
    const errors = validateEntry(rawEntry);
    if (errors.length > 0) {
      throw new Error(errors.join(' '));
    }
    entries = upsertEntry(entries, rawEntry);
  }

  let purchases = [];
  if (Array.isArray(value.purchases)) {
    const ids = new Set();
    for (const [index, rawPurchase] of value.purchases.entries()) {
      const errors = validatePurchase(rawPurchase);
      if (errors.length > 0) {
        throw new Error(`Achat ${index + 1} : ${errors.join(' ')}`);
      }
      const purchase = normalizePurchase(rawPurchase);
      purchase.id = purchase.id || `purchase-${index + 1}`;
      if (ids.has(purchase.id)) {
        throw new Error(`Identifiant d’achat dupliqué : ${purchase.id}`);
      }
      ids.add(purchase.id);
      purchases.push(purchase);
    }
  } else if (settings.sacksBought > 0) {
    purchases = [{
      id: 'legacy-initial',
      date: entries[0]?.date ?? todayKey(),
      sacks: settings.sacksBought,
      unitPrice: settings.sackPrice,
      weight: settings.sackWeight
    }];
  }
  purchases.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return { version: 1, settings, entries, purchases };
}

export function pricePerKg(settings) {
  return settings.sackWeight > 0 ? settings.sackPrice / settings.sackWeight : 0;
}

export function calculatePurchaseTotals(purchases) {
  const totals = { totalCost: 0, totalSacks: 0, totalKg: 0 };
  for (const rawPurchase of purchases) {
    if (!isDateKey(rawPurchase.date)) {
      continue;
    }
    const purchase = normalizePurchase(rawPurchase);
    if (purchase.sacks === null || purchase.unitPrice === null || purchase.weight === null) {
      continue;
    }
    totals.totalCost += purchase.sacks * purchase.unitPrice;
    totals.totalSacks += purchase.sacks;
    totals.totalKg += purchase.sacks * purchase.weight;
  }
  return totals;
}

export function calculateAnnualSummary(entries, purchases, year) {
  const selectedYear = String(year);
  const annualPurchases = purchases.filter((purchase) => isDateKey(purchase.date) && purchase.date.slice(0, 4) === selectedYear);
  const totals = calculatePurchaseTotals(annualPurchases);
  const totalEggs = entries
    .filter((entry) => isDateKey(entry.date) && entry.date.slice(0, 4) === selectedYear)
    .reduce((total, entry) => total + (parseOptionalNumber(entry.eggs) ?? 0), 0);
  return {
    year: selectedYear,
    ...totals,
    totalEggs,
    purchaseCostPerEgg: totalEggs > 0 ? totals.totalCost / totalEggs : null
  };
}

export function calculateCumulativePurchaseSummary(entries, purchases) {
  const totals = calculatePurchaseTotals(purchases);
  const totalEggs = entries
    .filter((entry) => isDateKey(entry.date))
    .reduce((total, entry) => total + (parseOptionalNumber(entry.eggs) ?? 0), 0);
  return {
    ...totals,
    totalEggs,
    purchaseCostPerEgg: totalEggs > 0 ? totals.totalCost / totalEggs : null
  };
}

export function calculateSummary(entries, settings, today = todayKey()) {
  const normalized = entries.filter((entry) => isDateKey(entry.date)).map(normalizeEntry);
  const feedEntries = normalized.filter((entry) => entry.feed !== null);
  const eggEntries = normalized.filter((entry) => entry.eggs !== null);
  const totalFeed = feedEntries.reduce((total, entry) => total + entry.feed, 0);
  const totalEggs = eggEntries.reduce((total, entry) => total + entry.eggs, 0);
  const startDate = normalized.length > 0
    ? normalized.map((entry) => entry.date).sort()[0]
    : null;
  const elapsed = feedEntries.length > 0 && startDate && isDateKey(today)
    ? Math.max(0, diffDays(today, startDate) + 1)
    : null;
  const feedCost = totalFeed * pricePerKg(settings);
  const costPerEgg = totalEggs > 0 ? feedCost / totalEggs : null;
  const stockRemaining = settings.initialStock - totalFeed;
  const averageConsumption = elapsed > 0 && settings.hens > 0
    ? totalFeed * 1000 / (settings.hens * elapsed)
    : null;
  const averageLaying = eggEntries.length > 0 && settings.hens > 0
    ? totalEggs / (settings.hens * eggEntries.length)
    : null;
  const marginPerEgg = settings.salePrice !== null && costPerEgg !== null
    ? settings.salePrice - costPerEgg
    : null;

  return {
    startDate,
    daysElapsed: elapsed,
    totalFeed,
    totalEggs,
    feedCost,
    costPerEgg,
    stockRemaining,
    stockAlert: stockRemaining < settings.lowStockThreshold
      ? 'Stock faible : pensez à racheter du granulé'
      : 'Stock OK',
    averageConsumption,
    averageLaying,
    marginPerEgg,
    feedDays: feedEntries.length,
    eggDays: eggEntries.length
  };
}

export function calculateReminder(entries, settings, today = todayKey()) {
  const reminderDays = settings.reminderDays ?? 5;
  const emptyReminder = {
    lastFeedDate: null,
    referenceDate: null,
    daysSinceFeed: null,
    reminderDays,
    shouldRemind: false
  };
  if (!isDateKey(today)) {
    return emptyReminder;
  }

  const normalized = entries
    .filter((entry) => isDateKey(entry.date) && entry.date <= today)
    .map(normalizeEntry)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (normalized.length === 0) {
    return emptyReminder;
  }

  const feedDates = normalized
    .filter((entry) => entry.feed !== null && entry.feed > 0)
    .map((entry) => entry.date);
  const lastFeedDate = feedDates.length > 0 ? feedDates[feedDates.length - 1] : null;
  const referenceDate = lastFeedDate ?? normalized[0].date;
  const daysSinceFeed = Math.max(0, diffDays(today, referenceDate));

  return {
    lastFeedDate,
    referenceDate,
    daysSinceFeed,
    reminderDays,
    shouldRemind: daysSinceFeed >= reminderDays
  };
}

export function calculateEntryView(entry, entries, settings) {
  const normalized = normalizeEntry(entry);
  if (!isDateKey(normalized.date)) {
    return { cost: null, eggsPerHen: null, stockAfter: null };
  }
  const otherEntries = entries
    .filter((item) => item.date !== normalized.date)
    .map(normalizeEntry);
  const candidateEntries = [...otherEntries, normalized];
  const consumed = candidateEntries
    .filter((item) => item.date <= normalized.date && item.feed !== null)
    .reduce((total, item) => total + item.feed, 0);

  return {
    cost: normalized.feed === null ? null : normalized.feed * pricePerKg(settings),
    eggsPerHen: normalized.eggs === null || settings.hens <= 0
      ? null
      : normalized.eggs / settings.hens,
    stockAfter: settings.initialStock - consumed
  };
}

function formatCsvNumber(value) {
  if (!Number.isFinite(value)) {
    return '';
  }
  return String(Number(value.toFixed(6))).replace('.', ',');
}

function csvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return formatCsvNumber(value);
  }
  let text = String(value);
  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function createCsv(entries, settings) {
  const header = [
    'Date',
    'Granulés distribués (kg)',
    'Œufs ramassés',
    'Coût aliment du jour (€)',
    'Stock restant (kg)',
    'Œufs / poule',
    'Commentaires'
  ];
  const rows = [header];
  let cumulativeFeed = 0;
  let feedSeen = false;

  for (const rawEntry of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    const entry = normalizeEntry(rawEntry);
    if (entry.feed !== null) {
      cumulativeFeed += entry.feed;
      feedSeen = true;
    }
    rows.push([
      entry.date,
      entry.feed,
      entry.eggs,
      entry.feed === null ? null : entry.feed * pricePerKg(settings),
      feedSeen ? settings.initialStock - cumulativeFeed : null,
      entry.eggs === null || settings.hens <= 0 ? null : entry.eggs / settings.hens,
      entry.comment
    ]);
  }

  return `\uFEFF${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
}

function parseDateValue(value) {
  const text = String(value ?? '').trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|$)/);
  if (iso) {
    const key = `${iso[1]}-${iso[2]}-${iso[3]}`;
    return isDateKey(key) ? key : null;
  }
  const french = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s|$)/);
  if (french) {
    const key = `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`;
    return isDateKey(key) ? key : null;
  }
  return null;
}

function normalizeHeader(value) {
  return String(value ?? '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function parseCsvRows(text) {
  const source = String(text).replace(/^\uFEFF/, '');
  const lines = source.split(/\r?\n/);
  const headerLine = lines.find((line) => /date/i.test(line) && /(granul|œuf|oeuf)/i.test(line)) ?? lines[0] ?? '';
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  const delimiter = semicolons >= commas ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field === '') {
      quoted = true;
    } else if (character === delimiter) {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (character !== '\r') {
      field += character;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseCsv(text) {
  const rows = parseCsvRows(text);
  const headerIndex = rows.findIndex((row) => {
    const headers = row.map(normalizeHeader);
    return headers.includes('date') && headers.some((header) => header.includes('granul') || header.includes('oeuf'));
  });
  if (headerIndex < 0) {
    throw new Error('La ligne d’en-tête avec Date, Granulés ou Œufs est introuvable.');
  }

  const headers = rows[headerIndex].map(normalizeHeader);
  const dateIndex = headers.indexOf('date');
  const feedIndex = headers.findIndex((header) => header.includes('granul'));
  const eggsIndex = headers.findIndex((header) => header === 'oeufs' || header.startsWith('oeufs ramasses'));
  const commentIndex = headers.findIndex((header) => header.includes('commentaire'));
  let entries = [];

  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (row.every((cell) => String(cell).trim() === '')) {
      continue;
    }
    const date = parseDateValue(row[dateIndex]);
    const feed = row[feedIndex];
    const eggs = row[eggsIndex];
    const comment = commentIndex >= 0 ? String(row[commentIndex] ?? '').trim() : '';
    if (!date && !hasRawValue(feed) && !hasRawValue(eggs) && !comment) {
      continue;
    }
    if (!date) {
      throw new Error(`Ligne ${index + 1} : date invalide.`);
    }
    if (!hasRawValue(feed) && !hasRawValue(eggs) && !comment) {
      continue;
    }
    const entry = { date, feed, eggs, comment };
    const errors = validateEntry(entry);
    if (errors.length > 0) {
      throw new Error(`Ligne ${index + 1} : ${errors.join(' ')}`);
    }
    entries = upsertEntry(entries, entry);
  }

  if (entries.length === 0) {
    throw new Error('Aucune journée à importer dans ce CSV.');
  }
  return entries;
}
