import {
  STORAGE_KEY,
  calculateAnnualSummary,
  calculateCumulativePurchaseSummary,
  calculateEntryView,
  calculatePurchaseTotals,
  calculateReminder,
  calculateSummary,
  createCsv,
  createInitialState,
  deleteEntry,
  formatDateFr,
  formatMonthFr,
  getCalendarDays,
  isDateKey,
  normalizeEntry,
  normalizePurchase,
  normalizeSettings,
  parseCsv,
  parseState,
  pricePerKg,
  shiftMonth,
  todayKey,
  upsertEntry,
  validateEntry,
  validatePurchase,
  validateSettings
} from './core.js?v=4';

const TABS = [
  { name: 'agenda', button: 'tabAgenda', page: 'pageAgenda' },
  { name: 'summary', button: 'tabSummary', page: 'pageSummary' },
  { name: 'history', button: 'tabHistory', page: 'pageHistory' },
  { name: 'settings', button: 'tabSettings', page: 'pageSettings' }
];

const numberFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const preciseNumberFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 });
const currencyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const preciseCurrencyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
});

const REMINDER_STORAGE_KEY = 'suivi-poules:reminder:v1';
const byId = (id) => document.getElementById(id);
let loadWarning = '';
let deferredInstallPrompt = null;
let toastTimer = null;
let lastNotificationReference = null;
let notificationPendingReference = null;

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? parseState(JSON.parse(saved)) : createInitialState();
  } catch (error) {
    loadWarning = 'La sauvegarde locale était illisible. Les données initiales du tableur ont été rechargées.';
    return createInitialState();
  }
}

let state = loadState();
let selectedDate = todayKey();
let visibleMonth = selectedDate.slice(0, 7);
let selectedSummaryYear = todayKey().slice(0, 4);

function formatNumber(value, precise = false) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return (precise ? preciseNumberFormatter : numberFormatter).format(value);
}

function formatCurrency(value, precise = false) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return (precise ? preciseCurrencyFormatter : currencyFormatter).format(value);
}

function formatKg(value) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : `${formatNumber(value)} kg`;
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;
}

function setText(id, value) {
  byId(id).textContent = value;
}

function showError(id, errors) {
  const element = byId(id);
  element.textContent = errors.join(' ');
  element.hidden = errors.length === 0;
}

function showToast(message) {
  const toast = byId('toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 4200);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    showToast('Impossible d’enregistrer sur cet appareil. Pensez à exporter une sauvegarde.');
  }
}

function activateTab(name, focus = false) {
  for (const tab of TABS) {
    const active = tab.name === name;
    const button = byId(tab.button);
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    byId(tab.page).hidden = !active;
  }
  if (name === 'summary') {
    renderSummary();
  } else if (name === 'history') {
    renderHistory();
  } else if (name === 'settings') {
    renderSettings();
  }
  if (focus) {
    byId(TABS.find((tab) => tab.name === name).button).focus();
  }
}

function entryForDate(date) {
  return state.entries.find((entry) => entry.date === date) ?? null;
}

function selectDate(date) {
  if (!isDateKey(date)) {
    return;
  }
  selectedDate = date;
  visibleMonth = date.slice(0, 7);
  renderAgenda();
  renderEntryForm();
}

function renderCalendar() {
  const grid = byId('agendaGrid');
  grid.replaceChildren();
  setText('agendaMonth', formatMonthFr(visibleMonth));

  for (const date of getCalendarDays(visibleMonth)) {
    const entry = entryForDate(date);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'agenda-day';
    button.dataset.date = date;
    button.classList.toggle('outside', date.slice(0, 7) !== visibleMonth);
    button.classList.toggle('today', date === todayKey());
    button.classList.toggle('selected', date === selectedDate);
    button.classList.toggle('has-entry', entry !== null);
    button.setAttribute('aria-pressed', String(date === selectedDate));
    if (date === todayKey()) {
      button.setAttribute('aria-current', 'date');
    }

    const label = [formatDateFr(date)];
    if (entry?.feed !== null && entry?.feed !== undefined) {
      label.push(`${formatNumber(entry.feed)} kg de granulés`);
    }
    if (entry?.eggs !== null && entry?.eggs !== undefined) {
      label.push(plural(entry.eggs, 'œuf'));
    }
    button.setAttribute('aria-label', label.join(', '));

    const number = document.createElement('span');
    number.className = 'day-number';
    number.textContent = Number(date.slice(-2));
    const markers = document.createElement('span');
    markers.className = 'day-markers';
    markers.setAttribute('aria-hidden', 'true');
    if (entry?.feed !== null && entry?.feed !== undefined) {
      const marker = document.createElement('i');
      marker.className = 'day-marker feed';
      markers.append(marker);
    }
    if (entry?.eggs !== null && entry?.eggs !== undefined) {
      const marker = document.createElement('i');
      marker.className = 'day-marker eggs';
      markers.append(marker);
    }
    button.append(number, markers);
    button.addEventListener('click', () => selectDate(date));
    grid.append(button);
  }
}

function renderDayDetails() {
  const entry = entryForDate(selectedDate);
  setText('selectedDateLabel', formatDateFr(selectedDate));
  if (!entry) {
    setText('selectedDayStatus', 'Aucune saisie pour ce jour.');
    return;
  }
  const details = [];
  if (entry.feed !== null) {
    details.push(`${formatKg(entry.feed)} de granulés`);
  }
  if (entry.eggs !== null) {
    details.push(plural(entry.eggs, 'œuf'));
  }
  if (entry.comment) {
    details.push('commentaire enregistré');
  }
  setText('selectedDayStatus', details.join(' · '));
}

function renderAgenda() {
  renderCalendar();
  renderDayDetails();
}

function updateEntryPreview() {
  const candidate = {
    date: byId('entryDate').value,
    feed: byId('entryFeed').value,
    eggs: byId('entryEggs').value,
    comment: byId('entryComment').value
  };
  const view = calculateEntryView(candidate, state.entries, state.settings);
  setText('previewCost', `Coût : ${formatCurrency(view.cost, true)}`);
  setText('previewStock', `Stock après cette date : ${formatKg(view.stockAfter)}`);
  setText('previewEggs', `Œufs / poule : ${formatNumber(view.eggsPerHen, true)}`);
}

function renderEntryForm() {
  const entry = entryForDate(selectedDate);
  byId('entryDate').value = selectedDate;
  byId('entryFeed').value = entry?.feed ?? '';
  byId('entryEggs').value = entry?.eggs ?? '';
  byId('entryComment').value = entry?.comment ?? '';
  byId('deleteEntry').hidden = entry === null;
  showError('formError', []);
  updateEntryPreview();
}

function readEntryForm() {
  return {
    date: byId('entryDate').value,
    feed: byId('entryFeed').value,
    eggs: byId('entryEggs').value,
    comment: byId('entryComment').value
  };
}

function renderAnnualSummary() {
  const years = new Set([todayKey().slice(0, 4), selectedSummaryYear]);
  for (const entry of state.entries) {
    if (isDateKey(entry.date)) {
      years.add(entry.date.slice(0, 4));
    }
  }
  for (const purchase of state.purchases) {
    if (isDateKey(purchase.date)) {
      years.add(purchase.date.slice(0, 4));
    }
  }

  const select = byId('summaryYear');
  select.replaceChildren();
  for (const year of [...years].sort().reverse()) {
    const option = document.createElement('option');
    option.value = year;
    option.textContent = year;
    select.append(option);
  }
  select.value = selectedSummaryYear;

  const cumulative = calculateCumulativePurchaseSummary(state.entries, state.purchases);
  setText('cumulativePurchaseTotal', formatCurrency(cumulative.totalCost));
  setText('cumulativePurchaseDetail', `${plural(cumulative.totalSacks, 'sac')} · ${formatKg(cumulative.totalKg)}`);
  setText('cumulativeEggs', formatNumber(cumulative.totalEggs));
  setText('cumulativeCostPerEgg', formatCurrency(cumulative.purchaseCostPerEgg, true));
  setText('cumulativeCostDetail', cumulative.totalEggs > 0
    ? 'Tous les achats ÷ tous les œufs saisis'
    : 'Aucun œuf saisi depuis le début');

  const summary = calculateAnnualSummary(state.entries, state.purchases, selectedSummaryYear);
  setText('annualPeriod', `Année civile ${selectedSummaryYear} · achats et œufs de cette période`);
  setText('annualPurchaseTotal', formatCurrency(summary.totalCost));
  setText('annualPurchaseDetail', `${plural(summary.totalSacks, 'sac')} · ${formatKg(summary.totalKg)}`);
  setText('annualEggs', formatNumber(summary.totalEggs));
  setText('annualCostPerEgg', formatCurrency(summary.purchaseCostPerEgg, true));
  setText('annualCostDetail', summary.totalEggs > 0
    ? 'Achats de l’année ÷ œufs de la même année'
    : 'Aucun œuf saisi pour cette année');
}

function renderSummary() {
  const summary = calculateSummary(state.entries, state.settings, todayKey());
  const lowStock = summary.stockRemaining < state.settings.lowStockThreshold;

  setText('homeEggs', formatNumber(summary.totalEggs));
  setText('homeFeed', formatKg(summary.totalFeed));
  setText('homeStock', formatKg(summary.stockRemaining));
  setText('homeStockAlert', summary.stockAlert);
  setText('summaryEggs', formatNumber(summary.totalEggs));
  setText('summaryFeed', formatKg(summary.totalFeed));
  setText('summaryStock', formatKg(summary.stockRemaining));
  setText('summaryStockAlert', summary.stockAlert);
  setText('summaryFeedCost', formatCurrency(summary.feedCost));
  setText('summaryCostPerEgg', formatCurrency(summary.costPerEgg, true));
  setText('summaryConsumption', summary.averageConsumption === null ? '—' : `${formatNumber(summary.averageConsumption)} g`);
  setText('summaryLaying', summary.averageLaying === null ? '—' : `${formatNumber(summary.averageLaying, true)} œuf`);
  setText('summaryMargin', formatCurrency(summary.marginPerEgg, true));
  setText('summaryEggDays', plural(summary.eggDays, 'jour de ramassage saisi', 'jours de ramassage saisis'));
  setText('summaryFeedDays', plural(summary.feedDays, 'jour de distribution saisi', 'jours de distribution saisis'));

  for (const id of ['homeStockAlert', 'summaryStockAlert']) {
    byId(id).classList.toggle('stock-warning', lowStock);
    byId(id).classList.toggle('stock-ok', !lowStock);
  }
  byId('summaryMargin').classList.toggle('stock-warning', summary.marginPerEgg !== null && summary.marginPerEgg < 0);
  byId('summaryMargin').classList.toggle('stock-ok', summary.marginPerEgg !== null && summary.marginPerEgg >= 0);

  if (summary.startDate && summary.daysElapsed !== null) {
    setText('summaryPeriod', `Suivi depuis le ${formatDateFr(summary.startDate, { weekday: undefined })} · ${plural(summary.daysElapsed, 'jour écoulé', 'jours écoulés')}`);
  } else {
    setText('summaryPeriod', 'Ajoutez une distribution de granulés pour activer les moyennes journalières.');
  }

  const percentage = state.settings.initialStock > 0
    ? Math.max(0, Math.min(100, summary.stockRemaining / state.settings.initialStock * 100))
    : 0;
  byId('stockProgressBar').style.width = `${percentage}%`;
  byId('stockProgressBar').parentElement.setAttribute('aria-label', `${formatKg(summary.stockRemaining)} restants sur ${formatKg(state.settings.initialStock)}`);
  setText('stockProgressLabel', `${formatKg(summary.stockRemaining)} restants sur ${formatKg(state.settings.initialStock)} de stock initial.`);
  renderAnnualSummary();
}

function renderHistory() {
  const entries = [...state.entries].sort((a, b) => b.date.localeCompare(a.date));
  const list = byId('historyList');
  list.replaceChildren();
  setText('historyCount', entries.length === 0 ? 'Aucune saisie' : plural(entries.length, 'journée enregistrée', 'journées enregistrées'));
  byId('emptyHistory').hidden = entries.length > 0;

  for (const entry of entries) {
    const article = document.createElement('article');
    article.className = 'card history-item';
    const content = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = formatDateFr(entry.date, { weekday: 'short' });
    const values = document.createElement('div');
    values.className = 'history-values';

    if (entry.feed !== null) {
      const feed = document.createElement('span');
      feed.textContent = `${formatKg(entry.feed)} de granulés`;
      values.append(feed);
      const cost = document.createElement('span');
      cost.textContent = formatCurrency(calculateEntryView(entry, state.entries, state.settings).cost);
      values.append(cost);
    }
    if (entry.eggs !== null) {
      const eggs = document.createElement('span');
      eggs.textContent = plural(entry.eggs, 'œuf');
      values.append(eggs);
    }
    content.append(title, values);

    if (entry.comment) {
      const comment = document.createElement('p');
      comment.className = 'history-comment';
      comment.textContent = entry.comment;
      content.append(comment);
    }

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'button secondary-button compact-button history-edit';
    edit.textContent = 'Modifier';
    edit.setAttribute('aria-label', `Modifier la journée du ${formatDateFr(entry.date)}`);
    edit.addEventListener('click', () => {
      selectDate(entry.date);
      activateTab('agenda');
      byId('entryTitle').scrollIntoView({ block: 'start' });
      byId('entryFeed').focus({ preventScroll: true });
    });
    article.append(content, edit);
    list.append(article);
  }
}

function resetPurchaseForm() {
  byId('purchaseDate').value = todayKey();
  byId('purchaseSacks').value = 1;
  byId('purchaseUnitPrice').value = state.settings.sackPrice;
  byId('purchaseWeight').value = state.settings.sackWeight;
  showError('purchaseError', []);
}

function readPurchaseForm() {
  return {
    date: byId('purchaseDate').value,
    sacks: byId('purchaseSacks').value,
    unitPrice: byId('purchaseUnitPrice').value,
    weight: byId('purchaseWeight').value
  };
}

function createPurchaseId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `purchase-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function renderPurchases() {
  const purchases = [...state.purchases].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const list = byId('purchaseList');
  list.replaceChildren();
  const totals = calculatePurchaseTotals(state.purchases);
  setText('purchaseHistorySummary', purchases.length === 0
    ? 'Aucun achat enregistré'
    : `${plural(purchases.length, 'achat')} · ${formatCurrency(totals.totalCost)} · ${formatKg(totals.totalKg)}`);
  byId('emptyPurchases').hidden = purchases.length > 0;

  for (const purchase of purchases) {
    const article = document.createElement('article');
    article.className = 'history-item purchase-item';
    const content = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = formatDateFr(purchase.date, { weekday: 'short' });
    const values = document.createElement('div');
    values.className = 'history-values';

    const quantity = document.createElement('span');
    quantity.textContent = `${plural(purchase.sacks, 'sac')} · ${formatKg(purchase.sacks * purchase.weight)}`;
    const unitPrice = document.createElement('span');
    unitPrice.textContent = `${formatCurrency(purchase.unitPrice)} / sac`;
    const total = document.createElement('span');
    total.textContent = formatCurrency(purchase.sacks * purchase.unitPrice);
    values.append(quantity, unitPrice, total);
    content.append(title, values);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button danger-button compact-button history-edit';
    remove.textContent = 'Supprimer';
    remove.setAttribute('aria-label', `Supprimer l’achat du ${formatDateFr(purchase.date)}`);
    remove.addEventListener('click', () => {
      if (!window.confirm(`Supprimer l’achat du ${formatDateFr(purchase.date)} ?`)) {
        return;
      }
      state.purchases = state.purchases.filter((item) => item.id !== purchase.id);
      persist();
      renderAll();
      showToast('Achat supprimé.');
    });
    article.append(content, remove);
    list.append(article);
  }
}

function serviceWorkerSupported() {
  return 'serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname));
}

function reminderMessage(reminder) {
  const elapsed = plural(reminder.daysSinceFeed, 'jour', 'jours');
  if (reminder.lastFeedDate) {
    return `${elapsed} sans distribution de granulés. Dernière distribution saisie le ${formatDateFr(reminder.lastFeedDate, { weekday: undefined })}.`;
  }
  return `Aucune distribution de granulés n’est saisie depuis ${elapsed}.`;
}

function updateNotificationStatus() {
  const button = byId('notificationButton');
  if (!('Notification' in window)) {
    setText('notificationStatus', 'Les notifications ne sont pas prises en charge par ce navigateur. Le rappel reste visible dans l’agenda.');
    button.hidden = true;
    return;
  }

  const permission = Notification.permission;
  const messages = {
    granted: 'Notifications autorisées. Une notification sera proposée lors d’un rappel, à l’ouverture ou pendant l’utilisation de l’application.',
    denied: 'Notifications bloquées dans les réglages du navigateur. Le rappel reste visible dans l’agenda.',
    default: 'Autorisez les notifications pour recevoir le rappel sur votre téléphone. Le bandeau dans l’agenda fonctionne dans tous les cas.'
  };
  setText('notificationStatus', messages[permission]);
  button.hidden = permission !== 'default';
}

function checkReminder() {
  const reminder = calculateReminder(state.entries, state.settings, todayKey());
  byId('reminderBanner').hidden = !reminder.shouldRemind;
  if (reminder.shouldRemind) {
    setText('reminderText', reminderMessage(reminder));
  }
  updateNotificationStatus();

  if (!reminder.shouldRemind || !('Notification' in window) || Notification.permission !== 'granted' || !serviceWorkerSupported()) {
    return;
  }

  let storedReference = null;
  try {
    storedReference = localStorage.getItem(REMINDER_STORAGE_KEY);
  } catch (error) {
    storedReference = null;
  }
  if (lastNotificationReference === reminder.referenceDate || notificationPendingReference === reminder.referenceDate || storedReference === reminder.referenceDate) {
    return;
  }

  notificationPendingReference = reminder.referenceDate;
  navigator.serviceWorker.ready
    .then((registration) => {
      const current = calculateReminder(state.entries, state.settings, todayKey());
      if (!current.shouldRemind || current.referenceDate !== reminder.referenceDate) {
        return false;
      }
      return registration.showNotification('Mes poules — rappel de nourrissage', {
        body: reminderMessage(current),
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: 'suivi-poules-rappel-nourrissage'
      }).then(() => true);
    })
    .then((shown) => {
      notificationPendingReference = null;
      if (!shown) {
        return;
      }
      lastNotificationReference = reminder.referenceDate;
      try {
        localStorage.setItem(REMINDER_STORAGE_KEY, reminder.referenceDate);
      } catch (error) {
        return;
      }
    })
    .catch(() => {
      notificationPendingReference = null;
    });
}

function readSettingsForm() {
  return {
    hens: byId('settingsHens').value,
    initialStock: byId('settingsInitialStock').value,
    sackPrice: byId('settingsSackPrice').value,
    sackWeight: byId('settingsSackWeight').value,
    sacksBought: state.settings.sacksBought,
    salePrice: byId('settingsSalePrice').value,
    lowStockThreshold: byId('settingsLowStockThreshold').value,
    reminderDays: byId('settingsReminderDays').value
  };
}

function updateSettingsDerived() {
  const settings = normalizeSettings(readSettingsForm());
  const validPrice = Number.isFinite(settings.sackPrice) && Number.isFinite(settings.sackWeight) && settings.sackWeight > 0;
  const purchaseTotals = calculatePurchaseTotals(state.purchases);
  setText('settingsPricePerKg', `Prix au kg : ${validPrice ? formatCurrency(pricePerKg(settings), true) : '—'}`);
  setText('settingsTotalStockCost', `Total des achats enregistrés : ${formatCurrency(purchaseTotals.totalCost)}`);
}

function renderSettings() {
  const settings = state.settings;
  byId('settingsHens').value = settings.hens;
  byId('settingsInitialStock').value = settings.initialStock;
  byId('settingsSackPrice').value = settings.sackPrice;
  byId('settingsSackWeight').value = settings.sackWeight;
  byId('settingsSalePrice').value = settings.salePrice ?? '';
  byId('settingsLowStockThreshold').value = settings.lowStockThreshold;
  byId('settingsReminderDays').value = settings.reminderDays;
  showError('settingsError', []);
  updateSettingsDerived();
  updateNotificationStatus();
}

function renderAll() {
  renderSummary();
  renderAgenda();
  renderEntryForm();
  renderHistory();
  renderPurchases();
  renderSettings();
  checkReminder();
}

function downloadBlob(content, type, filename) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function bindEvents() {
  for (const tab of TABS) {
    byId(tab.button).addEventListener('click', () => activateTab(tab.name));
    byId(tab.button).addEventListener('keydown', (event) => {
      const current = TABS.findIndex((item) => item.name === tab.name);
      let next = null;
      if (event.key === 'ArrowRight') {
        next = (current + 1) % TABS.length;
      } else if (event.key === 'ArrowLeft') {
        next = (current - 1 + TABS.length) % TABS.length;
      } else if (event.key === 'Home') {
        next = 0;
      } else if (event.key === 'End') {
        next = TABS.length - 1;
      }
      if (next !== null) {
        event.preventDefault();
        activateTab(TABS[next].name, true);
      }
    });
  }

  byId('summaryYear').addEventListener('change', (event) => {
    selectedSummaryYear = event.target.value;
    renderAnnualSummary();
  });
  byId('previousMonth').addEventListener('click', () => {
    visibleMonth = shiftMonth(visibleMonth, -1);
    renderCalendar();
  });
  byId('nextMonth').addEventListener('click', () => {
    visibleMonth = shiftMonth(visibleMonth, 1);
    renderCalendar();
  });
  byId('todayButton').addEventListener('click', () => selectDate(todayKey()));
  byId('reminderAction').addEventListener('click', () => {
    selectDate(todayKey());
    activateTab('agenda');
    byId('entryTitle').scrollIntoView({ block: 'start' });
    byId('entryFeed').focus({ preventScroll: true });
  });
  byId('notificationButton').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('Les notifications ne sont pas prises en charge par ce navigateur.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      updateNotificationStatus();
      if (permission === 'granted') {
        showToast('Notifications autorisées.');
        checkReminder();
      } else {
        showToast('Notifications non autorisées. Le rappel reste visible dans l’agenda.');
      }
    } catch (error) {
      showToast('Impossible de demander l’autorisation de notification.');
    }
  });
  byId('entryDate').addEventListener('change', (event) => selectDate(event.target.value));
  for (const id of ['entryFeed', 'entryEggs', 'entryComment']) {
    byId(id).addEventListener('input', updateEntryPreview);
  }

  byId('purchaseForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const rawPurchase = readPurchaseForm();
    const errors = validatePurchase(rawPurchase);
    if (errors.length > 0) {
      showError('purchaseError', errors);
      return;
    }
    const purchase = { ...normalizePurchase(rawPurchase), id: createPurchaseId() };
    state.purchases = [...state.purchases, purchase];
    persist();
    resetPurchaseForm();
    renderAll();
    showToast('Achat enregistré.');
  });

  byId('entryForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const rawEntry = readEntryForm();
    const errors = validateEntry(rawEntry);
    if (errors.length > 0) {
      showError('formError', errors);
      return;
    }
    state.entries = upsertEntry(state.entries, normalizeEntry(rawEntry));
    persist();
    renderAll();
    showToast('Journée enregistrée.');
  });

  byId('deleteEntry').addEventListener('click', () => {
    if (!window.confirm(`Supprimer la saisie du ${formatDateFr(selectedDate)} ?`)) {
      return;
    }
    state.entries = deleteEntry(state.entries, selectedDate);
    persist();
    renderAll();
    showToast('Saisie supprimée.');
  });

  byId('settingsForm').addEventListener('input', updateSettingsDerived);
  byId('settingsForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const rawSettings = readSettingsForm();
    const errors = validateSettings(rawSettings);
    if (errors.length > 0) {
      showError('settingsError', errors);
      return;
    }
    state.settings = normalizeSettings(rawSettings);
    persist();
    renderAll();
    showToast('Réglages enregistrés.');
  });

  byId('exportButton').addEventListener('click', () => {
    if (state.entries.length === 0) {
      showToast('Aucune journée à exporter.');
      return;
    }
    downloadBlob(createCsv(state.entries, state.settings), 'text/csv;charset=utf-8', `suivi-poules-${todayKey()}.csv`);
    showToast('Export CSV préparé.');
  });
  byId('importButton').addEventListener('click', () => byId('importInput').click());
  byId('importInput').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const imported = parseCsv(await file.text());
      if (!window.confirm(`Importer ${plural(imported.length, 'journée')} ? Les dates déjà présentes seront remplacées.`)) {
        return;
      }
      let merged = state.entries;
      for (const entry of imported) {
        merged = upsertEntry(merged, entry);
      }
      state.entries = merged;
      persist();
      renderAll();
      showToast(`${plural(imported.length, 'journée importée', 'journées importées')}.`);
    } catch (error) {
      showToast(error.message);
    } finally {
      event.target.value = '';
    }
  });

  byId('exportBackupButton').addEventListener('click', () => {
    downloadBlob(JSON.stringify(state, null, 2), 'application/json;charset=utf-8', `suivi-poules-sauvegarde-${todayKey()}.json`);
    showToast('Sauvegarde JSON préparée.');
  });
  byId('importBackupButton').addEventListener('click', () => byId('backupInput').click());
  byId('backupInput').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const restored = parseState(JSON.parse(await file.text()));
      if (!window.confirm('Remplacer toutes les données actuelles par cette sauvegarde ?')) {
        return;
      }
      state = restored;
      selectedDate = todayKey();
      visibleMonth = selectedDate.slice(0, 7);
      selectedSummaryYear = todayKey().slice(0, 4);
      resetPurchaseForm();
      persist();
      renderAll();
      showToast('Sauvegarde restaurée.');
    } catch (error) {
      showToast(`Sauvegarde invalide : ${error.message}`);
    } finally {
      event.target.value = '';
    }
  });
  byId('resetButton').addEventListener('click', () => {
    if (!window.confirm('Remplacer toutes les données actuelles par les valeurs initiales du tableur ?')) {
      return;
    }
    state = createInitialState();
    selectedDate = todayKey();
    visibleMonth = selectedDate.slice(0, 7);
    selectedSummaryYear = todayKey().slice(0, 4);
    resetPurchaseForm();
    persist();
    renderAll();
    showToast('Données initiales du tableur restaurées.');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkReminder();
    }
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    byId('installButton').hidden = false;
  });
  byId('installButton').addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      return;
    }
    await deferredInstallPrompt.prompt();
    deferredInstallPrompt = null;
    byId('installButton').hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    byId('installButton').hidden = true;
    showToast('Application installée.');
  });
}

bindEvents();
resetPurchaseForm();
renderAll();
activateTab('agenda');
setInterval(checkReminder, 3600000);
if (loadWarning) {
  showToast(loadWarning);
}

if (serviceWorkerSupported()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js?v=4').catch(() => {});
  });
}
