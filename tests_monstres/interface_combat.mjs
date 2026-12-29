import assert from 'node:assert/strict'
import fs from 'node:fs'
import {testerEnPartie} from './partie_simulee.mjs'

await testerEnPartie(async ({p,wait,erreurs})=>{
    const dossier = process.env.CAPTURES
    const capture = async nom => {
        if (dossier) await p.screenshot({path:dossier+'/'+nom+'.jpg',quality:90})
    }
    const decor = (f, image, type) => fs.existsSync(dossier+'/'+f)
        ? {path:dossier+'/'+f,contentType:type} : {body:image,contentType:'image/svg+xml'}
    await p.route('**/arene-test.jpg',r=>r.fulfill(decor('arene.png','<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1013"><rect width="100%" height="100%" fill="#917660"/></svg>','image/jpeg')))
    await p.route(/(pion-test|IMG_2137_mxyexl)\.png/,r=>r.fulfill(decor('IMG_2137_mxyexl.png','<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><circle cx="48" cy="48" r="48" fill="#9c664d"/></svg>','image/png')))
    await p.route(/portrait-test\.png/,r=>r.fulfill({body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="600"><rect width="300" height="600" fill="#dfce99"/></svg>',contentType:'image/svg+xml'}))
    p.setDefaultTimeout(4800)
    p.on('pageerror', e => console.error(e.stack))
    p.on('console',m=>{ if(m.type()==='error'&&!m.text().includes('Failed to load resource')) console.error(m.text().slice(0,250)) })
    await p.evaluate(()=>{
        window.fermerToutesLesFenetres = window.__fermerFenetres
        document.documentElement.style.setProperty('--image-interface-bandeau-obsidienne','url("images/grimoire/bandeau_obsidienne.webp")')
        const cartes = [
            ['Brasier III','Feu','Brûlé',55,18],['Souffle de givre','Glace','Glacé',50,22],
            ['Éclair foudroyant II','Foudre','Étourdissement',44,25],['Distorsion mentale','', 'Distorsion mentale',38,35],
            ['Souffle de vie','', 'Soin',25,27],['La colère des dieux anciens XV', 'Arcane','Saignement',14,96]
        ]
        window.CACHE_COMPETENCES_GLOBAL={H1:Object.fromEntries(cartes.map(([Nom,Element,effet,Initiative,Fatigue],i)=>
            ['C'+i,{Nom,Element,Initiative,Fatigue,Arme:'Magie',Composants:{actions:[]},
                Effets_Compiles: Element ? [{nom:'Attaque Magique',desc:'Inflige 16 dégâts magiques.'},{nom:effet,desc:'70% de chance pendant 2 tours.'}]
                    : [{nom:effet,desc:effet==='Soin'?'Soigne 20 PV.':'Inflige 18 dégâts bruts.'}]}]
        ))}
        window.PERSOS_PARTIE=['Léandros','Daphné','Isménias','Lycaon','Argos','Orphée'].map((prenom,i)=>({
            idPersonnage: i<2 ? 'H'+(i+1) : 'M'+(i-1),idJoueur:i<2 ? 'J'+(i+1) : null,
            prenom, urlToken:'img:pion-test.png', camp:i<2?'Allié':'Ennemi',estMonstre:i>=2,statut:'Vivant',
            PV_Actuels:62-8*i,PV_Max:80,fatigueActuelle:76,Fatigue_Max:100,Bouclier_Actuel:i===0?12:0,Bouclier_Max:15,
            Etats_Alteres:i%2===0?[{nom:'Brûlé',duree:2},{nom:'Saignement',duree:1}]:[],
            deckEquipe:i===0?Object.keys(window.CACHE_COMPETENCES_GLOBAL.H1):[]
        }))
        window.EFFETS_BDD_CACHE={feu:{Nom:'Attaque Magique',Valeur:4},brule:{Nom:'Brûlé',Pourcent_Base:10,Tours:2},distance:{Nom:'Distance',Valeur:1}}
        window.CACHE_COMPETENCES_GLOBAL.H1.C0.Composants.actions.push({
            idInst:'a_feu',baseEffetId:'feu',element:'Feu',count:4,mods:{brule:2,distance:8},zoneHexes:[],modsDuree:{}
        })
        const ordre=window.PERSOS_PARTIE.map(p=>p.idPersonnage)
        window.__docs['Systeme_Parties/P1']=window.PARTIE_DATA={Phase_Combat:'Preparation',Tour_Combat:1,Ordre_Initiative:ordre,File_Attente_Combat:[],Spawn_Allies:{q:4,r:2},Spawn_Ennemis:{q:9,r:1}}
        window.TOKENS_VTT_DATA=Object.fromEntries(ordre.map((id,i)=>[id,{url:'img:pion-test.png',q:[-3,-4,2,4,3,5][i],r:[1,3,-2,-1,-1,-4][i]}]))
        window.__docs['Combat_VTT/P1']={Tokens:window.TOKENS_VTT_DATA}
        window.verifierChangementTour=()=>{}
        window.ouvrirCombat()
        window.__hautBandeau = document.getElementById('menu-livre').getBoundingClientRect().top
        window.appliquerTerrain('https://jeu.invalid/Ivalis/arene-test.jpg',50,.6)
        window.rafraichirAffichageCombat()
    })
    await wait(850)
    await capture('preparation')
    assert.equal(await p.evaluate(()=>window.__hautBandeau),0,'Le bandeau doit rester en place à l’ouverture du combat')
    assert.equal(await p.locator('#fenetre-combat #menu-livre:visible').count(),1)
    assert.equal(await p.locator('.piste-tuile:visible').count(),6)
    const vies=()=>p.evaluate(()=>[...document.querySelectorAll('.arc-vie-pion')].filter(e=>getComputedStyle(e).opacity>.9).length)
    assert.equal(await vies(),6,'À moi de choisir une compétence')
    assert.equal(await p.locator('.hud-barre:visible').count(),3)
    assert.equal(await p.locator('#hud-nom-heros').count(),0)
    assert.equal(await p.innerText('.hud-barre.bouclier b'),'12 / 15')
    async function verifierBasAvatar() {
        const [bas, hautVie, basVie]=await p.evaluate(()=>{
            const avatar=document.getElementById('hud-avatar-heros').getBoundingClientRect()
            const pv=document.querySelector('.hud-barre.vie').getBoundingClientRect()
            const cadre=document.getElementById('hud-cartouche').getBoundingClientRect()
            if (Math.abs(cadre.right-avatar.right)>6 || innerWidth-cadre.right>6 || innerHeight-cadre.bottom>6)
                throw Error("Portrait et jauges mal alignés")
            // Un portrait en pied est baissé de moitié, ses jambes sont coupées à la même ligne (v688).
            const rond=document.getElementById('hud-avatar-heros').classList.contains('portrait-rond')
            return [avatar.bottom-(rond?0:avatar.height/2),pv.top,pv.bottom]
        })
        assert.ok(bas>=hautVie && bas<=basVie,'Bas du portrait en dehors de la ligne des PV '+[bas,hautVie,basVie])
    }
    await verifierBasAvatar()
    await p.evaluate(async ()=>{
        window.PERSOS_PARTIE[0].urlCloudinary='img:portrait-test.png'
        window.rafraichirAffichageCombat()
        await document.getElementById('hud-avatar-heros').decode()
    })
    await verifierBasAvatar()
    assert.equal(await p.locator('#token-H1 .arc-sang').evaluate(e=>getComputedStyle(e).strokeLinecap),'round')
    // (v688) L'avatar n'ouvre plus rien, et laisse passer le doigt jusqu'au plateau.
    assert.equal(await p.locator('#hud-avatar-heros').evaluate(e=>getComputedStyle(e).pointerEvents),'none')
    assert.equal(await p.locator('#hud-avatar-heros[role], #fiche-porteur-combat').count(),0)
    await wait(300)
    await capture('portrait')
    const hauteurAvecBouclier=await p.locator('#hud-cartouche').evaluate(e=>e.offsetHeight)
    const sousMenu='#sous-menu-livre .piste-frise '
    // Les jauges évoluent aussi sur réception d'une fiche, sans recréation du plateau.
    assert.equal(await p.getAttribute('#token-H1 .arc-sang','stroke-dashoffset'),'22.5')
    await p.evaluate(()=>{
        window.PERSOS_PARTIE[0].PV_Actuels=24
        window.PERSOS_PARTIE[0].Bouclier_Actuel=0
        window.rafraichirAffichageCombat()
    })
    assert.equal(await p.getAttribute('#token-H1 .arc-sang','stroke-dashoffset'),'70')
    await wait(800) // (v691) La ligne du bouclier se referme en fondu.
    assert.equal(await p.locator('.hud-barre:visible').count(),2)
    assert.ok(await p.locator('#hud-cartouche').evaluate(e=>e.offsetHeight)<hauteurAvecBouclier,'La ligne vide du bouclier doit disparaître')
    assert.equal(await p.innerText('.hud-barre.vie b'),'24 / 80')
    await verifierBasAvatar()
    await p.evaluate(()=>{
        delete window.PERSOS_PARTIE[0].urlCloudinary
        window.PERSOS_PARTIE[0].PV_Actuels=62
        window.PERSOS_PARTIE[0].Bouclier_Actuel=12
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA)
        window.rafraichirAffichageCombat()
    })
    assert.equal(await p.getAttribute('#token-H1 .arc-sang','stroke-dashoffset'),'22.5')
    await p.evaluate(()=>{
        window.afficherFlashDegatToken('M1',46,33,80,'-13')
        window.rafraichirAffichageCombat()
    })
    assert.equal(await p.getAttribute('#token-M1 .arc-sang','stroke-dashoffset'),'58.75')
    assert.equal(await p.locator('#token-M1 .jauge-flash-token').count(),0)
    await p.evaluate(()=>{
        window.PERSOS_PARTIE[2].PV_Actuels=33
        window.rafraichirAffichageCombat()
    })
    await p.click('.piste-tuile[data-id="H1"] .etats-piste')
    assert.match(await p.innerText('#info-piste-combat'), /Brûlé.+2 tours/)
    await p.tap('#btn-hud-engrenage')
    await wait(480)
    await capture('reglages')
    assert.ok(await p.evaluate(()=>document.elementFromPoint(90,24)?.closest('#menu-dev-combat') != null))
    await p.locator('#menu-dev-combat button').last().click()
    await wait(440)
    assert.equal(await p.locator('#menu-dev-combat.ouvert').count(),0)
    const oeil=await p.locator('#btn-hud-reveler-terrain').boundingBox()
    await p.mouse.move(oeil.x+oeil.width/2, oeil.y+oeil.height/2)
    await p.mouse.down()
    assert.equal(await p.evaluate(()=>window.VTT_REVELER_TERRAIN),true)
    await p.mouse.move(500,400)
    await p.mouse.up()
    assert.equal(await p.evaluate(()=>window.VTT_REVELER_TERRAIN),false)
    for (const actif of [true,false]){
        await p.tap('#case-lecture-auto')
        assert.equal(await p.evaluate(()=>window.lectureAutoDev()),actif)
        assert.equal(await p.innerText('#annonce-mode-auto'),'Mode automatique '+(actif?'ON':'OFF'))
    }
    await p.locator('#annonce-mode-auto').evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished)))
    assert.equal(await p.locator('#annonce-mode-auto').evaluate(e=>getComputedStyle(e).opacity),'0')
    console.log('Pions, vie, bouclier, réglages, œil et automatisation validés')
    await p.tap(sousMenu+'[data-cle="choix-carte"]')
    await wait(950)
    await capture('bannieres')
    const orbe=p.locator('button[data-carte="C0"] .gt-orbe')
    await orbe.hover()
    assert.match(await p.innerText('#info-orbe-combat'),/70%/)
    await p.mouse.move(5,155)
    await orbe.tap()
    assert.equal(await p.locator('#info-orbe-combat:visible').count(),1)
    assert.equal(await p.locator('#volet-competences.detail-ouvert').count(),0)
    assert.equal(await p.locator('.etendard:visible').count(),7)
    await p.tap('button[data-carte="C0"]')
    await wait(430)
    await capture('detail')
    await verifierBasAvatar()
    assert.equal(await p.locator('#volet-competences.detail-ouvert').count(),1)
    await p.tap('.detail-blason .gt-orbe')
    assert.equal(await p.locator('#info-orbe-combat:visible').count(),1)
    assert.equal(await p.locator('button[data-carte="C0"] .gt-orbe').count(),1)
    assert.match(await p.innerText('.projection-fatigue'),/76 → 58 \/ 100/)
    assert.equal(await p.evaluate(()=>window.PARTIE_DATA.File_Attente_Combat.length),0)
    assert.equal(await p.locator('#retenir-carte:visible').count(),1)
    await p.evaluate(()=>{
        // Une autre notification arrive juste avant la validation.
        window.PARTIE_DATA.File_Attente_Combat=[{idPersonnage:'H1',idCarte:'C4',initiative:25}]
        window.rafraichirAffichageCombat()
    })
    assert.equal(await p.locator('#retenir-carte').count(),0)
    await p.evaluate(()=>{
        window.PARTIE_DATA.File_Attente_Combat=[]
        window.PERSOS_PARTIE[0].fatigueActuelle=13
        window.rafraichirAffichageCombat()
    })
    assert.equal(await p.innerText('.motif-refus'),'Fatigue insuffisante')
    await p.evaluate(()=>{
        window.PERSOS_PARTIE[0].fatigueActuelle=76
        window.COMPETENCES_CACHE.C0.Initiative=57
        window.rafraichirAffichageCombat()
    })
    assert.equal(await p.innerText('.detail-blason .mesures-carte > span:first-child'),'57')
    await p.evaluate(()=>{
        window.COMPETENCES_CACHE.C0.Initiative=55
        window.rafraichirAffichageCombat()
    })
    await p.click('[data-retour]')
    await p.click('button[data-carte="C5"]')
    assert.equal(await p.locator('#retenir-carte:visible').count(),0)
    await p.keyboard.press('Escape')
    await p.click('button[data-carte="REPOS_LONG"]')
    assert.match(await p.innerText('.projection-fatigue'),/76 → 100 \/ 100/)
    await p.click('[data-retour]')
    await p.click('button[data-carte="C0"]')
    await p.click('#retenir-carte')
    await p.waitForFunction(()=>window.__docs['Systeme_Parties/P1'].File_Attente_Combat?.length===1)
    assert.deepEqual(await p.evaluate(()=>{
        const f=window.__docs['Systeme_Parties/P1'].File_Attente_Combat[0]
        window.rafraichirAffichageCombat()
        return [f.idPersonnage,f.idCarte,f.initiative]
    }), ['H1','C0',55])
    assert.equal(await p.locator('#volet-competences.deplie').count(),0)
    assert.equal(await p.locator(sousMenu+'[data-cle="choix-carte"]').count(),0)
    assert.equal(await p.locator('.piste-tuile[data-id="H1"] .piste-choix.pret').count(),1)
    console.log('Consultation, fatigue, repos, refus et enregistrement de la carte validés')
    await wait(300)
    await p.evaluate(()=>{
        const partie=window.PARTIE_DATA
        partie.Phase_Combat='Resolution'
        partie.File_Attente_Combat=partie.Ordre_Initiative.map((id,i)=>({idPersonnage:id,initiative:55-i*6,idCarte:'C0'}))
        window.rafraichirAffichageCombat()
    })
    await wait(700)
    await capture('resolution')
    assert.equal(await p.locator(sousMenu+'[data-cle="lancer"]:visible').count(),1)
    assert.equal(await p.innerText('.tour-actif .valeur-initiative'),'55')
    await p.tap(sousMenu+'[data-cle="competences"]')
    await p.click('button[data-carte="C0"]')
    assert.equal(await p.locator('#retenir-carte').count(),0)
    await p.mouse.click(10,160)
    assert.equal(await p.locator('#volet-competences.deplie').count(),0)
    await wait(330)
    await p.evaluate(()=>{
        window.CHEMIN_MOUVEMENT=[{q:0,r:0}]
        window.actualiserBoutonFinTour()
    })
    await p.click(sousMenu+'[data-cle="annuler-pas"]')
    assert.equal(await p.evaluate(()=>window.CHEMIN_MOUVEMENT.length),0)
    const alerte = p.locator('#confirmation-combat')
    await p.evaluate(()=>{
        window.TOKEN_SELECTIONNE='H1'
        window.__regime=window.regimeDemande
        window.__anticiper=window.anticiperMarche
        window.anticiperMarche=()=>{}
        window.regimeDemande={actif:()=>true,enVol:()=>false,mouvement:()=>{window.__deplacement=(window.__deplacement||0)+1}}
        window.__tracer=cout=>{
            window.CHEMIN_MOUVEMENT=[{q:-2,r:1,cost:cout}]
            window.MOUVEMENT_COUT_TOTAL=cout
            window.actualiserBoutonFinTour()
        }
        window.__tracer(63)
    })
    await p.click(sousMenu+'[data-cle="valider_deplacement"]')
    assert.equal(await p.evaluate(()=>window.__deplacement),undefined,'Ne pas engager directement une marche qui empêche le lancer')
    assert.match(await alerte.innerText(),/5 points de fatigue/)
    await wait(300)
    await capture('avertissement')
    await alerte.locator('[value="non"]').click()
    assert.equal(await p.evaluate(()=>window.CHEMIN_MOUVEMENT.length),1)
    await p.click(sousMenu+'[data-cle="valider_deplacement"]')
    await alerte.locator('[value="oui"]').click()
    assert.equal(await p.evaluate(()=>window.__deplacement),1)
    await p.evaluate(()=>window.__tracer(58))
    await p.click(sousMenu+'[data-cle="valider_deplacement"]')
    assert.equal(await p.evaluate(()=>window.__deplacement),2,'Fatigue exactement suffisante')
    await p.evaluate(()=>{
        window.regimeDemande=window.__regime
        window.anticiperMarche=window.__anticiper
        window.__fin=window.finDeTourCombat
        window.finDeTourCombat=()=>{window.__passe=true}
    })
    await p.click(sousMenu+'[data-cle="fin_de_tour"]')
    assert.match(await alerte.innerText(),/Brasier III/)
    await alerte.locator('[value="non"]').click()
    assert.equal(await p.evaluate(()=>window.__passe),undefined)
    await p.click(sousMenu+'[data-cle="fin_de_tour"]')
    await alerte.locator('[value="oui"]').click()
    assert.equal(await p.evaluate(()=>window.__passe),true)
    await p.evaluate(()=>window.finDeTourCombat=window.__fin)
    await p.click(sousMenu+'[data-cle="lancer"]')
    await p.waitForFunction(()=>window.ETAT_CIBLAGE?.actif)
    await wait(340)
    await p.evaluate(()=>window.ajouterCibleCiblage('M1'))
    await wait(320)
    await capture('ciblage')
    assert.equal(await p.locator('.bulle-validation-cible:visible').count(),1)
    assert.equal(await p.locator('.croix-annuler-ciblage').count(),0)
    assert.equal(await p.locator('.jauge-cible-ciblage').count(),0)
    await p.click(sousMenu+'[data-cle="annuler-cible"]')
    assert.equal(await p.evaluate(()=>!!window.ETAT_CIBLAGE?.actif),false)
    // La zone se valide dans le sous-bandeau et l'annulation ne dépense rien.
    await p.evaluate(()=>{
        window.COMPETENCES_CACHE.C0.Composants.actions[0].zoneHexes=[{q:0,r:0},{q:1,r:0}]
        window.__validerZone=window.validerZoneAoE
        window.validerZoneAoE=()=>{window.__zone=window.ETAT_CIBLAGE.zoneCenterHex}
    })
    await p.click(sousMenu+'[data-cle="lancer"]')
    await p.waitForFunction(()=>window.ETAT_CIBLAGE?.isZone)
    const validerZone=p.locator(sousMenu+'[data-cle="valider-zone"]')
    assert.ok(await validerZone.isDisabled())
    await p.tap('#token-M1')
    assert.ok(await validerZone.isEnabled())
    await wait(340)
    await capture('zone')
    assert.equal(await p.locator('#msg-zone-ciblage,.croix-annuler-ciblage,.coche-valider-zone').count(),0)
    await validerZone.tap()
    assert.deepEqual(await p.evaluate(()=>window.__zone),{q:2,r:-2})
    await p.click(sousMenu+'[data-cle="annuler-cible"]')
    await p.evaluate(()=>{
        window.validerZoneAoE=window.__validerZone
        window.COMPETENCES_CACHE.C0.Composants.actions[0].zoneHexes=[]
        window.PARTIE_DATA.File_Attente_Combat[0].idCarte='REPOS_LONG'
        window.actualiserBoutonFinTour()
    })
    const fin=p.locator(sousMenu+'[data-cle="fin_de_tour"]')
    assert.ok(await fin.isDisabled())
    await wait(1690)
    assert.ok(await fin.isEnabled())
    await p.evaluate(()=>{
        window.PARTIE_DATA.File_Attente_Combat.shift()
        window.rafraichirAffichageCombat()
    })
    // (v688) Au tour d'un autre, mon avatar et mes jauges restent.
    assert.match(await p.getAttribute('#combat-hud-bas-droite','aria-label'),/Léandros/)
    assert.equal(await p.locator(sousMenu+'button').count(),1)
    assert.equal(await p.locator('.hud-barre:visible').count(),3)
    console.log('Déplacement, lancement, délai de fin de tour et changement de personnage validés')
    const lireCadre=()=>p.evaluate(()=>{
        const img=document.getElementById('image-map-vtt').getBoundingClientRect()
        const cont=document.getElementById('conteneur-plateau-vtt').getBoundingClientRect()
        const haut=document.getElementById('menu-livre').getBoundingClientRect().bottom
        return [img.x,img.y,img.width,img.height,cont.width,cont.height,haut].map(Math.round)
    })
    // Deux doigts sur le plateau, puis pincement très en dessous de la limite.
    const pincement=()=>p.evaluate(()=>{
        const target=document.getElementById('conteneur-plateau-vtt')
        const toucher=(type,delta)=>{
            const touches=delta ? [1,-1].map((s,identifier)=>new Touch({target,identifier,clientX:480+s*delta,clientY:280})) : []
            target.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches}))
        }
        toucher('touchstart',50)
        toucher('touchmove',120)
        const agrandie=window.VTT_SCALE/window.VTT_SCALE_MIN
        toucher('touchmove',2)
        toucher('touchend',0)
        return [agrandie,window.VTT_SCALE/window.VTT_SCALE_MIN]
    })
    const [agrandie,limite] = await pincement()
    assert.ok(agrandie>2)
    assert.equal(limite,1)
    await p.mouse.move(700,300)
    await p.mouse.wheel(0,-400)
    await wait(120)
    assert.ok((await lireCadre())[3]>(await lireCadre())[5])
    for(const [width,height] of [[1440,810],[1024,768],[834,1194],[844,390]]) {
        await p.setViewportSize({width,height})
        await wait(410)
        await p.evaluate(()=>window.appliquerZoomVTT(.001,400,300))
        let [x,y,w,h,W,H,haut]=await lireCadre()
        // La carte entière tient entre le bandeau et le bas de l'écran (v688).
        assert.ok(haut>30 && Math.abs(h-(H-haut))<=1 && Math.abs(y-haut)<=1,[y,h,H,haut].join())
        assert.ok(x>=Math.min(0,W-w)-1&&x<=Math.max(0,W-w)+1)
        if (w>W) {
            assert.ok(x===0||Math.abs(x+w-W)<=1)
            const aGauche=x===0
            await p.mouse.move(aGauche?W-20:20,H/2)
            await p.mouse.down()
            await p.mouse.move(aGauche?20:W-20,H/2,{steps:5})
            await p.mouse.up()
            await wait(480)
            const [nouveauX]=await lireCadre()
            assert.ok(aGauche?Math.abs(nouveauX+w-W)<=1:nouveauX===0)
        }
        await capture('combat-'+width)
        await verifierBasAvatar()
        const piste=await p.locator('#piste-initiative-zone').evaluate(e=>e.scrollWidth-e.clientWidth)
        assert.ok(piste<=1,'Débordement de la piste à '+width+' : '+piste)
        await p.evaluate(()=>window.appliquerZoomVTT(3,400,300))
        for(const sens of [1,-1]){
            await p.evaluate(sens=>{
                window.VTT_POS_X=window.VTT_POS_Y=sens*100000
                window.appliquerTransformPlateau()
            },sens)
            const [x,y,w,h,W,H,haut]=await lireCadre()
            assert.ok(x<=0&&x+w>=W-1&&y+h>=H-1)
            assert.ok(sens>0?Math.abs(y-haut)<=1:Math.abs(y+h-H)<=1,'Bords du haut et du bas '+[y,h,H,haut])
        }
        await p.tap(sousMenu+'[data-cle="competences"]')
        await wait(760)
        await capture('jeu-'+width)
        const espace=await p.locator('.etendard .mesures-carte > span:first-child').first().evaluate(e=>{
            const nombre=document.createRange()
            nombre.selectNodeContents(e.lastChild)
            return nombre.getBoundingClientRect().left-e.querySelector('path').getBoundingClientRect().right
        })
        assert.ok(espace>0 && espace<6,'Espacement du sablier '+espace)
        const hauteur=await p.locator('#combat-liste-competences').evaluate(e=>e.scrollHeight-e.clientHeight)
        assert.ok(height<550||hauteur<=1,'Débordement des cartes à '+width+' : '+hauteur)
        await p.click('button[data-carte="C5"]')
        await wait(390)
        await capture('fiche-'+width)
        const dims=await p.locator('.fiche-combat').evaluate(e=>[e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth])
        assert.ok(dims.every(d=>d<=1),width+' : débordement de la fiche '+dims)
        await p.mouse.click(10,160)
        assert.equal(await p.locator('#volet-competences.deplie').count(),0)
        await wait(270)
    }
    await p.tap('#btn-fermer-combat')
    await wait(450)
    assert.equal(await p.locator('#fenetre-combat:visible').count(),0)
    assert.equal(await p.locator('#ecran-grimoire #menu-livre:not(.en-combat)').count(),1)
    assert.equal(await p.locator('#ecran-grimoire #sous-menu-livre').count(),1)
    assert.equal(await p.locator('#menu-livre [inert]').count(),0)
    console.log('Molette, pincement, glissement, rotations, fiches et restitution du bandeau validés')
    await p.setViewportSize({width:1194,height:834})
    await p.evaluate(()=>{
        localStorage.setItem('ivalis_DEV_MODE','off')
        const partie=window.PARTIE_DATA
        partie.Tour_Combat++
        partie.Phase_Combat='Preparation'
        partie.File_Attente_Combat=[]
        partie.Ont_Joue_Ce_Round=[]
        window.PERSOS_PARTIE[1].idJoueur='J1'
        window.ouvrirCombat()
        window.rafraichirAffichageCombat()
    })
    await wait(600)
    assert.equal(await p.locator('#menu-livre').count(),1)
    assert.equal(await p.locator('#btn-hud-lecture-auto:visible').count(),0)
    await p.click(sousMenu+'[data-cle="choix-carte"]')
    assert.doesNotMatch(await p.innerText('#pilote-fleches'), /Pilote|\d+\//)
    const [precedent,heros,suivant]=await p.locator('#pilote-fleches > *').evaluateAll(elements=>elements.map(e=>e.getBoundingClientRect().left))
    assert.ok(precedent<heros && heros<suivant)
    await p.click('#pilote-fleches .droite')
    assert.equal(await p.innerText('#arsenal-porteur'),'Daphné')
    assert.equal(await p.locator('#combat-liste-competences .etendard').count(),1)
    await p.evaluate(()=>{
        window.CACHE_COMPETENCES_GLOBAL.H2={C14:{Nom:'Garde',Effets_Compiles:[],Initiative:110,Fatigue:27}}
        window.PERSOS_PARTIE[1].deckEquipe=['C14']
        window.rafraichirAffichageCombat()
    })
    assert.equal(await p.locator('#combat-liste-competences .etendard').count(),2)
    await p.keyboard.press('Escape')
    await p.evaluate(()=>window.fermerToutesLesFenetres())
    await wait(350)
    assert.equal(await p.locator('#ecran-grimoire #menu-livre:not(.en-combat)').count(),1)
    console.log('Réouverture, contrôle de plusieurs héros, réception tardive du deck et sortie globale validés')
    assert.deepEqual(erreurs,[])
})
