// v704 — Le bouton DEV du Studio d'animation : décocher toutes les animations validées, supprimer des lignes (et les remettre).
import { ouvrirStudio } from './_studio_commun.mjs';
const { p, verifier, fin } = await ouvrirStudio();
const C = process.env.CAPTURES;
const outil = (t) => p.locator('#studio-dev-boutons button', { hasText: t });
const ligne = (id) => p.locator(`#studio-liste .studio-anim[data-anim="${id}"]`);
const compteur = () => p.locator('#studio-compteur').innerText();
const ecrits = () => p.evaluate(() => (window.__ecrits || []).filter(e => e.chemin === 'Studio_Animations/etat'));
const rouvrir = (base) => p.evaluate(async (base) => { window.__docs = { 'Studio_Animations/etat': base }; window.__ecrits = []; window.fermerStudioAnimation(); await window.ouvrirStudioAnimation(); }, base);

verifier('hors du mode DEV, pas de bouton', !(await p.locator('#studio-btn-dev').isVisible()));
await p.evaluate(() => localStorage.setItem('ivalis_DEV_MODE', 'on'));
await rouvrir({ Integrees: { 'coup-epee': true, soin: true } });
const total = Number((await compteur()).match(/\/ (\d+)/)[1]);
verifier('deux animations validées au départ', (await compteur()).startsWith('2 / '), await compteur());
verifier('le panneau est fermé', !(await p.locator('#studio-dev').isVisible()));
await p.click('#studio-btn-dev');
if (C) await p.screenshot({ path: C + '/panneau.png' });

let question = ''; p.on('dialog', d => { question = d.message(); });
await outil('Réinitialiser').click(); await p.waitForTimeout(150);
let e = await ecrits();
verifier('réinitialiser demande confirmation', /2 animations validées/.test(question), question);
verifier('…puis décoche tout, à l’écran et en base', (await compteur()).startsWith('0 / ') && await p.locator('#studio-liste input:checked').count() === 0
    && e.length === 1 && e[0].options.merge && e[0].data.Integrees['coup-epee'] === false && e[0].data.Integrees.soin === false, JSON.stringify(e));
verifier('…et le bouton se grise', await outil('Réinitialiser').isDisabled());

verifier('pas de croix sur les lignes d’habitude', !(await ligne('coup-epee').locator('.studio-anim-supprimer').isVisible()));
await outil('Supprimer des lignes').click();
verifier('le panneau se ferme, chaque ligne a sa croix', !(await p.locator('#studio-dev').isVisible()) && await ligne('coup-epee').locator('.studio-anim-supprimer').isVisible());
if (C) await p.screenshot({ path: C + '/suppression.png' });
await ligne('coup-epee').locator('.studio-anim-supprimer').click(); await p.waitForTimeout(150);
e = await ecrits();
verifier('la ligne s’en va, les autres restent', await ligne('coup-epee').count() === 0 && await compteur() === `0 / ${total - 1} intégrées`, await compteur());
verifier('…la suppression part en base', e.at(-1).options.merge && e.at(-1).data.Supprimees['coup-epee'] === true, JSON.stringify(e.at(-1)));
verifier('…l’animation reste dans le jeu', await p.evaluate(() => window.ANIMATIONS_COMBAT.some(a => a.id === 'coup-epee')));
await p.click('#studio-btn-dev'); await outil('Terminer la suppression').click();
verifier('terminer retire les croix', !(await ligne('soin').locator('.studio-anim-supprimer').isVisible()));

await p.evaluate(() => { localStorage.removeItem('ivalis_studio_animations_supprimees'); });
await rouvrir({ Supprimees: { soin: true } });
verifier('une ligne supprimée sur un autre appareil ne revient pas', await ligne('soin').count() === 0);
await p.click('#studio-btn-dev'); await outil('Remettre les lignes supprimées (1)').click(); await p.waitForTimeout(150);
verifier('on peut remettre les lignes supprimées', await ligne('soin').count() === 1 && await compteur() === `0 / ${total} intégrées`, await compteur());
if (C) { await p.setViewportSize({ width: 834, height: 1194 }); await p.evaluate(() => document.getElementById('studio-liste').classList.add('suppression')); await p.screenshot({ path: C + '/portrait.png' }); }
await fin();
