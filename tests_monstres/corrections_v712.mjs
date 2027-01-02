// v712 — Le Studio d'animation : les effets de réception (Brûlé…) sous la compétence qui les provoque (la boule de feu…).
import { ouvrirStudio } from './_studio_commun.mjs';
const { p, verifier, fin } = await ouvrirStudio();
const C = process.env.CAPTURES;
const LIENS = { 'boule-de-feu': 'brule', 'attaque-glace': 'gel', 'attaque-foudre': 'electrifie', 'mots-de-pouvoir': 'coup-recu-brut', 'coup-epee': 'coup-recu-physique', bouclier: 'bouclier-encaisse,bouclier-brise' };
const suites = (id) => p.evaluate((id) => [...document.querySelector(`#studio-liste [data-anim="${id}"]`).closest('.studio-famille').querySelectorAll('.liee')].map(l => l.dataset.anim).join(), id);
const ou = (id) => p.evaluate((id) => document.querySelector(`#studio-liste [data-anim="${id}"]`).closest('#studio-travail') ? 'travail' : 'rubrique', id);
const ligne = (id) => p.locator(`#studio-liste .studio-anim[data-anim="${id}"]`);
const rouvrir = (base) => p.evaluate((base) => { localStorage.clear(); window.__docs = { 'Studio_Animations/etat': base }; window.fermerStudioAnimation(); return window.ouvrirStudioAnimation(); }, base);

await rouvrir({});
for (const [id, attendu] of Object.entries(LIENS)) verifier(`sous « ${id} » : ${attendu}`, await suites(id) === attendu, await suites(id));
const ids = await p.$$eval('#studio-liste .studio-anim', l => l.map(x => x.dataset.anim));
verifier('aucune ligne perdue ni doublée', ids.length === 157 && new Set(ids).size === 157, String(ids.length));
verifier('tous les liens visent des lignes de la liste', await p.$$eval('#studio-liste .liee', l => l.length) === 23, String(await p.$$eval('#studio-liste .liee', l => l.length)));
verifier('l’effet dit à quoi il est lié', (await ligne('brule').locator('.studio-anim-lien').innerText()) === '↳ Lié à « Boule de feu »');
const e = await p.evaluate(() => { const r = (id) => document.querySelector(`#studio-liste [data-anim="${id}"]`).getBoundingClientRect(), f = r('boule-de-feu'), b = r('brule'), s = r('attaque-foudre');
  return { lie: Math.round(b.top - f.bottom), apres: Math.round(s.top - b.bottom), decale: Math.round(b.left - f.left) }; });
verifier('juste dessous et décalé, puis un espace avant la compétence suivante', e.lie <= 6 && e.apres >= e.lie + 8 && e.decale > 15, JSON.stringify(e));
if (C) for (const [nom, width, height] of [['ipad', 1194, 834], ['debout', 834, 1194], ['pc', 1920, 1080]]) { await p.setViewportSize({ width, height });
  await p.evaluate(() => document.querySelector('[data-anim="boule-de-feu"]').scrollIntoView()); await p.waitForTimeout(200); await p.screenshot({ path: `${C}/${nom}.png` }); }

await ligne('boule-de-feu').locator('.studio-anim-travail').click(); await p.waitForTimeout(150);
verifier('au travail, la compétence emmène ses effets liés', await ou('boule-de-feu') === 'travail' && await ou('brule') === 'travail' && await suites('boule-de-feu') === 'brule'
  && /\(2\)/.test(await p.locator('#studio-travail h3').innerText()) && /\(2\)/.test(await p.locator('#studio-sections option').nth(1).innerText()));
verifier('…et l’effet, qui la suit, n’a pas son propre bouton', await ligne('brule').locator('.studio-anim-travail').count() === 0);
await ligne('gel').locator('.studio-anim-travail').click(); await p.waitForTimeout(150);
verifier('un effet peut aller seul au travail, avec le nom de sa compétence', await ou('gel') === 'travail' && await ou('attaque-glace') === 'rubrique' && await ligne('gel').locator('.studio-anim-lien').count() === 1);
if (C) { await p.setViewportSize({ width: 1194, height: 834 }); await p.evaluate(() => document.getElementById('studio-liste').scrollTo(0, 0)); await p.screenshot({ path: C + '/travail.png' }); }
await ligne('boule-de-feu').locator('.studio-anim-travail').click(); await p.waitForTimeout(150);
verifier('ranger la compétence range ses effets', await ou('brule') === 'rubrique' && await suites('boule-de-feu') === 'brule');
await rouvrir({ Supprimees: { 'boule-de-feu': true } });
verifier('compétence supprimée du studio : l’effet reste, à sa place d’origine', await ligne('brule').count() === 1 && await ligne('brule').locator('.studio-anim-lien').count() === 0);
await fin();
