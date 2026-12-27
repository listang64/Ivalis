import assert from 'node:assert/strict'
import {testerEnPartie} from './partie_simulee.mjs'

await testerEnPartie(async ({p})=>{
    const resultat = await p.evaluate(async ()=>{
        window.ID_PARTIE_COURANTE='ARENE'
        window.PARTIE_DATA={Phase_Combat:'Preparation'}
        window.PERSOS_PARTIE=['A','B'].map(idPersonnage=>({idPersonnage,camp:'Allié',urlToken:'portrait.png',prenom:idPersonnage,PV_Actuels:10,PV_Max:10}))
        window.TOKENS_VTT_DATA={}
        let ouvertures=0
        window.ouvrirGenerationRencontre=()=>ouvertures++
        window.initialiserPlateau()
        document.getElementById('fenetre-combat').style.display='block'
        window.caseSousLEcran=x=>({q:x/10,r:2})
        window.demarrerPlacementApparition()
        const plateau=document.getElementById('conteneur-plateau-vtt')
        for(const clientX of [30,110]) for(const type of ['mousedown','mouseup'])
            plateau.dispatchEvent(new MouseEvent(type,{clientX,clientY:100,bubbles:true}))
        await new Promise(resolve=>setTimeout(resolve,150))
        const lire=()=>[Object.keys(window.__docs['Combat_VTT/ARENE']?.Tokens||{}).sort(),!!document.getElementById('token-A'),ouvertures]
        const debut=lire()
        await window.validerPopupRencontre()
        const reprise=lire()
        // Cache pas encore hydraté mais les pions sont en base.
        window.TOKENS_VTT_DATA={}
        await window.validerPopupRencontre()
        const charge=ouvertures
        window.__docs['Combat_VTT/ARENE']={Tokens:{}}
        window.TOKENS_VTT_DATA={}
        window.appliquerTokensVTT({})
        await window.validerPopupRencontre()
        const vide=lire()
        window.TOKENS_VTT_DATA={}
        window.__docs['Combat_VTT/ARENE']={Tokens:{}}
        window.PARTIE_DATA.Combat_RP={Etat:'en_cours'}
        await window.validerPopupRencontre()
        return [debut,reprise,charge,vide,ouvertures]
    })
    assert.deepEqual(resultat,[[['A','B'],true,1],[['A','B'],true,1],1,[['A','B'],true,2],2])
    console.log("Placement initial, réouverture et reprise d’une arène vide validés")
})
