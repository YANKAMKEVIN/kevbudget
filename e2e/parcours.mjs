// Parcours complet automatisé, dans un vrai navigateur :
// premier lancement → saisie → import de deux relevés → réimport (doublons) → classement appris →
// budget → abonnement → objectif → annulation → rechargement (persistance) → démo → mode sombre →
// téléphone → hors-ligne (service worker). Captures dans e2e/out/.
// Usage : npm run build && npm run e2e
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'e2e', 'out');
const fixtures = join(root, 'tests', 'fixtures');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const PORT = 4322;
const TODAY = '2026-11-27';
const BASE = `http://127.0.0.1:${PORT}/?today=${TODAY}`;

const step = (m) => console.log(`▸ ${m}`);
function assert(cond, msg) {
  if (!cond) throw new Error(`Échec : ${msg}`);
}

const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
for (const until = Date.now() + 30000; ; ) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {
    /* pas prêt */
  }
  if (Date.now() > until) throw new Error('serveur de prévisualisation muet');
  await new Promise((r) => setTimeout(r, 250));
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
};
const shot = async (page, name, full = false) => {
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: full });
};
const summary = (page) => page.evaluate(() => window.__kevbudget.summary());
const go = async (page, route) => {
  await page.click(`[data-route=${route}]`);
  await page.waitForTimeout(150);
};
const toast = async (page, text) => {
  const t = page.locator('[data-testid=toast]');
  await t.waitFor({ timeout: 4000 });
  if (text) assert((await t.textContent()).includes(text), `toast « ${text} » (reçu : ${await t.textContent()})`);
};

const t0 = Date.now();
try {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: 'fr-FR' });
  const page = await ctx.newPage();
  watch(page);

  step('Premier lancement');
  await page.goto(BASE);
  await page.waitForSelector('[data-testid=start]');
  await shot(page, '01_bienvenue');
  await page.click('[data-testid=start]');
  await page.fill('input[name=foyer]', 'Famille Test');
  await page.fill('input[name=solde]', '1 500,00');
  await page.click('[data-testid=create]');
  await page.waitForSelector('.hero');
  let s = await summary(page);
  assert(s.onboarded && s.household === 'Famille Test' && s.balance === 150000, `foyer créé (${JSON.stringify(s)})`);

  step('Saisie manuelle, catégorie devinée');
  await page.click('[data-testid=fab]');
  await page.fill('input[name=montant]', '42,50');
  await page.fill('input[name=libelle]', 'Carrefour market');
  assert(await page.locator('[data-cat=cat_courses][aria-pressed=true]').count(), 'Courses proposée automatiquement');
  await page.click('button[type=submit]');
  await toast(page, 'Opération ajoutée');
  s = await summary(page);
  assert(s.transactions === 1 && s.balance === 150000 - 4250, 'saisie enregistrée');

  step('Saisie invalide refusée');
  await page.click('[data-testid=fab]');
  await page.click('button[type=submit]');
  assert(await page.locator('[role=alert]').count(), 'message d’erreur montant');
  await page.keyboard.press('Escape');

  step('Import de deux relevés bancaires');
  await go(page, 'reglages');
  for (const [file, expected] of [
    ['boursorama.csv', 3],
    ['credit_agricole.csv', 3],
  ]) {
    await page.click('[data-testid=open-import]');
    await page.setInputFiles('[data-testid=csv-input]', join(fixtures, file));
    await page.waitForSelector('[data-testid=import-summary]');
    const txt = await page.textContent('[data-testid=import-summary]');
    assert(txt.includes(`${expected} nouvelle`), `${file} : ${txt}`);
    if (file === 'credit_agricole.csv') await shot(page, '02_import_apercu');
    await page.click('[data-testid=import-confirm]');
    await toast(page, 'importée');
  }
  s = await summary(page);
  assert(s.transactions === 7, `7 opérations après import (${s.transactions})`);

  step('Réimport : doublons ignorés');
  await page.click('[data-testid=open-import]');
  await page.setInputFiles('[data-testid=csv-input]', join(fixtures, 'boursorama.csv'));
  await page.waitForSelector('[data-testid=import-summary]');
  assert((await page.textContent('[data-testid=import-confirm]')).includes('Rien de nouveau'), 'réimport sans doublon');
  assert(await page.locator('[data-testid=import-confirm]').isDisabled(), 'bouton désactivé');
  await page.keyboard.press('Escape');

  step('Fichier non bancaire refusé proprement');
  await page.click('[data-testid=open-import]');
  await page.setInputFiles('[data-testid=csv-input]', { name: 'liste.csv', mimeType: 'text/csv', buffer: Buffer.from('nom;prenom\nA;B\n') });
  await page.waitForSelector('[role=alert]');
  await page.keyboard.press('Escape');

  step('Correction de catégorie apprise');
  await page.click('[data-testid=fab]').catch(() => {});
  await page.keyboard.press('Escape');
  await page.goto(`${BASE}#/operations`);
  await page.waitForSelector('[data-tx]');
  await page.click('[data-tx] >> text=Leclerc Bordeaux');
  await page.click('[data-cat=cat_enfants]');
  await page.click('button[type=submit]');
  await toast(page, 'Retenu');
  s = await summary(page);
  assert(s.learned === 1, 'une règle apprise');

  step('Budget, abonnement, objectif');
  await go(page, 'budgets');
  await page.click('[data-free-cat=cat_courses]');
  await page.fill('input[name=plafond]', '400');
  await page.click('button[type=submit]');
  await toast(page, 'Budget Courses');
  await go(page, 'abonnements');
  await page.click('text=+ Ajouter');
  await page.fill('input[name=nom]', 'Netflix');
  await page.fill('.sheet input[name=montant]', '13,49');
  await page.click('button[type=submit]');
  await toast(page, 'Netflix');
  await go(page, 'epargne');
  await page.click('text=+ Objectif');
  await page.fill('input[name=nom]', 'Vacances');
  await page.fill('input[name=cible]', '2000');
  await page.click('button[type=submit]');
  await page.click('[data-contribute]');
  await page.fill('input[name=versement]', '150');
  await page.click('.sheet button[type=submit]');
  await toast(page, 'mis de côté');
  s = await summary(page);
  assert(s.budgets === 1 && s.subscriptions === 1 && s.goals === 1, `budget/abonnement/objectif (${JSON.stringify(s)})`);

  step('Suppression puis annulation');
  await go(page, 'operations');
  const before = (await summary(page)).transactions;
  await page.locator('[data-tx]').first().click();
  await page.click('text=Supprimer');
  await toast(page, 'supprimée');
  assert((await summary(page)).transactions === before - 1, 'supprimée');
  await page.click('[data-testid=toast] button');
  assert((await summary(page)).transactions === before, 'annulation');

  step('Rechargement : tout est conservé');
  await page.evaluate(() => window.__kevbudget.flush());
  const snap = await summary(page);
  await page.reload();
  await page.waitForSelector('.nav');
  const after = await summary(page);
  assert(JSON.stringify(after) === JSON.stringify(snap), 'état identique après rechargement');
  assert((await page.evaluate(() => window.__kevbudget.backups())).length === 1, 'copie de secours du jour');

  step('Foyer de démonstration, captures ordinateur');
  await go(page, 'reglages');
  await page.click('text=Charger la démo');
  await toast(page, 'démonstration');
  s = await summary(page);
  assert(s.transactions > 200 && s.goals === 3, 'démo chargée');
  await go(page, 'accueil');
  await shot(page, '03_accueil');
  for (const [r, n] of [['operations', '04_operations'], ['budgets', '05_budgets'], ['abonnements', '06_abonnements'], ['epargne', '07_epargne'], ['reglages', '08_reglages']]) {
    await go(page, r);
    await shot(page, n);
  }
  await go(page, 'operations');
  await page.click('[data-filter=a-classer]');
  await shot(page, '09_a_classer');
  await page.click('.chips >> text=Toutes');
  await page.fill('input[type=search]', 'netflix');
  await page.waitForTimeout(150);
  assert((await page.locator('[data-tx]').count()) >= 6, 'recherche dans tout l’historique');

  step('Mode sombre');
  await go(page, 'reglages');
  await page.click('text=Sombre');
  await go(page, 'accueil');
  assert((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'thème sombre');
  await shot(page, '10_sombre');

  step('Hors-ligne grâce au service worker');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForSelector('.nav');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.hero', { timeout: 8000 });
  assert((await summary(page)).transactions > 200, 'application et données disponibles hors-ligne');
  await ctx.setOffline(false);
  await ctx.close();

  step('Téléphone (390×844, tactile)');
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const m = await phone.newPage();
  watch(m);
  await m.goto(BASE);
  await m.tap('[data-testid=demo]');
  await m.waitForSelector('.hero');
  await shot(m, '11_mobile_accueil');
  await m.tap('[data-testid=fab]');
  await m.waitForSelector('.sheet');
  await shot(m, '12_mobile_saisie');
  await m.keyboard.press('Escape');
  await m.tap('[data-route=budgets]');
  await shot(m, '13_mobile_budgets');
  await m.tap('[data-route=abonnements]');
  await shot(m, '14_mobile_abonnements');
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  assert(!overflow, 'aucun défilement horizontal sur téléphone');
  await phone.close();

  assert(errors.length === 0, `erreurs navigateur :\n${errors.join('\n')}`);
  console.log(`✓ Parcours complet réussi en ${((Date.now() - t0) / 1000).toFixed(1)} s — captures dans e2e/out/`);
} catch (e) {
  console.error(e);
  console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
