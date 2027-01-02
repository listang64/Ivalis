// v706 — Le Studio d'animation : la rubrique « En cours de travail » (bouton sur chaque ligne ; la première de la liste, elle défile avec les autres, v708) et la liste déroulante des rubriques.
import { ouvrirStudio } from './_studio_commun.mjs';
const { p, verifier, fin } = await ouvrirStudio();
const C = process.env.CAPTURES;
const ligne = (id) => p.locator(`#studio-liste .studio-anim[data-anim="${id}"]`);
const enTravail = () => p.$$eval('#studio-travail .studio-anim', l => l.map(x => x.dataset.anim));
const numero = (id) => ligne(id).locator('.studio-anim-numero').innerText();
const bouton = (id) => ligne(id).locator('.studio-anim-travail');
const base = () => p.evaluate(() => (window.__ecrits || []).filter(e => e.chemin === 'Studio_Animations/etat').at(-1));

verifier('la rubrique « En cours de travail » est en haut, même vide', await p.evaluate(() => document.getElementById('studio-liste').firstElementChild.id === 'studio-travail') && (await enTravail()).length === 0);
if (C) { await p.setViewportSize({ width: 1194, height: 834 }); await p.screenshot({ path: C + '/vide.png' }); }
const n = await numero('zone-feu'), total = await p.locator('#studio-liste .studio-anim').count();
await bouton('zone-feu').click(); await bouton('attaque-lourde').click(); await p.waitForTimeout(150);
verifier('le bouton y déplace l’effet (une seule ligne, même numéro)', (await enTravail()).sort().join() === 'attaque-lourde,zone-feu' && await ligne('zone-feu').count() === 1
    && await numero('zone-feu') === n && await p.locator('#studio-liste .studio-anim').count() === total, JSON.stringify(await enTravail()));
const e = await base();
verifier('…et c’est gardé en base', e.options.merge && e.data.Travail['attaque-lourde'] === true, JSON.stringify(e));

const options = await p.$$eval('#studio-sections option', l => l.map(o => o.textContent));
verifier('la liste déroulante donne « En cours de travail » et les neuf rubriques par leur nom', options.length === 11 && options[1] === 'En cours de travail (2)' && /^1\. Déplacements \(\d+\)$/.test(options[2]) && /^8\. Classes/.test(options[9]), options.join(' | '));
for (const s of ['7', '2', '9', '0']) {
  await p.selectOption('#studio-sections', s); 
  // Le défilement est doux : on mesure quand la liste ne bouge plus.
  await p.evaluate(async () => { const l = document.getElementById('studio-liste'); let avant = -1, calme = 0;
    while (calme < 5) { await new Promise(r => setTimeout(r, 60)); calme = l.scrollTop === avant ? calme + 1 : 0; avant = l.scrollTop; } });
  const r = await p.evaluate((s) => { const t = document.querySelector(`#studio-liste .studio-section-titre[data-section="${s}"]`).getBoundingClientRect(), l = document.getElementById('studio-liste').getBoundingClientRect(), w = document.getElementById('studio-travail').getBoundingClientRect();
    return { ecart: Math.round(t.top - l.top), travailVisible: w.bottom > l.top, choix: document.getElementById('studio-sections').selectedIndex }; }, s);
  verifier(`choisir la rubrique ${s} y mène`, Math.abs(r.ecart) < 20 && r.choix === 0, JSON.stringify(r));
  verifier(s === '0' ? '…la zone de travail est revenue' : '…et la zone de travail a défilé avec la liste', r.travailVisible === (s === '0'), JSON.stringify(r));
}
if (C) for (const [nom, width, height] of [['ipad', 1194, 834], ['debout', 834, 1194], ['pc', 1920, 1080]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(200); await p.screenshot({ path: `${C}/${nom}.png` }); }

await p.evaluate(() => { const t = document.querySelector('#studio-travail [data-anim="attaque-lourde"] .studio-anim-jouer'); t.click(); });
verifier('un effet se joue depuis la zone de travail', await ligne('attaque-lourde').evaluate(l => l.classList.contains('joue')));
await p.evaluate(() => { localStorage.clear(); window.__docs = { 'Studio_Animations/etat': { Travail: { soin: true, 'zone-feu': false } } }; window.fermerStudioAnimation(); return window.ouvrirStudioAnimation(); });
verifier('un effet mis au travail sur un autre appareil s’y retrouve', (await enTravail()).includes('soin') && !(await enTravail()).includes('zone-feu'), (await enTravail()).join());
await bouton('soin').click(); await p.waitForTimeout(150);
verifier('« Ranger » le remet dans sa rubrique', !(await enTravail()).includes('soin') && await ligne('soin').count() === 1 && (await base()).data.Travail.soin === false);
await fin();
