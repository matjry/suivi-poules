import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const app = read('app.js');
const styles = read('styles.css');

test('tous les éléments utilisés par app.js existent dans index.html', () => {
  const idList = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const ids = new Set(idList);
  const references = [...app.matchAll(/byId\('([^']+)'\)/g)].map((match) => match[1]);

  assert.equal(ids.size, idList.length, 'Identifiants HTML dupliqués');
  assert.ok(references.length > 40);
  for (const id of references) {
    assert.ok(ids.has(id), `Élément #${id} absent du HTML`);
  }
  for (const match of html.matchAll(/<label[^>]+for="([^"]+)"/g)) {
    assert.ok(ids.has(match[1]), `Label sans champ : ${match[1]}`);
  }
});

test('les quatre pages commencent par l’agenda puis la synthèse, l’historique et les réglages', () => {
  const agenda = html.indexOf('id="pageAgenda"');
  const summary = html.indexOf('id="pageSummary"');
  const history = html.indexOf('id="pageHistory"');
  const settings = html.indexOf('id="pageSettings"');

  assert.ok(agenda >= 0 && agenda < summary && summary < history && history < settings);
  assert.equal((html.match(/role="tab"/g) || []).length, 4);
  assert.equal((html.match(/role="tabpanel"/g) || []).length, 4);
  assert.match(html, /id="tabAgenda"[^>]+aria-selected="true"/);
});

test('les ressources locales référencées par le HTML existent', () => {
  const references = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((match) => match[1]);

  assert.ok(references.length >= 6);
  for (const reference of references) {
    const path = reference.split('?')[0];
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), `Ressource absente : ${reference}`);
  }
});

test('le manifeste déclare une application autonome avec des icônes PNG valides', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));

  assert.equal(manifest.lang, 'fr');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.theme_color, '#7a3e21');
  assert.deepEqual(manifest.icons.map((icon) => icon.sizes).sort(), ['192x192', '512x512']);

  for (const icon of manifest.icons) {
    const png = readFileSync(new URL(`../${icon.src}`, import.meta.url));
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
});

test('toutes les ressources du cache hors ligne existent', () => {
  const worker = read('sw.js');
  const shell = worker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(shell);
  const assets = [...shell[1].matchAll(/'\.\/([^']*)'/g)].map((match) => match[1] || 'index.html');

  assert.ok(assets.length >= 9);
  for (const asset of assets) {
    const path = asset.split('?')[0];
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), `Ressource hors ligne absente : ${asset}`);
  }
});

test('les versions des ressources correspondent au cache et au pied de page', () => {
  const worker = read('sw.js');
  const version = worker.match(/const CACHE_NAME = 'mes-poules-v(\d+)'/)[1];

  assert.ok(html.includes(`./styles.css?v=${version}`));
  assert.ok(html.includes(`./app.js?v=${version}`));
  assert.ok(app.includes(`./core.js?v=${version}`));
  assert.ok(app.includes(`./sw.js?v=${version}`));
  assert.ok(html.includes(`Version ${version}`));
});

test('la synthèse cumulée et annuelle et l’historique des achats sont présents', () => {
  assert.match(html, /id="summaryYear"/);
  assert.match(html, /id="annualCostPerEgg"/);
  assert.match(html, /id="cumulativeCostPerEgg"/);
  assert.match(html, /id="cumulativePurchaseTotal"/);
  assert.match(html, /id="cumulativeEggs"/);
  assert.match(html, /id="summaryCostPerEgg"/);
  assert.match(html, /id="purchaseForm"/);
  assert.match(html, /id="purchaseList"/);
  assert.match(app, /calculateAnnualSummary\(/);
  assert.match(app, /calculateCumulativePurchaseSummary\(/);
  assert.match(app, /renderPurchases\(/);
  assert.match(app, /validatePurchase\(/);
});

test('le rappel de nourrissage est relié à l’agenda, aux réglages et au service worker', () => {
  const worker = read('sw.js');
  assert.match(html, /id="reminderBanner"/);
  assert.match(html, /id="settingsReminderDays"/);
  assert.match(html, /id="notificationButton"/);
  assert.match(app, /calculateReminder\(/);
  assert.match(app, /Notification\.requestPermission\(\)/);
  assert.match(app, /showNotification\(/);
  assert.match(app, /setInterval\(checkReminder, 3600000\)/);
  assert.match(worker, /notificationclick/);
});

test('le thème orange et marron et le logo poule sont présents', () => {
  assert.match(styles, /--primary: #b55320/);
  assert.match(styles, /--primary-dark: #70401f/);
  assert.match(styles, /linear-gradient\(135deg, #63331d, #b55320/);
  assert.match(html, /\.\/icons\/hen\.svg/);
  assert.match(read('icons/hen.svg'), /<svg/);
  assert.match(read('icons/hen.svg'), /Poule marron sur fond orange/);
});

test('le HTML ne charge aucun script, style ou texte distant', () => {
  assert.doesNotMatch(html, /<script[^>]+src="https?:\/\//);
  assert.doesNotMatch(html, /<link[^>]+href="https?:\/\//);
  assert.doesNotMatch(html, /@import\s+url\(/);
});

test('le projet ne dépend d’aucun paquet npm externe', () => {
  const manifest = JSON.parse(read('package.json'));
  assert.equal(manifest.private, true);
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.devDependencies, undefined);
  assert.equal(manifest.scripts.test, 'node --test tests/*.test.js');
});
