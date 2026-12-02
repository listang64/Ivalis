# Banc d'essai du générateur de techniques des monstres

Ces scripts vérifient `monstres_competences.js` **sur la vraie base Firestore**,
avec l'IA débranchée : ils n'exercent que l'algorithme.

## Utilisation

```sh
cd tests_monstres
node tirer_effets.mjs Combat_Effets    effets_reels.json
node tirer_effets.mjs Monstres_Modeles gabarits_reels.json

node verif_reelle.mjs    # 18 contrôles de validité, ~5500 cartes
node cout_reel.mjs       # recalcule les coûts avec le VRAI code de la Forge
node qualite_reelle.mjs  # variété, richesse, usage de la palette, progression
```

## Ce que chacun garantit

- **verif_reelle.mjs** — les cartes respectent les règles de la Forge, en
  réutilisant ses propres fonctions extraites de `competences.js`
  (`getMaxStacks`, `estUneAttaqueDeBase`, `estIncompatibleAvecArme`,
  `isConnectedToCenter`) : tranche de fatigue, 2 caractéristiques maximum, une
  seule attaque de base, compatibilité avec l'arme, plafonds d'empilement,
  zones connectées au lanceur, cohérence des compteurs ⏳, champs du document.

- **cout_reel.mjs** — rejoue le calcul de coût de `rafraichirForge()` sur chaque
  carte générée. Fatigue, initiative et coût en PC doivent être **identiques** à
  ce que la Forge calculerait. C'est le filet de sécurité principal : si une
  règle de coût change dans `competences.js`, ce test le détecte aussitôt.

- **qualite_reelle.mjs** — mesures d'équilibre, sans notion de réussite ou
  d'échec : à lire pour juger si les techniques restent variées et organiques.

⚠️ `tirer_effets.mjs` lit la base en HTTP via la clé publique du client. Si les
règles de sécurité Firestore passent en lecture authentifiée, ces scripts
cesseront de fonctionner — c'est normal et sans effet sur le jeu.

## Bancs de l'IA de combat (chapitre 3)

```sh
node comportements_ia.mjs   # personnalités, déplacement, ciblage, murs, fatigue
node tour_ia.mjs            # enchaînement d'un tour complet
node repos_et_variete.mjs   # repos long, variété et pertinence des cartes
node renforts.mjs           # un renfort entre bien à la mort d'un monstre
node combat_complet.mjs     # 24 combats entiers : cherche les blocages
node cas_limites.mjs        # emmuré, sans cible, données abîmées
node verrou.mjs             # concurrence entre plusieurs navigateurs
node reseau_trois_postes.mjs # trois postes sur la même partie : file, tours, dés partagés
node combat_reseau_complet.mjs # un combat ENTIER joué sur trois appareils, tour par tour
node reveil_ia.mjs          # l'IA se réveille seule, et joue après les joueurs
node lanceur_ia.mjs         # le sort part au nom de la créature, pas du joueur
node enchainement_ia.mjs    # une créature attend la fin de sa carte avant de passer
node hors_combat.mjs        # rien ne s'affiche quand la fenêtre de combat est fermée
node suppression_perso.mjs  # effacer un héros emporte tout ce qui lui est lié, images comprises
node occupation_cases.mjs   # qui occupe vraiment une case (morts et fantômes exclus)
node zone_assombrissement.mjs # où l'on peut poser une zone à distance, et l'écran noirci
node zones_ia.mjs           # les zones sont posées, orientées et bien placées
node piste_initiative.mjs   # la piste tient en haut de l'écran, bulles réduites
node fenetre_tour.mjs       # la fenêtre de tour : nom coloré, effets détaillés, zone dessinée
node sequence_tour.mjs      # le journal d'événements : ordre, trous, rattrapage
node etat_combat.mjs        # LE NOYAU PUR : dés à graine, état du combat, invariants (sans réseau)
node moteur_pur.mjs         # la chaîne de dégâts, maillon par maillon (10 000 cartes au hasard)
node cap_fatigue.mjs        # le CAP de fatigue d'une compétence, table de Nico + atout humain
node gouttes_etat.mjs       # les gouttes de couleur sous un pion, un vrai token de la base, capture à l'appui
node equipement_cerveau.mjs # percer une armure, l'élan, la bénédiction, le pas de retraite — reliés au cerveau
node durees_etats.mjs       # la durée d'un état, de la Forge (⏳ Durée +) jusqu'à sa dernière manche
node migration_effets.mjs     # plus de bouton d'installation : Ténèbres et Lumière vivent en copie locale, la version de la base l'emporte toujours
node mouvement_pur.mjs      # chemin, coût des cases, attaques d'opportunité (1 000 trajets)
node confusion_cerveau.mjs  # les quatre bandes du dé, la dissipation, et le mot qui prévient le joueur
node zones_cerveau.mjs      # une nappe au sol : elle naît dans l'état, elle brûle, elle vieillit, elle meurt
node bond_cerveau.mjs       # le saut passe par le cerveau au lieu d'écrire en base tout seul
node illusion_cerveau.mjs   # le leurre entre vraiment dans le combat : visable, frappable, effaçable
node plateau_vtt_fige.mjs   # Combat_VTT ne fait plus sauter les pions en arrière ni ressusciter un leurre
node rejeu_deplacements_imposes.mjs  # une Poussée ou une Traction rejouée déplace la cible, jamais le lanceur
node traction_peur_cerveau.mjs  # Traction (déterministe) et Peur (fuite, opportunités, fatigue) dans le cerveau
node fiches_figees.mjs      # Personnages/Monstres ne font plus reculer les PV en plein combat
node pont_resilience.mjs    # une animation en panne ne fige plus le reste du journal, et la Poussée est traduite
node tokens_ne_traversent_pas.mjs  # marche, Poussée, Traction, Peur, Bond, Illusion : jamais deux vivants sur une case
node mots_de_pouvoir_armure.mjs  # l'attaque magique ignore l'armure physique, preuve par les chiffres
node extraction_ne_pend_pas.mjs  # préparer la carte d'une créature (Bond en tête) n'ouvre plus un ciblage qui pend
node ia_pure.mjs            # qui viser, où se mettre : les cinq caractères, sans variable globale
node cerveau_combat.mjs     # LE CERVEAU : intentions validées, un seul écrivain, un combat entier
node spectateur_combat.mjs  # LE SPECTATEUR : le rejeu à l'écran, dans l'ordre, sans trou ni doublon
node depot_firestore.mjs    # LE DÉPÔT : un pas = un lot, et un lot qui rate ne laisse rien
node pont_combat.mjs        # LE PONT : de l'étape à ce qu'on voit, sans jamais recalculer
node regime_cerveau.mjs     # TROIS POSTES, UN CERVEAU : un combat entier, trois écrans identiques
node drapeau_regime.mjs     # LE DRAPEAU : chaque redirection est gardée, l'ancien chemin est intact
node journal_firestore.mjs  # la plomberie du journal face aux règles d'index de Firestore
node deplacement_journal.mjs # un hexagone = un numéro : publication, ordre, absence de chevauchement
node illusion_opportunite.mjs # une illusion ne porte aucune attaque d'opportunité
node file_bousculee.mjs     # le tour sauté et les dégâts en double : écritures concurrentes
node deplacement_repris.mjs # repartir en cours de tour, sans remise à zéro du barème
node croix_deplacement_legere.mjs # valider/annuler un déplacement n'attend plus un redessin complet du plateau
node ciblage_soutien_bond.mjs # attaque puis soin : deux ciblages ; bond puis zone : la zone part de l'arrivée
node points_apparition.mjs  # les deux repères d'apparition, et la dispersion des pions
node reinit_plateau.mjs     # la réinitialisation vide le plateau, puis enchaîne le déploiement
node ecriture_pions.mjs     # les pions écrits en base atterrissent bien dans la carte Tokens
node fin_de_tour.mjs        # un document introuvable ne fait plus tomber tout le round
node regeneration_fin_de_tour.mjs # la régénération ne tombe qu'au passage au tour suivant, jamais avant
node titres_bannieres.mjs   # les noms de carte rétrécissent au lieu d'être coupés
node bouton_forge.mjs       # le + de la Forge devient un sablier pendant l'attente
node forge_arme_equipee.mjs # le menu « Type d'Attaque » ne propose que l'arme vraiment équipée
node croix_suppression.mjs  # la croix rouge du mode dev efface une technique partout
node mise_de_cote.mjs       # la case à cocher qui retire un héros du jeu, sans l'effacer
node ecran_chargement.mjs   # le sceau, le préchargement, et le transport Firestore
node compteurs_combattant.mjs # vitalité et énergie du combattant suivi, à chaque étape
node hud_heros.mjs          # l'anneau vie/énergie, l'avatar, le nom du héros et son ombre
node pas_de_visionneuse.mjs # rien ne peut plus détourner « qui joue ? » vers une créature
node stats_fiche.mjs        # les retouches de la fiche perso suivies jusqu'au combat
node coup_critique.mjs      # le jet de critique, ses dégâts doublés et ses effets imposés
node atouts_races.mjs       # les sept peuples et leurs avantages, mesurés un par un
node ecran_choix_race.mjs   # le titre de l'étape, le nom de la race, et rien qui se chevauche
node jauge_token.mjs        # la jauge sous le pion survit à un redessin
node jauge_cibles.mjs       # la vie restante des cibles s'affiche pendant le ciblage
node butin_loot.mjs         # butin de fin de combat : détection, personnel, partage, tirage au sort
node images_objets.mjs      # MIA_Objets décrit, gpt-image dessine, Cloudinary héberge, la base reçoit
node fouille_butin.mjs      # la fouille des cadavres et ses trois portes de sortie
node campagne_complete.mjs  # trois combats entiers sur trois postes : reset, rencontre, butin, équipement
node equipement_depart.mjs  # l'arme et la tenue choisies à la création, et leur style antique
node avatar_armure.mjs      # le héros redessiné dans l'armure qu'il vient d'équiper
node creation_equipee.mjs   # l'équipement dessiné AVANT le héros, et joint à son portrait
node tour_synchronise.mjs   # le passage en résolution, identique sur les trois écrans
node affichage_temps_reel.mjs # les jauges qui suivent la base, le tic, et le pion qui ne se téléporte plus
node objets_tableau.mjs     # le catalogue d'équipement, confronté au tableau de Nico
node equipement_combat.mjs  # ce que les objets font une fois portés, en combat
node apercu_butin.mjs       # onglet Inventaire et fenêtres de butin, capturés à l'écran
node objets_sans_undefined.mjs  # aucun objet fabriqué ne contient de valeur undefined (Firestore la refuse)
node bouclier_absorption_contre.mjs  # bouclier en % des PV restants, Absorption magique, Contre physique, soin de zone au contact
node poussee_forge_avatar.mjs  # la Forge annonce toujours 2 cases de Poussée ; l'avatar du bouton de fin de tour grandit
node encart_fige.mjs        # le OK sous la piste d'initiative ; l'encart de tour figé aux nombres de Nico, sans bouton « ⚙ HUD »
node purification.mjs       # la Purification du grimoire : 1 état néfaste retiré à coup sûr, sans soin
node repli.mjs              # le Repli : frapper puis marcher 3 cases, 60 % d'éviter chaque opportunité
node bond_apres_attaque.mjs  # un Bond placé après l'attaque saute enfin (il part avec la carte)
node aveuglement.mjs        # l'Aveuglement : 3 cases de noir fixes, ciblage interdit (sauf zones), brouillard chez l'aveuglé
node equilibrage_base.mjs    # la vraie base : Contre physique / Absorption magique, plafonds de chance du grimoire
node persistance_soin.mjs    # pas de Persistance terrain sur un soin (la Zone, oui) ni sur une carte étalée (DOT) — Forge, moteur, monstres
node traction_en_tete.mjs    # Traction écrite avant l'attaque : on vise à 3 cases, le cerveau tire PUIS frappe (joueurs et monstres)
node initiative_hors_effets.mjs  # Contre, Aveuglement, Brûlure, Poison, Glacé, Électrifié, Peur, Confusion ne retardent pas la carte ; l'étalement ne remise que zone, dégâts et distance
node traction_monstres.mjs   # pas de Traction sur une technique de monstre qui frappe au contact
node cerveau_destitue.mjs    # un cerveau qui a perdu le réseau n'écrase plus ce que le nouveau cerveau a publié
node ia_opportunites.mjs     # les créatures ne prennent plus d'attaque d'opportunité pour rien
node tir_monstre_contact.mjs # une créature qui tire au contact perd 30 % (portée = mod Distance)
node zones_geometrie.mjs     # les zones des sorts ont la forme des hexagones de la map
node dev_reinit_caracs.mjs   # onglet DEV : réinitialiser les caractéristiques d'un héros
node choix_classe.mjs        # le choix de classe après la race : grille de tarots, fiche, retour, validation, base ; pleine largeur, cartes collées, titre à gauche, q_auto,f_auto
node illusions_multiples.mjs # deux Illusions sur une carte : deux leurres, sur deux cases choisies l'une après l'autre
node engagement_tombe.mjs    # un ennemi à terre ne tient plus au corps-à-corps ; une ZONE n'est plus soumise à l'engagement du tout
node soin_et_poussee.mjs     # soin + poussée : le ciblage envoie les deux, le cerveau pousse quand le jet passe (15 % par cran)
node marche_anticipee.mjs    # le pion part dès la validation sur l'écran de celui qui joue ; le journal confirme ou corrige
node fiche_race_classe.mjs   # race et classe dans l'onglet Statistiques ; portraits au soleil, sans reflet violacé
node jet_d20.mjs            # la scène du d20 : fondu, avatar, défilement qui ralentit, modificateur égrené, lueurs, rouge/violet ; chez tous les joueurs ; sons ; pas de monstres dans les bulles du chat
node fabrique_sons.mjs      # Paramètres → La Fabrique : dix « ding » rendus et comparés ; le ding perle remplace le parchemin dans tout le jeu
node experience.mjs          # l'expérience : grille des niveaux, jauge de la fiche, flèches de triche (DEV), compétences à créer par niveau (la main ne bouge pas), XP de la victoire à chaque héros
node necromancien.mjs        # Ténèbres (énergie puis PV ×1,5) et le sursis (moteur dormant, plus aucune classe ne le donne) ; Forge, extraction, fiche de classe du Sorcier
node surpuissance.mjs        # la surpuissance : ×1,25 dès 70 de fatigue, ×1,35 dès 100 (dégâts et soins, pas les boucliers) ; extraction, Forge, carte
node armes_et_zones.mjs      # persistance posée comme une zone d'une case ; Distance réservée (polyvalente, distance, magie, soin) ; arme qui bloque des techniques : alerte, grisées, retirées du deck
node tableaux_nico.mjs        # les cellules rouges des deux tableaux : brûlure 8 % PV max physique, poison 10 % énergie + 8 % PV magique, Contre/Absorption jusqu'à 30 %, armes et effets bonus
node hoplite.mjs              # 🛡️ le Protecteur (ex-Hoplite) : +7 parade et 15 % de provocation (niv. 1), Rempart (niv. 5), Résonance du bouclier (niv. 10) ; le Mur de bouclier, dormant ; fiche, volet de combat
node assassin.mjs             # la classe Assassin : Instinct du tueur (+15 critique 2 manches sur tout KO), Assaut mortel (zone de 2 au contact, 10 phys + poison même esquivé), Maître des poisons (18 % énergie + 10 % PV par manche, 2 manches)
node medicus.mjs              # la classe Médicus : +5 % régénération de fatigue et +1 compétence, Soin d'urgence (12 PV à tous les alliés), Prise en charge (relève un allié KO adjacent à 30 %, repousse les ennemis), fantômes des alliés KO pour le seul Médicus ; +1 à chacun de ses soins
node chasseur_de_mages.mjs    # ☀️ le Chasseur de mages : +10 rés. magique et Lumière (8 % d'aveugler sa cible) au niv. 1, Bouclier anti-magie (niv. 5, renvoi des sorts), Appel de la lumière (niv. 10)
node tenues_variees.mjs        # les skins d'armure : 34 tenues antiques par type tirées au sort (+ 16 palettes), sans répétition, envoyées à MIA et au dessinateur ; le gris est simple mais propre
node versions_modules.mjs      # la carte des imports : chaque module du moteur chargé une seule fois, à la version de sa balise (fin du moteur périmé après un déploiement)
node couvre_chef.mjs           # le couvre-chef des armures : 30 casques/chapeaux/coiffes par type tirés avec la tenue, dessinés sur l'armure (jamais sur celle de départ), choix « avec / tête nue » à l'équipement, le portrait suit
node bonus_race_classe.mjs     # l'onglet Statistiques : l'encart des bonus de race et de classe, chaque atout en toutes lettres, paliers à venir grisés
node intention_confirmee.mjs    # le cerveau joue tout de suite les intentions de son propre poste, même marquées « en route » par Firestore
node jauges_selection.mjs       # le pion sélectionné montre vie et fatigue sous lui ; mon pion les replie en fondu quand il marche
node assaut_cible_tombee.mjs    # l'Assaut mortel ignore une cible déjà à terre ; un refus du cerveau revient au poste qui a demandé (plus de partie figée)
node techniques_nouveau_combat.mjs # enchaîner les combats sans recharger : une technique de classe jouée avant redevient disponible
node vampire.mjs              # la classe Vampire : +10 rés. physique, feu aggravé, première case gratuite, Vampirisme (70 % de la carte en soin), Nuée de chauve-souris (esquive ≥ 50 %, 2 manches), interdit aux Vargens
node tenebres_brut.mjs        # Ténèbres sans armure (×1,5 sur la vie sans énergie) ; le malus de tir seulement sur la cible au contact
node valeurs_decimales.mjs    # 1,5 par cran : le demi-point compte, arrondi au plus proche (dégâts, soins, boucliers), écrit à la française dans la Forge
node liste_fleches.mjs         # flèches haut/bas sur une liste de héros qui défile ; la portée de l'arme lue sur le propriétaire de la carte
node forge_design.mjs         # la Forge aux couleurs du jeu (aucun bleu « appli »), descriptions alignées à gauche sous leur nom
node aide_forge_lia.mjs         # 🔨 LIA, l'aide à la création : popup récit + jauges, Gemini simulé, plan fautif corrigé par les règles de la Forge, cap, Recit_RP
node illustration_competence.mjs  # 🎨 illustration des compétences : IA de prompt + IA d'image (portrait + armes en binaire), file sur IA saturée, image en haut de la carte, outil de réglage provisoire
node jauge_energie_carte.mjs     # ⚡ énergie sous la carte en combat (perte rouge clignotante, reste) ; encart du repos long (gain vert)
node saignement.mjs             # 🩸 Saignement (8 % physique par manche, +2 par case), et le bouton qui met le grimoire à jour des nouvelles règles
node sorcier.mjs               # 🔮 le Sorcier (ex-Nécromancien) : Ténèbres + 1 case de portée + pas de malus au contact (niv. 1), Charme fratricide (niv. 5), Transfert (niv. 10) ; plus d'Ensorceleur
node oracle.mjs                # ⏳ l'Oracle : +10 d'initiative (niv. 1), Arrêt du temps (niv. 5 : voir la file, rejouer une compétence à l'initiative choisie), Retour arrière (niv. 10 : repos long puis compétence)
node sentinelle.mjs            # 🛡️ la Sentinelle : +6 aux attaques d'opportunité et +20 % de soins (niv. 1), Défenseur 30 % et zone de 2 cases avec allonge (niv. 5), Fureur de la sentinelle (niv. 10)
node classes_feminin.mjs        # ♀ les noms de classe au féminin pour une héroïne (Pisteuse, Sorcière, Protectrice…) : grille, fiche de classe, statistiques ; la fiche garde le nom de la classe
node profanateur.mjs           # 🧟 le Profanateur : DOT ×1,3, +1 compétence, +5 PV (niv. 1), ses zombies (niv. 5 : 15 PV, morsure de 7, 2 cases, en dernier) et leur pion grignoté sans IA, le sursis (niv. 10)
node pisteur.mjs               # 🐾 le Pisteur : son compagnon (25 PV, 15 % d'esquive, 6 bruts, 3 cases, juste après lui), +1 aux tirs, Tir précis (niv. 5), Lien de sang (niv. 10), la fenêtre du compagnon et son image
node geomancien.mjs            # 🪨 le Géomancien : 5e case de zone offerte et +10 init (niv. 1), Mur de terre (murs de 10 PV, poussée, gravats), ses passifs (niv. 5), le dessin des murs sans IA
node renommer_dev.mjs            # ✏️ renommer un héros depuis l'onglet DEV de sa fiche (Prenom_Personnage)
node proprio_dev.mjs             # 🤝 confier un héros à un autre joueur depuis l'onglet DEV (ID_Joueur)
node bagues_dps.mjs              # 💍 les bagues de dégâts : Intelligence ou Charisme (la meilleure), bonus sur le magique ou le brut
node compagnon_attaque.mjs        # 🐾 le compagnon du Pisteur : le nom RP de son attaque, trouvé par Gemini et gardé sur la fiche
node aide_caracs.mjs              # 📜 la répartition des caractéristiques : effets de combat (Codex) et usages RP sous chacune
node forge_bulles.mjs             # 💬 la Forge : bulle d'explication des effets (survol, appui 2 s), menus de sous-effets maison, barres de défilement
node interrupteur_illustration.mjs # 🖼️ l'interrupteur des Paramètres : couper / rallumer la génération des images des cartes
node ecritures_combat.mjs   # un seul poste écrit le résultat d'une carte, créature comprise
node cent_combats.mjs       # 100 combats à 3 joueurs, ratio de victoires
node zone_persistante_soin.mjs # une carte de soin laisse une zone verte qui soigne sans dépasser les PV max
node provocation.mjs        # l'effet Provocation (portée moteur), réservé aux joueurs
node barre_progression_creation.mjs # la barre de progression et les phrases humoristiques à la création
node reveil_arriere_plan.mjs # un onglet iPad endormi en pleine animation ne bloque plus la sync pour de bon
node poussee_traction_allies.mjs # Poussée/Traction peuvent viser un allié, sauf combinées à une attaque
node etalement_sans_degats.mjs # l'étalement ne se pose que sur une attaque, un soin, une Zone ou une Distance
node etalement_tours.mjs    # l'étalement divise dégâts ET soins par son nombre de tours, ⏳ compris
node carte_sans_trou.mjs    # une arme qui porte un état n'ajoute plus de champ undefined à la carte
node ouverture_inventaire.mjs # un héros tout juste créé ouvre sa fiche sur l'Inventaire
node zone_soin_verte_carte.mjs # la zone persistante de soin se dessine en vert, jamais en rouge
node annuler_ciblage.mjs # un bouton ANNULER reprend la main sur le déplacement en plein ciblage
node carte_grisee_sans_message.mjs # cliquer une carte trop chère l'affiche sans message d'erreur
node portee_zone.mjs        # une zone lancée à distance emporte bien la distance posée sur la carte
node butin_avance.mjs       # le butin tiré et dessiné dès le début du combat, gardé si le combat est perdu
node manche_suivante.mjs    # DEUX manches d'affilée : le cerveau rend la main à la préparation
node projectile.mjs         # flèche, boule bleue, boule verte : ce qui traverse le plateau

## Le journal d'événements du combat (le gros changement d'architecture)

Le combat ne se diffuse plus « action par action » dans le document de la
partie, où rien ne garantissait ni l'ordre ni la complétude. Tout ce qui se
passe devient un **événement numéroté**, écrit dans sa propre collection :

    Evenements_Combat/{partie}_000152   { n: 152, type: "carte", ... }

1. **Le poste qui joue calcule et publie.** Dés, dégâts, états, cases : tout est
   tranché chez lui, puis publié — 152 la goule se déplace, 153 elle frappe
   Pliors pour 18, 154 au tour de Jade. Le numéro est attribué sous transaction
   sur le compteur de la partie : deux postes ne peuvent pas tomber sur le même.
2. **Tous les appareils écoutent le journal.**
3. **Chacun rejoue les événements dans l'ordre de leur numéro**, un par un,
   chacun attendant que le précédent ait vraiment fini, avec un temps de
   respiration entre deux (`DELAI_ENTRE_ETAPES_MS`). L'animation n'est plus
   « temps réel » : c'est la représentation locale d'un événement déjà tranché,
   et chaque écran la joue pour lui, à son rythme.
4. **Un numéro manquant se voit immédiatement** — on attend 153 et 154 arrive —
   et se rattrape par une lecture directe. Aucun poste ne saute une étape, même
   après une mise en veille de plusieurs tours.

Firebase ne synchronise pas l'animation : il synchronise l'ÉVÉNEMENT. Deux
appareils qui ont lu les mêmes numéros sont forcément au même point.

**Le OK d'ouverture de tour.** Le premier événement d'un tour n'est pas joué
tout de suite : la fenêtre sombre annonce le combattant, ses états, sa technique
et sa zone, et le gros OK doré clignote. Le joueur a le temps de LIRE ce qui va
se dérouler sous ses yeux ; le tour ne commence qu'au toucher, et un seul OK
ouvre tout le tour. Cette attente est **purement locale** : personne n'attend le
doigt d'un autre poste, chacun ouvre son tour quand il veut et rattrape ensuite
les numéros accumulés. C'est ce qui distingue ce OK de l'ancien, décalé d'un
appareil à l'autre parce qu'il attendait tout le monde. Le tour d'un joueur
n'est jamais mis en pose chez lui : il sait déjà ce qu'il a choisi.

Ce qui a disparu avec ce modèle : les « Check » échangés entre postes et la file
retenue en attendant tout le monde. C'est ce qui pouvait figer la table.

**La requête refusée.** Le piège le plus coûteux, et celui qu'aucun banc ne
pouvait voir : ils simulent le réseau avec des documents rangés dans une carte,
et ne connaissent donc rien des règles de Firestore. Or Firestore REFUSE une
requête qui filtre par égalité sur un champ et borne ou trie sur un AUTRE champ,
tant qu'un index composite n'a pas été créé à la main dans la console. La
première version du journal faisait exactement cela — `where("ID_Partie","==") +
where("n",">") + orderBy("n")`. L'écoute était refusée, l'erreur partait dans la
console, et plus aucun événement n'était livré à personne : la fenêtre sombre
annonçait un tour qui ne se jouait jamais, sans bouton et sans animation, pendant
que la file passait au combattant suivant. Le journal vit désormais SOUS la
partie — `Systeme_Parties/{id}/Evenements_Combat/{n}` — où le filtre et le tri
portent sur le seul champ `n` : l'index automatique suffit, et il n'y aura jamais
rien à créer. `journal_firestore.mjs` charge le vrai code d'app.js et lui présente
un Firestore qui applique cette règle-là. Il vérifie aussi le filet de sécurité :
si le journal tombe pour une autre raison — droits, réseau —, la fenêtre s'efface
et les animations reprennent leur ancien chemin, plutôt qu'un plateau figé.

**Le tour sauté, et les dégâts en double — la même cause.** Un document
Firestore n'encaisse qu'une poignée d'écritures par seconde, et une transaction
doublée par une écriture concurrente rend `failed-precondition`. Le document de
la partie est le plus sollicité du jeu (file d'initiative, verrou de l'IA,
`Action_*`) et portait en plus le compteur du journal, qui avance **à chaque
hexagone parcouru**. Un tour de créature se calculant sans pauses, tout partait
en même temps : c'est la transaction de fin de tour qui perdait. `modifierPartie`
rendait alors `null` — exactement ce qu'elle rend quand il n'y a *rien à faire* —
et `finDeTourCombat` prenait l'échec pour un « un autre poste s'en est chargé ».
La file ne bougeait pas, la créature restait en tête, la notification suivante
rappelait l'IA, le verrou répondait « oui, c'est toi qui l'as », et **la créature
rejouait son tour du début** : deuxième déplacement, deuxième coup.

Trois corrections, une seule cause : le compteur a son propre document
(`Systeme_Parties/{id}/Journal_Combat/compteur`), que rien d'autre ne touche ;
`modifierPartieOuEchec` rend `{ ok, resultat }`, retente une écriture bousculée
avec une attente qui s'allonge, et distingue enfin l'échec du « rien à faire »,
sur quoi `finDeTourCombat` revient à la charge au lieu de s'en aller ; et le
verrou de l'IA refuse un tour DÉJÀ JOUÉ, même à celui qui le détient — la marque
périme au bout du délai du verrou, pour qu'un combat vraiment bloqué puisse
repartir. `file_bousculee.mjs` pose les trois devant le vrai code.

**Un tour joué par DEUX postes à la fois.** La trace suivante a montré deux
événements `carte` pour un seul tour de créature, dont un publié par l'autre
appareil : les deux avaient joué le tour. Trois trous, tous bouchés. (a) Le
verrou de l'IA jugeait son ancienneté avec l'heure inscrite dedans — celle de
l'horloge de l'AUTRE appareil : un iPad en avance trouvait périmé un verrou posé
à l'instant et le volait. L'ancienneté se mesure désormais depuis le moment où
CE poste a vu ce verrou pour la première fois, sans qu'aucune horloge étrangère
n'entre dans la décision. (b) L'écriture du verrou se faisait elle aussi
bousculer (`failed-precondition` sur `Verrou_IA`, dans la trace) et le poste
renonçait à jouer : elle est retentée. (c) Ceinture de sécurité côté lecture :
deux événements racontant exactement la même chose — même acteur, même manche,
même nature, mêmes données, les dés compris — mais **signés par deux postes
différents** ne sont pas deux coups, c'est le même raconté deux fois ; le
curseur avance, l'animation ne se rejoue pas. Chapitres 6 à 8 de
`file_bousculee.mjs`.

**Une créature qui joue DEUX tours, un sur chaque appareil.** Le plus vilain des
trois, et le seul que la ceinture de sécurité ci-dessus ne pouvait pas rattraper :
ce n'étaient pas deux copies d'un même récit, c'étaient deux récits. Dans la
trace, `MONSTRE_c1lxn01` publie un trajet et une carte depuis P_03, puis un AUTRE
trajet (parti d'une autre case) et une AUTRE carte (sur une autre cible) depuis
P_01. Deux trous : (a) la clé du verrou se fabriquait avec l'horodatage de
l'entrée dans la file — deux postes qui n'avaient pas exactement la même file
sous les yeux fabriquaient DEUX clés, prenaient chacun « son » verrou, et
jouaient tous les deux ; elle porte désormais la MANCHE, que les deux lisent
identique dans la partie. (b) « ce tour est joué » n'était su que du poste qui
l'avait joué ; le drapeau `fini` est maintenant écrit dans le verrou, donc
partagé — un poste qui arrive après coup le lit et renonce, verrou périmé ou pas.
Le verrou lui-même a quitté le document de la partie pour
`Systeme_Parties/{id}/Journal_Combat/verrou`, où rien d'autre n'écrit ; le ménage
de fin de combat l'efface avec le journal. Chapitres 9 et 10 de
`file_bousculee.mjs`.

## La nouvelle architecture — étape 1 : le noyau pur

`combat_etat.js` est le socle de la refonte, et le premier fichier du projet qui
ne connaît **ni Firebase, ni le navigateur, ni le temps qui passe**. Il fournit
trois choses : la FORME de l'état du combat (un seul objet, donc un seul document
Firestore, donc jamais d'état incohérent écrit) ; les DÉS À GRAINE, qui font
voyager le hasard *dans* l'état et rendent tout combat rejouable à l'identique ;
et les INVARIANTS — ce qui doit être vrai de tout état à tout instant.

`etat_combat.mjs` le met à l'épreuve sans rien simuler : il importe le vrai
fichier et l'appelle. Cinquante contrôles en quarante millisecondes, dont mille
pas au hasard sans un seul état incohérent. C'est le premier banc du projet qui
n'a besoin ni de faux Firestore, ni de faux navigateur, ni de trois postes à
orchestrer — et c'est tout l'objet de la migration.

En jeu : `voirEtat()` dans la console affiche le combat en cours sous cette
forme, avec la liste de ce qui cloche dedans. Deux appareils qui n'affichent pas
le même tableau, c'est une désynchronisation prise sur le fait.

## Étape 2 : le moteur devient une fonction pure

`moteur_pur.js` et `mouvement_pur.js` prennent un état et une action, et rendent
l'état d'après plus la liste de ce qui s'est passé. Rien d'autre : aucune
écriture, aucune animation, aucune attente, aucune variable globale.

**L'ordre des règles EST la règle du jeu**, et chaque maillon a son contrôle.
Pour les dégâts : le brut doublé par un critique à la source, les trente pour
cent perdus par une arme de jet au contact, l'absorption qui draine avant que le
reste ne frappe, la résistance (annulée par une armure percée), l'étalement qui
coupe APRÈS les résistances, le bouclier avant les points de vie. Pour le
déplacement : le barème 2/4/6 selon la case, le terrain difficile qui double, le
Glacé qui double aussi, l'atout du Vargen qui divise APRÈS les deux, l'équipement
qui ajuste sans jamais descendre sous 1. Changer cet ordre change l'équilibre —
et maintenant ça se voit.

Les formules de défense et les atouts de race ne sont pas recopiés : leur
RÉSULTAT est figé dans l'état au début du combat, en appelant les vraies
fonctions d'`app.js`. Une formule écrite à deux endroits finit toujours par
diverger.

L'IA des créatures suit (`ia_pure.js`) : faire jouer un monstre, c'est répondre à
deux questions — QUI viser, OÙ se mettre. Ces réponses se prenaient en lisant
quatre variables globales (fiches, pions, zones, plateau), chacune pouvant être
en retard d'une notification : deux postes qui faisaient jouer la même créature
au même instant n'avaient donc pas le même plateau sous les yeux, et prenaient
deux décisions différentes. C'est très exactement ce que montrait la trace de
Nico. Désormais la décision ne dépend que de l'état passé et de la graine.

## Étape 3 : le cerveau

`cerveau_combat.js` est la boucle qui tient l'architecture : il lit les
intentions (« je veux bouger là », « je lance cette carte », « j'ai fini »), les
VALIDE, appelle le moteur pur, et écrit l'état, l'entrée de journal et le
marquage de l'intention **dans un seul writeBatch**. Tout ou rien.

C'est ce marquage qui rend le doublon impossible : l'intention est refermée dans
le batch qui applique son effet. S'il échoue, elle reste en attente et sera
reprise ; s'il réussit, elle ne peut plus l'être. Il n'existe aucun instant où
les deux états coexistent — contrairement au verrou d'avant, qui vivait dans un
document séparé de celui qu'il protégeait.

Un poste ne demande jamais un RÉSULTAT, il demande une ACTION : les dés sont
tirés par le cerveau, jamais par le client. Et un refus dit toujours POURQUOI
(« c'est au tour de H1 », « chemin discontinu », « il faut 40 d'énergie, il en
reste 1 »), pour que l'écran l'affiche au lieu de rester muet.

Le dépôt est injecté : le vrai parle à Firestore, celui du banc range dans une
carte en mémoire — et sait rater ses écritures. Ce qu'on vérifie alors : après
un échec, rien n'a bougé, le journal est vide, et l'intention est reprise UNE
seule fois.

Les six bancs du noyau tournent en trois secondes, dix mille cartes, mille
trajets au hasard et un combat entier de cinq manches compris. Le test de propriété a déjà trouvé un vrai bug qu'aucun
banc précédent ne pouvait voir : une valeur brute négative posait un bouclier
négatif. Et le banc du cerveau en a trouvé un second, plus grave : une créature
ne refermait pas son propre tour, alors le cerveau le rejouait sans fin — quarante
pas publiés pour un seul déplacement. Un tour entier de créature tient désormais
dans UNE entrée, close par le même batch qui l'a écrite.

## Étape 4 : le spectateur

`spectateur_combat.js` est l'autre bout du fil : le cerveau écrit, le spectateur
regarde. C'est **la seule chose qui déclenche une animation** dans la nouvelle
architecture. Il n'écrit rien, jamais.

Trois règles, et tout le reste en découle.

*On anime d'abord, on applique ensuite.* L'animation reçoit l'état **d'avant**
l'étape — c'est ce qui lui permet de montrer les 60 points de vie descendre vers
48. L'état n'avance qu'une fois l'animation finie. L'inverse (appliquer puis
animer) est exactement ce qui faisait sauter les pions d'une case à l'autre.

*On ne saute jamais un numéro.* Si le n°4 arrive avant le n°3, on ne joue pas le
4 : on attend, et au bout de 800 ms on va chercher le 3 directement en base. Tant
qu'il manque, rien n'avance et la trace le dit (`🔍 il manque le n°3`). Un
journal reçu à l'envers se rejoue dans l'ordre.

*Un tour = un OK.* La fenêtre sombre s'ouvre une fois par tour, pas une fois par
étape : la clé d'un tour est `acteur|manche`. Un déplacement de trois cases suivi
d'une carte et de ses dégâts, c'est un seul clic.

Le chapitre 6 du banc est celui qui compte. Il fait tourner le **vrai** cerveau,
récupère son journal, puis le donne à **trois spectateurs qui n'ont pas le même
rythme** : un qui suit tout en direct, un qui dort et reçoit les entrées à
l'envers au réveil, un qui ne clique jamais et rattrape sans animer. À la fin,
les trois ont **le même état, au même numéro** — et celui qui rattrapait n'a joué
aucune animation. C'est la garantie qu'on cherchait depuis le début : l'écran
peut prendre du retard, il ne peut pas diverger.

Ce qui protège du rejeu en double, le chapitre 7 le mesure : deux lectures qui
arrivent en même temps ne se chevauchent jamais, une seule animation tourne à la
fois. Et le chapitre 8 vérifie qu'on peut **rejoindre un combat déjà commencé**
sans rejouer les vingt tours passés : on part de l'état publié, tel quel, et on
s'anime à partir de la suite.

## Étape 5 : le branchement

Trois pièces, et elles ferment la boucle.

`depot_firestore.js` **écrit**. Un pas = un seul `writeBatch`, et il porte
l'état, l'entrée de journal et la fermeture des intentions. Firestore applique
un lot en entier ou pas du tout : il n'existe donc aucun instant où l'état a
avancé sans son entrée, ni où une intention a produit son effet sans être
refermée. Le banc met le lot en échec et vérifie ce qui reste — l'état d'avant
intact, le journal vide, l'intention toujours en attente, donc reprise, et
refaisant exactement le même calcul puisque la graine n'a pas avancé non plus.

**Ce qui disparaît en arrivant là : le compteur d'événements, et sa
transaction.** Ce n'était pas un détail — ce compteur était le point de
contention le plus chaud du jeu et la cause directe du `failed-precondition`
qui faisait rejouer des tours entiers. Il n'existait que parce que trois postes
publiaient dans le même journal. Un seul écrit maintenant, et le numéro d'une
entrée EST la version de l'état qu'elle produit. Plus rien à réserver, donc plus
rien à arbitrer, donc plus aucune transaction : le banc vérifie qu'il n'en est
demandé nulle part.

`pont_combat.js` **montre**. Il existe parce que les animations du jeu ont été
écrites en même temps que le calcul : `jouerAnimationMoteur` ne montre pas une
attaque, elle la RÉSOUT. La rejouer telle quelle sur trois appareils, c'est le
mécanisme des dégâts doublés remis en marche. Ici, le calcul est déjà fait —
`misEnScene` est pure, lit l'étape et l'état d'AVANT, et rend ce qu'on doit
voir. Le banc vérifie qu'aucun type d'étape que le noyau sait appliquer n'est
laissé sans mise en scène : pas ceux auxquels on a pensé, tous.

`regime_cerveau.js` **branche**, et c'est tout ce qu'il fait. Il est le seul
fichier qui voie toutes les pièces. Le drapeau `REGIME_CERVEAU` est éteint par
défaut : tant qu'il l'est, le combat tourne exactement comme avant. Un
basculement qui ne se défait pas en une ligne est un basculement qu'on n'ose pas
essayer un soir de partie.

### Le banc qui décide si on peut jouer

`regime_cerveau.mjs` fait tourner **trois régimes complets côte à côte** sur un
même Firestore de banc, avec de vraies conditions : notifications livrées à la
demande, dans le désordre, et un poste mis en veille au milieu. Nico suit tout,
Ben clique en retard, la tablette dort et reçoit tout d'un coup au réveil.

Ce qu'il établit :

- **Un seul poste écrit.** Ce n'est pas supposé : chaque poste a son propre
  accès à la base, et le banc regarde ce que chacun a réellement écrit. Ben n'a
  écrit que des intentions, la tablette rien du tout.
- **Les trois écrans finissent identiques** — le même état, au même numéro,
  combattant par combattant — et ils ont vu **la même suite d'animations**, dans
  le même ordre, celui qui rattrapait compris.
- **Un poste qui arrive en cours de route** part de l'état publié sans rejouer
  les tours passés, puis s'anime à partir de la suite.
- **Un poste qui n'a pas rechargé sa page ne joue pas.** Il refuse un format
  qu'il ne connaît pas au lieu de faire semblant — le bug des deux verrous qui
  ne se voyaient pas, rendu impossible.
- **Une demande illégitime ne peut rien abîmer.** Jouer le héros d'un autre,
  téléporter son pion, donner un ordre à une créature : les trois sont refusées
  avec leur raison, l'état ne bouge pas, et le combat n'est pas bloqué pour
  autant.

Deux bugs trouvés par ce banc, et le premier est joli : un minuteur de battement
de cœur qui se replanifiait sans jamais attendre faisait tourner une boucle à
pleine vitesse. Un battement nul est maintenant un vrai réglage — « pas de
battement » — au lieu d'un « battement infiniment rapide ».

### Le branchement lui-même

Cinq points d'appel redirigés, tous derrière la même garde :

| Ce que fait le joueur | Avant | Maintenant |
|---|---|---|
| Fin de tour | transaction sur la file, arbitrage du combattant attendu, relances | `demanderFinDeTour` |
| Déplacement validé | opportunités tranchées ici, zones franchies, coût déduit, position écrite | `demanderMouvement(chemin)` |
| Carte lancée | dés, critique, esquives, dégâts, états, écriture en base | `demanderCarte(carte)` |
| OK de la fenêtre sombre | curseur du journal d'événements | `regime.ok()` |
| Notification de la partie | séquence de tour + IA des monstres | `regimeSuivreLaPartie` |

**Le déplacement est le cas le plus parlant.** Avant, le poste qui bougeait
tranchait lui-même les attaques d'opportunité, les zones franchies et le coût,
puis écrivait la position d'arrivée. Maintenant il envoie **le chemin, et rien
d'autre** : le cerveau calcule tout le reste, une fois, pour les trois écrans.
Le pion ne bouge même pas chez celui qui l'a demandé — il bougera au rythme du
journal, un hexagone à la fois, comme chez les autres.

**Et la carte tue les dégâts doublés à la racine.** Le point de coupure est
choisi : la carte est enrichie par l'équipement et ses cibles sont arrêtées,
mais aucun dé n'est encore tombé. Il n'y a donc plus de « poste auteur » à
distinguer d'un poste qui rejoue, plus de `RESOLUTIONS_LOCALES`, plus de
timestamp à reconnaître. Personne ne résout deux fois, parce qu'un seul résout.

`drapeau_regime.mjs` ne fait tourner aucun combat : il **lit le code du jeu** et
vérifie que chaque redirection est gardée, que l'ancien chemin est intact, et
que le régime n'écrit jamais dans l'ancien monde (ni `Action_*`, ni
`modifierPartie`, ni Firestore en direct). C'est un banc de structure, et il
attrape la classe d'erreur qu'aucun test de combat ne peut voir : un oubli de
garde ne se verrait qu'en jeu, un soir, au milieu d'un combat.

### Ce que les premiers vrais essais ont appris

Trois choses, et aucune n'était visible depuis un banc. Elles sont toutes les
trois épinglées par un contrôle maintenant.

**Les maxima sont des formules, pas des champs.** Le premier combat ouvert en
nouveau régime a été refusé par les invariants : « 110 d'énergie pour un maximum
de 100 ». Le héros n'avait rien d'anormal — il était Humain, et l'atout de son
peuple donne +10 d'énergie maximale. La fiche porte 100, le jeu calcule 110, et
lire le champ brut fabriquait un combattant hors de ses propres bornes avant même
le premier tour. Les bornes viennent désormais des formules du jeu, injectées
comme les défenses.

**Un refus d'ouvrir ne doit jamais laisser la table sans rien.** C'est le piège
que ce même essai a révélé, et il était de ma fabrication : refuser de publier un
état incohérent est la bonne décision, mais l'ancien rejeu étant éteint sous le
nouveau régime, la table s'est retrouvée sans cerveau ET sans ancien monde. Un
plateau qui n'avance plus, deux joueurs devant leurs cartes. L'échec rebascule
maintenant sur l'ancien régime immédiatement, décoche la case, et laisse la
raison écrite dans la trace pour qu'on la corrige à froid.

**Une fonction peut avoir deux métiers.** `verifierTourIAMonstres` fait choisir
leur technique aux créatures pendant la préparation, et leur fait jouer leur tour
pendant la résolution. Seul le second appartient au cerveau. En la coupant
entière, les créatures ne posaient plus jamais leur carte : la file restait
incomplète, la phase ne passait jamais en résolution, et la piste d'initiative ne
se lançait pas — sans que rien ne dise pourquoi.

Et la leçon commune aux trois : **une trace qui ne dit pas dans quel monde elle
se trouve fait perdre une soirée.** Le tout premier essai a tourné entièrement en
ancien régime sans que rien ne l'annonce ; il a fallu relire la trace ligne à
ligne pour comprendre que le drapeau n'était pas allumé. Le régime s'annonce
maintenant au début de chaque combat, allumé ou non — c'est précisément quand il
est éteint que l'information manque.

### L'ouverture est une réclamation, pas une décision locale

Le bug qui a figé le deuxième écran, et il était de conception. Chaque poste
voyait la phase passer en résolution et **ouvrait de son côté** : le dernier
faisait table rase du journal des autres, et un poste dont le curseur était déjà
à 2 attendait pour toujours une entrée n°3 qui n'existait plus. Écran figé sur
« le tour se prépare », et rien dans la trace pour le dire.

Deux corrections, et elles se complètent.

**L'ouverture est atomique.** Elle passe par une transaction sur le document
d'état : si la rencontre est déjà ouverte, on abandonne et on regarde. Pas de
vote, pas d'horodatage, pas de comparaison d'horloges — un compare-et-pose, et
la base tranche. C'est la **seule** transaction de tout le nouveau régime, et
`depot_firestore.mjs` le compte : une pour tout un combat, là où le compteur
d'avant en faisait une par hexagone parcouru.

**Chaque entrée porte l'identité de sa rencontre** (`ID_Rencontre`, posé par le
jeu quand les créatures sont générées, donc lu identique par les trois postes).
Un écran n'a alors aucune chance de rejouer le journal du combat d'avant : il ne
reconnaît pas l'identité et l'écarte — sans l'attendre. Le ménage du vieux
journal devient de l'hygiène au lieu d'être de la correction, et toute la
famille « curseur resté sur un journal purgé » disparaît.

Et une conséquence qu'il fallait voir : **la file de la partie ne veut plus rien
dire**. Le cerveau écrit l'état, pas le document de la partie, où
`File_Attente_Combat` reste figée sur ce que la préparation y a posé. La fenêtre
sombre lit donc maintenant l'état AFFICHÉ par le spectateur — celui que cet écran
montre vraiment, pas celui que la base annonce. Un poste en retard raconte son
propre retard, ce qui est exactement ce qu'on veut.

### La question qu'on pose avant d'ouvrir

Une seule question mal posée a coûté un essai entier. On demandait **« y a-t-il
un état publié ? »** pour décider s'il fallait ouvrir. Or l'état de la rencontre
précédente survivait à la réinitialisation — `fermerCombat` gardait
délibérément l'état « parce qu'il dit qui a gagné ». La réponse était donc oui,
personne n'ouvrait le nouveau combat, et le plateau ne démarrait pas. Aucune
trace, aucune erreur, aucun `❌` : juste un silence complet après
`⚙️ combat en régime CERVEAU`.

La bonne question est **« cet état parle-t-il de CETTE rencontre ? »**. Un état
qui parle d'une autre n'a plus cours, et il faut ouvrir par-dessus.

Deux hygiènes s'ajoutent :

- **Une réinitialisation n'épargne plus l'état.** Elle efface tout — journal,
  intentions, état — et le fait même quand aucun régime n'est branché, puisque
  c'est justement quand un état périmé traîne qu'il bloque la suite.
- **La projection déplace les pions, elle n'en invente pas.** Elle créait
  l'entrée manquante avec seulement `q` et `r` ; le plateau la redessinait
  aussitôt sans image ni nom, d'où une volée de `GET .../undefined 404` et des
  pions fantômes. Un combattant que le plateau ne connaît pas encore n'est pas à
  nous de le créer.

### Celui qui perd la réclamation ne perd pas sa place

Trois postes ouvrent, un gagne — c'était acquis. Ce qui ne l'était pas : **ce
que devient celui qui perd**.

Il se rebranchait. Or se rebrancher, c'est débrancher d'abord — donc remettre le
curseur et la file des entrées reçues à zéro. Les entrées déjà arrivées et la
fenêtre qui attendait le OK disparaissaient d'un coup, et le joueur cliquait
dans le vide pendant que le combat avançait sans lui. La trace le disait presque
mot pour mot :

```
📥 1, 2, 3 reçues     ⏸️ fenêtre en attente du OK, n°1
🤝 un autre poste a ouvert ce combat
📚 journal branché (à partir de 3)     ← tout est effacé
👆 OK dans le vide
```

Deux corrections. **Se brancher est idempotent** : déjà branché, rien à refaire
et tout à perdre. Et **le point de départ suit l'identité du combat**, pas « la
première fois qu'on voit un état » — repartir n'a de sens qu'à un vrai
changement de rencontre.

**Et une relecture, une seule.** L'état et le journal sont deux documents, donc
deux écoutes : rien ne garantit leur ordre d'arrivée. Les entrées d'un combat
qu'on ne connaissait pas encore ont pu être écartées à la porte — c'est voulu —
mais une écoute ne renotifie que lorsqu'un document bouge. Sans relecture après
un changement de combat, ces entrées ne reviendraient jamais.

Le banc ne voyait rien de tout ça parce qu'il **pilotait** l'ouverture au lieu de
la laisser courir, et parce que sa file commençait par un héros : le cerveau
n'avait donc jamais rien à publier avant qu'un joueur clique. Il existe
maintenant une seconde rencontre de banc où **une créature ouvre la manche** —
le cas courant en jeu, l'initiative ne triant pas les camps, et le seul où le
cerveau publie avant le moindre clic.

### La file doit redescendre là où le jeu la lit

Le combat s'ouvrait, jouait le tour de la première créature… et s'arrêtait. Pas
parce que le cerveau était bloqué : **parce que le joueur ne pouvait rien
faire**.

Le cerveau écrit l'état ; le document de la partie, lui, garde la file que la
préparation y a posée et n'en bouge plus. Or **une douzaine d'endroits du jeu la
lisent encore** — le bouton « fin de tour », le panneau des cartes, la piste
d'initiative, la fenêtre sombre. Tous croyaient donc que c'était toujours à la
créature de jouer.

Plutôt que de réécrire ces douze lecteurs, on leur donne la vérité : la file de
l'état redescend dans `PARTIE_DATA`, **en mémoire seulement**, et ils la lisent
comme ils l'ont toujours fait. Rien ne remonte en base — c'est une projection,
pas une écriture, et le banc du drapeau le vérifie : deux écrivains, et toute
l'architecture tomberait.

Deux moitiés, et les deux comptent. Une notification de la partie **remplace**
`PARTIE_DATA` en entier ; sans repose, l'interface repart aussitôt sur la file
périmée. La projection se redépose donc après chaque notification.

Et le cerveau **dit qui il attend** quand il ne publie rien : `⌛ le cerveau
attend PERSO_250418 (au joueur P_03)`. Neuf fois sur dix c'est normal — un
joueur réfléchit — mais « rien ne se passe » sans explication est précisément ce
qui a coûté le plus de temps depuis le début.

### Une carte termine le tour

La règle du jeu depuis toujours : `validerCarteCombat` enchaîne sur
`finDeTourCombat`. Le cerveau ne le faisait pas, et ça se voyait de deux façons
à la table — le tour ne se finissait pas après l'attaque, et **on pouvait lancer
la même carte plusieurs fois de suite**.

La clôture règle les deux d'un coup : le lanceur quitte la tête de file, donc une
seconde carte est refusée d'elle-même (« c'est au tour de X »). Il n'y a pas de
compteur à tenir, juste une règle à dire.

Deux conséquences qu'il fallait suivre. **Un refus n'est pas une fin** : le
« fin de tour » qu'un joueur envoie juste après son attaque arrive trop tard,
il est refusé — et la boucle s'arrêtait dessus, sans faire jouer les créatures
qui suivaient. Mais **un refus qui revient est un mur** : si l'intention n'a pas
pu être refermée (un dépôt sans `refuser`, une écriture perdue), on repasserait
dessus indéfiniment. La boucle continue sur un refus, et s'arrête franchement
sur le même refus deux fois.

### La carte d'une créature passe par l'extracteur du jeu

Les créatures lançaient une carte **vide** : elles marchaient, « renonçaient »,
et on ne voyait ni animation ni dégât. La cause tenait à un champ qui n'existe
pas — je lisais `data.attaques`, alors que la Forge écrit `Composants.actions`,
et qu'il faut **sept cents lignes d'extraction** pour en tirer des attaques, des
altérations, une zone, un bond.

Réécrire cet extracteur en pur, ce serait le dupliquer, donc le laisser dériver.
On lui ouvre une porte : `demarrerCiblage(idCarte, { extraire: true, idLanceur })`
fait tout le travail et rend la carte **sans toucher à l'écran ni au ciblage**.
Le point de coupe est net — juste après la construction de la carte, avant la
première ligne d'interface.

Quatre références au panneau gauche devenaient un obstacle (« qui lance ? ») :
elles passent par un `persoLanceur` résolu une fois, nommé par l'appelant ou lu
dans le panneau comme avant.

Et parce que **le cerveau est synchrone** alors que l'extraction ne l'est pas,
les cartes des créatures sont lues **à l'avance**, à l'ouverture du combat et de
chaque manche, puis rangées. Ce n'est pas une optimisation : c'est la seule façon
de lui donner une carte complète sans dupliquer l'extracteur. Et c'est cohérent
avec les règles — la technique d'une créature est choisie pendant la préparation
et ne change plus pendant la manche.

### Le nouveau régime est le régime

Il était éteint par défaut le temps de l'essayer ; il ne l'est plus. Et **un
échec ne rebascule plus sur l'ancien** : une version intermédiaire le faisait
« pour ne pas laisser la table sans rien », mais l'ancien régime est cassé, et le
rendre à la table sans prévenir au milieu d'une rencontre, c'est offrir une
soirée de bugs à la place d'un message clair.

Un combat qui ne peut pas s'ouvrir **s'arrête**, franchement, et le dit à
l'écran. Mieux vaut un combat qui refuse de commencer qu'un combat qui commence
mal. Perdre la réclamation d'ouverture n'est pas un échec, en revanche : c'est
un autre poste qui tient le cerveau, et on le suit.

### Deux coutures assumées

Elles sont écrites dans le code, à l'endroit exact où elles se trouvent :

- **L'enrichissement par l'équipement** reste côté client. Il ne dépend que de
  la fiche du joueur qui joue sa propre carte, un seul poste l'exécute, il ne
  peut donc pas diverger — mais il a sa place dans le noyau.
- **La dissipation de la Confusion** (bande 41-50) n'est pas encore portée par
  une intention. Plutôt que d'écrire à moitié — retirer l'état de la fiche mais
  pas de l'état du combat, donc le voir revenir au rafraîchissement suivant —,
  on ne dissipe pas : la Confusion tient un tour de plus. Une différence petite,
  bornée et visible, là où l'écriture à moitié serait une divergence entre les
  écrans.

**Un tour appartient à UN SEUL poste, et c'est le journal qui tranche.** Quatrième
trace : P_03 prend le verrou de `MONSTRE_13sb8te`, le joue, publie l'événement 1
— et l'événement 2 arrive « de P_01 », la même carte sur la même cible. L'autre
poste a joué le tour **sans avoir le verrou**. Un verrou est une pièce à part :
un appareil dont la page n'a pas été rechargée, une écriture bousculée, un
plateau désynchronisé peuvent le prendre en défaut. Deux réponses.

*La dernière ligne.* Il existe un point de passage obligé, où une seule
transaction fait déjà autorité : la réservation des numéros du journal. On y
inscrit désormais **à qui appartient le tour** (acteur + manche, trente entrées
de mémoire). Un second poste qui tente de publier le même tour n'obtient pas de
numéros, et son récit ne part jamais — quel que soit l'état du verrou, quelle que
soit la version d'en face. Le ménage de fin de combat libère les tours avec le
reste. Chapitres 7 et 8 de `journal_firestore.mjs`.

*La passerelle de version.* Le verrou avait déménagé dans son propre document
sans passerelle : un poste resté sur l'ancienne version écrivait toujours dans
celui de la partie, et **les deux verrous ne se voyaient pas**. Il est maintenant
lu et écrit **aux deux emplacements dans la même transaction**, tant qu'un
appareil peut être en retard d'une version.

*Et pour le voir.* `window.VERSION_IVALIS` (dans `trace_combat.js`, à monter avec
les `?v=` d'`index.html`) voyage avec chaque événement publié : la trace affiche
`📥 2 carte M1 [de P_01 v24]`. Une ligne suffit alors à repérer l'appareil qui
n'a pas rechargé.

**La trace du combat.** `trace_combat.js` est chargé avant tout le reste et
écrit dans la console une ligne par chose qui arrive : événement publié, reçu,
retenu par le OK, rejoué, fin de tour, verrou de l'IA — et surtout **chaque
changement de points de vie, avec sa cause** (`[direct]`, `[rejeu]`,
`[calcul IA]`, `[base]`, `[base rendue]`, `[écran retenu]`). Chaque événement reçu ou
rejoué porte **le poste qui l'a publié** (`[de iPad-Ben]`) : c'est ce qui permet
de voir en une ligne que deux appareils ont joué le même tour. C'est le seul moyen de voir
un dégât appliqué deux fois : la même cible, le même nombre, deux lignes. En
jeu : `effacerTrace()` avant de reproduire, `copierTrace()` après. Elle ne garde
que les 500 dernières lignes et se coupe avec `TRACE_COMBAT_ACTIVE = false`.

**La fenêtre sombre se pose dès le début du tour**, ennemi comme allié, sans
attendre le moindre événement. Le tour d'un autre ne nous appartient pas : on ne
doit ni le voir se préparer, ni voir des points de vie bouger avant l'animation.
Elle se lève quand le tour se rejoue — et à ce moment-là seulement.

**Ce qui est déjà montré ne recule pas, ce qui ne l'est pas encore n'avance
pas.** Les points de vie voyagent dans la fiche du combattant, pas dans le
journal : ils arrivent donc chez tout le monde dès que l'auteur a tranché,
c'est-à-dire AVANT que l'écran n'ait rejoué le tour. On voyait la vie d'un héros
se retirer derrière la fenêtre sombre, plusieurs secondes avant le coup qui la
lui prend. Même principe que pour la case d'un pion : un combattant qu'un
événement en attente NOMME garde à l'affichage ses valeurs d'avant, et les deux
se rejoignent dès que le tour est rejoué ici.

**Le spectacle appartient à la relecture.** Faire jouer une créature, c'est la
faire viser : le moteur allume les anneaux de ciblage, pose l'emprise de la
zone, la fait tourner, la montre un instant, puis valide. Tout cela est du
CALCUL — mais ça se voyait, et ça se voyait AVANT que le tour ne soit rejoué.
Sur le poste qui fait tourner l'IA, on assistait donc deux fois au même tour :
d'abord la créature qui vise en coulisses, puis l'animation pour de vrai.
Pendant le calcul, les tracés de ciblage se taisent (`CALCUL_IA_SILENCIEUX`) et
les temps de pose tombent à zéro — personne ne les regarde. Même principe pour
les zones persistantes : elles sont écrites en base dès que la carte se résout
chez son auteur, et se dessinaient donc plusieurs secondes avant l'animation qui
les crée ; elles attendent maintenant que le journal soit à jour.

**La marche, et son petit bond.** Découper le trajet en un événement par
hexagone avait coûté l'animation : à la fin de chaque case on remettait la
transition à « none » et l'échelle à zéro, si bien que le pas suivant partait
sans transition — le pion sautait de case en case, tout bêtement. Pire, on
redessinait le plateau après chaque case, ce qui DÉTRUISAIT l'élément en train
d'être animé. Les réglages sont maintenant posés une fois, avec un reflow avant
le déplacement, et rien n'est remis à zéro entre deux pas : le pas suivant
enchaîne. Le journal ne marque plus non plus de temps de respiration entre deux
pas d'un même trajet — une marche ne s'arrête pas un tiers de seconde à chaque
case.

**Rien de ce qui DÉCIDE ne dépend de ce qui S'AFFICHE.** C'est la règle, et
c'est celle qui manquait. Un poste peut être en retard de plusieurs tours à
l'écran — sa fenêtre sombre attend un doigt qui ne vient pas — et rester
pourtant celui qui fait jouer les créatures : il calcule et fait avancer la
partie, tout seul, en arrière-plan. `combat_reseau_complet.mjs` joue désormais
TOUT le combat avec un poste MUET, qui ne touche pas une seule fois son écran, et
lui fait mener un round complet à lui seul pendant que les deux autres ont fermé
leur fenêtre de combat.

**Les verrous d'animation ne peuvent plus rester coincés.** Trois drapeaux disent
« une animation tourne » et suffisent, à eux seuls, à faire taire l'IA des
créatures et à empêcher tout redessin du plateau. Un seul resté levé — une
animation qui casse en chemin, un onglet iPad endormi en pleine marche, une
exception avant la ligne qui le rabaisse — et le combat se figeait POUR DE BON
sur ce poste : plus aucune créature ne jouait, le bouton de fin de tour restait
éteint chez les humains, et rien ne réveillait personne. On note maintenant
l'INSTANT où chaque drapeau se lève ; passé le temps qu'une telle animation peut
durer, il ne compte plus. Aucun autre fichier n'a à le savoir.

**La fenêtre sombre ne se pose que pour annoncer un tour.** Elle restait
autrefois là dès que ce n'était pas notre héros — c'est-à-dire presque tout le
temps —, et le moindre grain de sable ailleurs laissait un écran noir figé sur un
tour qui ne venait pas. Elle s'ouvre désormais pour présenter le combattant et sa
technique, se lève au toucher, et le reste du temps le plateau est visible. Un
plateau visible ne peut pas se bloquer.

**Un hexagone, un numéro.** Un trajet entier tenait au départ dans UN seul
événement, et c'était fragile de bout en bout : un poste qui le rejouait en
retard partait d'une case qui n'était plus la bonne, une animation coupée en son
milieu laissait le pion nulle part, et rien ne disait où il en était. Chaque
**pas** est maintenant son propre numéro, avec sa case de départ ET sa case
d'arrivée — donc une position ABSOLUE : le rejouer deux fois donne le même
résultat, et un poste qui reprend au milieu d'un trajet reprend au bon hexagone.
Les pas partent dans le journal AVANT que la case d'arrivée ne soit écrite sur le
plateau, si bien que personne ne peut voir le pion arrivé sans avoir de quoi l'y
amener à pied. Le lecteur les joue un par un et n'entame jamais le suivant avant
la fin du précédent (`deplacement_journal.mjs`).

**Où est le pion, vraiment ?** Deux choses différentes, et c'est tout le point :
`TOKENS_VTT_DATA` porte la VÉRITÉ DE LA BASE — c'est elle que lisent les portées,
les cases occupées, le calcul de chemin ; l'ÉCRAN, lui, garde le pion là où il
est tant que le journal ne l'a pas fait marcher ici. L'ancienne version rangeait
la position PROTÉGÉE dans `TOKENS_VTT_DATA` : la case d'arrivée n'était alors
notée nulle part, et le pion revenait à son point de départ sitôt le trajet
rejoué, avant de resauter en avant à la notification suivante. C'était ça, le
pion qui « se déplace n'importe où ». La position d'écran se lit désormais sur
l'élément lui-même (`data-q` / `data-r`), et le seul redessin autorisé passe par
`redessinerPions()`, qui applique la protection — appeler `appliquerTokensVTT`
avec les cases brutes reposait chaque pion là où la base le croyait.

**La liste des pions retenus ne se tient plus à la main** : elle se DÉDUIT des
événements reçus et pas encore rejoués. Une liste tenue à la main finit toujours
par mentir — on oublie d'y inscrire un pion, ou de l'en retirer.

**Le journal se vide à la fin du combat** (victoire) et à la réinitialisation,
documents et compteur dans la même opération : sans quoi la rencontre suivante
démarrerait avec des centaines de numéros derrière elle, et un poste qui rejoint
rejouerait une bataille qui n'existe plus.

Cinq pièges refermés en chemin, tous vérifiés par `sequence_tour.mjs` :

- **Le rejeu qui efface ce que la base a dit entre-temps.** Le plus gros. Le
  moteur écrit le résultat dans la fiche locale du combattant ; un poste qui
  rejoue en retard y écrivait une valeur du PASSÉ — d'après l'attaque, mais
  d'avant la brûlure et la régénération qui ont suivi — et il y restait jusqu'à
  ce que la fiche rebouge. D'où des points de vie qui ne concordaient pas d'un
  écran à l'autre pendant plusieurs tours. L'événement sert désormais de MOT DE
  PASSE : si la fiche locale est encore exactement au point de départ qu'il
  annonce, la base n'a pas appliqué la suite et le rejeu a le droit d'écrire ;
  sinon la base est passée devant, l'animation se joue pour l'œil et le
  combattant retrouve ensuite la dernière parole de la base (`VERITE_BASE`,
  notée par `persoDocVersFront`, seul passage obligé de tout ce que la base
  raconte d'un combattant). Une chaîne d'événements du même tour se recolle
  d'elle-même : ce que le rejeu d'un événement écrit est, par construction, le
  point de départ du suivant.
- **Les deux coups de la même carte.** Une carte peut frapper deux fois la même
  cible ; le moteur retranche alors le second coup de ce que le premier vient
  d'écrire. La valeur d'avant, servie à chaque demande, cassait cette chaîne :
  les deux coups repartaient du même chiffre, seul le dernier comptait, et le
  spectateur voyait moitié moins de dégâts que l'auteur. Elle n'est plus servie
  qu'à la PREMIÈRE demande pour un combattant et un champ donnés.

- **La relecture qui frappe deux fois.** Le moteur applique les dégâts en
  retranchant ce qu'il lit ; une relecture démarre forcément après que l'auteur
  a écrit son résultat. Chaque événement porte donc les points de vie et le
  bouclier **d'avant** des seuls combattants qu'il nomme. Rien n'est réécrit
  dans les combattants : ce que la base a livré entre-temps sur d'autres — le
  tic d'une brûlure, l'énergie dépensée ailleurs — reste intact. Et pendant une
  relecture, personne n'est l'auteur : le moteur ne réécrit rien en base et ne
  redéclenche aucun sous-effet, qui sont déjà des événements à part entière.
- **Les animations derrière la fenêtre.** Un poste qui regarde ignore les
  `Action_*` de la partie : il ne connaîtra ce tour que par le journal. Une
  seule exception, chez le poste qui CALCULE : l'animation de sa carte, qui
  n'est pas une animation mais le moteur de résolution lui-même.
- **Le trajet à l'envers.** Une relecture démarre longtemps après le
  déplacement : le pion est déjà arrivé, et la marche repartait de sa case
  d'arrivée. La case de DÉPART voyage maintenant avec le trajet, et le pion y
  est reposé avant de se mettre en marche (même chose pour le bond, la poussée
  et la traction).

## La suppression du panneau latéral gauche

Le panneau qui occupait le bord gauche de l'écran de combat a été supprimé en
entier : sa mécanique d'ouverture, son contenu, et surtout **sa visionneuse**.

Il portait le nom et le portrait d'un combattant, ses deux jauges et son deck.
Cliquer sur un portrait de la piste d'initiative ou sur un pion du plateau y
installait ce combattant-là, créature comprise — et pour cela
`afficherDansPanneauGauche` **remplaçait `COMBAT_PERSOS_JOUEUR` par [lui]**, en
mettant la vraie liste de côté dans `COMBAT_PERSOS_JOUEUR_BACKUP`.

C'était une visionneuse qui se faisait passer pour une autorité, et elle a coûté
**trois défauts distincts, signalés trois fois en partie** : le bouton de fin de
tour éteint, la carte qui refusait de se lancer, et le combat qu'on ne pouvait
plus démarrer. À chaque fois, du code demandait « qui joue ? » ou « à qui est
cette carte ? » à un affichage.

Ce que le panneau montrait vit ailleurs depuis : les jauges et le nom sur le
bouton de fin de tour, les états sur leur piste à sa gauche, le deck sous la
lanière de cuir, et le combattant qui joue dans l'encart de tour.

Trois retouches de fond accompagnent la suppression, parce que trois gardes
posées CONTRE la visionneuse s'appuyaient sur elle sans qu'on l'ait vu :

- **`herosDuPoste()` n'a plus de repli.** Le `|| miens[0]` existait pour avoir
  quelque chose à afficher quand la liste avait été remplacée par [une créature].
  Sans panneau, ce repli montrerait la vie d'un gnoll au joueur comme si c'était
  la sienne. Aucun héros, aucune réponse — le bloc s'efface.
- **`herosPourCarte()` rend le propriétaire de la carte, même quand ce n'est pas
  un des miens.** Son repli rendait « le combattant affiché » : quand la
  visionneuse montrait la créature dont on venait d'ouvrir la technique, il
  tombait juste par accident. Le panneau parti, la technique d'un gnoll
  redevenait choisissable. Le repli ne sert plus qu'au cas qu'il visait : une
  carte dont le cache ne connaît pas encore le propriétaire.
- **`combattantDuPanneau()` s'appelle `combattantCourant()`.** Elle ne répondait
  déjà plus sur un panneau.

Deux bancs changent de nom avec leur sujet :

```sh
node pas_de_visionneuse.mjs   # (ex panneau_visionneuse) prouvait que le moteur
                              # savait se défendre contre elle ; prouve maintenant
                              # qu'elle n'existe plus, et qu'un clic sur le
                              # portrait d'un ennemi ne change rien
node compteurs_combattant.mjs # (ex jauges_panneau) mesurait la largeur de deux
                              # barres ; mesure maintenant les globales
                              # COMBAT_PV_* / COMBAT_FATIGUE_* que ces deux
                              # fonctions de jauge tiennent à jour, et que tout
                              # le moteur lit
```

## Le chargement sur iPad, et le sceau qui le couvre

« Sur iPad et que sur iPad, au moment où je rentre le mot de passe pour charger
une partie, ça met toujours au moins une minute avant de charger la page du
jeu ; sur PC c'est instantané. »

Trois causes, et elles s'additionnaient.

**Le transport de Firestore.** Le client parle par défaut en WebChannel, un flux
permanent. Quand ce flux ne peut pas s'établir — Safari sur iOS, un réseau
mobile, un routeur qui coupe les connexions longues — il **ne renonce pas tout
de suite** : il attend l'expiration du délai avant de retomber sur le long
polling, qui, lui, passe partout. Cette attente-là, c'est la minute, et elle ne
se voit pas sur PC où le flux s'établit du premier coup.
`experimentalAutoDetectLongPolling` inverse l'ordre : le client SONDE la
connexion et bascule tout de suite sur le transport qui marche. C'est ce que
Firebase a fini par adopter par défaut dans les versions suivantes du SDK.

**La playlist, en boucle.** Le repli de la musique tenait en une ligne : si
`play()` est refusé, on passe au titre suivant. Aucun compteur, et la file se
remplit toute seule quand elle se vide — un refus enchaînait donc les titres
indéfiniment, et chaque essai appelle `load()`, qui va **chercher** le fichier.
Mesuré dans un navigateur où la lecture ne peut pas aboutir : **2443 requêtes
audio en neuf secondes**. Sur iOS, `play()` est refusé dès que le navigateur ne
reconnaît pas de geste de l'utilisateur — et ce refus tombe pile au clic qui
fait entrer dans le jeu. La salve partait donc en même temps que la connexion à
la base et les images de la table. Après correction : 13.

**Le fichier de configuration n'était pas versionné.** Les scripts de la page
portent un numéro depuis toujours, mais pas ce qu'ILS importent : un module
chargé par `import` est rangé sous son URL. Une tablette qui a déjà ouvert le
jeu aurait continué de servir l'ancien `firebase-config.js` — le réglage
ci-dessus ne serait jamais arrivé sur l'appareil pour lequel il a été écrit.

**Et le reste du temps, on le déplace.** Il reste, sur une tablette, une
trentaine d'images à décoder dont une carte de 2400 pixels de large. On ne peut
pas les rendre gratuites ; on peut les décoder ailleurs que devant un joueur qui
attend. Le **sceau d'Ivalis** — un écran noir au logo centré, cinq secondes en
fondu, entre le clic d'accueil et l'écran de sélection du joueur — est le seul
moment du lancement où personne n'attend rien. Les images y sont tirées, et la
table des effets y trouve sa seconde chance si son premier tirage a échoué.

Le bestiaire, lui, **n'est pas** préchargé : sa lecture amorce les gabarits
manquants, donc elle écrit. Trois postes qui démarrent ensemble déclencheraient
trois salves d'écritures à chaque lancement, pour un besoin qui ne se présente
qu'au combat.

Enfin, trois jalons chronométrés s'affichent dans la console — mot de passe
vérifié, table de jeu dessinée, premières fiches reçues. Si la minute revient,
ils disent où elle passe sans qu'on ait à brancher l'iPad sur un ordinateur.

```sh
node ecran_chargement.mjs   # le transport, le sceau, le préchargement, la playlist
```

## L'outil de réglage a fait son travail, et il est parti

La boîte de réglage du bloc du héros (`reglages_hud.js`) est supprimée : ses
flèches, sa poignée, sa mémoire en `localStorage`, son bouton « Figer » et son
extracteur de code. Les nombres qu'elle a servi à trouver sont arrêtés.

Ce qui reste vit dans `hud_disposition.js` — 383 lignes au lieu de 739 — et n'a
rien de provisoire : **la mise à l'échelle**. Le bandeau du bouton de fin de
tour ne fait pas la même largeur partout (`style.css` le passe de 450 à 380 px
sur tablette), et toutes les mesures du bloc sont des pixels. Sans ces trois
fonctions, le bloc serait juste sur un écran et faux sur tous les autres.

## Marcher en deux fois ne coûte pas moins cher que d'une traite

Signalé en partie : « quand je me déplace et que ensuite je refais un
déplacement, il ne prend pas en compte le déplacement déjà effectué pour le
calcul du coût suivant ».

Le barème monte avec la distance — 2 ⚡ pour les trois premières cases, 4
jusqu'à la sixième, 6 ensuite — et c'est ce qui rend une longue course
épuisante. Mais un personnage peut repartir tant qu'il n'a pas lancé sa carte,
et le compteur repartait de zéro à chaque reprise : six cases en deux fois
revenaient à 12 ⚡ au lieu de 18. Il suffisait de valider trois fois pour
marcher au tarif du débutant toute la partie.

**Le compteur avait existé.** Il a disparu avec l'ancien moteur de déplacement,
lors de la grande suppression : il vivait dans la branche morte. Plus rien
n'écrivait ni `pasParcourus` ni sa copie locale, les deux valaient donc zéro
pour toujours. Le banc, lui, restait vert — il posait ce compteur **à la main**
pour mesurer le barème, et ne vérifiait nulle part que la production le posait
encore. C'est la leçon la plus coûteuse de ce commit : un banc qui simule
l'étape qu'il devrait surveiller ne surveille rien.

Le compteur vit maintenant **en tête de la file du cerveau**, comme avant, mais
du bon côté de la frontière :

- il est **tenu par l'étape**, pas par le cerveau — le poste qui écrit et celui
  qui rejoue le journal arrivent au même nombre, avec la même fonction
  (`compterPasMarche`, écrite une fois et appelée des deux côtés) ;
- il **meurt avec le tour** : l'entrée de file disparaît, donc il n'y a aucune
  remise à zéro à écrire, donc aucune à oublier ;
- une **poussée, une traction, un bond** ne le font pas avancer (on a été
  déplacé, on n'a pas marché), ni la **fuite d'une Peur** (elle déplace la
  cible, qui n'est pas en tête de file) ;
- il **redescend par le pont** jusqu'à l'écran, pour que le prix annoncé soit
  celui qui sera pris.

## Une croix rouge pour sortir du ciblage

« Quand on lance une compétence et que ça se met en mode ciblage, on ne peut
plus faire de déplacement. » C'était vrai : le seul renoncement offert était le
bouton « ANNULER » posé à côté de « RÉSOUDRE », et celui-là n'apparaît qu'une
fois une cible choisie. Tant qu'on n'avait visé personne, il n'y avait aucune
sortie, sauf finir son tour pour de bon.

Une croix rouge apparaît donc sous le pion du **lanceur** dès que le ciblage
s'ouvre : même dessin, même place que celle du déplacement. Les deux ne
s'affichent jamais ensemble — deux croix identiques côte à côte, on ne saurait
plus laquelle appuie sur quoi.

Deux pièges, tous deux tenus par le banc : le pion tout entier est une boîte de
clic qui envoie vers `ajouterCibleCiblage` (sans `stopPropagation`, appuyer sur
la croix se viserait soi-même), et `VTT_CIBLAGE_CLICK` court en phase de
**capture**, avant tout le monde, en arrêtant net tout clic tombé dans le
plateau — la croix y est, il lui faut donc une exception nommée.

## On tire sur la lanière, et le volet descend

Le volet des compétences remontait ENTIÈREMENT hors champ : rien ne disait plus
qu'il existait, et le seul moyen de le rappeler était le petit bouton rond du
bandeau. La pointe de la lanière de cuir pend maintenant en haut de l'écran, et
c'est elle qu'on attrape — le geste que l'objet appelle. Les deux coexistent :
l'un se trouve du regard, l'autre se connaît.

**Combien remonter ne peut pas s'écrire en dur.** La lanière n'a qu'une largeur
écrite ; sa hauteur suit ses proportions, et un chiffre serait faux le jour où
l'image change. Elle est donc mesurée à l'écran, et le décalage posé en variable
CSS — parce que c'est une *animation* qui s'en sert, avec ses rebonds, et qu'une
animation ne se calcule pas en JavaScript sans perdre justement ces rebonds. Le
`-115%` d'origine reste écrit derrière comme secours : un moteur qui ne saurait
pas lire une variable dans une image-clé retrouve l'ancien repli complet, pas un
volet coincé à mi-hauteur.

Et la lanière ne prend les clics que **repliée** : déployée, elle passe au-dessus
de la première bannière et lui volerait son clic.

## Le bandeau rouge ne sort qu'en mode développeur

Le rapporteur d'erreurs existe parce que le jeu se joue sur iPad, où il n'y a
aucune console : une erreur au chargement d'un module y est invisible. Mais à
une table de jeu, un bandeau rouge en travers de l'écran, c'est le jeu qui a
l'air cassé — et la plupart de ce qu'il rapporte est sans conséquence pour la
partie en cours.

**Il écoute toujours**, en revanche, et c'est tout le sujet : les pannes qu'on
cherche arrivent au chargement, bien avant qu'on pense à cocher quoi que ce
soit. Un rapporteur qui ne commencerait à écouter qu'une fois coché ne servirait
à rien. Les erreurs sont donc gardées de côté, et cocher le mode développeur les
fait apparaître d'un coup, celles d'avant comprises.

```sh
node bandeau_erreurs.mjs    # il se tait, il retient, et il déverse quand on coche
```

## Un seul état qui ronge par technique de créature

Brûlé, Glacé, Électrifié, Empoisonnement : ce sont quatre façons de dire la même
chose — un effet qui s'installe sur la cible et la grignote tour après tour. Les
empiler ne rend pas la technique plus dangereuse, seulement plus confuse, et
dépense tout le budget de la carte à dire quatre fois la même phrase.

La règle existait déjà pour les trois premiers ; **l'empoisonnement y manquait**,
et se retrouvait donc en plus de n'importe lequel des autres. Mesuré sur 5520
cartes réelles : **325 cartes, soit 5,89 %**, cumulaient deux de ces états —
« Attaque Magique×13 + Zone×6 + Persistance terrain + Électrifié×2 +
Empoisonnement×2 ». Elles ont disparu.

La règle porte maintenant sur tous les rôles, pas seulement sur les
modificateurs : la question « en ai-je déjà un ? » ne dépend pas de la place que
l'effet occupe sur la carte.

## Le ménage des images abandonnées

Chaque objet du jeu est dessiné, et chaque dessin est hébergé sur Cloudinary.
Un objet lâché, écrasé par un meilleur, ou qu'aucun héros n'a voulu au partage,
s'en va de la base — mais son image y restait pour toujours. Même chose pour
l'avatar habillé, redessiné à **chaque** changement d'armure. Et un personnage
effacé n'emportait que son portrait et son pion : son avatar habillé et les
dessins des trois objets qu'il portait restaient derrière lui.

Cinq fuites, une seule porte de sortie : `oublierImages`.

**On ne supprime jamais une image encore utilisée**, et c'est toute la
difficulté. Une URL peut être portée par plus d'un endroit à la fois : une arme
à deux mains occupe les DEUX mains avec le même dessin, un objet du butin est à
la fois dans le lot d'un héros et à l'écran, un objet resté en réserve attend la
rencontre suivante. Effacer l'un, c'est laisser un carré vide ailleurs — un
défaut visible, là où une image orpheline ne se voit pas. En cas de doute, on
garde : le ménage manqué se rattrape, pas l'image effacée.

Deux pièges que le banc a fait remonter, et qu'aucune relecture n'aurait vus :

- **Le garde-fou se retournait contre la suppression d'un personnage.** Au
  moment du ménage, le héros est encore dans la liste en mémoire — elle n'est
  nettoyée qu'à l'étape suivante — et ses propres images se protégeaient donc
  elles-mêmes. D'où `saufPersonnage`.
- **La lecture de l'identifiant Cloudinary était fausse depuis toujours.** Elle
  ne reconnaissait une transformation qu'à sa VIRGULE : `q_auto,f_auto` était
  bien écarté, mais `q_auto` seul se retrouvait dans le chemin, et l'identifiant
  devenait « q_auto/mon_image ». La suppression ne trouvait alors rien à
  effacer, en silence. Ça ne s'était jamais vu parce que le jeu écrit toujours
  ses URL avec les deux transformations à la fois — le ménage, lui, compare des
  URL venues d'un peu partout. Corrigée en ne retirant que les segments de
  TÊTE : une URL Cloudinary s'écrit `/upload/<transformations>/<version>/<id>`,
  et les transformations ne viennent jamais après. Un filtre appliqué à tous les
  segments mangeait `avatar_habille.png`, qui a exactement la forme d'une
  transformation.

```sh
node menage_images.mjs      # les cinq chemins qui abandonnent une image
node suppression_perso.mjs  # effacer un héros emporte TOUTES ses images
```

## Les créatures bondissent-elles comme les héros ?

Question de Nico : « les ennemis, quand ils se déplacent, ont-ils aussi
l'animation de saut comme les joueurs ? »

**Oui — mesuré, pas déduit, et rien n'a eu besoin d'être ajouté.** Les deux
passent par la même `jouerAnimationPas`, qui grossit l'image du pion de 12 % à
chaque case. Profil relevé dans le navigateur, image par image :

```
héros    : 1.00 1.04 1.07 1.09 1.11 1.12 1.12 1.12 1.12 1.10 1.06 1.03 1.01 1.00
créature : 1.02 1.06 1.09 1.11 1.12 1.12 1.12 1.12 1.12 1.08 1.05 1.02 1.01 1.00
```

**Mais la question méritait un banc**, parce que la réponse ne se lisait pas
dans le code : l'animation agit sur `.token-img-main`, et les pions de créature
sont construits par une AUTRE branche d'`appliquerTokensVTT` que ceux des
joueurs — celle qui pose l'image commune des ennemis à la place du portrait.
Une branche qui aurait oublié cette classe, ou l'aurait nommée autrement, et la
créature glisserait sans bondir pendant que les héros sautillent. Aucun test de
logique ne l'aurait vu.

```sh
node saut_deplacement.mjs   # le héros bondit, la créature bondit autant
```

Le banc construit de VRAIS pions avec le VRAI code, lance un pas sur chacun, et
lit l'échelle CALCULÉE par le navigateur pendant l'animation — pas le style
écrit, qui dirait « scale(1.12) » même si rien ne bougeait à l'écran.

⚠️ Un piège rencontré en l'écrivant, noté ici parce qu'il se reproduira : un
pion tire son image de **son entrée dans `TOKENS_VTT_DATA`** (`data.url`), pas
de la fiche du personnage. Sans elle, l'image part sur `src="undefined"`, son
`onerror` la passe en `display:none` — et une image cachée n'a pas d'échelle
calculée. Le banc a d'abord annoncé que le héros ne bondissait pas : il ne
bondissait pas parce qu'il n'était pas là.

Le reste de la chaîne est tenu ailleurs : `cerveau_combat.mjs` vérifie qu'un
tour de créature émet bien une étape « pas » par case, et `pont_combat.mjs`
qu'une étape « pas » appelle l'animation quel que soit le pion.

## Une seule ligne pour la portée, et l'arme ne prête rien aux mains nues

**Deux nombres pour une seule chose.** La carte affichait la portée à deux
endroits : sa ligne « Distance », gravée par la Forge le jour de sa création, et
une ligne bleue ajoutée au-dessus — « ◆ Portée : 4 cases » — qui annonçait la
portée vraie, arme comprise. Le joueur choisissait laquelle croire.

Il n'y en a plus qu'une. La ligne existante est **réécrite** avec la portée
réelle, en gardant sa formulation mot pour mot (seul le nombre change) et en
disant ce que l'arme y ajoute. Et quand la carte n'a pas de ligne de Distance
alors qu'elle porte loin — c'est l'arme qui le fait — la ligne est **ajoutée**,
par la même fabrique de ligne que les vraies : même puce, mêmes couleurs, même
taille, et la formulation prise dans la base plutôt qu'écrite en dur.

La règle vit dans `moteur_effets.js` (`distanceAAfficher`, `texteDistanceReelle`,
`gabaritTexteDistance`) et sert aux **deux** lecteurs : la carte en grand et
l'encart de tour. Deux écrans à un mètre l'un de l'autre qui annoncent deux
portées différentes, c'est pire que pas de portée du tout.

**L'arme ne prête RIEN aux techniques « Sans arme / Arme rp ».** Une technique de
cette catégorie se joue à mains nues ou à la dague de ceinture, quelle que soit
l'arme équipée — c'est tout son intérêt, et c'est pour ça qu'elle reste jouable
quand les autres sont bloquées. Elle héritait pourtant de tout : le +1 de portée
de l'arc (elle devenait un tir, et encaissait au passage le malus de tir à bout
portant — un coup de coude qui porte à deux cases et perd trente pour cent au
contact), les dégâts plats de l'épée, et jusqu'à l'état que le gourdin inflige
en frappant.

La règle vit dans `objets.js`, qui est le seul module à savoir ce qu'est une
**arme tenue en main** — par opposition à une bague, un bouclier ou une armure :

- `objetsPourLaCarte(perso, armeDeLaCarte)` — les objets dont la carte profite ;
- `bonusEquipPourCarte(perso, cle, armeDeLaCarte)` — le total de `bonusEquip`,
  amputé de ce que les armes en main apportent quand la carte ne s'en sert pas.
  On **soustrait** plutôt que de recalculer : `bonusEquip` additionne aussi les
  bonus portés par les états (élan d'initiative, bénédictions), et ceux-là ne
  doivent jamais être perdus en chemin ;
- `etatsEquipementPourCarte(perso, armeDeLaCarte)` — l'étourdissement du
  gourdin, mais seulement pour qui s'en sert.

Ce qui reste, donc : l'armure, le bouclier, **les bagues** et les états du
personnage. Une bague n'est pas l'arme dont on ne se sert pas.

⚠️ La catégorie d'arme doit **voyager avec l'état de ciblage**
(`ETAT_CIBLAGE.armeDeLaCarte`) : au moment de la résolution, il n'y a plus de
`dataCarte` sous la main, et c'est pourtant là que l'équipement enrichit la
carte. C'est exactement le même piège que le coût en énergie, une section plus
bas.

```sh
node cout_et_tir.mjs        # une seule ligne de portée, et le coup de coude reste au contact
```

Le banc joue trois cartes sur un héros qui porte **de vrais objets** — un arc
(+1 portée, +3 dégâts, étourdissement) et une bague (+2 dégâts) — et non un
`bonusEquip` bouchonné : la règle ne se vérifie qu'avec des objets qu'on peut
tenir. Une carte au contact (qui gagne sa ligne de portée), une à distance (dont
la ligne passe de 3 à 4 hexagones), et une « Sans arme / Arme rp » qui n'en
gagne aucune, reste à une case, prend 10 + 2 de dégâts au lieu de 10 + 3 + 2, et
n'étourdit personne. La chaîne entière est jouée jusqu'à ce que le cerveau
reçoit, parce que c'est le seul chiffre qui compte vraiment.

Il compare aussi la ligne de portée ajoutée à une vraie ligne d'effet **sur le
rendu** — couleur, taille, graisse — parce que « le même format » ne se vérifie
pas en relisant deux feuilles de style.

## Le mot de passe d'une partie était relu sur le réseau

« Des fois, sur iPad uniquement, j'ai un temps de chargement très long quand je
fais charger une partie et qu'il vérifie le mot de passe. »

Vérifier un mot de passe, c'est comparer deux chaînes. Mais la fonction allait
d'abord **redemander à Firestore le document de la partie** — alors que ce
document était déjà là : `ecouterPartiesEnCours` écoute la collection depuis
l'ouverture de la page, bien avant que le joueur tape quoi que ce soit, et
chaque document livré par cette écoute porte TOUS ses champs, mot de passe
compris. On n'en gardait que le nom et l'identifiant, et on jetait le reste pour
aller le rechercher au moment précis où quelqu'un attend.

Et un `getDoc` sur un document déjà connu n'est pas gratuit : il part quand même
au serveur — il ne se rabat sur le cache local que hors ligne. Sur une connexion
qui se dégrade, il attend. C'est là que passait le temps.

Le mot de passe est donc retenu au passage, dans une table qui ne vit qu'en
mémoire et qui n'est pas posée sur `window`. L'écoute étant permanente, un mot
de passe changé depuis un autre poste arrive de lui-même. Le `getDoc` reste en
filet pour le cas où l'écoute n'a rien livré (première ouverture, réseau coupé
au démarrage) — mais avec une limite de patience : au-delà de huit secondes, on
rend la main au joueur en lui disant que la base ne répond pas, au lieu de le
laisser devant « Vérification... ». Et surtout pas « mot de passe incorrect »,
qui serait un mensonge coûteux.

```sh
node mot_de_passe_partie.mjs   # vérifié en mémoire, et jamais figé
```

Le banc sert la vraie page devant un Firestore de papier dont le `getDoc` est
**compté et lent à dessein** (une seconde et demie) : si quelqu'un remet un
aller-retour réseau sur ce chemin, l'écran met une seconde et demie à s'ouvrir
au lieu de quarante millisecondes, et le contrôle tombe. Mesuré avant/après sur
le même banc : **1523 ms → 39 ms**.

## La mise à jour qui n'oblige plus à réinstaller l'application

Sur l'iPad, chaque livraison demandait à Nico de supprimer l'icône de l'écran
d'accueil et de réinstaller le jeu — puis de retaper ses cinq clés d'API, que la
désinstallation emportait avec le stockage du site.

**La cause tient en une phrase :** tous les fichiers du jeu portent un `?v=N`
qu'on monte à chaque livraison, et se rafraîchissent donc tout seuls — tous sauf
`index.html`, qui n'a pas de `?v=` parce qu'il EST l'adresse. Tant que
l'appareil sert son ancienne copie de `index.html`, il lit les anciens numéros
et charge l'ancien jeu en entier. Une webapp d'écran d'accueil a en plus son
propre cache, séparé de Safari, que relancer par l'icône ne bouscule pas. Et le
jeu est servi par GitHub Pages, qui ne laisse pas régler les en-têtes de cache :
le remède ne pouvait être que dans le code.

`mise_a_jour.js` relit donc, au chargement, un `version.json` d'une ligne qu'on
interdit de mettre en cache (`no-store` **et** un paramètre unique — sur iOS
l'en-tête seul ne suffit pas toujours, une adresse jamais demandée, si). Si le
numéro ne correspond pas à celui de la page en train de tourner, la page est
périmée : elle se recharge sur une adresse que le cache ne connaît pas
(`index.html?maj=98`). L'adresse inconnue force le réseau, la page qui revient
est fraîche, ses `?v=` sont les nouveaux, et tout le jeu suit.

**Le localStorage n'est jamais touché** : les clés d'API, les volumes et le mode
développeur survivent. On ne perdait tout que parce qu'on supprimait l'icône.

Deux précautions qui comptent :

- **jamais de boucle** — si on a déjà rechargé POUR CETTE VERSION-LÀ et qu'on
  lit encore l'ancien numéro, c'est le serveur qui n'a pas suivi : on s'arrête
  et on le dit en console. C'est l'adresse elle-même qui sert de mémoire, rien
  n'est écrit nulle part ;
- **jamais en plein combat** — la vérification n'a lieu qu'au chargement de la
  page. Pas de contrôle en arrière-plan, pas de retour d'application qui
  recharge : une livraison pendant une partie ne coupera jamais un tour.

```sh
node mise_a_jour.mjs        # un rechargement, un seul, et les clés intactes
```

⚠️ **Le numéro vit à DEUX endroits** : `window.VERSION_IVALIS` (trace_combat.js)
et `version.json`. C'est en les comparant que le jeu sait qu'un appareil est
périmé ; les laisser diverger, c'est soit un rechargement qui ne vient jamais,
soit un appareil qui se recharge sans raison à chaque démarrage. Le banc les
compare et refuse le désaccord.

## La lanière pend plus bas, et le voile de la piste s'efface

Deux retouches d'écran, demandées sur l'iPad, mesurées au pixel.

**La pointe de la lanière** ne dépassait que de 26 px : sur une tablette, on ne
distinguait pas qu'il pendait quelque chose en haut de l'écran, et le geste — la
tirer pour ouvrir les compétences — ne venait à personne. Elle en laisse voir 72
(`window.POINTE_LANIERE_VISIBLE`, combat.js), ce qui reste bien moins qu'un quart
de sa longueur : on voit un bout de cuir, pas les bannières.

**Le voile sous la piste d'initiative** était un rectangle noir à 62 %, à coins
arrondis, creusé d'une ombre interne, doublé d'une tache radiale à 92 % de noir.
Sur l'iPad, ça se lisait comme une masse opaque coupée net — et les chiffres le
disaient : 5/255 sur blanc au plus sombre, 40 niveaux de gris entre deux pixels
voisins sous les portraits, **186** sur le côté, c'est-à-dire un bord franc.

Le bandeau est devenu un dégradé radial, comme l'ombre qu'il porte : il s'éteint
complètement avant le bord de sa boîte, dans toutes les directions — d'où une
boîte élargie de 110 px de chaque côté et descendue sous la piste, qui est la
place qu'il lui faut pour s'effacer au lieu de se couper. La tache, elle, est
passée de 92 % à 26 % de noir, et ses rayons sont désormais écrits (`50% 50%`) :
sans eux le dégradé prenait l'étendue par défaut — jusqu'au coin le plus
lointain — et se retrouvait encore à 30 % de noir en atteignant le bas de sa
boîte, ce qui faisait une coupure de 19 niveaux que personne n'avait vue.

Après : 130/255 au plus sombre, 7 niveaux de marche au pire en descendant, 3 sur
le côté, éteint en 43 px.

```sh
node volet_competences.mjs  # la pointe dépasse franchement, et c'est elle qu'on tire
node piste_initiative.mjs   # le voile est léger, diffus, et sans un seul bord
```

Le banc de la piste photographie deux traits d'un pixel — une colonne sous les
portraits, une ligne vers le vide à droite — après avoir effacé tout le reste de
l'écran de combat, et refuse : un voile trop sombre, la moindre marche, un
retour en arrière, ou une épaisseur qui s'étale au-delà de 60 px.

## Le style des paramètres, et le nom de la race

Deux demandes de Nico, deux écrans.

**Le butin rendait des objets photoréalistes** alors qu'un style est réglé une
fois pour toutes dans les paramètres (onglet Cerveau IA, instruction
`INST_76839` — le même texte qui habille les portraits de héros). La source
était pourtant la bonne : le butin lit ce document-là. Le défaut était dans la
FORME du prompt. Le style y était glissé au milieu, juste avant un bloc annoncé
« 🛑 RÈGLE DE COMPOSITION (PRIORITAIRE SUR TOUT LE RESTE) » : le dessinateur
lisait la consigne des paramètres, puis s'entendait dire de passer outre. Et
quand les paramètres étaient vides — document absent, champ effacé, base
illisible — **aucune** directive de style ne partait du tout, ce qu'un modèle
d'image interprète toujours de la même façon : une photo.

Désormais le style OUVRE le prompt, c'est lui qui porte la mention de priorité,
la règle de composition ne prime plus que sur la description de l'objet, et un
réglage vide laisse quand même partir une consigne d'illustration dessinée qui
nomme explicitement ce qui est proscrit (photo, rendu 3D, photoréalisme). La
phrase d'adresse qu'on laisse parfois traîner en tête de la consigne (« Tu fera
ce dessin dans ce style : ») est retirée, comme le fait déjà la carte du monde.

**L'écran de choix de race** annonçait la race en grand titre (« LES HUMAINS »)
et son descriptif, au milieu de l'écran, ne disait pas de qui il parlait. Le
grand titre annonce maintenant l'ÉTAPE (« Choix de Race ») et ne bouge plus ; le
nom de la race est descendu juste au-dessus de son descriptif, dans le même
encart. Au passage, l'encart a cessé d'être centré sur l'ÉCRAN : libre de
grandir dans les deux sens selon la longueur du lore, il passait déjà — avant
même cette retouche — par-dessus le grand titre et par-dessus les deux symboles
de genre (60 px pour les Ophiors, les plus bavards). Il est tenu dans une BANDE
entre les deux, et se centre là-dedans.

```sh
node images_objets.mjs      # le style ouvre le prompt, et ne manque jamais
node ecran_choix_race.mjs   # le titre de l'étape, le nom de la race, et rien qui se chevauche
```

`ecran_choix_race.mjs` mesure les sept races sur les DEUX feuilles de style —
celle du bureau et la branche tactile de l'iPad, qui ne se ressemblent pas — et
vérifie les pixels : le nom au-dessus du descriptif et non en dessous, centré
sur lui, plus gros que le texte qu'il annonce, et zéro chevauchement entre les
onglets, le titre, l'encart et les boutons de genre.

## Fidélité à la Forge

```sh
node cout_reel.mjs          # fatigue, initiative et coût PC recalculés par la Forge
node textes_reels.mjs       # les descriptions, mot pour mot comme la Forge
```

## Puissance des frappes

```sh
node degats_cartes.mjs      # combien de dégâts font vraiment les cartes
node apercu_jeu.mjs         # les 6 cartes de trois créatures, lisibles à l'œil
node calibrage_degats.mjs   # A/B du plafond de puissance sur 40 combats
```

Le curseur est `window.PART_PV_PAR_COUP` en tête de `monstres_competences.js` :
la part des points de vie d'un personnage qu'une seule frappe a le droit
d'emporter, par palier. `calibrage_degats.mjs` le surcharge par la variable
d'environnement `PLAFOND_COUP` (ou `PLAFOND_COUP=OFF` pour revenir au socle à un
seul exemplaire).

## Liaison avec le bestiaire

```sh
node gabarit_relie.mjs      # le générateur suit-il le Fatigue_Max du tableau ?
```

Ce banc modifie la fatigue max d'un gabarit (60, 100, 150, 240) et vérifie que
les six tranches de coût suivent proportionnellement, puis contrôle que sur tout
le bestiaire réel aucune carte ne sort de sa tranche.

## Butin, équipement et tableau des armes

```sh
node butin_loot.mjs         # détection de victoire, fenêtre personnelle, partage, tirage au sort
node clics_butin.mjs        # on clique VRAIMENT dans la fenêtre : croix, prendre, laisser
node choix_emplacement_butin.mjs  # la carac sur l'étiquette, le choix de la main, jamais deux boucliers
node demarrage_reel.mjs     # la VRAIE page se charge-t-elle ? (les 12 modules, le parcours complet)
node objets_tableau.mjs     # le catalogue d'équipement, confronté au tableau de Nico
node equipement_combat.mjs  # ce que les objets font une fois portés, en combat
node apercu_butin.mjs       # onglet Inventaire et fenêtres de butin, capturés à l'écran
```

`butin_loot.mjs` rejoue le vrai code de `loot.js` et de `window.modifierPartie`
(combat.js) à plusieurs postes à la fois, sur un faux Firestore transactionnel
qui fusionne les chemins pointés à profondeur quelconque (`Butin.parPersonnage.
J1.decisions.xxx`) — les autres bancs réseau n'avaient jamais eu besoin d'aller
au-delà d'un seul niveau. Il couvre : la coupe de test (🏆) qui tue les ennemis
sans passer par les renforts, les gardes-fous de `verifierVictoireCombat`, la
création atomique du butin quand plusieurs postes détectent la victoire en même
temps, le choix personnel (prendre/laisser, équipement, décision verrouillée
après validation), l'enchaînement des fenêtres — chaque héros a la SIENNE, et un
joueur qui en mène deux les traite l'un après l'autre avant de rejoindre le
partage —, la construction du pool par le DERNIER héros à valider, le
placement dans le partage commun, et sa résolution (tirage au sort déterministe
via `Math.random` forcé) par le DERNIER joueur à valider — avec vérification
qu'un seul poste effectue réellement l'écriture d'équipement du gagnant.
C'est ce banc qui a détecté un vrai bug avant qu'il n'atteigne le jeu :
`validerButinPool` plantait (`for...of` sur `true`) dès qu'un joueur validait
sans être le dernier, faute de `resultat` explicite dans ce cas.

Il garde aussi la trace du bug du 03/09, remonté par le frère de Nico : la
fenêtre de butin s'ouvrait au simple CHARGEMENT de la partie, vide et sans
aucun bouton — un calque plein écran sans issue. Trois causes se combinaient,
et les trois sont couvertes ici : l'affichage ne dépendait que de
`Butin.ouvert` en base, sans vérifier qu'un combat était à l'écran ; aucune
vue n'avait de fermeture (seule la dernière avait son bouton) ; et surtout un
butin resté ouvert bloquait DÉFINITIVEMENT tous les butins suivants, puisque
`demarrerButin` refusait de tirer tant que le drapeau était levé. Le banc
vérifie donc que la fenêtre se tait hors combat, que la croix ne ferme que
chez celui qui clique (une croix de travers ne doit priver personne de son
loot) sans empêcher l'étape suivante de s'afficher, et qu'un butin périmé —
autre rencontre, déjà résolu, ou simplement vieux d'une minute — se laisse
remplacer, tout en résistant à la double détection de la même victoire.

Le même bug avait une seconde moitié, découverte deux jours après : les boutons
PION et RENCONTRE du menu de combat « ne faisaient plus rien ». Le calque du
butin est à `z-index: 20000` — au-dessus du bandeau des points d'apparition
(10020) et de la fenêtre de rencontre (5000). Un butin resté ouvert les
recouvrait donc tous les deux ET avalait les clics sur le plateau : impossible
de poser un repère, donc `pointApparition()` renvoyait `null`, et les deux
boutons qui en dépendent échouaient en silence. La règle est maintenant
explicite et vérifiée ici : **un combat en cours passe toujours avant un
butin**. Dès qu'un ennemi est debout, la fenêtre s'efface d'elle-même (sans
rien perdre : le butin reste en base et revient une fois ce combat gagné). Les
illusions ne comptent pas comme ennemis, et c'est la MÊME fonction
(`ennemisEncoreDebout`) qui sert à l'affichage et à la détection de victoire,
pour que les deux ne puissent pas diverger.

Et une troisième couche, la plus grave, découverte quand Nico a rapporté que
« le mode combat est complètement bugué » après une réinitialisation :
`afficherFenetreButin` tourne au TOUT DÉBUT du traitement de chaque
notification de partie, et **150 lignes de combat la suivent** — points
d'apparition, tour de l'IA, changement de tour, bulles, animations. Une seule
exception dans l'affichage du butin les emportait toutes, à chaque
notification. Or plusieurs `getElementById` y étaient utilisés sans garde, et
`index.html` est le seul fichier sans `?v=` : une page servie depuis le cache
du navigateur suffisait à faire manquer un élément. Trois verrous désormais :
plus aucun accès DOM sans garde dans loot.js, un `try/catch` autour de l'appel
dans app.js (le butin est la dernière chose dont la panne doit coûter la
partie), et l'écouteur Échap sous garde — il s'exécute au chargement du module,
donc une exception y aurait empêché loot.js entier de se charger.

`clics_butin.mjs` est le seul banc qui CLIQUE pour de vrai : il monte le vrai
balisage et le vrai style dans un navigateur, et se sert de `elementFromPoint`
pour vérifier que chaque bouton est bien ce qui se trouve sous le doigt — c'est
ainsi qu'on attrape un calque qui avale les clics, symptôme impossible à voir
en appelant les fonctions à la main. Il joue la séquence complète (laisser,
prendre, confirmer, équiper, refermer), vérifie que le menu de combat
redevient cliquable une fois la fenêtre fermée, et surtout qu'un DOM incomplet
ne fait plus tomber le reste du combat.

`choix_emplacement_butin.mjs` clique lui aussi pour de vrai, sur trois demandes
de Nico. **L'étiquette d'un objet dit sa carac** : juste après le type, en petit
et en marron, la caractéristique qui modifie l'objet (« Commun · Arme légère
(corps à corps) Dextérité »). Une seule fonction la fabrique,
`etiquetteObjetHTML` (objets.js), pour la fiche du héros comme pour les trois
vues du butin et la fenêtre de comparaison ; le banc la lit sur les 23 modèles
du catalogue, puis mesure le vrai rendu — couleur marron et non celle de la
rareté, taille plus petite que l'étiquette, pas de majuscules — et vérifie que
la fiche (app.js) la pose en HTML : en `innerText`, on lisait la balise à
l'écran. **Se placer, c'est choisir sa main** : au partage commun, « Se placer »
sur un objet qui peut aller dans l'une ou l'autre main ouvre la fenêtre de
comparaison du butin personnel, titrée « Dans quelle main, si tu le
remportes ? », avec ce que chaque main remplacerait. Rien n'est équipé avant le
tirage : la main voyage avec la candidature (`pool[i].mains`), s'affiche sur la
carte (« Pliors (main gauche) »), s'efface avec « Se retirer », et c'est là que
l'objet atterrit une fois gagné — la fiche ne reçoit que l'objet, sans les
candidats ni le gagnant qui s'y glissaient jusqu'ici. Une armure, une arme à
deux mains n'ont qu'une place : pas de question. Au butin personnel (les deux
objets du début), « Prendre » posait déjà la question ; le banc le vérifie d'un
vrai clic. **Jamais deux boucliers** : un bouclier ne peut aller que dans une
main dont la voisine n'en tient pas déjà un — un second bouclier ne peut que
remplacer le premier (`mainsPossibles`, loot.js). La règle tient à toutes les
portes : la fenêtre ne propose que cette main et dit pourquoi, le partage la
retient d'office, l'équipement automatique (une vieille candidature sans main)
ne prend plus « la main libre d'abord », et `equiperObjet` lui-même redresse
une main interdite. Le banc vérifie aussi ce que la règle ne doit PAS gêner :
un bouclier à côté d'une arme, après une arme à deux mains, une arme à côté
d'un bouclier. Chaque correctif a été retiré à tour de rôle : chaque fois, au
moins un contrôle tombe.

`demarrage_reel.mjs` répond à la question que AUCUN autre banc ne posait : est-ce
que le jeu **démarre** ? Tous les autres découpent une fonction et la font
tourner à part ; celui-ci sert la vraie `index.html` en HTTP (les modules ES
refusent `file://`), remplace les deux modules Firebase du CDN par des
doublures, et laisse **tout le reste se charger pour de vrai**. Il vérifie
qu'une fonction représentative de chacun des huit modules existe — car il
suffit qu'UN module lève à son chargement pour que toutes ses fonctions
disparaissent d'un coup, sans le moindre message : des boutons sans rapport
cessent alors de répondre, et le jeu paraît « complètement cassé ». Il rejoue
ensuite le parcours exact de Nico : butin oublié en base, réinitialisation,
pose des deux repères, déploiement, ouverture de la fenêtre de difficulté (en
vérifiant qu'elle est bien cliquable, donc que rien ne la recouvre), puis les
boutons PION et RENCONTRE.

⚠️ **L'ordre des routes Playwright compte** : c'est la DERNIÈRE posée qui
gagne. Le filtre général (`'**'`) doit donc venir AVANT les doublures Firebase,
sans quoi il les coupe et plus rien ne se charge — le banc accuse alors le jeu
d'une panne qui vient de lui-même.

Enfin, `index.html` porte un **rapporteur d'erreurs à l'écran**, en clair et
hors module, avant le premier `<script type="module">`. Le jeu se joue sur
iPad, où il n'existe aucune console : une erreur y était totalement muette. Le
bandeau rouge nomme désormais l'erreur, son fichier et sa ligne — et un module
qui ne se charge pas est nommé explicitement. Une capture d'écran suffit à
rapporter la panne.

`objets_tableau.mjs` relit les deux classeurs de Nico (figés dans
`tableau_objets.json`, extraits des `.xlsx` d'origine) et confronte le catalogue
d'`objets.js` à leur contenu : les 23 lignes dans le même ordre, le type et la
caractéristique de chacune, puis **les chiffres de chaque cellule de palier, un
par un** (92 cellules), le nombre d'effets de rareté et leur réservoir, le
doublement des épiques, les trois colonnes d'effets, les prérequis, et enfin les
chances de rareté — vérifiées à la fois sur la table et sur 20 000 tirages
réels. C'est le garde-fou contre la faute de frappe : une arme épique plus
faible qu'une très rare ne se voit pas en jouant, elle se voit ici.

`equipement_combat.mjs` regarde ce que les objets FONT une fois portés, sur le
vrai code du moteur : bonus qui remontent dans les stats, arme à deux mains qui
ne compte qu'une fois malgré ses deux emplacements, techniques interdites par
l'arme en main (et le sort qui exige une main libre, qu'une bague ne ferme pas),
dégâts plats greffés sur la carte, états de l'arme injectés dans les altérations
(sans doublon quand la carte les inflige déjà), jets de percée d'armure tirés
une seule fois pour tous les postes, prérequis en caractéristique, provocation
qui aveugle une créature, et états temporaires (élan, bénédictions) qui
empruntent les mêmes canaux de stats que l'équipement.

Il sépare aussi soigneusement **portée** et **allonge**, qui se ressemblent mais
ne font pas la même chose. Une arme qui TIRE (fronde, arc) rend l'attaque à
distance même sur une technique sans portée — c'est un désavantage autant qu'un
atout, puisqu'un tir au contact perd 30% de ses dégâts — et sa portée s'ajoute à
celle que le joueur a posée sur la carte. L'allonge, elle, ne transforme rien :
l'attaque reste au contact, elle atteint simplement une case de plus. Le banc
mesure les deux, malus de tir à bout portant compris.

`portee_zone.mjs` traque un désaccord entre la Forge et le moteur. Dans la
Forge, une carte gagne sa portée de DEUX façons : l'effet **Distance** posé
comme action à part entière, ou la même Distance greffée en modificateur sur
une attaque. `competences.js` reconnaît les deux (`actionHasDistance`) et
affiche fièrement « portée 3 » sur la carte ; le moteur, lui, ne lisait que le
modificateur. Une carte de soin de zone dont la distance était posée comme
action partait donc en combat avec une portée de 1 — et une zone à portée 1 se
pose sur le lanceur, ce qui donne exactement le symptôme observé : « il ne prend
pas en compte la distance mise sur la capacité ».

Le banc injecte le vrai `moteur_effets.js` et fait tourner le vrai extracteur
(`demarrerCiblage(idCarte, { extraire: true })`) sur cinq formes de carte : la
distance en modificateur (ce qui marchait déjà), la distance en action séparée
(ce qui était ignoré), une zone sans aucune distance (elle doit rester collée au
lanceur), deux sources de distance sur la même action (la plus longue gagne, on
ne les additionne pas), et une carte sans zone (que la correction ne doit pas
toucher).

`manche_suivante.mjs` fait tourner le VRAI `regime_cerveau.js`, couche fenêtre
comprise (`window.regimeSuivreLaPartie`), sur un Firestore en mémoire, et joue
**deux manches d'affilée**. C'est le chaînon qui manquait, et il a coûté une
soirée de test : en fin de manche, le cerveau vide sa file et repasse sa phase à
« Preparation » — mais le DOCUMENT DE LA PARTIE, lui, restait en « Resolution »
avec la file de la manche écoulée. Or c'est lui que la préparation lit. Plus
personne ne pouvait choisir de carte, et le passage Preparation → Resolution — le
seul qui ouvre une manche — ne pouvait plus jamais se produire : le combat jouait
sa première manche, puis répétait « la file est vide » toutes les cinq secondes.

Ouvrir une manche appartient aux joueurs et se passe encore dans l'ancien monde ;
c'est un choix, pas un oubli. Mais quelqu'un doit LEUR RENDRE LA MAIN, et ce ne
peut être que le cerveau : lui seul sait que la manche est finie. Le banc vérifie
qu'il l'écrit, qu'il ne l'écrit qu'une fois, que la préparation garde ensuite la
parole sur la file (la projection ne doit pas reposer sa file vide par-dessus les
cartes que les joueurs viennent de choisir), que la manche 2 s'ouvre toute seule,
et que l'énergie remonte au passage — la régénération de fin de manche, que
l'ancien monde faisait dans `finDeTourCombat`, un chemin que le nouveau régime ne
traverse plus.

Le chapitre « UN TOUR QUI NE FRAPPE RIEN COMPTE QUAND MÊME » de
`cerveau_combat.mjs` couvre deux trous trouvés en vrai combat, tous les deux dans
la même couture : ce qui se passe quand un tour se termine SANS attaque.

Le **repos long** n'existait nulle part dans le cerveau. Un joueur qui
choisissait de souffler envoyait une fin de tour toute nue : son tour se fermait
en une étape et il ne récupérait pas un point d'énergie. Le calcul vivait dans
l'ancien `finDeTourCombat`, un chemin que le nouveau régime ne traverse plus.
Trois manches plus tard, plus personne n'a de quoi lancer quoi que ce soit et le
combat s'éteint tout seul.

Une **carte sans cible** ne coûtait rien. Un lanceur paralysé, une Illusion
seule, un Bond seul : ces cartes sortent par `validerCarteCombat`, qui déduisait
l'énergie EN LOCAL (mémoire *et* base) puis envoyait une fin de tour nue. Le
cerveau fermait donc le tour sans savoir qu'une carte avait été jouée, son état
gardait l'énergie intacte, et la projection suivante effaçait la déduction
locale. La carte ne coûtait rien et ne faisait rien — une étape, et le tour est
fini. C'est précisément ce que la trace montrait : `pas 3 publié PERSO_250418`,
une seule étape.

Le chapitre 14 de `drapeau_regime.mjs`, « PLUS UNE SEULE PANNE MUETTE », interdit
les silences qui ont coûté trois soirées d'essai. Le pire était sous
`catch (e) {}` dans la projection : `actualiserEtatCarteCombat` est ce qui fait
apparaître le bouton « Appliquer », le SEUL chemin par lequel un joueur lance sa
carte pendant son tour. Un plantage là-dedans laissait le joueur cliquer dans le
vide, sans un mot dans la trace. Les autres silences fermés : un refus qui ne
disait pas ce qu'il refusait (« c'est au tour de X », sans dire si le joueur
avait tenté sa carte, un déplacement ou une fin de tour), un pas publié qui ne
disait pas que le tour s'était fermé sans qu'aucune carte ne parte, et quatre
sorties muettes dans le choix d'une carte.

S'y ajoute une ligne de diagnostic qui tranche la question au lieu de la poser :
quand c'est au tour d'un de MES héros, le régime regarde si le bouton
« Appliquer » est réellement dans la page et le dit — `🎯 à moi de jouer` ou
`🧊 à moi de jouer mais RIEN À CLIQUER`, avec la raison (carte absente, bouton
absent, fenêtre sombre encore levée).

### Le cerveau peut mourir, et la table doit pouvoir reprendre

Un seul navigateur écrit le combat. S'il ferme son onglet, part en veille ou perd
le réseau, la table entière s'arrête — et jusqu'ici rien ne le disait, ni ne
permettait d'en sortir. C'était le dernier endroit où une soirée pouvait mourir
sans un mot.

**Le piège était de regarder l'heure.** Le battement de cœur est écrit par
l'horloge du poste qui tient le cerveau, et relu par celle d'un AUTRE appareil :
deux montres décalées de trente secondes, et un cerveau en pleine forme paraît
mort. Personne ne règle sa tablette à la seconde près. On ne regarde donc pas
l'heure du battement, **on regarde s'il CHANGE** — le décompte se fait alors
entièrement sur sa propre montre, et aucune comparaison entre appareils n'a plus
lieu (`suivreBattement` / `cerveauSilencieux`, purs et benchés sous horloge
délirante).

**La reprise est volontaire** : une bannière, un bouton, jamais une élection
automatique — un wifi qui hoquette ne doit pas faire changer de cerveau en plein
tour. Mais **la prise est atomique**, par la même mécanique que l'ouverture d'un
combat : une transaction sur le document d'état lui-même. Trois postes peuvent
cliquer à la même seconde, Firestore n'en laisse passer qu'un ; il n'y a ni
élection, ni négociation, ni verrou à côté.

⚠️ Le guet a besoin de **son propre minuteur**. Quand le cerveau meurt, plus rien
ne bouge : ni l'état, ni le journal, ni le document de la partie. Il n'arrive
donc aucune notification pour réveiller quoi que ce soit — c'est le silence
lui-même qu'il faut mesurer.

Le chapitre 15 de `regime_cerveau.mjs` tue le cerveau pour de bon, fait vieillir
les montres des deux autres, les fait cliquer à la même seconde, vérifie qu'un
seul prend — **et que le combat repart sous la nouvelle main**. Il vérifie aussi
qu'on ne vole jamais la main d'un cerveau vivant : c'est ce banc qui a attrapé ce
trou, la garde manquait.

### Les tics de fin de manche

Ils vivaient tous dans l'ancien `finDeTourCombat`, un chemin que le nouveau
régime ne traverse plus : un empoisonnement ne mordait jamais, une immobilisation
ne coûtait rien, un étalement ne portait jamais son second coup. Ils sont
maintenant dans le cerveau, avec la règle du jeu mot pour mot — l'immobilisation
puise 20 d'énergie à chaque manche où elle dure, le poison prend 15 d'énergie et
8% des points de vie maximum **une seule fois** (`tickFait` voyage avec l'état),
l'étalement porte son reste sur le bouclier en priorité. **L'ordre compte**, et
c'est celui de l'ancien monde : régénération, puis les tics, puis le
vieillissement. Chaque étape porte le RÉSULTAT, comme toutes les autres.

### Une esquive a deux moitiés

Le mot qui monte (« Esquivé 💨 » ou « Paré 🛡️ ») **et le pion qui se dérobe**, un
pas en arrière puis retour. Le pont ne transmettait que la première : à l'écran,
une créature qui esquivait ne bougeait pas d'un pixel, et on croyait qu'il ne
s'était rien passé. Le recul a besoin de la case de l'ATTAQUANT pour savoir de
quel côté se dérober — elle se lit dans l'état d'AVANT le coup, celui que le
spectateur donne exprès au pont. Au passage, le noyau dit enfin LAQUELLE des deux
défenses a sauvé la mise, sans tirer un dé de plus : « Paré » quand c'est la
parade. Chapitre « 1 bis » de `pont_combat.mjs`.

### La zone prend la distance de la CARTE, pas d'une action

Deuxième étage du même désaccord. `afficherApercuCarteHD` détache la zone du
lanceur dès qu'un effet « Distance » apparaît N'IMPORTE OÙ dans la carte — c'est
ce que le joueur voit dessus. L'extraction, elle, ne regardait que l'action qui
DESSINE la zone. Une carte « soin à distance 3 + persistance terrain », où la
distance vit sur l'action de soin et la zone sur l'action de persistance, ne
pouvait donc se poser qu'au corps-à-corps. Chapitre 5 de `portee_zone.mjs`.

### Une demande en vol ferme le tour tout de suite

Entre le moment où le joueur applique sa carte et celui où le cerveau publie le
pas, il s'écoule un aller-retour réseau. Pendant ce temps la file projetée le
montre TOUJOURS en tête : le bouton « Appliquer » restait là, et on pouvait
relancer la même carte. Le cerveau refusait bien la seconde (« c'est au tour de
X »), mais le ciblage était déjà reparti sous les yeux du joueur. Un repère local
— « j'ai demandé pour CE combattant, à CETTE manche » — ferme le bouton dès
l'envoi et tombe dès que la file avance.

### L'ouverture d'une manche n'est pas un tour

La fenêtre sombre s'ouvrait dessus — `fenêtre : null (manche 2), en attente du
OK` — et retenait derrière elle TOUT le rejeu de la manche : les tours se
publiaient, personne ne les voyait, et le combat semblait figé pour la seconde
fois au même endroit. L'entrée qui ouvre une manche installe la nouvelle file et
n'appartient à personne : elle n'a pas d'acteur, donc elle ne se retient jamais.
Chapitre 1 de `spectateur_combat.mjs`.

### Un seul vocabulaire pour les états altérés

Tout le jeu — les fiches, la Forge, le panneau, la piste — dit `duree`. Le noyau
pur disait `tours`, et lisait `alt.tours` sur une altération qui porte `duree` :
**chaque état posé par le cerveau durait donc UN tour au lieu du sien**. Et comme
il ne gardait que le nom, l'icône et la description disparaissaient en chemin :
la piste d'initiative dessinait `<img src="undefined">` sous le portrait du
héros, ce qui donnait un rectangle d'image cassée à l'écran et un
`GET .../undefined 404` en boucle dans la console, plusieurs fois par seconde.

Deux corrections, et une ceinture : le noyau parle le mot du jeu et l'état
emporte de quoi être montré (chapitre 4 de `moteur_pur.mjs`) ; et les trois
endroits qui dessinent une icône passent par `window.imageEtat`, qui ne dessine
rien plutôt qu'une image cassée — un état sans visage existe (l'Étalement en est
un). `piste_initiative.mjs` le vérifie sur le vrai rendu, en relisant les `src`
réellement posés dans la page.

Les états **vieillissent** aussi d'une manche à l'autre : le décompte vivait
dans l'ancien `finDeTourCombat`, un chemin que le nouveau régime ne traverse
plus, si bien qu'un Étourdi posé au premier tour durait tout le combat.
⚠️ Ce qui est porté, c'est le DÉCOMPTE seul. Les tics propres à certains états —
les 20 d'énergie de l'Immobilisation, le second tic de l'Empoisonnement, la
Brûlure — vivent encore dans l'ancien monde et ne sont pas repris.

### Ce que la fenêtre sombre montre, et quand elle se lève

Deux défauts vus à la table, dans la même fenêtre, et les deux tenaient à une
information que le nouveau régime ne transmettait plus.

**« Technique inconnue de ce poste »**, à chaque tour. La fenêtre recevait
l'acteur et le numéro de l'entrée, jamais la carte : elle n'avait aucun moyen de
la nommer. La technique annoncée pour le tour voyage maintenant avec l'entrée de
journal — prise dans la file d'AVANT le pas, celle qui dit ce que ce combattant a
annoncé.

**Un second écran noir par-dessus l'animation.** Après le OK, la fenêtre se
refermait — puis revenait aussitôt, puisque le combattant en tête de file est
encore celui dont le tour s'anime. L'animation se déroulait donc derrière un
voile, sans OK et sans clic possible : on ne voyait rien. L'ancien monde avait
pourtant la réponse — `EVENEMENT_EN_COURS`, que `etatSequenceTour` lit pour lever
la fenêtre pendant la relecture — mais le nouveau régime ne le renseignait plus.
Le spectateur annonce désormais ce qu'il rejoue (`surRejeu`), et la fenêtre se
lève pendant l'animation puis se repose au tour suivant. Le chapitre « 1 ter » de
`manche_suivante.mjs` enregistre ce que la fenêtre lit à chaque appel et vérifie
les deux.

### Le cerveau rend la main sans attendre une notification

Le premier essai du retour à la préparation était branché sur les notifications
du document de la partie. Or, une fois le combat ouvert, **plus rien n'écrit dans
ce document** : le cerveau n'écrit que son propre état. Le retour n'était donc
jamais déclenché, et la manche 2 ne démarrait pas — « la file est vide » toutes
les cinq secondes, indéfiniment. C'est la PUBLICATION du cerveau qui le réveille
maintenant. Le chapitre 2 de `manche_suivante.mjs` ne notifie plus la partie du
tout : c'est précisément ce qu'il vérifie.

### La fenêtre sombre ne doit enfermer personne

Un iPad est resté figé derrière la fenêtre sombre, sur la technique d'un tour
d'une rencontre déjà terminée. Rien ne pouvait plus arriver, taper l'écran ne
faisait rien, et la seule sortie — une croix rouge de débogage — se trouvait en
haut à DROITE du voile, c'est-à-dire exactement sous le bouton du menu (position
fixe en haut à droite, z-index 9000 contre 12 pour le voile), qui la recouvrait
entièrement. Sur l'appareil qui n'a pas de console, c'était un blocage sans
issue. Quatre verrous ont sauté, et chacun a son contrôle :

1. **La disparition de l'état était avalée.** `ecouterCombat` faisait
   `if (data) surEtat(data)` : la nouvelle la plus importante que ce document
   puisse porter — « ce combat n'existe plus », ce qu'écrit la réinitialisation —
   n'arrivait jamais. Le `null` passe maintenant, et le régime éteint l'écran.
2. **Repartir de zéro ne suffisait pas.** L'état et le journal sont deux
   documents : rien ne garantit l'ordre de leur effacement, et le spectateur
   rejouait les entrées de l'ancien combat depuis le début — la fenêtre se
   relevait aussitôt. `spectateur.oublier()` l'éteint franchement : ni entrée, ni
   rejeu, jusqu'au prochain vrai combat. Le chapitre 6 de `manche_suivante.mjs`
   vérifie les deux, ET qu'une rencontre suivante repart bien (ce n'est pas un
   interrupteur définitif).
3. **Un état d'une autre rencontre n'annonce plus de tour.** Même règle qu'à
   l'ouverture du combat : ce qui ne parle pas de CETTE rencontre est inerte.
   Chapitre 13 de `sequence_tour.mjs`.
4. **Taper l'écran lève le voile quand il n'y a rien à ouvrir.** Le spectateur
   rend désormais `false` quand aucun tour n'attendait, et le clic dégage le
   plateau au lieu de ne rien faire.

Et la croix rouge est passée à gauche. `fenetre_tour.mjs` ne vérifie pas des
coordonnées : il demande au navigateur, par `elementFromPoint`, QUI reçoit
vraiment le clic au centre de la croix — la seule question qui compte.

`butin_avance.mjs` couvre la réserve de butin. Tirer les objets ne coûte rien ;
les DESSINER prend une quinzaine de secondes par lot, et ce temps se payait
jusqu'ici en pleine fouille des cadavres, jauge à l'écran. Le tirage part
maintenant dès l'ouverture du combat, en arrière-plan, et à la victoire le butin
est déjà illustré. Un combat perdu ne jette pas son lot : il le garde en
réserve, RANGÉE PAR DIFFICULTÉ (les raretés ne sortent pas de la même ligne du
tableau d'équipement selon la rencontre), pour le prochain combat de cette
difficulté-là.

⚠️ La réserve a son PROPRE document (`Systeme_Parties/{partie}/Combat_Butin/…`),
et c'est la leçon du premier essai. La première version la rangeait dans le
document de la partie : chaque image posée y réécrivait le lot entier, plusieurs
kilo-octets, sur le document le plus disputé du jeu — celui de la file
d'initiative, des verrous et des tours. Résultat en vrai combat :
« failed-precondition », verrou de préparation abandonné, deux minutes perdues
avant le premier tour, et une carte qui refusait de se laisser choisir sur
l'iPad. Le butin est FROID, personne ne l'attend pendant le combat : il vit
maintenant dans son coin. Le chapitre 11 du banc est là pour ça — il compte les
écritures sur le document de la partie et exige **zéro** pendant toute la
préparation, la seule permise étant le butin lui-même, à la victoire.

Le banc surveille aussi ce qui se paie : à trois postes lancés ensemble, un
seul lot est tiré et **un seul appareil commande les images**. Il vérifie aussi
qu'une préparation rejouée trente fois n'écrit plus rien, qu'un héros de plus est
complété à la volée et un héros de moins rend ses objets à la réserve, qu'un
poste sans clés d'API ne revendique pas un dessin qu'il ne peut pas faire, et
qu'une revendication abandonnée en route (onglet fermé) se périme au lieu de
condamner la réserve.

`projectile.mjs` tient les deux bouts d'une chaîne qu'un banc ordinaire couperait
en son milieu. Une attaque à distance ne se voyait pas partir : le lanceur
s'élançait d'un demi-pas sur place, puis les dégâts tombaient chez une cible à
quatre cases de là, sans rien entre les deux. Il y a maintenant une flèche pour
un tir qui n'est pas magique, une boule bleue lumineuse pour un sort offensif, la
même en vert pour un soin lancé de loin.

**En haut, la vraie Forge.** Le choix se décide sur `isRanged` et `typeRes`, deux
champs que personne n'écrit à la main : ils sortent des sept cents lignes
d'extraction de `moteur_effets.js`. Un banc qui les fabriquerait lui-même
vérifierait que mon idée de la carte correspond à mon idée de la carte. Celui-ci
fait tourner le VRAI extracteur sur de VRAIES cartes (un arc, un « Pouvoir
magique », un soin, une épée, un bouclier jeté de loin, une immobilisation sans
la moindre attaque) et regarde ce qui en sort.

**Au milieu, une règle du jeu, pas un détail d'affichage.** `projectileDe`
(`moteur_pur.js`) décide, et le résultat voyage sur l'étape « carte » comme tout
le reste. Si chaque écran choisissait de son côté, une flèche chez l'un serait
une boule chez l'autre — exactement le mal qu'on a passé six étapes à soigner.

**En bas, le vrai dessin.** `animerProjectile` pose un SVG dans
`#transform-plateau`, comme le voile des zones : il hérite du pan et du zoom sans
un seul recalcul en JavaScript. Trois choses pouvaient mal tourner sans se voir —
le calque restant collé au plateau après l'impact et s'empilant tir après tir, un
départ pris sur la mauvaise case, et l'animation rendant la main avant d'être
arrivée (auquel cas le chiffre rouge s'affiche avant que la flèche ne touche).

⚠️ Et une leçon de banc, qui a coûté deux essais. Le style inline porte
l'ARRIVÉE dès la première frame : c'est la transition CSS qui fait le voyage.
Lire `g.style.transform`, c'est donc lire la destination — et croire qu'un
projectile téléporté vole très bien. Le banc lit la matrice CALCULÉE, deux fois,
à vingt puis cent quarante millisecondes : au départ près du lanceur, ensuite
plus loin, jamais au-delà de la cible. Encore faut-il que le plateau soit
VISIBLE : sur un élément en `display:none`, aucune transition ne tourne, et le
banc mesurait un projectile parfaitement immobile.

Les chapitres 14 et 15 de `moteur_pur.mjs` couvrent deux choses posées le même
jour, et la seconde n'existerait pas sans la première.

**Chapitre 14 : la triche des créatures.** Une créature inflige et soigne un
peu plus qu'un héros à carte égale — Petit +3, Normal +4, Élite +5, Boss +6 —
selon sa stature (`palier`, posé sur la fiche par le bestiaire). C'est un
réglage brut assumé comme tel (`bonusMonstreDe`, `moteur_pur.js`), pas une règle
qui se justifie par l'équipement ou les caractéristiques. Le bonus s'ajoute AU
BRUT, avant la chaîne de dégâts : il traverse donc le malus à bout portant et
les résistances comme un dégât ordinaire, il ne les contourne pas. Il ne
s'applique jamais à un héros, ni à un gain de bouclier (ni dégât, ni soin). Le
`palier` devait d'abord apprendre à voyager de la fiche à l'état de combat —
ajouté dans `combattantBrut` (`combat_etat.js`), et vérifié à part dans
`etat_combat.mjs`.

**Chapitre 15 : le bouclier qui se prenait pour un soin.** En écrivant le
bonus sur la branche "soin" de `resoudreCarte`, un vieux défaut est apparu :
l'extraction réelle (`moteur_effets.js`) pose `isHeal: true` ET `isShield: true`
sur un effet « Bouclier », pour que la Forge le range dans les mêmes menus
qu'un soin. Le noyau, lui, vérifiait `isHeal` EN PREMIER — la branche bouclier
n'était donc jamais atteinte pour une vraie carte de bouclier, et celle-ci
soignait des points de vie invisibles au lieu de poser un bouclier. Aucun banc
ne l'avait vu, parce que le chapitre 7 (SOIN, BOUCLIER, PURIFICATION) teste
`isShield: true` SEUL — jamais la combinaison que le jeu envoie réellement. Le
chapitre 15 la reproduit telle quelle et vérifie qu'un bouclier reste un
bouclier ; l'ordre des deux `if`, dans `resoudreCarte`, est maintenant inversé.

**Chapitres 16 et 17 : les immunités de peuple avaient disparu sous le nouveau
régime, sans que rien ne le montre.** En révisant l'Ankylar (immunisé à
l'Étourdi, en plus de sa résistance) et l'Ophior (des PV repris chaque manche,
en plus de la sienne), il est apparu que `window.estImmunise` — le mécanisme
qui protège déjà l'Ondari du feu et l'Éthéré du poison — n'existe QUE dans le
vieux moteur (`moteur_effets.js`). Le noyau pur (`moteur_pur.js`,
`cerveau_combat.js`) ne le connaît pas du tout : sous le régime du cerveau, qui
tourne par défaut depuis l'étape 5, ces deux immunités ne protégeaient plus
personne. Aucun banc ne pouvait le voir, puisqu'aucun ne testait l'immunité
dans le nouveau moteur — seulement dans l'ancien (`atouts_races.mjs`, via
`jouerAnimationMoteur`).

Le palier d'un monstre (chapitre 14) avait déjà dû apprendre à voyager de la
fiche à l'état de combat ; les immunités et le nouveau soin de race suivent la
même route (`atouts.immunites`, `atouts.regenPv`, `combattantDepuisFiche` dans
`combat_etat.js`, vérifiés à part dans `etat_combat.mjs`). Le chapitre 16 de
`moteur_pur.mjs` pose la vraie question : le jet d'un état (tiré une fois pour
tout le monde, à graine égale) tombe-t-il toujours le même nombre de fois, que
la cible soit immunisée ou pas ? Il fallait vérifier que l'immunité bloque
l'APPLICATION et jamais le TIRAGE — sans quoi deux cibles consommeraient un
nombre différent de dés, et le rejeu diverger. Le chapitre 17 vérifie que
la triche du monstre (chapitre 14) et l'immunité d'un héros ne se marchent
jamais dessus, sur deux combattants de la même carte.

`cap_fatigue.mjs` couvre le CAP de fatigue d'une compétence — combien une
technique peut coûter, selon la caractéristique qu'elle mobilise. C'était une
droite, `(carac-5) × 10` : chaque point valait toujours dix de plus. La vraie
table que Nico a donnée n'en est pas une — le pas de 14 à 15 vaut +15 (75 →
90), celui de 15 à 16 ne reprend que +10 (90 → 100) — elle est donc figée telle
quelle (`window.TABLE_CAP_FATIGUE`, `competences.js`) plutôt que devinée par une
formule qui retomberait dessus par hasard.

L'écart humain que Nico note lui-même (« 16 = 100, ou 110 pour les humains »)
n'est PAS un cas à part codé dans cette table : il vient tout seul de l'atout
de race déjà existant (`ATOUTS_RACES.Humain.fatigueMax = 10`, posé bien avant
dans `app.js`), rajouté par-dessus la table exactement comme il l'est déjà sur
le reste de la fatigue d'un personnage. Le banc le prouve en vérifiant l'écart
à PLUSIEURS paliers (pas seulement à 16) et avec un peuple sans ce bonus (Gob).
Il charge le vrai bloc de `competences.js` par découpage de source (comme
`cout_reel.mjs` le fait déjà pour le coût d'une carte), pas une réécriture de
la table dans le banc.

`gouttes_etat.mjs` couvre le repère demandé pour voir « d'un coup d'œil sur la
map » qui subit quoi : un petit point de couleur en bas du pion, un par état
actif, en arc de cercle s'il y en a plusieurs. Trois choix comptent, et le banc
les vérifie chacun.

Le CHOIX D'UN VRAI TOKEN, comme demandé : le pion est celui de Pliors, tiré de
`persos_reels.json` (un vrai instantané de Firestore, comme les autres bancs
qui s'en servent déjà) — sa vraie image Cloudinary, pas un carré gris. La
COULEUR de chaque état (`window.COULEUR_ETAT`, `combat.js`) est une table
fixe, une par état persistant du jeu (Étourdi, Poison, Brûlure, Gel…), avec un
gris neutre pour tout ce qui n'y figure pas encore — un état sans couleur
connue prend ce gris plutôt que de disparaître. Et le CALCUL DE POSITION
(`construireIndicateursEtatsToken`) est vérifié sur ses coordonnées, pas
seulement sur le nombre de points : un test qui ne compterait que "il y a bien
trois points" laisserait passer trois points empilés au même endroit. Le banc
lit les pourcentages posés en `left`/`top` et vérifie que trois états forment
un arc bombé (celui du milieu plus bas que les deux côtés), pas une pile ni une
ligne droite.

⚠️ Une capture accompagne ce banc (`/tmp/gouttes_etat.png`), et sa légende
mérite d'être lue avant de la regarder : la politique réseau de CETTE session
bloque `res.cloudinary.com` (403 côté proxy agent), donc le vrai portrait de
Pliors ne charge pas dans la capture — on n'y voit que l'ombre du pion sous les
gouttes de couleur. Le mécanisme ne regarde jamais d'où vient l'image : sur un
poste avec un accès réseau normal (le jeu, en vrai), le portrait s'affiche
sous les mêmes gouttes, sans rien à changer.

`equipement_cerveau.mjs` répond à une question précise de Nico : « les armes et
armures qui augmentent les statistiques sont-elles bien reliées au nouveau
cerveau ? ». La réponse était oui pour tout ce qui est PERMANENT — résistances,
parade, critique, dégâts plats, portée, coût de déplacement — parce que
`combattantDepuisFiche` (`combat_etat.js`) les fige déjà via les vraies
formules du jeu, et parce que `appliquerEquipementALaCarte` (moteur_effets.js)
enrichit une carte AVANT de la confier au cerveau. Elle était NON pour tout ce
qu'un objet ne fait qu'EN RÉACTION à une carte jouée : percer une armure ou une
résistance (un jet par cible), gagner de l'élan en frappant, bénir qui vient
d'être soigné, s'offrir un pas de retraite après un coup. Ces quatre choses ne
vivaient QUE dans `tirerLesDesDeLaCarte` / `appliquerSuitesEquipement`
(`moteur_effets.js`), un chemin que le régime du cerveau — le régime par
défaut depuis l'étape 5 — ne traverse jamais. Une arme perce-armure, un sabre
qui donne de l'élan, une bague de bénédiction ne faisaient donc RIEN sous le
régime courant, et rien ne le montrait : aucun banc ne les avait suivis
jusque dans le nouveau moteur.

Portés dans le noyau : `combat_etat.js` gèle les valeurs réactives d'un
combattant dans `equip` (`ignoreArmure`, `ignoreResistances`,
`hexApresAttaque`, `effetsSpeciaux`) au lieu de les laisser dans le seul monde
de l'ancien moteur ; `tirerDesCarte` (`moteur_pur.js`) y tire les jets qui
manquaient — percée par cible, chance d'élan — dans le MÊME ordre que
l'ancien moteur, pour que le rejeu consomme les dés pareil des deux côtés ;
`resoudreCarte` pose les états qui en résultent (Élan, Béni, Repli) avec la
même règle de renouvellement que toute autre altération.

⚠️ Une correction est passée avec : `hexApresAttaque` était gelé dans `mod`
comme un modificateur de déplacement PERMANENT — copié à l'identique de
`coutDeplacement`, sans remarquer que ce n'est pas la même sorte de bonus.
Une arme "offre un pas de retraite après une attaque" ne doit jamais donner
de mouvement gratuit à CHAQUE tour : ce n'est un cadeau que le tour où l'on
vient de frapper, posé comme l'état "Repli" d'un seul tour. Le chapitre 1 du
banc vérifie que `mod.hexApresAttaque` n'existe plus, et le chapitre 9 boucle
la preuve jusqu'à `mouvement_pur.js` : l'état posé par `resoudreCarte` doit
vraiment rendre les premières cases du PROCHAIN trajet gratuites.

Le banc charge le vrai `objets.js` (aucun import, donc directement évaluable)
et le vrai `window.bonusEquip` (`app.js`) — des objets à sa forme exacte
(`.bonus`, `.effets`), pas une réécriture — et un dé truqué à file fixe plutôt
que la graine du jeu, pour poser des cas précis (percé / pas percé, élan
réussi / raté) sans deviner une suite pseudo-aléatoire. Il vérifie aussi ce
qui ne doit PAS changer : « frappe » regarde le TYPE de la carte, pas si le
coup a atterri (l'Élan part même sur une cible qui esquive, comme avant), un
combattant à terre ne reçoit aucune suite, et sans objet réactif, aucun dé
n'est même tiré (pas de gaspillage) et rien ne se pose sur le lanceur.

Nico a aussi demandé de vérifier le menu de triche de la fiche personnage
(`onglet-dev`, les huit champs `Dev_Mod_*`). Il l'était déjà : ces champs
passent par `CHAMPS_STATS` (`combat_etat.js`) et par les mêmes formules du
jeu (`pvMaxCombattant`, `esquiveCombattant`, etc.) que tout le reste — la
preuve tenait déjà dans `atouts_races.mjs` (l'atout s'ajoute à la retouche de
la fiche) et dans le détecteur de `stats_fiche.mjs` (aucune stat lue sans sa
retouche dans tout le moteur). Rien à réparer là ; seulement à confirmer.

`durees_etats.mjs` répond à une question de Nico : « les durées sont-elles bien
implantées dans le cerveau, y compris durée+ ? ». Cette durée traverse quatre
mondes avant de compter — la Forge la compose (les `Tours` de l'effet en base,
plus les crans du bouton ⏳, rangés à part dans `act.baseDuree`), l'extracteur
l'additionne, le noyau la pose sur la cible, la fin de manche la décompte. Un
maillon cassé, et l'état dure un tour au lieu de quatre, ou pour toujours —
c'est arrivé une fois, quand le noyau lisait `tours` là où la Forge écrit
`duree`. Le banc tient la chaîne entière : le vrai extracteur d'un côté (dans un
navigateur, avec les VRAIES valeurs de `effets_reels.json`), le vrai
vieillissement de l'autre, et au milieu le noyau. Il vérifie aussi ce qui ne
doit PAS bouger : l'Immobilisation et l'Empoisonnement gardent leurs deux tours
même si une vieille carte porte des crans de ⏳.

`migration_effets.mjs` couvre le bouton « Mettre la BDD à jour » (écran des
effets). Un effet vit à DEUX endroits — sa mécanique dans le moteur, sa fiche
dans `Combat_Effets` (chiffres, texte lu par le joueur, coût) — et quand une
règle change, les deux doivent bouger ensemble, sans quoi la Forge annonce une
chose et le combat en fait une autre. Le banc fait tourner le vrai code sur un
Firestore de papier, à partir du VRAI instantané de la base, et tient trois
choses : la migration vise les bons effets avec les bonnes valeurs ; elle est
sans danger à relancer (le second passage n'écrit pas une seule fois — un bouton
qu'on n'ose pas cliquer deux fois n'est pas un outil) ; et une panne réseau ou
un effet manquant n'emporte pas le reste et ne se tait pas.

`apercu_butin.mjs` charge le vrai `style.css` et le vrai balisage
d'`index.html`, remplit l'onglet Inventaire et les trois vues du butin avec les
vraies fonctions de rendu et de VRAIS objets tirés du catalogue, et capture des
écrans (`/tmp/apercu_*.png`) — utile pour juger le rendu à l'œil sans ouvrir le
jeu.

⚠️ `combat_complet.mjs` ramène à zéro la DURÉE des pauses de l'IA. Ne pas
remplacer `setTimeout` par un appel synchrone : au bout de quelques dizaines
d'enchaînements, la chaîne de promesses se bloque et le test paraît figé alors
que le code va bien.

⚠️ `global.window` est unique. Pour comparer deux situations, réactiver le bon
monde avec `activer(w)` avant chaque mesure, sinon les deux mesures portent sur
le même monde et donnent évidemment le même résultat.

`coupe_circuit_partie.mjs` répond à un combat qui s'est mis à bug d'un coup :
la console montrait `Systeme_Parties/<id>` recevoir, à la même poignée de
secondes et depuis le MÊME poste, des écritures venues de `modifierPartieOuEchec`
(une carte jouée, un repos long) ET de `reclamerVerrouIA` (le verrou qui
autorise l'IA à jouer un monstre) — pendant que Firestore rendait
`resource-exhausted` (quota d'écritures dépassé, HTTP 429, pas une simple
transaction doublée). Les deux boucles de retente ne se voyaient pas : chacune
retentait de son côté avec sa propre attente, courte et pensée pour un
« failed-precondition » ordinaire, et la rafale ne s'est jamais calmée — le
combat est resté planté plus d'une minute. Les deux fonctions posent maintenant
un coupe-circuit PARTAGÉ (`window.PAUSE_ECRITURE_PARTIE`, `window.
attendreCoupeCircuitPartie()`) : dès que l'une des deux voit un
resource-exhausted, elle lève une pause de plusieurs secondes, et TOUT LE MONDE
— elle-même au prochain essai, l'autre fonction si elle s'y prend en même temps
— l'attend avant de retaper le document, plutôt que d'ajouter une écriture de
plus à un quota qui déborde déjà. Le banc rejoue les deux vraies fonctions sur
le même faux Firestore scripté (un `resource-exhausted` puis des succès) et
vérifie qu'aucun essai — ni de la carte, ni du verrou — ne tape le document
avant la fin du coupe-circuit levé par l'autre. Note pour les autres bancs qui
extraient `window.modifierPartieOuEchec` directement dans `combat.js`
(`transaction_partie.mjs`, `tour_synchronise.mjs`, `campagne_complete.mjs`) :
ils doivent désormais embarquer aussi le bloc du coupe-circuit
(`window.PAUSE_ECRITURE_PARTIE = ...` jusqu'à `leverCoupeCircuitPartie`), sans
quoi `modifierPartieOuEchec` plante dès son premier essai avec un
`TypeError: window.attendreCoupeCircuitPartie is not a function`.

`titre_preparation.mjs` couvre le gros titre posé devant la piste
d'initiative pendant la préparation : « Sélectionner une compétence » tant
que CE poste n'a pas retenu la carte d'un de ses héros, « En attente des
joueurs » une fois que c'est fait mais que la manche n'est pas bouclée, et
rien du tout en résolution ou une fois que tout le monde a joué
(`window.actualiserTitrePreparation`, appelée depuis `afficherPisteInitiative`
dans combat.js). L'élément est volontairement posé À CÔTÉ de
`#piste-initiative`, jamais dedans : celle-ci porte déjà `.piste-fond` et
`.piste-ombre-sol`, deux éléments à z-index négatif qu'un `backdrop-filter`
voisin fait disparaître (voir le commentaire dans style.css) — le nouveau
titre, lui, peut porter son propre flou sans risque puisqu'il n'a pas ce
genre de voisin. Le banc sert la vraie page en HTTP (comme
`piste_initiative.mjs`) et vérifie les deux textes, leur bascule selon
`Ont_Joue_Ce_Round`/`File_Attente_Combat`/`Combattants_Hors_Jeu`, la
disparition en résolution, et que le bandeau est bien devant la piste
(z-index) avec un `backdrop-filter` posé. Mordant vérifié en retirant l'appel
à `actualiserTitrePreparation` dans `afficherPisteInitiative`.

`pas_de_visionneuse.mjs`, section 8 : Nico voulait être sûr que le petit
bouton rond « compétences » (à côté du bouton fin de tour,
`#btn-hud-competences`) n'ouvre jamais que le deck de SON PROPRE héros —
l'ancienne visionneuse installait n'importe quel combattant cliqué dans
`COMBAT_PERSOS_JOUEUR`, et si un chemin de ce genre revenait, le volet
afficherait la technique d'un ennemi. Le banc rejoue le geste exact de
l'ancien bug (cliquer le portrait de l'ennemi dans la piste ET sur le
plateau), clique ensuite le VRAI bouton `#btn-hud-competences` (pas un appel
direct à `toggleVoletCompetences`), et vérifie que `#combat-liste-competences`
ne contient que la carte du héros du poste, jamais celle de l'ennemi. Mordant
vérifié en appelant temporairement `chargerCompetencesCombat("M1", ...)`
juste avant le clic, pour simuler la régression.

`piste_initiative.mjs`, section 14 : le petit cercle qui porte le chiffre
d'initiative prend maintenant la couleur du palier d'une créature — Petit en
gris, Normal en blanc, Élite en jaune, Boss en rouge
(`window.COULEURS_PALIER_INITIATIVE`, lu depuis `perso.Palier` dans
`contenuTuilePiste`, combat.js) — pour repérer un Boss d'un coup d'œil sans
lire son nom. Un héros n'a pas de palier et garde l'or d'origine. Le banc lit
la couleur RÉELLEMENT calculée par le navigateur (`getComputedStyle`, pas le
CSS écrit en dur) sur la bordure du cercle et sur le texte, pour les quatre
paliers plus un héros. Mordant vérifié en fixant temporairement la couleur à
l'or d'origine dans `contenuTuilePiste`.

`barre_progression_creation.mjs`, section 8 : Nico signalait que les phrases
humoristiques de l'écran de création « défilent trop vite, on n'a pas le
temps de les lire, et certaines paraissent tronquées ». La cause : un rythme
FIXE (3200 ms pour toutes) qui reprenait les phrases longues avant la fin de
leur lecture — d'où l'impression de troncature, une phrase de 72 caractères
n'ayant pas plus de temps qu'une de 50. Chaque phrase programme désormais
elle-même sa prochaine rotation, proportionnelle à sa longueur (~90 ms par
caractère, plancher à 4 s). Le banc pilote les minuteurs à la main (aucune
attente réelle), lit le délai RÉELLEMENT demandé par le code pour chaque
phrase tirée, et vérifie qu'il colle pile à la formule pour les seize
phrases du vrai pool — pas seulement qu'il « semble plus long ». Mordant
vérifié en remettant temporairement le délai fixe à 3200 ms.

`constitution_pv.mjs` couvre l'écran de création des caractéristiques
(app.js, achat de points 5e) : les PV max suivent maintenant la Constitution
POINT PAR POINT. L'ancienne formule (50 + 8 × le modificateur 5e, qui vaut
floor((con-10)/2)) ne bougeait qu'une fois sur deux — Constitution 8 → 9 ne
changeait rien, floor((8-10)/2) et floor((9-10)/2) valant tous deux -1 — et
Nico venait de dépenser un point pour rien à l'écran. La nouvelle formule
(`pvMaxDepuisConstitution`, app.js) est linéaire, 50 + 4 × (con - 10), et
reste rigoureusement cohérente avec l'ancienne échelle : les deux donnaient
déjà 42 PV à Constitution 8 et 74 PV à Constitution 16 (32 PV sur 8 points,
soit 4 PV par point) — seules les valeurs impaires, jusque-là ignorées,
changent quelque chose de plus. Le banc sert la vraie page en HTTP, clique le
vrai bouton « + » de la ligne Constitution, appelle le vrai
`validerCreationCaracs()` (avec un `updateDoc` qui garde la trace de ce qui
est écrit, pour vérifier la valeur SAUVEGARDÉE et pas seulement prévisualisée)
et le vrai `afficherStatsFinales()` (l'affichage d'un héros déjà créé).
Mordant vérifié en remettant temporairement l'ancienne formule.

`drapeau_regime.mjs` a changé de sujet en même temps que le jeu : il
s'appelait « le drapeau, et la promesse de retour arrière » et vérifiait que
`window.REGIME_CERVEAU` (éteint par défaut) gardait intact, derrière lui,
tout l'ancien moteur de synchronisation (verrous, Action_*), au cas où il
faille y revenir après une soirée ratée. Nico a tranché : « le nouveau
cerveau doit être le seul et unique solution possible ». Le drapeau, la case
« Combat : nouveau régime (un seul cerveau) » des paramètres, la fabrique
console `regimeCerveau(true)`, et tous les blocs `if (!window.
REGIME_CERVEAU)` (ancienne synchro rejouée dans app.js, anciens moteurs de
combat/déplacement/carte/fin de tour dans combat.js/mouvement.js/
moteur_effets.js qui retombaient sur une alerte « active le régime cerveau »)
ont été supprimés pour de bon — pas débranchés, supprimés. Le banc vérifie
maintenant l'inverse de ce qu'il vérifiait avant : que REGIME_CERVEAU,
basculerRegimeCerveau, regimeCerveau et la case à cocher ont bien disparu de
CHAQUE fichier de production, qu'aucune redirection vers `regimeDemande`
n'est restée sans sa garde (`window.regimeDemande && window.regimeDemande.
actif()`, simplifiée puisqu'il n'y a plus qu'un régime à distinguer), et que
tout ce que le cerveau garde de son ancienne cohabitation (transactions,
projection, gestion des pannes, reprise après un cerveau mort) reste intact —
supprimer une chose ne devait pas en abîmer une autre. `fenetre_tour.mjs` a
dû apprendre à fournir son propre `window.regimeDuJeu` minimal (reflétant
simplement `PARTIE_DATA`) : `acteurCourantCombat` (sequence_tour.js) ne lit
plus jamais `PARTIE_DATA.File_Attente_Combat` directement, et ce banc n'a
pas de vrai cerveau à côté de lui.

`piste_initiative.mjs`, section 3 renommée : le héros portait un hexagone
doré tiré du portrait de sa fiche (`perso.urlCloudinary`) dans la piste
d'initiative, pendant que les créatures portaient déjà un médaillon rond. Il
porte maintenant le même médaillon rond, avec l'image de son TOKEN de
plateau (`TOKENS_VTT_DATA[id].url`, celle qu'on reconnaît déjà sur la carte)
— pas le portrait de sa fiche, qui reste une image différente. Le monde du
banc donne à H1 un token ET un portrait de fiche volontairement différents,
pour vérifier que c'est bien le premier qui apparaît dans la piste. Mordant
vérifié en remettant temporairement l'hexagone d'origine.

`volet_competences.mjs` : la pointe de la lanière de cuir, repliée, dépasse
maintenant de 100 px au lieu de 72 — Nico la voulait un peu plus visible.
Les deux contrôles qui mesuraient sa hauteur exacte repliée (`>= 55 && <=
95`) ont suivi (`>= 80 && <= 120`). Mordant vérifié en remettant
temporairement `window.POINTE_LANIERE_VISIBLE` à 72.

`reveler_terrain.mjs` (nouveau) couvre l'œil d'or : un petit bouton doré,
collé au bord droit de l'écran juste au-dessus du bandeau de fin de tour, qui
révèle les murs et le terrain difficile déjà posés sur le plateau tant qu'on
le maintient enfoncé. Le piège à éviter était de réutiliser VTT_MODE_MURS ou
VTT_MODE_DIFFICILE pour ça : ces deux drapeaux ne servent pas qu'à
l'affichage, ils arment AUSSI le pinceau de peinture des murs/du terrain
difficile (un tap sur l'hexagone bascule son état) — les allumer pendant tout
un appui de « juste regarder » aurait exposé n'importe quel joueur curieux au
risque de modifier la carte par erreur. Un troisième drapeau, purement
d'affichage (`window.VTT_REVELER_TERRAIN`), a donc été ajouté : `drawHex`
(Plateau.js) l'ajoute en OU à ses deux conditions de rendu, sans jamais le
lire ailleurs, et `activerRevelationTerrain`/`desactiverRevelationTerrain`
(combat.js) ne font rien d'autre que le poser et redessiner. Le banc sert la
vraie page, instancie le vrai `Plateau`, pose un vrai mur et une vraie case
difficile, puis appuie et relâche le VRAI bouton du DOM (souris, avec un
passage par « la souris quitte le bouton en cours d'appui ») — jamais un
appel direct aux fonctions. Il vérifie que rien n'est visible relâché, que
tout apparaît pendant l'appui SANS que VTT_MODE_MURS ni VTT_MODE_DIFFICILE ne
s'allument, que tout redisparaît au relâchement, et que le bouton est bien
petit, discret, collé à droite et posé au-dessus du bandeau — pas dessus.
Mordant vérifié deux fois : une fois en retirant `isRevealMode` des deux
conditions de `drawHex` (les remplissages disparaissent, échec), une fois en
faisant réutiliser `VTT_MODE_MURS` par `activerRevelationTerrain` (le
contrôle « le pinceau des murs reste éteint » échoue).

`combat_complet.mjs` (nouveau) et `firestore_partage.mjs` (son Firestore)
répondent enfin à la question que tous les autres bancs laissaient ouverte :
« trois appareils ouvrent la même rencontre, chacun choisit sa carte — le
combat se lance-t-il ? ». Nico l'a posée après une soirée où, justement, il ne
se lançait pas, en soupçonnant la suppression du drapeau REGIME_CERVEAU. Le
banc ouvre TROIS vraies pages du jeu (Nico, Ben, Adrien), chacune dans son
propre navigateur — donc sa propre identité — branchées sur UN SEUL Firestore
tenu par Node : un faux SDK servi à la place de firebase-firestore.js, qui
parle exactement la langue du vrai (setDoc et son merge, updateDoc et ses
chemins pointés, writeBatch tout-ou-rien, runTransaction en concurrence
optimiste, onSnapshot avec une latence propre à chaque page, les requêtes
triées qui écartent les documents sans le champ du tri). Rien du jeu n'est
découpé : on rejoint la partie par le mot de passe, on ouvre la fenêtre de
combat, le MJ génère la rencontre (créatures, techniques forgées), chacun
touche sa bannière puis le bouton de fin de tour, on tape l'écran pour
lancer chaque tour annoncé, on vise, on résout — trois manches de bout en
bout. Verdict : la suppression du drapeau n'y est pour rien, le combat se
lance et se joue. En revanche, la base réelle répondait ce jour-là « Quota
exceeded » (RESOURCE_EXHAUSTED) : le quota gratuit du jour était épuisé, et
Firestore refusait TOUTES les écritures. Le banc compte donc aussi la facture
exactement comme Firebase (une lecture par document rendu, une par document
ajouté ou modifié dans une écoute, une écriture par document), par manche et
à l'arrêt. Mesure avant correction : à l'arrêt, sans que personne ne joue,
8 640 lectures et 720 écritures PAR HEURE au bout de trois manches — et ça
grossissait à chaque intention. Après : 1 440 lectures et 360 écritures, et
ça ne grossit plus. Le banc vérifie ce plafond, puis épuise le quota exprès
(toute écriture refusée en « resource-exhausted ») : le joueur qui choisit sa
carte doit voir le bandeau « quota épuisé » avec l'heure du retour (9 h, heure
de Paris), son deck doit se rouvrir au lieu de faire semblant que la carte
est partie, rien ne doit entrer dans la file — et le même geste doit
fonctionner dès que le quota revient. Mordant vérifié en retirant le contrôle
`if (!ecriture.ok)` de jouerCarteCombat : le volet reste fermé, échec.

`quota_cerveau.mjs` (nouveau) isole la cause de l'épuisement, en quelques
secondes, sur le VRAI régime (creerRegime) et un Firestore qui facture : le
cerveau écrit un battement de cœur, l'écho de ce battement le faisait
TOURNER, et chaque tour relisait la collection ENTIÈRE des intentions —
chaque pas, chaque carte, chaque fin de tour de la rencontre, jamais
retirés avant la fin. Plus le combat durait, plus chaque battement coûtait.
Trois corrections, trois contrôles, trois morsures vérifiées : l'écho d'un
battement (même combat, même version) ne relance plus le cerveau (morsure :
5 lectures par battement au lieu de 3) ; les intentions ne se lisent plus
que lorsqu'elles sont EN ATTENTE, par une égalité seule sur `traitee` — pas
d'index composite, le tri par arrivée se fait en mémoire (morsure : 300
intentions traitées relues à chaque battement) ; le cerveau ÉCOUTE les
intentions en attente au lieu de les sonder au battement, et traite une fin
de tour en quelques millisecondes même avec un battement d'une minute
(morsure : jamais traitée). Le battement lui-même passe de cinq à dix
secondes (trois tiennent encore dans les trente secondes du délai « cerveau
perdu »). `depot_firestore.mjs` vérifiait l'inverse — « les intentions ne
filtrent rien du tout, la collection est minuscule » — et a changé de
contrôle en conséquence. Deux économies de plus, hors du cerveau : l'écoute
de la liste des parties (utile au seul menu) est coupée quand on entre dans
une partie, et le choix d'une carte ou d'un repos long passe par
`modifierPartieOuEchec`, qui dit si l'écriture a eu lieu.

`reveler_terrain.mjs`, chapitres 6 à 9 : Nico a signalé que l'œil d'or
« ne montre pas tous les murs et terrains difficiles, il en oublie ». Quatre
raisons, chacune couverte et mordante. Une case GOMMÉE est infranchissable
comme un mur (le cerveau la refuse au même titre) mais restait invisible à
l'œil — et un mur ou un terrain difficile peint PAR-DESSUS une case gommée
aussi, alors que l'outil de peinture les montrait : l'œil les dessine
maintenant, en noir comme un mur (lu au pixel près sur le vrai canvas). Un
pion posé sur une case difficile la cachait : pendant l'appui, les pions
passent à 35 % d'opacité. Un instantané de Combat_VTT (un pion qui bouge sur
un autre appareil) rapportait la liste des murs ENREGISTRÉE et remettait
toute la couche à zéro, effaçant le mur que le MJ était en train de peindre :
tant que son pinceau est en main, la couche qu'il peint n'est plus
réécrasée. Enfin, fermer la fenêtre de combat pinceau en main reposait
l'outil « sans sauvegarder », mais laissait les cases peintes dans la
mémoire du seul appareil du MJ — invisibles, jamais envoyées aux autres,
mais bloquantes pour les chemins calculés là, et pour le cerveau s'il y
tourne : des murs que l'œil des joueurs ne pouvait pas montrer. L'appareil
revient désormais au terrain enregistré. Le faux Firestore du banc garde ses
écoutes pour livrer lui-même un instantané de Combat_VTT.

### Une arme qui brûle ne doit pas empêcher de jouer

Nico a posé sa zone, et plus rien. La console disait tout : « WriteBatch.set()
called with invalid data. Unsupported field value: undefined ». Firestore
refuse la moindre valeur `undefined`, et c'est l'intention ENTIÈRE de la carte
qui tombait : la technique n'arrivait jamais au cerveau, le tour restait figé.
Le trou venait de l'arme. Quand elle porte un état (brûler, geler, étourdir…),
`appliquerEquipementALaCarte` l'ajoute aux cibles de la carte — et y posait
`idProvocateur: undefined` dès que l'état n'était pas une Provocation. Le champ
n'existe plus que pour la Provocation. `carte_sans_trou.mjs` passe chacun des
neuf états qu'une arme peut porter dans le vrai code, et fouille le résultat
jusqu'au fond des tableaux (morsure : huit états sur neuf troués). Et parce
qu'un champ vide ne doit plus jamais coûter une technique, le régime retire
toute valeur `undefined` d'une intention avant de l'envoyer, et la trace dit
laquelle (🧹). Le chapitre « un champ vide ne coûte jamais une technique » de
`regime_cerveau.mjs` rejoue la carte de Nico avec une base aussi stricte que la
vraie : l'intention part, la cible prend le coup, la file avance (morsure :
intention refusée, cible intacte, file bloquée). Pourquoi aucun banc ne l'avait
vu : leurs faux Firestore acceptaient `undefined`. Celui de `regime_cerveau.mjs`
et celui de `firestore_partage.mjs` le refusent désormais avec le message exact
du SDK — `combat_complet.mjs` joue donc un combat entier sous cette règle.

### L'étalement divise par le nombre de tours — dégâts et soins, jamais un état

Nico : « 10 dégâts étalés sur 2 tours, c'est 5 dégâts sur chacun de ces
tours », et l'étalement « ne doit pas s'appliquer sur les effets, uniquement
sur les dégâts, les soins, la distance, les zones ». Trois étages bougent.
**La Forge** (`etalement_sans_degats.mjs`) offre l'étalement sur une attaque,
un SOIN, une Zone ou une Distance, et le grise sur un état ou un bouclier ; une
carte qui ne fait que soigner peut désormais étaler son soin. Le bouton ⏳ est
offert sur l'étalement : chaque cran ajoute un tour, donc un diviseur de plus,
et le texte le dit (« divisés par 3 … pendant 3 tours ») — le générateur de
monstres écrit le même texte, `textes_reels.mjs` y veille. **L'extraction**
(`moteur_effets.js`) lit le nombre de tours (colonne Tours, 2, plus les crans
⏳) ; posé sur une Distance ou une Zone, l'étalement gagne les dégâts et les
soins de toute la carte ; posé sur un état, il n'étale rien. **Le noyau**
(`partsEtalees`, `moteur_pur.js`) divise le montant final en N parts entières
qui font exactement le total (10 sur 3 tours : 4, 3, 3) ; rien au lancement,
une part par fin de manche, et l'état s'en va avec la dernière. Un second
étalement s'ajoute part à part à ce qui reste au lieu de s'allonger au bout de
la file. Un soin étalé pose « Soin étalé » (vert sur le pion), que le cerveau
rend une part par manche sans dépasser la vie maximum. `etalement_tours.mjs`
tient les trois étages ; treize morsures, une par règle, font chacune tomber au
moins un contrôle.

### Un héros qui vient de naître se découvre par ce qu'il porte

À la validation des caractéristiques, la fiche du nouveau héros s'ouvre sur
l'onglet Inventaire — son arme et sa tenue de départ — ou y bascule si elle
était déjà ouverte. Une fiche ouverte depuis la liste des héros garde les
Caractéristiques. `ouverture_inventaire.mjs` charge la vraie page, valide la
création pour de vrai et lit l'onglet allumé (morsures : fiche neuve sur les
Caractéristiques ; fiche déjà ouverte qui ne bascule pas).

### Le nom du héros porte enfin une ombre nette

Nico : « rajouter une ombre sous le nom du personnage au-dessus du bouton fin
de tour ». Le nom vit dans un `<span>` en `background-clip: text` — un dégradé
clair qui se fond dans un fond clair sans un relief net dessous. Une seule
ombre large et floue y était déjà posée (`filter: drop-shadow`), mais trop
diffuse pour se lire comme une ombre PORTÉE. Un second `drop-shadow`, quasi
sans flou et collé aux lettres, s'empile sur le premier — les deux tiennent
dans le même `filter`, l'un n'efface pas l'autre. Le chapitre 12 de
`hud_heros.mjs` lit le `filter` calculé par le navigateur et vérifie les deux
ombres (morsure : sans la nouvelle, une seule reste, l'ombre nette manque).

### La Forge ne propose que l'arme qu'on tient vraiment en main

Nico : dans le menu « Type d'Attaque », les quatre armes physiques (légère
CAC, lourde CAC, polyvalente, légère Distance) ne doivent montrer que celle
qui correspond à l'arme réellement équipée ; Magie et Sans arme restent
proposées en toutes circonstances, l'une ne dépendant d'aucune arme, l'autre
étant justement faite pour s'en passer. `window.ouvrirMenuArme` (competences.js)
lit désormais l'équipement du héros (`armesEnMain`, via `persoDocVersFront` sur
la fiche chargée à l'ouverture de la Forge) et masque les boutons des trois
autres types. Une arme à deux mains ne compte qu'une fois (même identifiant
dans les deux mains) ; deux armes d'une main de types différents montrent
les deux ; un bouclier seul, ou toute autre absence d'arme physique, masque
les quatre. Une fiche introuvable ne bloque rien : les quatre restent
proposées plutôt que d'empêcher de forger une technique de corps à corps ou
de tir — même principe que `window.peutEquiper`. `forge_arme_equipee.mjs`
charge la vraie page (Firebase remplacé par des doublures) et vérifie chaque
cas ; retirer le filtre ou la détection fait tomber les mêmes contrôles.

### Le sablier du repos long ne restait pas toujours sur sa case

Nico : « quand on fait repos long y'a encore les traces de texte avec sablier
sur le côté gauche de l'écran qu'il faut virer ». Le sablier flottant («
Repos Long — Concentration et souffle ») est un `<div>` posé à gauche de
l'écran (`apercu-repos-long-ui`), montré tant que ce héros reste en tête de
file avec sa carte « REPOS_LONG », et refermé sinon — mais seulement dans les
branches d'`actualiserEtatCarteCombat` qui exigent un `persoActuel`. Le moindre
trou (la liste des héros du poste vidée puis reconstruite entre deux
combats, un index qui pointe un instant dans le vide) faisait sortir la
fonction AVANT ces branches, sans y toucher — et le sablier d'un repos déjà
résolu restait affiché, parfois jusqu'au combat suivant. Il se referme
maintenant dès l'entrée de la fonction, avant tout retour anticipé. Vérifié
en rejouant le trou dans un vrai navigateur (morsure : sans le correctif, le
sablier reste à l'opacité 1 après le trou).

### Le déplacement met moins de temps à démarrer, surtout sur iPad

Nico : « quand on valide le déplacement d'un perso il met un peu de temps
avant de lancer l'animation — sur iPad, pas sur PC ». Valider (et annuler) un
déplacement appelait `appliquerTokensVTT` : un redessin ENTIER de tous les
pions du plateau — ombre, halo de sélection, halo de bouclier magique (des
filtres SVG animés) pour chacun — dans le seul but d'effacer la petite croix
rouge d'annulation d'UN SEUL pion. Ce redessin s'exécutait juste avant
d'envoyer le chemin au cerveau, donc avant tout le reste ; et Safari met bien
plus de temps que les autres moteurs à reconstruire des filtres SVG (le même
constat avait déjà fait choisir un dégradé plutôt qu'un flou pour l'ombre au
sol des pions). `window.retirerCroixDeplacement` retire directement la croix
du seul pion concerné, sans reconstruire quoi que ce soit d'autre — les
autres redessins, déclenchés par de vrais changements venus de Firestore,
continuent comme avant. `croix_deplacement_legere.mjs` vérifie, sur le vrai
DOM, qu'aucun redessin complet n'a lieu et que le reste du pion (son halo) ne
bouge pas — même référence DOM avant et après (morsure : sans le correctif,
la croix reste et un redessin est compté).

### Une carte qui frappe et soigne se vise en deux temps

Nico : « quand on met un soin sur une compétence après une attaque, il soigne
la cible de l'attaque ; ça devrait soigner soi-même ou un allié ». Le ciblage
n'avait qu'une cible pour toute la carte : viser l'ennemi la posait sur
l'attaque ET sur le soin. Il a désormais deux phases. La première vise ce qui
frappe (attaques, états) ; au moment de résoudre, si la carte porte aussi un
soutien (soin, bouclier, absorption) resté sans cible, `passerAuCiblageDuSoutien`
démonte le ciblage de l'attaque — zone comprise — et ouvre celui du soutien :
« Qui reçoit le soin ? Toi-même ou un allié. », le lanceur présélectionné (un
tap sur ✔ suffit), un allié au choix, un ennemi refusé. Une seule carte part
ensuite au cerveau, chaque effet avec sa propre cible. Un soin posé DANS la
zone ne demande pas de second geste : la zone blesse ce qu'elle couvre et ne
soigne que les alliés qu'elle couvre (`validerZoneAoE` trie désormais par
effet). Chaque effet extrait retient pour cela si son action porte la zone
(`enZone`). Une carte qui ne fait que frapper, ou que soigner, n'a qu'une
phase, comme avant. Même règle chez les créatures (`jouerCreature`) : le soin
d'une carte mixte revient à la créature, jamais à sa victime.

### Après un Bond, le sort part de la case d'arrivée

Nico : « une compétence avec bond puis une zone : la sélection de zone s'est
faite sur mon emplacement d'avant le bond ». Le Bond est une demande au
cerveau : le pion ne rejoint sa case qu'une fois le cerveau revenu (sur iPad,
bien après les 750 ms d'attente), et tout le ciblage se mesurait depuis le
pion. `resoudreBondInteractif` rend maintenant la case d'atterrissage, que le
ciblage retient (`origineLanceur`) ; `positionCiblage` la sert pour le lanceur
partout — zone collée à lui, cases où poser une zone à distance, portée,
ligne de vue, anneaux, soin sur soi. `ciblage_soutien_bond.mjs` joue les deux
signalements sur le vrai moteur_effets.js, du premier clic à l'intention
envoyée, plus le cas des créatures dans le cerveau ; sept morsures, une par
correctif, font chacune tomber au moins un contrôle.

### Le soin de zone porte à deux cases même au contact d'un ennemi

Nico : « j'ai un soin à distance deux, mais la sélection ne se fait qu'autour
de moi ». Le soin à cible unique portait déjà à deux cases ; c'était la ZONE de
soin qui se trouvait ramenée à une case par la règle de l'engagement (un
lanceur collé à un ennemi ne pose ses zones qu'à son contact). Cette règle
empêche de bombarder de loin quand on est au corps à corps : elle n'a pas de
sens pour un soin. `casesPosablesZone` et les deux gestes de la souris (survol
et clic) laissent désormais un soin de zone à sa pleine portée, engagé ou non ;
une zone offensive engagée reste, elle, collée au lanceur.

### Bouclier, Absorption, Contre : des pourcentages, chacun sur sa nature de dégâts

Le grimoire dit « créer un bouclier de 25 % des PV restants de la cible » ; le
code lisait la Valeur comme des POINTS, d'où un bouclier de 30 PV tout rond. La
Valeur est maintenant un pourcentage des PV actuels de la cible, par cran,
plafonné par le Pourcentage max du grimoire (un bouclier posé sur une cible à
40 PV en donne 10). La migration de la base (bouton « Mettre la BDD à jour »)
passe la Valeur de EFF_BOUCLIER_MAGIQUE de 30 à 25 ; les anciennes cartes qui
ne portent que des points gardent leur comportement.

L'Absorption était bien un pourcentage, mais elle rognait TOUS les dégâts : elle
ne touche plus que les dégâts magiques, comme le dit son texte, et son plafond
est lu dans le grimoire. Le Contre, lui, n'existait tout simplement pas : il
est désormais extrait des cartes, posé comme état sur l'allié visé, et annule
sa part des dégâts PHYSIQUES en renvoyant 10 % de la frappe à l'attaquant
(bouclier de l'attaquant d'abord, chute s'il tombe à zéro). Un effet de soutien
ne peut plus être « esquivé » par celui qui le reçoit. `bouclier_absorption_contre.mjs`
joue tout cela sur le vrai moteur_pur.js et le vrai moteur_effets.js ; huit
morsures font chacune tomber au moins un contrôle.

### Un objet à bénédiction de soin cassait la réserve de butin

En faisant tourner la suite, `combat_complet.mjs` a une fois échoué sur
« WriteBatch.set() called with invalid data. Unsupported field value: undefined
(… Combat_Butin/reserve_normale … items[1].effets[0].buffSoi) ». Un objet Très
rare ou Épique qui tirait une bénédiction de soin recopiait aussi « buff »,
« buffSoi » et « chance » — vides — et Firestore refuse alors le document
ENTIER : la réserve de butin préparée à l'avance ne s'écrivait pas.
`fabriquerObjet` ne recopie plus que les champs présents.
`objets_sans_undefined.mjs` fabrique des milliers d'objets, sur chaque modèle
et chaque rareté, et les fouille jusqu'au fond (morsure : l'ancien code tombe
dès le premier tirage à bénédiction).

### La Poussée reste à deux cases, quel que soit le nombre de points

Nico : « dans la Forge, mettre des points à Pousser augmente le pourcentage ET
le nombre d'hexagones ». Le moteur a toujours poussé de 2 cases ; c'est le
texte de la Forge qui mentait. `formatterTexteEffet` multiplie la Valeur du
grimoire par le nombre de points — juste pour des dégâts, faux pour la Poussée,
dont la Valeur (2) est une DISTANCE : 4 points annonçaient « 8 hexagones ».
Même travers pour la Traction (3 cases, « 9 hexagones » à 3 points). Pour ces
deux effets, la Valeur n'est plus multipliée : seul le pourcentage grimpe.
Les cartes des monstres (`texteEffet`, monstres_competences.js) écrivaient
le même mensonge et suivent la même règle ; `textes_reels.mjs` ne se contente
plus d'afficher « le piège » : il échoue si la distance grandit.

Au passage, le plafond de chance de la Poussée côté moteur était écrit en dur
à 50 %, alors que le grimoire dit 60 % et que la Forge laisse monter jusque-là :
il est maintenant lu dans le grimoire (50 % si la base n'en donne pas). La note
de EFF_POUSSEE dans la migration dit désormais que la distance est fixe. Rien
d'autre à changer dans la base.

### L'avatar au-dessus du bouton de fin de tour, un peu plus grand

`REGLAGES_HUD.avatar` passe de 376 à 410 px de haut (environ +9 %, à l'échelle
du bandeau comme tout le reste). Son pied ne bouge pas : il grandit vers le
haut, et son bord droit recule de 10 px pour qu'il reste centré sur le bouton.

`poussee_forge_avatar.mjs` vérifie le texte de la Forge (vrai competences.js),
ce que la carte extrait (vrai moteur_effets.js) et la taille posée sur la page
(vrai hud_disposition.js) ; chacun des trois fichiers d'avant fait tomber au
moins un contrôle.

### Le bouton OK, petit, sous la piste d'initiative

Nico : « le bouton OK pour voir l'animation du personnage en cours, fais-le plus
petit et mets-le en dessous de la barre d'initiative ». Il n'avait aucune
position à lui : posé dans le voile sans ancrage, il tombait dans le coin
haut-gauche, sous la croix rouge, en police de 30. Il est maintenant centré,
en police de 15, et `rafraichirVoileTour` lui donne son `top` au moment de
l'afficher, d'après le bas RÉEL de `#piste-initiative` plus 10 px : la piste
change de hauteur selon l'écran, un nombre appris par cœur aurait fini dessus
ou loin d'elle. Le banc donne à la piste une hauteur inhabituelle (150 px) pour
s'assurer que le bouton la suit vraiment.

### L'outil provisoire « ⚙ HUD » revient, pour l'encart de tour

Nico veut régler lui-même, à l'écran, la plaque qui montre la technique qui va
être lancée, « de l'image de fond au texte ». `reglage_encart.js` — un fichier
à part, avec sa propre ligne dans index.html, pour partir d'un seul coup quand
les nombres seront recopiés — ajoute en combat une poignée « ⚙ HUD » (à gauche,
à mi-hauteur) qui ouvre une boîte de flèches : plaque entière, image de fond
seule, médaillon, avatar en pied, états, nom du combattant, nom de la
technique, détail de l'attaque, ligne d'attente. Chaque ligne a ses quatre
flèches et ses boutons de taille ; un appui long répète (sur iPad, taper vingt
fois serait interminable). « Figer » garde l'encart à l'écran avec un exemple,
« Portrait » bascule le portrait affiché entre avatar en pied et médaillon —
les deux formes n'ont pas les mêmes mesures —, « ⇄ » change la boîte de côté,
« Défaut » revient aux valeurs du code, et « 📋 Extraire le code » affiche (et
copie) un bloc prêt à recopier dans `REGLAGES_HUD`.

L'outil ne pose rien lui-même : il modifie `window.REGLAGES_HUD` et redemande
la pose à `hud_disposition.js`. Ce qui se voit pendant le réglage est donc
exactement ce que le jeu fera avec les mêmes nombres. Seul ajout permanent :
`encartFond` { x, y, echelle }, qui déplace et agrandit l'image de fond SEULE
par `transform` — sans toucher à la boîte, donc sans rien décaler de ce qui se
mesure en pourcentage d'elle. Ses valeurs par défaut ne changent rien.

`reglage_encart.mjs` sert la vraie page : chaque flèche est cliquée et on
mesure à l'écran que l'élément visé bouge dans le bon sens, et lui seul ; le
code extrait est relu comme du JavaScript ; un rechargement garde les
réglages ; hors combat, poignée et boîte disparaissent. Morsures : l'ancien
combat.js (bouton non recalé sur la piste), l'ancien style.css (gros, dans le
coin), l'ancien hud_disposition.js (le fond ne bouge pas) et la page sans
l'outil font chacun tomber des contrôles.

### La triche des créatures, revue à la baisse, et +8 % de Peur et d'Étourdi

Nico a revu le bonus fixe que les créatures ajoutent à ce qu'elles infligent
et soignent : Petit 0, Normal 1, Élite 2, Boss 3 (au lieu de 3, 4, 5, 6). Le
tableau `TABLE_BONUS_MONSTRE` (moteur_pur.js) reste le seul endroit à toucher ;
le bonus s'ajoute toujours au brut de la carte, avant les résistances.

Nouvelle triche, sur deux états seulement : la Peur et l'Étourdi lancés par une
créature prennent 8 points de chance de plus, quelle que soit sa stature,
plafonnés à 100 (`chanceEtatDe`). Le bonus vaut au jet de la carte
(`tirerDesCarte`) comme pour une zone persistante, dont la chance est figée
au lancement (`creerZonePure`). Un héros n'y a jamais droit, et aucun autre
état ne bouge.

`moteur_pur.mjs` (chapitres 14, 14 bis et 17) vérifie le tableau, les dégâts
et les soins réels, et le jet sur un dé fixe (45 contre une Peur à 40 % : la
créature la pose, le héros la manque). Le contrôle du soin partait jusqu'ici
d'une créature presque à son maximum : l'ancien et le nouveau bonus butaient
tous deux sur le plafond de 70 PV, et le test ne mesurait rien. Il part
maintenant de 40 PV.

### La Purification : un état en moins, à coup sûr

Nico a changé la fiche dans le grimoire : « Enlève un état aléatoire sur la
cible », Valeur 1, Pourcentage de base 0, Pourcentage max 1, coût fixe de 6.
Avant : « 50 % de chance d'enlever tous les effets négatifs ». Lue par l'ancien
code, la nouvelle fiche donnait une purification qui ne se déclenchait JAMAIS
(la chance était le Pourcentage de base, désormais 0) et qui soignait 1 PV (la
Valeur lue comme un montant de soin).

L'extraction (moteur_effets.js) lit maintenant la Valeur comme un NOMBRE
d'états (`purifNombre`) et fixe la chance à 100 % — un Pourcentage de base
encore renseigné resterait lu comme une chance. Une Purification ne soigne
rien ; posée en modificateur d'un Soin, elle laisse le Soin soigner.

Le noyau (moteur_pur.js) retire un état NÉFASTE tiré au hasard, et plus toute
la liste : l'ancien code effaçait aussi l'Absorption, le Contre, l'Élan et les
bénédictions — purifier un allié lui ôtait ses protections. `estEtatNefaste`
épargne ces états-là (et tout ce que l'équipement pose). Le dé du choix est
tiré avec les autres (`purifJet`, dans tirerDesCarte) : tous les postes
retirent le même. L'écran dit ce qui est parti : « ✨ Purifié : Glacé »
(pont_combat.js).

`purification.mjs` passe la vraie fiche au vrai moteur_effets.js, puis vérifie
le jet, la résolution et le message ; les anciens moteur_effets.js,
moteur_pur.js et pont_combat.js y font chacun tomber des contrôles.
`moteur_pur.mjs` (chapitre 7) vérifie le choix au dé, les états épargnés et
une carte qui en retire deux.

### Le Repli : frapper, puis décrocher

Nouvel effet demandé par Nico : « Repli — coût 6 — Dextérité — se déplace de 3
cases après avoir attaqué, avec 60 % de chance d'éviter les attaques
d'opportunité ». Il existe maintenant partout.

**La base.** La migration (« Mettre la BDD à jour ») sait désormais CRÉER un
effet (`creer: true`) : EFF_REPLI est écrit en entier la première fois, puis
jamais réécrit, pour que les réglages faits à la main dans le grimoire tiennent.
Valeur 3 = cases de marche ; Pourcentage de base 60 = chance d'éviter ; un seul
cran (Pourcentage max 60). La fenêtre des effets (Paramètres) et la Forge le
lisent comme les autres : c'est une action « Action/Global », comme le Bond.

**La règle** (mouvement_pur.js, `resoudreRepli`). Une MARCHE, pas un saut : ni
mur, ni vivant traversé (`cheminsDeRepli`, un parcours en largeur de 3 pas au
plus, la seule définition des cases atteignables — pour l'écran, pour l'IA et
pour le cerveau). Elle est gratuite (la carte l'a payée). Chaque ennemi quitté
porte son attaque d'opportunité, mais le repli tire d'abord un dé à lui : 60 %
et le coup est évité (« Repli 💨 »), sinon la défense ordinaire joue. Immobilisé
ou à terre, on ne se replie pas.

**Pourquoi la case part AVEC la carte.** Dans le cerveau, une carte clôt le
tour de son lanceur ; une demande de déplacement envoyée après elle serait
refusée (« c'est au tour de X »). Le joueur choisit donc sa case de repli juste
après avoir visé (`choisirCaseRepli`, même écran assombri que le Bond ; taper
son propre pion = rester), la case voyage dans l'intention de carte, et le
cerveau joue l'attaque, puis la marche de repli, puis la clôture — dans la même
entrée de journal. La portée et la chance reçues sont bornées (6 cases, 100 %).

**Les créatures.** Leur carte transporte son repli (regime_cerveau.js) ; après
avoir frappé, `choisirRepli` (ia_pure.js) les emmène vers la case la plus
éloignée de l'adversaire le plus proche, en évitant le contact et les zones
qui brûlent. Le générateur (monstres_competences.js) donne une affinité au
Repli selon l'archétype (8 pour un tireur ou un soutien, 1 pour un tank) et pose
parfois, chez ceux qui gardent leurs distances, un Repli juste après l'attaque.

**L'écran.** « ↩️ Repli ! » s'annonce, puis les pas du repli filent plus vite,
sans petit bond, en laissant sur chaque case quittée une ombre du pion qui
s'efface (mouvement.js, `laisserTraceRepli`). Une opportunité évitée dit
maintenant CE qui l'a évitée (le repli, la dérobade du Vargen, la parade…).

`repli.mjs` suit tout cela sur le vrai code — noyau, cerveau, IA, extraction
réelle de la carte, parcours du joueur jusqu'à l'intention envoyée (vrai clic),
écran, générateur — ; `migration_effets.mjs` vérifie la création de la fiche et
qu'un Repli réglé à la main n'est jamais écrasé. Morsures : chacun des fichiers
d'avant (mouvement_pur, cerveau_combat, ia_pure, moteur_effets, pont_combat,
monstres_competences, mouvement, regime_cerveau) fait tomber des contrôles.

### Le Bond placé après l'attaque saute enfin

Trouvé en construisant le Repli, qui avait le même problème. Une carte
« Attaque, puis Bond » visait, envoyait la carte au cerveau, PUIS demandait le
saut. Mais la carte clôt le tour de son lanceur : la demande de saut arrivait
sur un tour déjà passé, le cerveau la refusait (« c'est au tour de X ») et le
pion ne sautait jamais. Même remède que le Repli : la case d'atterrissage se
choisit avant l'envoi (`resoudreBondInteractif` avec `choisirSeulement`), voyage
dans l'intention de carte (`bond: { vers, portee }`), et le cerveau joue
l'attaque, le saut (`resoudreBond`, même géométrie qu'avant), puis la clôture.
Avec un Repli sur la même carte, le repli part de la case d'atterrissage. Le
Bond EN TÊTE de carte ne change pas : il se joue avant, pendant que le tour est
encore ouvert. `bond_apres_attaque.mjs` montre l'ancien refus, puis le nouveau
chemin dans le cerveau et dans le vrai parcours du joueur ; les anciens
cerveau_combat.js, moteur_effets.js et regime_cerveau.js y échouent.

### L'Aveuglement : quatre cases de noir

Deuxième effet demandé par Nico : « Aveuglement — coût 1 — Dextérité — 10 % de
chance (max 70 %) d'aveugler la cible, sur 2 tours. 4 hexagones autour de la
cible sont dans le noir : impossible d'y cibler un ennemi. » Précisions : les
4 cases sont tirées au hasard ; un monstre aveuglé ne choisit pas ce qui s'y
tient ; un joueur aveuglé voit un brouillard noir sur ces cases — lui seul — et
ne peut y viser ni ennemi ni allié ; une zone les touche quand même ; l'effet
dure son temps.

**La base.** EFF_AVEUGLEMENT est créé par la migration (`creer`), comme le
Repli : état « Physique », crans de 10 %, plafond 70 %, 2 tours. La Forge le
range avec les autres états (bouton ⏳ compris).

**La règle** (moteur_pur.js). L'état s'appelle « Aveuglé ». Quand il prend,
`tirerDesCarte` tire 4 directions parmi les 6 voisines (`tirerDirectionsAveugle`),
avec les autres dés : tous les postes voient le même noir, et les cartes sans
Aveuglement gardent exactement leur suite de dés. L'état retient des
DIRECTIONS, pas des cases : le noir suit l'aveuglé quand il bouge — c'est sa vue
qui est atteinte, pas le sol. Aveuglé de nouveau, le nouveau coup choisit un
nouveau noir. `casesDansLeNoir` / `estDansLeNoir` disent ce qui est caché.
C'est un état néfaste : la Purification peut l'ôter.

**Le joueur aveuglé** (moteur_effets.js). `ajouterCibleCiblage` refuse toute
cible — ennemi comme allié, attaque comme soin — qui se tient dans son noir
(« Dans le noir 🌫️ »), et aucun anneau de ciblage ne s'y dessine. Une zone,
elle, passe par `validerZoneAoE` et frappe ce qu'elle couvre. Le brouillard
(`dessinerBrouillardAveuglement`) n'est dessiné QUE pour les héros de l'appareil
(`COMBAT_PERSOS_JOUEUR`) : un noir épais qui ondule (turbulence SVG animée et
volutes), posé au-dessus des pions (z-index 20 contre 10), qui suit le pion et
s'efface avec l'état. Tout le monde lit « Aveuglé 🌫️ » quand l'état prend.

**Les créatures.** `choisirPosition` (ia_pure.js) pénalise les cases d'où sa
cible serait dans son noir (sauf carte de zone) ; `jouerCreature` refuse de
lancer une carte à cible unique sur ce qui est dans le noir et le dit
(« aveuglée : sa cible est dans le noir »). Le générateur range l'Aveuglement
parmi les états (limite de deux altérations par carte comprise) avec une
affinité de 7 pour les tireurs et les combattants au contact ; l'IA le compte
parmi les altérations (une illusion le refuse).

`aveuglement.mjs` suit tout cela sur le vrai code : tirage et pose, noir qui
suit, renouvellement, créature immobile qui renonce, créature libre qui se
place pour voir (vingt tirages sur vingt), zone qui frappe quand même,
extraction réelle (crans, plafond 70 %, ⏳), ciblage refusé (ennemi et allié),
anneaux, zone, brouillard chez l'aveuglé et pas ailleurs, générateur. Morsures
sur moteur_pur, moteur_effets, ia_pure, cerveau_combat, pont_combat,
monstres_competences et monstres_ia.

### L'Aveuglement revu : trois cases, fixes, point noir

Nico a tranché après le premier essai : le noir RESTE sur les cases de départ
(il ne suit plus l'aveuglé), il ne couvre que 3 cases, et le point de l'état
sur le pion est noir (#000000, libre jusque-là). L'icône de l'état sera fournie
plus tard : l'œil barré dessiné en SVG tient la place en attendant.

L'état « Aveuglé » ne retient donc plus des directions mais des CASES
(`casesDuNoir`, calculées autour de la case de la cible au moment où il prend) ;
`casesDansLeNoir` / `estDansLeNoir` ne dépendent plus de là où se tient
l'aveuglé, et le brouillard ne bouge plus quand il s'éloigne. Aveuglé de
nouveau, le nouveau noir se tire autour de sa nouvelle case.

Conséquence pour les créatures : puisque le noir ne se déplace plus avec elles,
changer de case ne rend pas visible une cible qui s'y tient. `choisirCible`
(ia_pure.js) écarte donc d'emblée tout ce qui est dans le noir (sauf carte de
zone) : la créature va vers ce qu'elle voit. La garde de `jouerCreature`
(cerveau_combat.js) reste en second rideau.

La migration sait maintenant remettre à jour une fiche déjà créée
(`majSiPresent`) : si le bouton avait déjà été pressé avec l'ancienne règle,
seules les Notes d'EFF_AVEUGLEMENT passent à « 3 hexagones… fixés » ; un
pourcentage réglé à la main dans le grimoire n'est pas touché.
`aveuglement.mjs` et `migration_effets.mjs` le vérifient (vingt tirages sur
vingt : Naomi, dans le noir, n'est jamais visée et la goule marche vers Ben) ;
morsures sur moteur_pur, moteur_effets, ia_pure, combat.js et app.js.

### Le rééquilibrage de Nico, suivi partout — y compris par les monstres

Nico a rééquilibré les techniques dans le grimoire : attaques et soins à 3 pour
2 PC, Absorption et Contre à 6 PC plafonnés à 60 %, Confusion 6 %/48 %,
Immobilisation 10 %/50 %, Peur 10 %, Poussée 15 %/60 %, Provocation plafonnée à
60 %, Étalement « Cout / 1.2 »… La base est lue en direct par la Forge ET par le
générateur de monstres ; ce qui ne suivait pas, c'était ce que le code écrivait
en dur :

- **les plafonds de chance** des états dans l'extraction de carte
  (moteur_effets.js) : Immobilisation, Confusion et Provocation restaient
  bloquées à 40 % en combat alors que la Forge annonçait 50, 48 et 60. Chaque
  plafond vient maintenant du Pourcentage max du grimoire
  (`plafondDuGrimoire`), l'ancien chiffre ne servant plus que de secours ;
- **la ristourne de l'Étalement** : la Forge (competences.js) et le générateur
  (monstres_competences.js) divisaient toujours par 1,3. Elle se lit dans le coût
  au grimoire (« Cout / 1.2 ») — `diviseurEtalement`, secours à 1,3.

**Le bouton « Mettre la BDD à jour » n'écrase plus l'équilibrage.** Sa règle
remettait le coût de l'Étalement à « Cout / 1.3 » et la Valeur du Bouclier à 25 :
ces deux champs ne sont plus touchés (seuls les textes et notes le sont).

**Contre et Absorption, vérifiés sur la vraie base** : chaque attaque réelle part
avec le bon type (légère et lourde en physique, magique et mots de pouvoir en
magique) ; le Contre annule sa part des dégâts physiques et renvoie 10 %, sans
toucher à la magie ; l'Absorption annule sa part des dégâts magiques et soigne de
10 %, sans toucher au physique ; un cran vaut la Valeur du grimoire (20 %),
plafonné à son Pourcentage max (60 %).

L'instantané de la base utilisé par les bancs (effets_reels.json) a été relu
depuis Firestore, en lecture seule. Sur 4 140 cartes de monstres générées avec,
le coût (fatigue, initiative, PC) est identique à celui de la vraie Forge —
`cout_reel.mjs`, qui fait désormais tomber la suite en cas d'écart (il ne
faisait que l'afficher). À budget égal, une technique de monstre frappe un peu
moins fort qu'avant (Normal : 7,9 → 6,4 dégâts de socle par carte ; Boss :
9,3 → 8,1) : c'est l'équilibrage voulu — une attaque rend 1,5 dégât par PC au
lieu de 2 —, le même pour les joueurs.

Bancs mis à jour pour la nouvelle base : `cout_et_tir.mjs` (valeur de l'attaque
lourde lue dans la base), `provocation.mjs` (le vrai `plafondDuGrimoire`, et un
grimoire à 60 %), `migration_effets.mjs` (Paralysie déjà partie, coût de
l'Étalement et Bouclier intacts). Morsures : l'ancien moteur_effets.js rebloque
trois plafonds à 40 % ; un générateur resté à 1,3 fait diverger 484 cartes.

### Pas de Persistance terrain sur un soin

Nico : « fais en sorte qu'on ne puisse pas mettre de persistance sur les soins.
Zone oui, mais grise la persistance. » C'est le contraire d'une règle posée
plus tôt (la nappe verte qui soigne), et il faut qu'elle tienne partout :

- **la Forge** (competences.js) : sur une action de Soin (ou Guérison),
  « Persistance terrain » apparaît grisée « (non compatible) » ; la Zone reste
  disponible, et rien ne change sur une attaque ;
- **le moteur** (moteur_pur.js, `creerZonePure`) : une nappe ne porte plus
  jamais de soin. Sans cela, une carte « Attaque + Persistance » avec un Soin sur
  une autre action laissait quand même une zone… qui soignait — l'ancien noyau
  donnait même la priorité au soin sur les dégâts pour le type de la zone. Une
  ancienne carte qui portait une persistance sur un soin ne laisse donc plus
  rien au sol ;
- **les monstres** (monstres_competences.js, `effetAutorise`) : le générateur ne
  pose pas de Persistance sur une action de soin.

`persistance_soin.mjs` rejoue le vrai bloc du menu de la Forge et le
générateur ; `zones_cerveau.mjs` (section 8) vérifie qu'un soin ne laisse pas de
nappe et qu'une carte attaque + soin ne garde au sol que ses dégâts. Morsures :
l'ancienne Forge laisse la persistance sélectionnable, l'ancien noyau crée une
nappe de soin.

### Pas de Persistance terrain sur un DOT

Nico, juste après : « Et fais aussi pas de persistance pour les dot. » Le DOT,
c'est l'Étalement (le mod « Durée étalement dégâts », que la Forge appelle aussi
DOT) : des dégâts qui ne tombent plus d'un coup mais en parts, une à chaque fin
de manche. Les reposer en plus en nappe au sol faisait payer deux fois la même
frappe, étalée dans le temps ET dans l'espace. Désormais une carte choisit :

- **la Forge** (competences.js) : dès qu'un Étalement est posé quelque part sur
  la carte, « Persistance terrain » apparaît grisée « (non compatible) » ; et
  dans l'autre sens, dès qu'une Persistance est posée, l'Étalement (DOT) est
  grisé. La règle regarde toute la carte, pas seulement l'action courante,
  parce que la persistance est un drapeau de carte et qu'un Étalement posé sur
  la Zone ou la Distance s'étend à tous les dégâts de la carte. La Zone, elle,
  reste disponible ;
- **le moteur** (moteur_pur.js, `creerZonePure`) : des dégâts étalés
  (`estEtalement`) n'entrent jamais dans une nappe. Une ancienne carte qui
  portait les deux ne laisse au sol que son état élémentaire, s'il y en a un —
  sinon rien ;
- **les monstres** (monstres_competences.js, `effetAutorise`) : le générateur
  refuse la Persistance sur une carte déjà étalée, et l'Étalement sur une carte
  déjà persistante.

`persistance_soin.mjs` (sections 5 à 7) rejoue le vrai bloc du menu de la Forge,
avec cette fois l'inventaire réel de la carte qui le précède, puis la vraie
fonction `effetAutorise` du générateur sur des chantiers construits à la main
(la génération aléatoire croise trop rarement les deux pour mordre à coup sûr) et
sur 30 fournées de Boss mages. `zones_cerveau.mjs` (section 8) vérifie qu'un DOT
ne laisse pas de nappe et qu'un DOT avec un état ne garde au sol que l'état.
`etalement_sans_degats.mjs` extrait le même inventaire. Morsures, fix par fix :
l'ancienne Forge laisse les deux sélectionnables (6 échecs), l'ancien noyau pose
une nappe de dégâts étalés (2 échecs), l'ancien générateur accepte les deux
(2 échecs).

### L'encart de tour figé, le bouton « ⚙ HUD » retiré

Nico a réglé l'encart à l'écran avec l'outil provisoire, sur une plaque de
740 px de large (écran 1366×1024), puis a renvoyé le code extrait : « c'est bon,
tu peux figer ça et virer le bouton HUD ». Ses nombres sont recopiés tels quels
dans `REGLAGES_HUD` (hud_disposition.js) : plaque 740 px ; fond décalé
(-1,5 ; 16) et ramené à 68 % ; médaillon plus grand (41 %) ; nom du combattant
passé en bas à gauche (-5 ; 85) ; technique au milieu (33 ; 46, police 3,6) ;
détail juste dessous (40 ; 53, police 2,1) ; ligne d'attente en bas
(39,5 ; 90, police 2,5).

L'outil part comme prévu d'un seul coup : `reglage_encart.js` et sa ligne dans
index.html sont supprimés. Les réglages qu'il gardait dans le localStorage de
l'appareil ne sont plus lus par personne : c'est le code qui fait foi.

`reglage_encart.mjs` devient `encart_fige.mjs` : il garde les contrôles du bouton
OK (petit, centré, sous la piste), vérifie que les neuf groupes du code sont
exactement ceux de Nico, puis MESURE à l'écran, en 1366×1024, que la plaque fait
740 px et que le nom, la technique, le détail et la ligne d'attente tombent à
leurs pourcentages ; enfin, qu'il n'y a plus ni poignée, ni boîte, ni fonction,
ni fichier, ni ligne dans index.html. Morsures : les anciens nombres font tomber
15 contrôles, l'outil remis en place en fait tomber 4. `hud_heros.mjs`, qui
rétrécit la plaque pour vérifier les proportions, la rend désormais à la
largeur réglée dans le code au lieu de 760 px écrits en dur.

### Glacé physique, œil d'or à 50 %, Traction en tête, repos long sans sablier, initiative

Six demandes de Nico d'un coup.

**Électrifié : vérifié.** Le noyau (`chaineDeDegats`, moteur_pur.js) ajoutait
déjà 20 % aux seuls dégâts MAGIQUES encaissés par une cible électrifiée ; rien
à changer.

**Glacé : +20 % sur le PHYSIQUE seulement.** La ligne de `REGLES_ETATS` passe
de `degatsSubis` (tous types) à une nouvelle clé `degatsPhysiquesSubis`, lue
uniquement pour un coup non magique. Gelé ET électrifié, un coup ne prend donc
plus jamais les deux : +20 % en physique par la glace, +20 % en magique par la
foudre. Les deux descriptions de l'état (moteur_effets.js) et la note de la
migration de la base (EFF_GLACE, app.js — à appliquer par le bouton, la base
n'est jamais écrite depuis ici) le disent. `moteur_pur.mjs` (section 18) et
`migration_effets.mjs` suivent ; morsure : l'ancien noyau fait 24 sur un sort
contre un corps gelé, et 28 gelé-électrifié.

**L'œil d'or à 50 %.** Les murs révélés passaient en noir à 85 % et cachaient
le décor. Ils sont maintenant à 50 %, comme le terrain difficile
(`OPACITE_REVELATION`, Plateau.js). Le pinceau du MJ garde son noir presque
plein, pour qu'on voie ce qu'on peint. `reveler_terrain.mjs` mesure les deux
(alpha 128 à l'œil, 0.85 au pinceau).

**Traction en premier, puis des dégâts.** Nico ne pouvait pas viser une cible
à 3 cases avec une carte « Traction, puis attaque » sans Distance. Deux trous :
le ciblage prenait comme « portée de la Traction » la portée de l'action (1 case
sans Distance), et le cerveau jouait de toute façon les attaques AVANT les états
— le drapeau `tractionAvantAttaque` était calculé et lu par personne. Désormais :
- l'extraction (moteur_effets.js) marque l'altération Traction `avantAttaque`
  (et `coupAPortee` hors zone) quand elle précède la première attaque, lui donne
  ses `cases` (Valeur du grimoire, 3), et la carte vise jusqu'à 3 cases ;
- le cerveau (resoudreCarte, moteur_pur.js) joue cette Traction EN TÊTE : il
  tire, puis frappe. Si le jet de traction rate ou que le chemin est bloqué, le
  coup de contact ne part pas à 3 cases (« Hors de portée ») ;
- l'IA des monstres (`analyserCarteMonstre`, monstres_ia.js) lit la même
  portée pour une carte qui tire en tête.
Traction APRÈS l'attaque (ou en sous-effet de l'attaque) : rien ne change, la
portée reste celle du coup. `traction_en_tete.mjs` vérifie le cerveau, le vrai
ciblage (3 cases oui, 4 non) et l'IA ; chaque fichier retiré fait tomber ses
contrôles (cerveau 2, extraction 3, IA 1).

**Repos long : plus de grand sablier à gauche.** Le panneau
`apercu-repos-long-ui` (sablier géant, « Repos Long », texte) est supprimé de
combat.js : la piste d'initiative affiche déjà ⏳ pour ce tour. La bannière du
repos long dans le volet des compétences, elle, reste.
`volet_competences.mjs` (section 5) vérifie qu'une fois le repos long retenu,
aucun sablier ni texte « Repos Long » n'est visible hors du volet.

**Initiative.** L'initiative d'une carte est ce qui reste de 100 après la
fatigue. L'Absorption était déjà « remboursée » ; la liste s'étend au Contre, à
l'Aveuglement, à la Brûlure, à l'Empoisonnement, au Glacé, à l'Électrifié, à la
Peur et à la Confusion (`window.MOTS_HORS_INITIATIVE`, competences.js ; même
liste dans `initiativeChantier`, monstres_competences.js). Ils coûtent toujours
leur fatigue, mais ne retardent plus la carte. `initiative_hors_effets.mjs` le
mesure sur la vraie Forge et sur le vrai générateur (morsures : 10 et 7
échecs), et `cout_reel.mjs` confirme que Forge et monstres tombent d'accord sur
4140 cartes. Les cartes déjà forgées gardent l'initiative écrite en base
jusqu'à ce qu'on les réenregistre dans la Forge.

### Monstres sans Traction au contact, encart sans état fantôme, opportunités à 6

**Pas de Traction sur une technique de monstre qui frappe au contact.** Règle de
Nico, posée dans `effetAutorise` (monstres_competences.js), dans les deux sens :
une carte « au contact » (ni Distance, ni arme qui tire — l'arc d'un archer
donne déjà sa portée) refuse la Traction si elle frappe déjà, et refuse
l'attaque si elle porte déjà une Traction. Une carte de pure Traction, ou une
carte à distance, garde le droit de tirer. `traction_monstres.mjs` vérifie la
règle à la main puis sur 1656 cartes du vrai générateur : 0 fautive, alors que
l'ancien générateur en fabriquait 127 (Estocade, Fracasse…), et il reste 72
Tractions légitimes. Les créatures déjà en base gardent leurs cartes jusqu'à
leur prochaine génération.

**Les états sous le portrait de l'encart.** Nico voyait son héros « en feu »
sous son portrait alors qu'il n'avait plus aucun état. La base, relue en
lecture seule, ne porte aucun état fantôme sur les personnages ; la cause
exacte n'a pas été reproduite. Deux choses sont corrigées côté écran : les
icônes passent par une seule fonction, `actualiserEtatsEncart` (combat.js),
relancée à chaque redessin du combat et à chaque mise à jour de la piste des
états du héros — l'encart et la piste lisent donc la même fiche au même
instant ; et un même état n'y compte qu'une fois (deux Brûlé donnaient deux
flammes). `encart_fige.mjs` (section 5) : une seule flamme pour deux Brûlé, et
elle disparaît dès que la fiche n'a plus d'état, sans rouvrir le tour.

**Les attaques d'opportunité tombent à 6 dégâts bruts** (10 avant) :
`DEGATS_OPPORTUNITE` (mouvement_pur.js), toujours sans armure, toujours arrêtés
par une esquive, une parade ou un bouclier. `mouvement_pur.mjs` (sections 6 et
8) et `repli.mjs` suivent.

### Les attaques d'opportunité deviennent 8 dégâts physiques, armure comprise

Nouvelle règle de Nico, qui remplace les 6 dégâts bruts : « 8 dégâts physiques
fixes (ne prend pas en compte les armes) — du coup l'armure rentre en compte ».
`DEGATS_OPPORTUNITE` vaut 8 et `degatsOpportuniteContre(cible)` (mouvement_pur.js)
applique la résistance PHYSIQUE de la cible, avec la même formule qu'un coup
physique ordinaire (pourcentage, arrondi). Ni l'arme ni les compétences de
l'attaquant n'y ajoutent rien ; la résistance magique n'y change rien ;
l'esquive, la parade et le bouclier jouent comme avant. `mouvement_pur.mjs`
(section 6) : 8 sans armure, 6 à 25 % d'armure, 0 à 100 %, 8 malgré 50 % de
résistance magique ; section 8 et `repli.mjs` suivent (60 → 52). Morsure :
l'ancien calcul fait tomber les contrôles de l'armure.

### Désynchronisation PC / iPads : le cerveau destitué écrasait le journal

Trace du PC (P_01) à la table : erreurs `ERR_QUIC_PROTOCOL_ERROR` sur les canaux
Listen et Write de Firestore, puis « 📥 29 MONSTRE_z6024he (20 étapes) »…
et « ▶️ 29 MONSTRE_z6024he (8 étapes) ». La même entrée n°29 a changé de contenu
entre sa réception et son rejeu : DEUX postes l'avaient publiée.

La mécanique : `publier` (depot_firestore.js) écrivait l'état et l'entrée par un
writeBatch « à l'aveugle ». Un poste qui perd le réseau continue de lire son
cache — qui le dit toujours cerveau —, calcule son pas et publie ; le SDK met le
lot EN ATTENTE et l'applique à la reconnexion. Entre-temps un iPad a constaté le
silence, repris la main et publié son propre n°29. À la reconnexion, le lot en
attente écrase l'entrée ET l'état (qui redit « le cerveau, c'est le PC ») : les
écrans ont rejoué deux n°29 différents, et la suite divergeait.

La correction : `publier` passe par `io.lotSousCondition` (app.js, sur
runTransaction), qui relit le document d'état AU MOMENT D'ÉCRIRE et n'écrit que
si ce poste tient encore le cerveau et que la base est exactement à la version
dont le pas est parti (v − 1). Une transaction ne se met jamais en attente hors
ligne : elle échoue, rien ne bouge, et le poste redevient spectateur dès que
l'écoute lui montre le nouveau cerveau. Le battement de cœur suit la même règle
(il ne bat plus au nom d'un cerveau destitué). Les autres bancs, dont l'accès
de test n'a pas `lotSousCondition`, gardent le lot simple.

`cerveau_destitue.mjs` simule deux postes sur une même base, dont un qui perd le
réseau comme le vrai SDK (cache, lots en attente, transactions refusées) : sans
la condition, la scène de la table se reproduit (entrée n°1 écrasée, état rendu
au PC) ; avec, le PC échoue proprement, l'entrée et l'état restent ceux de
l'iPad ; une publication depuis un état périmé, un numéro republié et un
battement d'ancien cerveau sont refusés. Morsure : l'ancien dépôt fait tomber 7
contrôles.

L'erreur `400 … documents:commit … failed-precondition` sur `Verrou_IA` dans la
même trace est autre chose, et sans gravité : c'est la réclamation du verrou de
préparation des créatures qui a perdu la course contre un autre poste ; la
transaction se relance d'elle-même (monstres_ia.js, `reclamerVerrouIA`).

### Zones à la forme de la map, créatures plus fines, opportunité propre, triche +1

**Les zones ont la forme des hexagones de la map.** La map (Plateau.js,
`hexToPixel`) pose des hexagones à bord plat en haut ; la carte en grand et le
choix de zone de la Forge (competences.js) et l'encart du tour
(`dessinZoneCarte`, combat.js) les dessinaient pointe en haut, avec l'autre
formule axiale : mêmes coordonnées, autre dessin. Les trois utilisent
désormais la formule de la map. `zones_geometrie.mjs` compare, sur la vraie
page, chaque hexagone dessiné au `hexToPixel` de la map (6 morsures).

**Pas d'Étalement des dégâts chez les créatures.** `effetAutorise` le refuse
toujours, et le patron « etalement » quitte les plans des archetypes (remplacé
par une frappe ou un état). `traction_monstres.mjs` (section 3) : 0 carte étalée
sur 1656 (194 avant).

**L'attaque d'opportunité : « -7 undefined ».** Le pont passait `montant` à
`jouerAnimationOpportunite`, qui lisait `degats` ; et l'étape de dégâts qui suit
affichait déjà « -7 ⚔️ ». L'annonce ne fait plus que l'annonce
(`annonceSeule`), et part enfin du bon pion (`attaquant`, pas `acteur`). Pas de
critique possible : `resoudreOpportunite` ne tire aucun dé de critique
(`mouvement_pur.mjs` le vérifie à 100 % de critique). Le « -7 » vu à la table
est bien 8 réduit par l'armure de la cible.

**Les créatures ne prennent plus d'attaque d'opportunité pour rien.**
`choisirPosition` (ia_pure.js) ne comparait que le NOMBRE d'ennemis au contact au
départ et à l'arrivée : ni le héros longé puis quitté en chemin, ni l'adversaire
lâché pour en coller un autre n'étaient vus, et une brute les ignorait tout à
fait. Désormais `opportunitesSurLeChemin` les compte pas à pas comme le moteur,
`casesAccessibles` garde pour chaque case le chemin qui en déclenche le moins,
et chacune coûte au moins `EVITE_AO_MINIMUM` (0,6) à tout caractère.
`ia_opportunites.mjs` : compte identique au moteur sur 2783 chemins, et 0
attaque « pour rien » sur 1080 situations (40 avec le plancher à zéro).

**Le malus de tir au contact des créatures : vérifié.** `tir_monstre_contact.mjs`
prépare une carte de créature comme le cerveau (vrai moteur_effets.js, grimoire
réel) : avec Distance, elle perd 30 % au contact. Découverte au passage : l'arc
d'un archer ne donne AUCUNE portée à une créature (la portée d'arme vient de
l'équipement porté) — sans Distance, sa carte est une attaque de contact. La
règle « pas de Traction au contact » ne fait donc plus d'exception pour les
archers.

**Les résistances et les états : vérifié.** La chance d'un état ne dépend que de
la carte (et du bonus des créatures) ; l'armure et les résistances ne jouent que
sur les dégâts. `moteur_pur.mjs` (section 30) : 100 % de résistances, mêmes
états posés jet pour jet sur 200 graines.

**La triche des créatures, +1 partout** (demande de Nico) : Petit 1, Normal 2,
Élite 3, Boss 4 (`TABLE_BONUS_MONSTRE`, moteur_pur.js). `moteur_pur.mjs`
(section 14) suit.

### Combat bloqué : le cerveau relisait l'état d'avant sa propre publication

Trace de la table : « 🧠 pas 62 publié », puis 70 ms plus tard « ❌ publication
du n°62 refusée » ; même chose au n°63 ; et après le n°65 (la carte d'un héros),
plus rien — la créature suivante ne jouait jamais.

C'est la conséquence de la correction précédente (la publication par
transaction, pour qu'un cerveau destitué n'écrase plus rien). Une transaction,
contrairement à un writeBatch, N'EST PAS recopiée dans le cache local : elle n'y
arrive qu'au retour de l'écoute. Le cerveau enchaîne ses pas sans attendre ; il
relisait donc l'état d'AVANT, recalculait le même pas et se le faisait refuser.
Et le blocage venait d'un second défaut, plus ancien : si l'état publié revenait
PENDANT que la boucle tournait encore, `tourner()` (regime_cerveau.js) ignorait ce
réveil ; la boucle finissait sur sa lecture en retard (« rien à faire »), et
personne ne la relançait — le battement ne relance qu'après une erreur.

Deux corrections, qui tiennent l'une sans l'autre :
- le dépôt (depot_firestore.js) garde en mémoire le dernier état qu'il a publié
  et les intentions qu'il a fermées. Une lecture qui rend une version plus
  ANCIENNE du même combat est simplement en retard : on lui préfère ce qu'on
  sait. À version égale, la base l'emporte toujours (c'est elle qui dit si un
  autre poste a repris la main) ;
- un réveil arrivé pendant un tour est noté (`reveilEnAttente`) et la boucle
  repasse dès qu'elle a fini, au lieu d'être jeté.

`cerveau_destitue.mjs` (sections 4 bis et 4 ter) simule un poste dont le cache
ne suit une transaction qu'à la livraison de l'écoute : le cerveau enchaîne
maintenant mouvement, fin de tour et tour de la créature (3 pas, aucun refus) ;
l'ancien dépôt se fait refuser dès le deuxième pas, comme à la table (4
morsures).

### La coupe du butin, et la réinitialisation des caractéristiques

**La coupe.** Nico : « quand le combat est gagné, mets une coupe sur le côté
gauche de l'écran ; un clic ramène aux fenêtres de butin en cours — si on les
quitte sans faire exprès, on peut y revenir. » La croix, Échap et le clic sur le
fond referment la fenêtre de butin pour ce poste seulement (le butin reste en
base) ; seul l'événement suivant la rouvrait. Une coupe 🏆 (loot.js,
`actualiserCoupeButin`) se montre dans la fenêtre de combat, à gauche, dès que
le combat est gagné, qu'un butin est ouvert et que sa fenêtre n'est pas à
l'écran ; un clic (`rouvrirButin`) lève le masquage local et rouvre l'étape en
cours. Elle se met à jour à chaque affichage du butin, à chaque fermeture locale
et à chaque redessin du combat. `clics_butin.mjs` (section 6 bis) la clique pour
de vrai : elle apparaît à la croix, tient à une notification, rouvre la fenêtre,
disparaît tant qu'un ennemi est debout et quand le butin est clos.

**Réinitialiser les caractéristiques.** Un bouton dans l'onglet DEV de la fiche
(`reinitialiserCaracsDev`, creation_personnage.js) retire, après confirmation,
le document Caracteristiques/<id> du héros et vide les caches qui le gardaient
(celui de la fiche, `CARACS_PARTIE`) : la fiche repropose « Créer les
caractéristiques », avec tous les points de départ. La nouvelle répartition
réécrit elle-même ce qui en découle (PV max, objets portables).
`dev_reinit_caracs.mjs` le vérifie sur la vraie page avec un Firestore bouchonné.

### Confusion en quatre jets, Électrifié fixe, butin 75/25, nouveaux prérequis

**La Confusion : quatre effets indépendants, chacun à 30 %** (règle de Nico).
Quand un confus lance une technique, quatre jets, dans cet ordre : il s'attaque
lui-même ; il attaque au hasard autour de lui (quelqu'un d'autre à portée de la
carte) ; il s'enfuit comme sous la Peur ; en fin de boucle, il n'est plus
confus. Les deux premiers peuvent sortir ensemble — la carte touche alors le
confus ET sa cible de hasard. Avant, un seul dé choisissait une seule bande
(20 % soi, 20 % hasard, 10 % dissipation).
- `appliquerConfusion` (moteur_pur.js) tire les quatre jets, détourne les
  cibles et note fuite et dissipation ; `resoudreCarte` annonce ce qui est
  détourné. Une carte sans attaque, ou sans personne à portée, revient sur le
  confus ; une poussée ne se retourne jamais sur lui.
- `suitesDeConfusion` (cerveau_combat.js) joue, après la carte, la fuite
  (`resoudrePeur`, loin de l'ennemi le plus proche ; tout ennemi quitté frappe,
  option `exempte: null`) puis la dissipation (`dissiperConfusion`) — pour un
  joueur comme pour une créature.
- Les dés ne sont tirés que si le lanceur est confus. La note de la base
  (EFF_CONFUSION) et la description de l'état suivent.
`confusion_cerveau.mjs` est réécrit : jets forcés, 6000 cartes (≈ 30 % chacun,
≈ 9 % pour deux à la fois : ils sont indépendants), cas particuliers, et le vrai
cerveau (la carte, la fuite, puis la dissipation, dans cet ordre ; une créature
confuse s'enfuit aussi).

**Électrifié : l'initiative retirée est fixe.** Le combat retirait déjà 35,
quelle que soit la mise ; c'est la Forge qui multipliait le chiffre par les
crans (« -105 » à 3 points). `formatterTexteEffet` le traite désormais comme la
distance de la Poussée : seule la chance monte (competences.js, et le même texte
côté créatures). `poussee_forge_avatar.mjs` le vérifie.

**Butin : 75 % d'armes, 25 % d'armures ou boucliers** (`PART_ARMES_BUTIN`,
objets.js ; c'était 60/40). `butin_loot.mjs` le mesure sur 3000 objets.

**Prérequis d'équipement** (objets.js) :
- 10 / 11 / 12 / 13 selon la rareté (c'était 0 / 10 / 12 / 12) ;
- une armure accepte plusieurs caractéristiques et UNE SEULE au prérequis suffit :
  légère = Intelligence ou Charisme, intermédiaire = Dextérité ou Sagesse,
  lourde = Force (`CARACS_ARMURE`, lu par type : les armures déjà portées suivent) ;
- l'équipement de départ n'a aucun prérequis (armes comprises, pour qu'un héros
  puisse porter ce qu'on lui donne), et l'armure de départ prend le plus bas de
  chacune de ses fourchettes.
Les messages de prérequis (fiche, butin) écrivent « Intelligence ou Charisme ».
Les objets déjà en jeu gardent le prérequis écrit à leur création.
`objets_tableau.mjs` (sections 5 et 7) le vérifie.

### Le choix de classe, après la race (architecture et base)

Nico : après le choix de la race, un panneau « Choix de Classe ». Pour
l'instant l'architecture et le lien avec la base ; les effets des classes
viendront après. Une condition de code : `object-fit: cover`, jamais `fill`.

- **Le parcours** : races → genre → **grille des classes** → **fiche de la
  classe** → « Choisir cette classe » → fenêtre d'identité, comme avant.
  `validerRaceEtGenre` (creation_personnage.js) ouvre désormais le choix de
  classe ; l'ancienne suite est devenue `ouvrirEtapeIdentite`, que la validation
  de la classe appelle. Si classes.js manquait (page en cache), la création
  passe directement à l'identité plutôt que de bloquer.
- **La grille** (classes.js, style.css) : 14 cartes de tarot au format 7:12,
  bordure dorée, rangées de 4 (2 sur un écran de téléphone), le nom en bas de
  chaque carte, le titre « Choix de Classe » en haut ; défilement vertical si
  l'écran est court.
- **La fiche** : l'image de fond de la classe en plein écran, un grand titre
  doré, le bouton de validation. Le bouton rond à la flèche coudée, coin haut
  gauche : de la fiche à la grille, de la grille à l'écran des races.
- **Les images** sont toutes en `object-fit: cover`. L'écran des races, qui
  étirait ses fonds (`fill`), passe aussi en `cover`.
- **La base** : collection « Classes » (Nom, Image_Tarot, Image_Fond, Ordre ;
  les effets s'y ajouteront). L'écran lit la base et, si elle est vide ou
  illisible, affiche la liste écrite dans classes.js — il ne dépend jamais du
  réseau pour exister. Le bouton « Installer les classes » des Paramètres
  recopie cette liste dans la base en fusion (rien d'ajouté à la main n'est
  écrasé). Le héros garde sa classe dans le champ « Classe » de sa fiche
  (`frontVersPersoDoc` / `persoDocVersFront`, app.js), transmis par la création
  complète et la création rapide.

`choix_classe.mjs` joue tout le parcours sur la vraie page : format 7:12,
rangées de 4, bordure, `cover`, nom en bas, fiche et fond, retour en deux temps,
validation vers l'identité avec la classe retenue, installation en base (14
documents, en fusion).

### Les cartes de classe sur toute la largeur, et l'étalement qui ne remise plus les effets associés

Nico : « que ça prenne toute la largeur de la page, les cartes quasiment
collées, les bordures un peu plus sombres, la barre de défilement invisible ;
le titre de la fiche au milieu de la partie gauche de l'image ; q_auto,f_auto
dans les liens des classes ; et l'Étalement des dégâts : la réduction de
fatigue seulement sur zone, dégâts, distance — pas les effets associés. »

- **La grille** (style.css) : plus de largeur maximale — 4 colonnes qui
  suivent la largeur de l'écran, 4 px de marge sur les côtés, 3 px entre deux
  cartes. La bordure passe de l'or vif (#d4af37) à un or plus sombre
  (#a8841f). Au survol la carte ne grossit plus (elle déborderait sur ses
  voisines désormais collées) : elle se soulève et s'illumine. Le nom en bas
  grandit avec la carte.
- **La barre de défilement** de la grille est masquée (`scrollbar-width: none`
  et `::-webkit-scrollbar`) ; le défilement au doigt et à la molette reste.
- **La fiche** : le titre est centré sur la moitié gauche de l'image (46 % de
  large, il passe à la ligne au besoin — « Chasseur de mages »). Le voile
  s'assombrit un peu à gauche pour qu'il reste lisible sur un fond clair.
- **Les images** : `q_auto,f_auto/` inséré juste après `/image/upload/` dans les
  28 liens de classes.js (Cloudinary choisit alors le format et la qualité selon
  l'appareil). Une classe DÉJÀ installée en base garde son ancien lien : la
  lecture (`classeDepuisDocument` → `optimiserImageClasse`) l'ajoute à la volée,
  sans toucher un lien qui l'a déjà. Recliquer « Installer les classes »
  réécrit de toute façon les liens propres. L'écran des races était déjà en
  `cover`, avec des liens optimisés.
- **L'étalement** (Forge, `rafraichirForge` ; générateur, `coutPCChantier`) :
  la division de la fatigue ne porte plus que sur l'attaque de base, la Zone et
  la Distance (avec leurs crans de durée). Les effets associés (états, Soin,
  Bouclier, Poussée…) se paient plein pot. Exemple : Attaque légère ×2 +
  Étalement + Brûlé ×2 coûtait 5,0 PC ; c'est 4 / 1,2 + 2 ≈ 5,3 PC.

`initiative_hors_effets.mjs` (section 1 bis) le mesure sur la vraie Forge ;
`choix_classe.mjs` vérifie la pleine largeur, l'écart ≤ 4 px, la teinte plus
sombre, l'absence de barre, le titre au centre de la moitié gauche et les liens
`q_auto,f_auto` (y compris un lien ancien relu depuis la base). Les nouveaux
contrôles échouent tous sur la version précédente.

### Illusions multiples, engagement fantôme, marche immédiate, triche baissée

Huit remarques de Nico après une partie.

- **Deux Illusions, deux endroits.** « Une compétence avec deux fois Illusion :
  il ne s'en est fait qu'une, ou deux au même endroit. » L'extraction ne
  retenait qu'un drapeau `isIllusion` : une seule pose, quel que soit le nombre
  d'Illusions. Elle compte désormais les leurres (`nbIllusions` : chaque action
  Illusion et chaque Illusion posée en mod), et `poserIllusions` les pose l'un
  après l'autre. Entre deux poses, la case du leurre tout juste posé n'est plus
  proposée : son pion n'est pas encore dans `PERSOS_PARTIE` (il arrive par
  l'écouteur), la case passait pour libre, le second leurre s'y posait et le
  cerveau le refusait. `illusions_multiples.mjs`.
- **La zone à distance 2 collée au lanceur.** La portée extraite était juste ;
  c'est la règle de l'ENGAGEMENT (un lanceur au contact d'un ennemi ne frappe
  qu'au contact) qui la ramenait à une case. Elle ne regardait que le statut
  « Mort ». Or un combattant tombé sous le cerveau est « Inconscient », à 0 PV,
  et son pion reste dans `TOKENS_VTT_DATA` — invisible, puisque le plateau ne
  dessine plus les tombés. Le monstre qu'on venait d'abattre au contact tenait
  donc encore le lanceur, sans qu'on voie pourquoi. Les cinq copies de la règle
  (cases posables, survol, clic, anneaux, cible unique) passent par une seule,
  `estEngageAuContact`, qui lit la même chose que la case occupée :
  `estCombattantMort` (statut Mort OU 0 PV). `engagement_tombe.mjs`.
- **Soin + Poussée.** Vérifié de bout en bout sans trouver de perte : le ciblage
  vise la Poussée puis le soin, l'intention porte les deux, le cerveau pousse
  quand le jet passe. Ce jet est de 15 % par cran (grimoire : Pourcent_Base 15,
  plafond 60), et une cible ennemie peut encore l'esquiver — à un cran, la
  Poussée échoue presque six fois sur sept (« Poussée résisté »).
  `soin_et_poussee.mjs` fige ce comportement.
- **Le déplacement démarre tout de suite sur iPad.** Le pion attendait le
  journal : demande en base, lecture par le cerveau (souvent un autre
  appareil), transaction, retour du journal — trois ou quatre allers-retours,
  plus lents encore sur Safari. `anticiperMarche` (mouvement.js) fait partir le
  pion dès la validation, sur l'écran de celui qui joue, pour les pas SÛRS :
  aucun ennemi debout au contact de la case quittée (pas d'attaque
  d'opportunité possible), aucune zone au sol sur la case d'arrivée, pas
  d'Immobilisation. Le cerveau reste seul juge : quand son journal arrive,
  chaque pas identique est reconnu et n'est pas rejoué (`consommerPasAnticipe`) ;
  au premier pas qui diffère, l'anticipation s'arrête et le journal reprend la
  main. En fin d'entrée (`surRejeu(null)`), ou au bout de dix secondes sans
  journal (demande refusée), le pion est remis sur la case que la base lui
  donne s'il n'y est pas. Les autres écrans rejouent le journal comme avant.
  `marche_anticipee.mjs`.
- **Dégâts des monstres et armures.** L'armure est bien lue (`defPhysiqueCombattant`,
  équipement compris, injectée au cerveau) ; mais c'est un POURCENTAGE, appliqué
  au brut triche comprise puis arrondi — sur un petit coup, il s'efface : 3 + 1
  de triche = 4, moins 5 % d'une armure légère = 3,8, arrondi à 4. D'où
  l'impression d'une armure ignorée. La triche baisse d'un cran partout, comme
  demandé : Petit 0, Normal 1, Élite 2, Boss 3 (`TABLE_BONUS_MONSTRE`).
- **Race et classe** en tête de l'onglet Statistiques de la fiche (deux
  tuiles), lues sur la fiche convertie ou le document brut ; un tiret pour un
  héros d'avant les classes.
- **Portraits au soleil.** Les prompts qui demandent le fond magenta (portrait
  du héros, PNJ, avatar habillé, pion) disent désormais que ce fond n'est qu'un
  cache technique qui n'éclaire rien, interdisent tout reflet, liseré, halo ou
  teinte violacé, rose ou magenta sur le personnage, et posent la lumière d'un
  soleil. `fiche_race_classe.mjs`.

### Une zone à distance se pose à sa pleine portée, même au contact

Nico, capture à l'appui : « tu n'as pas réglé le problème de distance sur une
attaque en zone : j'ai 3 de distance et je ne peux lancer qu'au cac ». Sa
lanceuse avait un orc DEBOUT au contact. Le correctif précédent n'écartait de
la règle de l'engagement que les ennemis tombés ; or c'est la règle elle-même
qui gênait : au contact d'un ennemi, elle ramenait toute zone offensive à une
case. Elle ne s'applique plus aux zones — ni chez les héros
(`casesPosablesZone`, survol et clic), ni chez les créatures (`choisirZone`,
ia_pure.js), pour que les deux camps jouent la même règle. Elle reste pour une
cible unique (anneaux, `ajouterCibleCiblage`), avec son malus de tir au
contact. `engagement_tombe.mjs` rejoue la carte de la partie (Attaque Magique,
Distance 3, zone de 7 cases, orc au contact) du clic à la zone posée à 3 cases ;
`zone_assombrissement.mjs` et `ia_pure.mjs` suivent la nouvelle règle.

### Le jet de d20 devient une scène

Nico : « la fenêtre s'assombrit en fondu pour tous les joueurs, avec l'avatar
en grand côté droit par-dessus tout ; un dé 20 au milieu de l'écran, des
chiffres qui défilent et s'arrêtent sur le bon, de moins en moins vite ; un
modificateur (+3) s'affiche en doré juste à côté et s'égrène — +2, le dé
grossit légèrement dans une lueur dorée et s'incrémente de 1 — pour tous les
+ ; enfin le résultat, avec des lueurs dorées qui dansent autour et sous le
dé. Un 1 : dé, chiffre et lueur en rouge ; un 20 (résultat initial) : tout en
violet. » Ses réponses : dé dessiné en code, rouge sur un 1 NATUREL, un malus
descend de la même façon, fermeture au toucher.

- **Le déclenchement ne change pas** : le clic sur le d20 d'une caractéristique
  écrit le jet dans la partie (`Action_Des`), et chaque poste joue la même
  scène avec la même valeur. Le jet porte maintenant `idPerso`, pour retrouver
  à coup sûr l'avatar du lanceur (repli sur le nom pour un jet ancien).
- **La scène** (`jet_d20.js`, style « LA SCÈNE DU D20 ») : voile en fondu,
  avatar (le portrait de la fiche) en grand à droite, au-dessus de tout
  (z-index 30000) ; au centre, un icosaèdre vu de face dessiné en SVG. Les
  chiffres défilent sur 22 intervalles qui s'allongent (38 → 368 ms, environ
  3 s), le dé tangue de moins en moins, puis se pose avec un rebond sur le
  résultat tiré. Le modificateur apparaît à côté : doré pour un bonus, gris-bleu
  pour un malus ; à chaque cran, l'étiquette perd 1, le dé grossit (ou rétrécit)
  dans une lueur puis reprend sa taille, et son chiffre gagne (ou perd) 1 ; au
  dernier cran, l'étiquette s'efface. Au résultat final, sept lueurs tournent
  autour du dé et une nappe de lumière pulse dessous.
- **Les thèmes** : tout (faces, chiffre, lueurs, modificateur) suit des
  variables CSS — or par défaut, rouge dès que le dé se pose sur un 1 naturel,
  violet sur un 20 naturel. Un 20 obtenu grâce au modificateur reste doré.
- **La fin** : un toucher ferme la scène une fois le résultat affiché (un
  toucher pendant le roulement ne coupe rien) ; sinon elle se ferme seule au
  bout de dix secondes. Le message du chat part au résultat final, depuis le
  seul poste qui a lancé (`posterJetDansLeChat`, app.js). L'ancien parchemin
  (rouleau, flash, leurs styles) est retiré.

`jet_d20.mjs` joue la scène dans la vraie page : fondu, avatar à droite, dé au
centre, chiffres qui défilent puis s'arrêtent, +3 égrené (12 → 13 → 14 → 15, le
dé grossit), −2 égrené (7 → 6 → 5, le dé rétrécit), lueurs finales, rouge sur
un 1 avec +2, violet sur un 20, doré sur un 20 obtenu par le bonus, fermeture
au toucher et d'elle-même, message du chat posté une seule fois et seulement par
le lanceur, et `idPerso` écrit par le lancer depuis la fiche.

Au passage : les copies locales de la base (`effets_reels.json`,
`gabarits_reels.json`, `persos_reels.json`, `joueurs.json` — non versionnées)
avaient disparu avec l'ancien conteneur. Elles ont été reprises en lecture
seule (`node tirer_effets.mjs <Collection> <fichier>` : Combat_Effets,
Monstres_Modeles, Personnages, Joueurs ; la clé de chaque effet est recopiée
dans son champ `id`). Deux bancs supposaient l'ancienne copie :
`gouttes_etat.mjs` (le héros Pliors n'est plus en base : il prend le premier
héros réel qui a une image) et `migration_effets.mjs` (la base est déjà migrée :
il repart d'une base sans Repli ni Aveuglement, et sa panne simulée tombe sur la
création du Repli, une écriture qui a forcément lieu).

### Le d20 chez tous les joueurs, ses sons, et les monstres hors des bulles du chat

- **Chez tous les joueurs** : c'était déjà le cas — le jet est écrit dans le
  document de la partie (`Action_Des`), que chaque poste écoute, et chaque
  poste joue la scène dès qu'un nouveau jet y paraît. `jet_d20.mjs` le prouve
  désormais : il ouvre l'écoute de la partie sur un poste qui N'A PAS lancé
  (`ouvrirChatbox`), lui livre le jet d'un autre poste, et la scène s'y ouvre
  et se déroule jusqu'au total — sans que ce poste-là poste le message du chat.
- **Les sons**, fabriqués sur place avec Web Audio (aucun fichier à héberger,
  `SONS_D20` dans jet_d20.js) : un « tic » sec à chaque chiffre qui défile,
  jamais tout à fait le même ; un coup sourd quand le dé se pose ; une note de
  cloche à chaque cran du modificateur (grave pour un malus) ; un accord au
  résultat — doré, sombre sur un 1 naturel, plus étrange sur un 20. Le volume
  suit « Interface » × « Général ». Safari n'ouvre le son qu'après un geste :
  le contexte audio se réveille au premier toucher dans le jeu, pour être prêt
  chez les joueurs qui n'ont pas lancé. L'ancienne boucle (`audio-roulette`) est
  retirée.
- **Les monstres dans les bulles du chat** : pendant un combat, la liste des
  combattants de la partie contient les créatures, et l'écoute de la partie la
  passait telle quelle à `afficherBullesPersonnages` — seuls les leurres étaient
  écartés. Le filtre vit maintenant dans la fonction elle-même, pour tous les
  appelants : ni créature, ni leurre, ni leur portrait au survol.

### L'Humain perd son bonus de repos long (et le garde sur sa jauge)

Nico : « enlève le bonus humain uniquement sur le bonus repos long, et dans le
jeu et dans la créa perso ». L'atout Humain ne porte plus que sa jauge plus
grande (`fatigueMax: 10`, soit 110 au lieu de 100) ; le `bonusReposLong: 10`
est retiré de `ATOUTS_RACES` (app.js). Comme l'Humain était le seul à s'en
servir, tout le mécanisme part avec lui : le champ ne voyage plus dans l'état
du combat (combat_etat.js) et `reposLongDuTour` (cerveau_combat.js) n'y ajoute
plus rien — un Humain récupère 35 % de sa jauge comme tout le monde, soit 38
sur 110 au lieu de 48. L'écran de création ne dit plus « +10 de fatigue
récupérée par repos long » ni que sa réserve « se renforce avec le repos » :
l'atout affiché est « Fatigue de base : 110 ».

`atouts_races.mjs` (section 7) joue le repos long d'un Humain et d'un Gob avec
la vraie table des atouts, le vrai état de combat et le vrai cerveau (30 → 68
et 30 → 65), et lit le texte de l'écran de création ; `cerveau_combat.mjs`
vérifie qu'un ancien `bonusReposLong` resté dans un état publié n'ajoute plus
rien ; `drapeau_regime.mjs` qu'aucun atout de race ne rejoint plus le repos
long. Les trois échouent sur l'ancien code.

### La Fabrique : dix sons d'interface dans les Paramètres

Nico : « dans les paramètres, crée-moi un bouton qu'on va appeler la Fabrique.
Dedans, dix boutons qui jouent un son quand on appuie — dix sons différents,
qui iraient bien pour les boutons de menu du jeu, les validations, etc. »

- **Le bouton** « La Fabrique » rejoint le menu des Paramètres (après Outils) ;
  il ouvre l'étape `etape-fabrique`, avec un bouton Retour vers le menu.
- **Les dix sons** (`fabrique_sons.js`, `SONS_FABRIQUE`), fabriqués sur place
  en Web Audio — aucun fichier à héberger : 1. Clic de menu (un petit coup de
  bois), 2. Effleurement (le survol), 3. Validation (deux notes qui montent),
  4. Grande validation (un arpège doré), 5. Retour (deux notes qui
  redescendent), 6. Refus (deux bourdonnements graves), 7. Ouverture de
  fenêtre (un souffle qui monte), 8. Fermeture (le même, qui redescend),
  9. Page de parchemin (le papier qu'on tourne), 10. Pièce d'or (deux
  tintements métalliques). Chaque bouton dit à quoi le son pourrait servir et
  s'illumine quand il joue. Le volume suit « Interface » × « Général » ; à
  zéro, l'écran le dit au lieu de rester muet sans explication.
- **Chaque son est une fonction (ctx, sortie)** : le même code joue en vrai et
  se rend hors ligne. Les boutons sont construits à partir de la liste ; en
  ajouter un, c'est ajouter une entrée. `jouerSonFabrique(n)` (1 à 10, ou
  l'identifiant) permettra de les poser ensuite sur les vrais boutons du jeu.

`fabrique_sons.mjs` ouvre la Fabrique dans la vraie page (depuis le menu des
Paramètres, dans l'écran de jeu), vérifie qu'elle se voit vraiment, clique les
dix boutons, puis REND chaque son hors ligne (OfflineAudioContext) : aucun
n'est muet, aucun ne sature, tous durent moins d'une seconde, aucun ne
ressemble à un autre (durée, hauteur mesurée sur les tranches audibles, force,
direction), la validation et l'ouverture montent, le retour et la fermeture
descendent, le refus est grave et la pièce d'or aiguë. Il vérifie aussi le
volume à zéro et le retour au menu.

### La Fabrique : dix « ding » de clic de menu

Nico, après écoute : « ça ne va pas, remplace tous ces sons par des exemples de
clic de menu sur un bouton — un léger ding, et des variations pour les dix
boutons ». Les dix sons de la première version (validation, refus, fenêtres,
parchemin, pièce…) sont remplacés par dix variations d'un même geste, bâties
sur une seule fonction `ding` (fabrique_sons.js) : une attaque minuscule (le
doigt qui touche) et une note claire qui s'éteint vite, dont les partiels
décident le timbre. 1. Ding clair (mi, le clic de base), 2. Ding doux (la,
rond, sans pointe), 3. Ding cristal (partiels de verre), 4. Ding boisé (court
et mat), 5. Ding double (do puis sol), 6. Ding feutré (le plus grave, étouffé),
7. Ding perle (le plus aigu, minuscule), 8. Ding clochette (qui tinte un peu
plus), 9. Ding écho (le ding puis son écho), 10. Ding scintillant (deux voix à
peine décalées qui miroitent).

`fabrique_sons.mjs` vérifie désormais que ce sont bien des dings : tous brefs
(moins d'une demi-seconde), légers (crête sous 0,5), qui frappent tout de suite
(crête dans les 80 premières millisecondes), avec une note entre 600 et 3 000 Hz,
tous différents ; le ding double monte (≈ 1 050 → 1 560 Hz, mesuré après
l'attaque), la perle est le plus aigu, le feutré le plus grave, la clochette
tinte plus longtemps que la perle.

### Le ding perle remplace le bruit de parchemin dans tout le jeu

Nico : « je choisis le ding perle ; remplace tous les bruits de parchemin
actuels dans le jeu par ce ding perle ». Le parchemin était un seul fichier,
`clik_bouton_aniy88.mp3`, chargé par deux lecteurs (`son-clic` et
`audio-survol-parchemin`, index.html) et joué par deux fonctions d'app.js :
`jouerSonClic` (tous les boutons du jeu, plus de deux cents appels) et
`jouerSonSurvolParchemin` (survol du menu latéral, ouverture et fermeture du
chat, fermeture du combat). Les deux jouent désormais le ding perle de la
Fabrique (`jouerSonFabrique`) ; le survol garde sa moitié de volume. Les deux
lecteurs et le fichier ne sont plus chargés. Le son du jeu tient dans une seule
ligne, `window.SON_CLIC_JEU = "ding-perle"` (fabrique_sons.js) : en changer,
c'est la changer. `jouerSonFabrique` accepte un facteur de volume, et le
contexte audio se réveille au premier geste pour qu'un survol sonne ensuite.

`fabrique_sons.mjs` (section 5) vérifie que le fichier n'est plus chargé, que
jouerSonClic et jouerSonSurvolParchemin jouent le ding perle (plein et
mi-volume), qu'un vrai bouton de la page et un vrai bouton du menu latéral
survolé le déclenchent, et qu'un volume nul le fait taire.

### L'expérience et les niveaux

Nico a donné la grille : niveau 2 à 700 XP, 3 à 1 200, 4 à 1 800, 5 à 2 500,
6 à 3 300, 7 à 4 200, 8 à 5 200, 9 à 6 400, 10 à 7 900, puis 1 500 de plus par
niveau. Les niveaux pairs (et tous ceux après le 10) donnent « +1 compétence »,
les 3, 5 et 7 un talent mineur, le 9 un talent majeur — les talents viendront
plus tard, la grille les annonce déjà dans la jauge.

Tout tient dans `experience.js` (script classique, chargé avant les modules) :
`xpPourNiveau`, `niveauDepuisXP`, `competencesDeNiveau`, `progressionXP`,
`xpDeLaCreature`, `afficherJaugeXP`. Le héros ne garde qu'un chiffre, son XP
TOTALE (champ `XP` de sa fiche Personnages) ; le niveau s'en déduit toujours,
jamais écrit à part : deux chiffres qui pourraient se contredire, c'est un de
trop.

**La jauge.** Sous l'en-tête de la fiche perso, au-dessus des onglets : le
niveau en grand, la jauge dorée (reflet qui passe) avec « 1 450 / 1 800 XP »,
et dessous ce qui attend au niveau suivant (« Niveau 4 dans 350 XP : +1
compétence »). Elle se remplit sur la tranche du niveau en cours, pas depuis
zéro. Elle se met à jour d'elle-même quand la fiche change en base (victoire,
triche).

**La triche (onglet DEV).** Deux flèches ▲ ▼ autour de « Niveau N » : elles
posent l'XP exacte du niveau voisin (jamais sous le niveau 1) et recomptent
les compétences à créer.

**Une compétence gagnée, c'est une compétence de plus à créer.** La Forge
permettait autant de créations que la limite en main (6, 7 pour un gobelin) ;
elle en permet désormais `CREATIONS_MAX_PERSO` = la main + les compétences de
niveau (« dont 2 gagnées au niveau 4 »). La limite en main, elle
(`CARTES_MAX_PERSO`, le « en combat »), ne bouge pas : on choisit ses cartes
parmi plus de techniques, on n'en tient pas plus.

**L'XP de la victoire.** La seconde image de Nico : chaque créature tombée
rapporte à CHAQUE membre de l'équipe son « XP pour le groupe » — Petit 40,
Normal 100, Élite 240, Boss 800, tous types confondus. Le bestiaire porte déjà
ce chiffre (`XP_Groupe`) ; à défaut, la grille selon le palier. Les leurres
(illusions) ne rapportent rien. Le total se calcule dans `demarrerButin` et
voyage DANS la transaction du butin (`Butin.xp`) : seul le poste qui l'écrit
distribue (`increment` sur le champ XP de chaque participant), le poste qui
perd la course n'ajoute rien — pas de double XP. Les participants sont ceux du
butin : les héros de l'équipe, y compris ceux tombés au combat. La fenêtre du
butin l'annonce : « ✨ +380 XP pour chaque héros ».

`experience.mjs` vérifie la grille (seuils, niveaux 11 et 12, compétences
gagnées), la jauge (niveau, 41,67 % pour 1 450 XP, texte, prochain gain, place
entre l'en-tête et les onglets, capture), les flèches (▲ 1 800, ▼ jusqu'à 0,
jamais sous le niveau 1, écriture sur la bonne fiche), la Forge (niveau 1 : 0
à créer ; niveau 4 : 2 ; niveau 11 : 6 ; la main reste à 6) et la victoire
(40 + 240 + 100 = 380, leurre exclu, chaque héros y compris le tombé, le poste
perdant n'écrit rien, la ligne du butin).

### La classe Nécromancien

Première classe à porter des effets. Nico : « Lvl1 : devient insensible au Gel
/ +1 compétence / +5 PV. Lvl5 : SKILL Ténèbres. Lvl10 : sa jauge de vie une
fois atteint 0 est bloquée et il dispose de deux tours avant d'être mis KO. »
Et, dans la fiche de la classe à la création, une brève présentation puis les
paliers.

**Les atouts de classe.** Ils vivent dans `app.js` (`ATOUTS_CLASSES`), palier
par palier, à côté des atouts de race, et s'ajoutent à la lecture comme eux :
rien n'est recopié dans la fiche. Le niveau vient de l'XP (`experience.js`).
Tout le jeu lisait déjà `atoutRace` (défenses, immunités, cartes en main,
combat) : c'est donc là que peuple et classe se rejoignent (`atoutPeuple` pour
le peuple seul, `atoutClasse` pour la classe seule). Les nombres s'additionnent,
les listes se rejoignent : un Gob nécromancien a 8 cartes, un Ondari
nécromancien est immunisé au feu ET au gel.

- **Niveau 1** : immunité au Glacé (le chemin de l'Ondari et du feu), +1
  compétence (en main et à forger, comme le Gob), +5 PV (`pvMaxCombattant`, par
  où passent désormais toutes les lectures de PV max de combat.js et de
  l'ancien moteur).
- **Niveau 5 : Ténèbres.** Un effet de base comme l'Attaque Magique (2 pts,
  Intelligence, 3 dégâts magiques). La défense magique réduit d'abord ; les
  dégâts vont ensuite à l'énergie (la jauge de fatigue) ; ce que l'énergie ne
  peut plus boire frappe les PV ×1,5, arrondi à l'inférieur
  (`partageTenebres`, moteur_pur.js). Le bouclier ne protège pas l'énergie, il
  n'absorbe que ce surplus. Étalée, ses parts attendent dans leur propre état
  (« Ténèbres étalées ») et suivent la même règle en fin de manche. À l'écran :
  « -3 ⚡🌑 » pour l'énergie bue, « -6 🌑 » pour le surplus.
  La fiche de l'effet (`EFF_TENEBRES`) est dans `MIGRATION_EFFETS` : le bouton
  « Installer Ténèbres » des Paramètres (l'ancien « Mettre la BDD à jour ») la
  crée une fois, sans jamais l'écraser ensuite. En attendant, le jeu en garde une copie en mémoire
  (`secoursLocal`). Elle porte `Classe` et `Niveau_Requis` : la Forge ne la
  propose qu'au Nécromancien de niveau 5 et plus (`effetAccessible`), et le
  générateur de monstres ne la pioche jamais.
- **Niveau 10 : le sursis.** Toutes les façons de perdre ses derniers PV (carte,
  renvoi du Contre, zone, attaque d'opportunité, poison, brûlure, étalement)
  passent désormais par une seule fonction, `tomber` (combat_etat.js). Un
  Nécromancien de niveau 10 qui n'a pas encore usé son sursis ne tombe pas :
  sa vie reste bloquée à 0, il reste debout, joue normalement, les coups sont
  ignorés (« Sursis 💀 ») et aucun soin ne le relève. Le sursis se décompte à
  la fin de chacun de ses tours (`cloturerTour`) ; au bout du second, il est
  mis KO. Un sursis entamé pendant son propre tour ne compte pas ce tour-là.
  Une seule fois par combat. Les étapes (`sursis`, puis `chute`) portent le
  résultat : le journal se rejoue à l'identique. La fiche porte le sursis
  (`estCombattantMort` ne le croit pas mort), et les créatures préfèrent une
  autre cible tant qu'elles en ont une.

Au passage : `fichesDepuisEtat` (pont_combat.js) recopiait le maximum CALCULÉ
dans `PV_Max`, qui était ensuite relu avec ses bonus : la retouche DEV (et
maintenant les +5 du Nécromancien) comptait deux fois. La fiche garde désormais
sa valeur de base.

**La fiche de la classe.** Quand une classe a un descriptif
(`DESCRIPTIFS_CLASSES`, classes.js), le titre monte sous le bouton retour, et
la moitié gauche reçoit la présentation puis les paliers (Niv. 1, 5, 10), sur
un voile plus sombre. Sur téléphone, le texte prend toute la largeur (marges de
16 px) et le bouton « Choisir cette classe » tient sur une ligne. Les autres
classes gardent leur fiche d'avant.

`necromancien.mjs` vérifie les paliers (niveaux 1, 4, 5, 9, 10), la fusion avec
les races, les PV et les cartes, l'immunité même sur un critique, chaque cas de
Ténèbres (énergie, surplus ×1,5, arrondi, bouclier, défense magique, rejeu,
étalement, affichage), le sursis (debout à 0, coups et soins ignorés, deux
tours puis KO, tour entamé, une seule fois, niveau 9, tics, rejeu), puis dans
la vraie page : le secours local, la Forge (niveau 5 oui, 4 non, autre classe
non), la palette des monstres, l'extraction d'une carte forgée, la fiche de
classe (placement, téléphone, captures) et la fiche en sursis.

### « Installer Ténèbres » : le bouton ne sait plus que créer

Nico : « Mettre la BDD à jour, j'ai modifié des trucs manuellement, ça va pas
m'écraser tous mes changements ? Fais en sorte que ça marche que sur
Ténèbres. » Il avait raison : le bouton réécrivait encore, s'ils différaient,
les textes de huit effets (Étourdi, Glacé, Électrifié, Confusion, Brûlé,
Poussée, Étalement, Bouclier), supprimait la Paralysie et remettait la note de
l'Aveuglement. Relu en lecture seule le 30 septembre, la base réelle aurait
perdu la note de la Brûlure retouchée à la main (« 8% de dégâts physiques des
PV max ») et vu celle de la Confusion remplie.

Ces anciennes réécritures (faites depuis longtemps) sont retirées. La table ne
contient plus que Ténèbres, et `appliquerMigrationEffets` ne sait plus que
CRÉER un effet absent : plus de suppression, plus de fusion dans un effet
existant. Un Ténèbres déjà en base — même retouché — est laissé tel quel. Le
bouton s'appelle désormais « Installer Ténèbres ».

`migration_effets.mjs` est réécrit pour le prouver sur une base qui porte des
retouches faites à la main : une seule écriture (Ténèbres), aucune suppression,
la base d'après égale à celle d'avant plus Ténèbres au caractère près, un
Ténèbres retouché jamais réécrit, un second passage qui n'écrit rien, une panne
qui se dit sans rien casser.

### Mise en page : le nom au centre, le niveau plus gros, les paliers centrés

Nico : « dans la fiche personnage, le nom du personnage en haut au milieu de la
fenêtre et un peu plus gros ; le niveau X un peu plus gros. Dans la création de
personnage, classe : le Niv. 1, 5 et 10 centré au-dessus, au milieu du
descriptif, et chaque boîte en mode centré. »

- En-tête de la fiche : le nom est centré (24 px au lieu de 18), coupé par des
  points de suspension s'il est trop long ; la croix sort du flux et reste
  dans le coin droit, pour ne pas décentrer le nom.
- Bandeau d'XP : « NIVEAU » passe à 16 px, le chiffre à 32 px.
- Fiche de classe : chaque palier est une boîte centrée (bordure dorée fine,
  liseré en haut), le badge « Niv. N » au-dessus, au milieu, puis le titre et
  les lignes, centrés, sans puces.

`experience.mjs` (section 2) mesure le nom (centré à 2 px près, 24 px) et le
niveau (32 / 16 px) ; `necromancien.mjs` (section 7) mesure chaque badge au
milieu de sa boîte, au-dessus du descriptif, et le texte centré.

### La surpuissance : une technique coûteuse frappe et soigne plus fort

Nico : « pour la création de compétence, un boost pour les dégâts et soins en
fonction du montant en fatigue : 70+ → ×1,25 ; 100+ → ×1,35 ».

La règle vit dans `app.js` (`PALIERS_SURPUISSANCE`, `multiplicateurSurpuissance`) :
70 de fatigue et plus donne ×1,25, 100 et plus ×1,35 (à la place, pas en plus).
Elle s'applique à l'extraction de la carte (`demarrerCiblage`, moteur_effets.js),
sur la valeur de la carte avant ce que l'équipement y ajoute, arrondie au plus
proche : dégâts (Ténèbres compris) et soins, jamais un bouclier ni une
purification. Les techniques des héros seulement : les créatures ne forgent pas
leurs cartes. Elle se lit sur la fatigue de la carte, donc une technique forgée
avant la règle en profite aussi.

À l'écran : la Forge annonce le palier sous la fatigue (« 💥 Surpuissance ×1,25 :
dégâts et soins (×1,35 dès 100) », ou le seuil à atteindre), et écrit sous
chaque dégât ou soin la valeur réelle (« → 26 de dégâts avec la surpuissance »).
La carte en grand ajoute une ligne « Surpuissance ×1,25 ». Le texte enregistré de
la carte garde la valeur de base : la ligne de surpuissance dit le reste.

`surpuissance.mjs` vérifie les paliers (69, 70, 99, 100), l'extraction (attaque,
soin, arrondi, bouclier inchangé, créature exclue), la Forge (annonce, valeur
réelle, capture) et la carte en grand.

### « No document to update » : une intention traitée avant d'être en base

Vu à la table (poste P_03, qui tenait aussi le cerveau) : un gros temps mort
après le choix d'une carte, et dans la console `RPC 'Commit' … not-found` puis
« le cerveau n'a pas pu publier — No document to update : …/Combat_Intentions/… ».

Firestore montre tout de suite à un poste ce qu'il vient d'écrire, avant que
la base ne l'ait reçu (compensation de latence). L'intention « carte » de P_03
est donc apparue dans son propre cache, et le cerveau — sur ce même poste — l'a
traitée aussitôt. Sa publication la marque « traitée » dans le MÊME lot que
l'état : l'intention n'existant pas encore en base, tout le lot a été refusé.
Le cerveau a réussi au passage suivant, une fois l'intention arrivée (environ
5 s plus tard ce soir-là : c'est la lenteur du réseau qui a fait le temps mort,
l'erreur n'en était qu'une conséquence).

Désormais l'adaptateur Firestore (app.js, `documentDuDepot`) marque un document
qui n'existe encore que dans le cache (`__pasEncoreEnBase`, d'après
`metadata.hasPendingWrites`), et `enAttente` (depot_firestore.js) l'écarte : le
cerveau attend que la base ait l'intention, puis `demander` le relance
aussitôt. Plus de publication ratée ni de message d'erreur. Le délai du réseau,
lui, reste le même.

`depot_firestore.mjs` (dernière section) vérifie le filtre, la lecture du dépôt
avant et après l'arrivée en base, et le drapeau posé par le vrai adaptateur.

### Persistance en zone, Distance réservée, armes qui bloquent des techniques

Trois demandes de Nico.

**La Persistance de terrain se pose comme une zone.** « Une compétence avec
par exemple 8 dégâts et persistance terrain doit pouvoir se lancer où on veut
au cac, sans faire de ciblage. » Sans mod Zone, une telle carte visait une
créature et la nappe naissait sous elle. À l'extraction (moteur_effets.js),
une carte de héros qui porte une Persistance sans Zone devient une zone d'UNE
case : au contact, l'une des six cases voisines (on tourne autour du lanceur,
comme une zone de mêlée) ; avec de la Distance, n'importe quelle case à
portée. Ce qui s'y trouve est frappé, et la nappe reste même sur une case vide.
Les créatures gardent leur façon de viser.

**Le sous-effet Distance** ne se pose plus que sur une technique d'arme
polyvalente, d'arme à distance ou de magie — ou, quelle que soit l'arme, sur
une action de soin (`armePermetDistance`, competences.js). Ailleurs il est
proposé grisé « (non compatible) ». Changer l'arme de la technique retire une
Distance devenue interdite (sauf sur un soin). Les techniques déjà forgées ne
sont pas modifiées.

**Une nouvelle arme peut bloquer des techniques.** La règle est celle du combat
(`raisonBlocageCarte`, objets.js) : `competencesBloqueesParArme` liste ce que
les armes en main empêchent. Après `equiperObjet` (loot.js) :
- une alerte nomme les techniques qui DEVIENNENT inutilisables (au joueur du
  héros seulement) ;
- elles sortent des compétences mémorisées (`retirerCartesBloqueesDuDeck`,
  écrit en base) ;
- la fiche ouverte se redessine : leurs bannières prennent le cadre grisé du
  combat (`banniere-epuisee`), la raison au survol, et on ne peut plus les
  remettre en main (« Arme inadaptée »).
Lâcher l'arme redessine la fiche : ce qu'elle bloquait redevient jouable.

`armes_et_zones.mjs` vérifie les trois : zone d'une case au contact et à
distance, nappe posée sur une case vide, cartes sans persistance et créatures
inchangées ; Distance proposée ou grisée selon l'arme et le soin, retirée au
changement d'arme ; l'alerte, le cadre grisé, le deck réécrit, le refus de la
remettre en main, et le dégrisage quand on lâche l'arme.

### Les deux tableaux de Nico (octobre) : ce qui était en rouge

Nico a envoyé ses deux classeurs (effets de combat ; armes et armures) avec en
rouge ce qu'il fallait changer. Ses réponses aux questions : l'armure réduit la
brûlure ; le poison passe en magique avec réductions ; le renvoi du Contre et
le soin de l'Absorption montent jusqu'à 30 % ; l'Illusion reste comme elle est.

**Effets de combat.**
- **Brûlé** (moteur_pur.js `REGLES_ETATS`, cerveau_combat.js) : -50 % de soins
  reçus et 8 % des PV max en dégâts PHYSIQUES à chaque fin de manche, armure
  puis bouclier appliqués. Elle faisait 3 dégâts du type du coup qui l'avait
  allumée ; elle ne retient plus ce type.
- **Empoisonnement** (`POISON`) : 10 % de l'énergie MAXIMUM et 8 % des PV max
  en dégâts MAGIQUES (défense magique, absorption, bouclier appliqués), une
  fois. Il prenait 15 d'énergie fixes et 8 % des PV droit dans la vie.
- **Contre / Absorption** (`partRendue`) : la part renvoyée (ou soignée) est la
  moitié de ce qui est annulé, plafonnée à 30 % : 20 % annulés → 10 %, 40 → 20,
  60 → 30. Elle était toujours de 10 %. Calculée avant l'armure, comme avant.
  Les cartes l'annoncent.

**Armes** (objets.js). Lance courte commune : +5 parade au lieu d'un dégât ;
Hache à deux mains très rare : +5 dégâts (l'épique garde +6). Le Gourdin (10 /
15 / 20 / 20 % d'étourdissement) et les Javelots épiques (15 % d'ignorer
l'armure), en rouge aussi, avaient déjà ces valeurs. Dans les effets bonus (les
colonnes K, L, M du classeur sont les réserves A, B et C, pas des effets
propres à chaque arme) : Poussée, Provocation et Traction à 15 %, initiative
+5 ; l'effet de soin « +10 % d'ignorer les résistances » est supprimé. Ces
valeurs valent pour les objets tirés désormais ; ceux déjà portés gardent les
leurs.

`tableau_objets.json` (la copie figée du classeur que relit
`objets_tableau.mjs`) porte ces cellules rouges ; `cerveau_combat.mjs` et
`moteur_pur.mjs` vérifient les nouvelles brûlure et empoisonnement ;
`tableaux_nico.mjs` vérifie chaque cellule rouge.

## La classe Hoplite (version 155)

L'Hoplite tient la ligne : il pare mieux, encaisse mieux, et à partir du
niveau 5 il gagne des techniques de classe qui s'ajoutent au deck du joueur
sans compter dans sa limite de compétences mémorisées.

**Paliers** (app.js `ATOUTS_CLASSES`, classes.js `DESCRIPTIFS_CLASSES`).
- Niveau 1 : +5 % de parade et +5 % de résistance physique.
- Niveau 5 : technique **Mur de bouclier**.
- Niveau 10 : technique **Rempart**.

**Techniques de classe** (app.js `TECHNIQUES_CLASSE`, `carteTechniqueClasse`,
`techniquesDeClasse`). Ce sont des cartes synthétiques (`CLASSE_MUR_BOUCLIER`,
`CLASSE_REMPART`), sans fatigue, utilisables une fois par combat. En combat
elles apparaissent après le deck, avant le Repos long, et se choisissent comme
une carte (elles prennent leur place dans la file à leur initiative : 100 et
105). Au moment de les lancer, elles remplacent le tour. Une fois servies,
leur bannière est grisée et le serveur les refuse (`c.techniquesUtilisees`,
étape `techniqueClasse`, intention `type: "classe"` dans cerveau_combat.js).

- **Mur de bouclier** : +60 % de parade sur l'Hoplite jusqu'à la fin de la
  manche où il est lancé (état « Mur de bouclier », durée 1).
- **Rempart** : sur un allié adjacent, pour 3 manches (état « Rempart » qui
  retient `idProtecteur`). Chaque coup qui touche cet allié (carte, zone,
  attaque d'opportunité) est coupé en deux attaques indépendantes : l'Hoplite
  prend la moitié arrondie au supérieur, l'allié le reste, chacun avec ses
  propres défenses (armure, bouclier…). L'Hoplite n'a pas de jet de parade
  sur sa moitié ; les altérations d'état ne touchent que l'allié. Les tics de
  fin de manche (brûlure, poison…) et les zones au sol ne sont pas partagés.
  Le Rempart dort quand les deux ne sont plus adjacents et se réveille dès
  qu'ils le redeviennent ; il s'arrête si l'Hoplite tombe
  (`protecteurRempart` dans moteur_pur.js, `infligerOpportunite` dans
  mouvement_pur.js). Au lancement, une petite fenêtre propose les alliés
  adjacents vivants.

**Fiche personnage** (competences.js `htmlTechniquesDeClasse`). Sous le
grimoire, un séparateur « Techniques de classe » liste les techniques de la
classe : celles acquises, et celles encore verrouillées (« Niveau N requis »).
Elles sont là pour information, on ne les sélectionne pas.

`hoplite.mjs` vérifie les paliers, les deux techniques (validation, durée,
usage unique, rejeu), le partage des coups (pair, impair, armure, critique,
états, éloignement, chute de l'Hoplite, opportunité, brûlure non partagée),
la section de la fiche, les bannières du volet de combat et le descriptif.

## Techniques de classe : les bannières des joueurs (version 156)

Les techniques de classe portent maintenant exactement les mêmes bannières
que les compétences forgées par le joueur, au lieu d'une carte dorée à part.

- **Fiche perso** (competences.js `htmlTechniquesDeClasse`) : sous la
  séparation « Techniques de classe », chaque technique est une bannière
  `banniere-carte` : cadre normal, couleur du héros, initiative et titre au
  même endroit. Une technique d'un palier pas encore atteint prend le cadre
  épuisé (grisé) et annonce « Niveau N requis » au survol. Un clic la met en
  avant et ouvre la carte en grand (`window.apercuTechniqueClasse`) ; le
  second clic, qui mémorise une technique forgée, n'existe pas pour elle.
- **En combat** (combat.js) : le titre n'a plus le bouclier 🛡️ ni la couleur
  dorée, il est identique à celui des autres bannières. Une fois servie, la
  technique garde le cadre épuisé.

Les styles `.technique-classe*` de l'ancienne carte sont retirés de
style.css. `hoplite.mjs` vérifie le cadre, la couleur et le nom des
bannières de classe, et qu'un double clic dans la fiche ne la mémorise pas.

## L'étalement remise aussi les soins (version 157)

Un soin pouvait déjà porter le sous-effet « Durée étalement dégâts » dans la
Forge, et le combat le jouait bien en « Soin étalé » (une part rendue par fin
de manche). Mais la ristourne de fatigue de l'étalement (« Cout / 1.2 ») ne
valait que pour les dégâts, la Zone et la Distance : un soin étalé coûtait
autant qu'un soin qui tombe d'un coup. Elle vaut maintenant aussi pour les
soins (competences.js `rafraichirForge`, `estPartEtalable` ; même règle
recopiée dans monstres_competences.js). Un bouclier n'est pas un soin et ne
s'étale pas ; les états posés à côté se paient toujours plein pot.

`initiative_hors_effets.mjs` vérifie : Soin ×2 = 4 PC, étalé 4/1,2 ;
étalé avec Brûlé ×2 : 4/1,2 + 2.

## La classe Assassin (version 158)

**Paliers** (app.js `ATOUTS_CLASSES`, classes.js `DESCRIPTIFS_CLASSES`).
- Niveau 1 : **Instinct du tueur** (`critiqueSurKO: 15`).
- Niveau 5 : technique **Assaut mortel**.
- Niveau 10 : **Maître des poisons** (`maitrePoisons`).

**Instinct du tueur** (combat_etat.js `tomber`, `recompenserLeTueur`). Quand
l'Assassin met un ennemi KO, il gagne l'état « Instinct du tueur » : +15 de
critique (`bonusEquip.critique`, lu par `critiqueDe`) pour 2 manches, celle du
KO et la suivante. Sans cumul : un nouveau KO relance la durée. Tout KO
compte : ses cartes, l'Assaut mortel, ses attaques d'opportunité, et les tics
de fin de manche de son poison, de sa brûlure ou de son étalement. Pour ça,
ces états retiennent qui les a posés (`idSource`, posé par `resoudreCarte` et
`empilerEtalement`), et `infligerTic` (cerveau_combat.js) le passe à `tomber`.
Un KO au tic arrive juste avant que les états vieillissent : l'état y naît
avec une manche de plus, pour valoir encore les 2 manches qui viennent. Un
allié abattu ou une illusion ne comptent pas.

**Maître des poisons** (moteur_pur.js `POISON_MAITRE`, cerveau_combat.js
`ticsDeFinDeManche`). Le poison posé par un Assassin de niveau 10 porte
`maitre: true` et dure 2 manches. Il remplace le poison ordinaire (10 % de
l'énergie max + 8 % des PV max, une seule fois) : 18 % de l'énergie max et
10 % des PV max à CHAQUE fin de manche, les 2 manches. La part des PV reste
des dégâts magiques (défense magique, absorption, bouclier). Il vaut pour tous
ses empoisonnements, cartes forgées et Assaut mortel.

**Assaut mortel** (technique `CLASSE_ASSAUT_MORTEL` : initiative 100, fatigue
0, une fois par combat). Il se vise comme une zone de deux cases au contact,
qu'on fait tourner autour de l'Assassin (`demarrerCiblage`, moteur_effets.js).
À la validation (`validerZoneAoE`), seuls les ennemis de la zone partent au
cerveau, en intention `classe` avec `cibles` ; une zone vide le dit et reste
ouverte. Le cerveau vérifie : un ou deux ennemis debout, au contact, côte à
côte s'ils sont deux. Puis il fabrique lui-même l'attaque à partir des seules
cibles (`actionAssautMortel`) : 10 dégâts physiques à chacun (esquive,
parade, armure et critique comme un coup ordinaire) et l'empoisonnement à
coup sûr, même sur une cible qui a esquivé (`malgreEsquive`). Des dégâts
trafiqués envoyés par un poste sont ignorés.

`assassin.mjs` vérifie les paliers, l'Instinct (coup, poison, étalement,
opportunité, durée, sans cumul, ni allié ni autre héros), le poison du maître
(chiffres, 2 morsures, défense magique, niveau 9 ordinaire), l'Assaut mortel
(validation, dégâts, poison malgré l'esquive, armure, niveau 10, rejeu), la
demande envoyée avec ses cibles, le ciblage de zone dans la vraie page, la
fiche perso et le descriptif.

## La classe Médicus (version 159)

**Paliers** (app.js `ATOUTS_CLASSES`, classes.js `DESCRIPTIFS_CLASSES`).
- Niveau 1 : **Régénération naturelle** : +5 % de régénération de fatigue en
  fin de manche (`regenFatigue`, lu par `regenerationCombattant` pour la fiche
  et par `regenerationDe` dans cerveau_combat.js), et +1 compétence comme le
  Nécromancien (`competences: 1`).
- Niveau 5 : technique **Soin d'urgence** (initiative 70, fatigue 0).
- Niveau 10 : technique **Prise en charge par Médicus** (initiative 0, fatigue 0).

**Soin d'urgence** (moteur_pur.js `resoudreTechniqueClasse`, `SOIN_URGENCE`).
12 PV à chaque allié debout, où qu'il soit, le Médicus compris. Les règles de
tout soin s'appliquent : l'Ethéré en tire 30 % de plus, une brûlure en mange
la moitié, jamais au-delà des PV max. Rien pour les KO, les illusions, ni pour
un Nécromancien en sursis.

**Prise en charge**. Le Médicus choisit (fenêtre du Rempart, combat.js
`lancerTechniqueClasse`, cible « allieKO ») un allié KO sur une case voisine.
Le cerveau vérifie qu'il est bien à terre, de son camp et adjacent. L'allié se
relève (étape `reanimation`, applicateur dans combat_etat.js) avec 30 % de ses
PV max arrondis au-dessus, ses états effacés, sur sa case, ou sur la case
libre la plus proche si quelqu'un s'y tient (un KO libère sa case). Puis
chaque ennemi qui l'entoure recule d'une case à l'opposé, comme une Poussée :
un mur ou un pion l'arrête (« Poussée bloquée »), une nappe au sol s'applique.
Sans allié KO à côté, rien ne part : la technique n'est pas consommée.

**Retour dans le jeu**. Un KO entre dans `Combattants_Hors_Jeu` (qui décide
qui doit choisir sa carte en préparation). `synchroniserCombattantsHorsJeu`
reçoit maintenant aussi les combattants que le cerveau dit debout
(regime_cerveau.js) et les en retire : l'allié relevé choisit sa carte et
rejoue à la manche suivante, même si la fiche locale le dit encore à zéro.

**Les fantômes** (combat.js `voitLeFantome`, `fantomeAllieKO`). Le pion d'un
KO disparaît du plateau, pour tout le monde. Seul le poste qui commande un
Médicus voit, sur leur case, les alliés tombés de son camp, à 20 % d'opacité,
en gris, impossibles à cliquer : c'est là qu'il doit aller pour les relever.

`medicus.mjs` vérifie les paliers et la régénération, le Soin d'urgence
(brûlure, Ethéré, plafond, sursis, KO, ennemis, rejeu), la Prise en charge
(validation, 30 % arrondi, états, recul, mur, case occupée, rejeu), la
fenêtre de choix, les fantômes, le retour hors des hors-jeu, la fiche et le
descriptif.

## La classe Chasseur de mages, et plus de boutons d'installation (version 160)

**Paliers** (app.js `ATOUTS_CLASSES`, classes.js `DESCRIPTIFS_CLASSES`).
- Niveau 1 : **Peau de traqueur**, +10 % de résistance magique (`defMagique`).
- Niveau 5 : l'effet de combat **Lumière** dans la Forge (`effets: ["EFF_LUMIERE"]`).
- Niveau 10 : **Éclat aveuglant** (`lumiereAveugle: 30`).

**Lumière** (`EFF_LUMIERE`, copie locale dans app.js `MIGRATION_EFFETS`). Un
sous-effet rangé dans les menus Magique et Physique de la Forge : 1 pt,
Intelligence, 15 % par cran, 60 % au plus. Réservé au Chasseur de mages dès le
niveau 5, jamais pioché par les monstres. Il ne se pose que sur une action à
dégâts magiques (Attaque Magique, Mots de pouvoir, Ténèbres) ; ailleurs, il est
grisé « non compatible » (competences.js `actionADegatsMagiques`).
L'extraction (moteur_effets.js) donne à l'attaque magique sa
`chanceLumiere`. Au lancement, `tirerDesCarte` (moteur_pur.js) tire un jet par
cible (un critique l'impose) ; s'il prend, ce sort passe outre la défense
magique de la cible (`percee`) : bouclier et absorption comptent toujours. Une
carte sans Lumière ne tire pas un dé de plus.

**Éclat aveuglant**. Pour un Chasseur de niveau 10, chaque cible d'un sort de
lumière tire aussi un jet de 30 %. S'il prend, et si la cible est touchée
(pas d'esquive), elle est aveuglée, ainsi que tous les ENNEMIS qui la touchent
(pas les alliés, pas le Chasseur). C'est l'Aveuglement normal : 2 manches,
3 cases de noir tirées autour de chacun avec les autres dés, immunités
comprises. L'écran dit « ☀️ Éblouis ! ».

**Plus de boutons d'installation.** Les boutons « Installer les effets de
classe » et « Installer les classes » sont retirés des Paramètres, avec
`appliquerMigrationEffets` et `installerClasses`. Le jeu n'écrit plus rien dans
le grimoire ni dans la collection Classes. Ténèbres et Lumière vivent en copie
locale (`completerEffetsDeSecours`) : si la base en a une version, même
retouchée à la main, c'est elle qui compte.

`chasseur_de_mages.mjs` vérifie les paliers, Lumière (défense ignorée, jet
raté, critique, coup physique, aucun dé de plus), l'aveuglement (cible et
ennemis voisins, pas l'allié, jet raté, esquive, immunité, niveau 9), la Forge
(classe, niveau, menus, compatibilité, extraction, plafond) et le descriptif.
`migration_effets.mjs` vérifie que les boutons sont partis et que la copie
locale ne remplace jamais la base.

## Des tenues variées pour les skins d'armure (version 161)

L'IA d'images dessinait toujours la même « tunique de lin » et la même
« cuirasse de bronze ». Avant chaque illustration, une tenue est maintenant
tirée au sort pour chaque armure (variations_tenues.js) :

- **Les listes** (`VARIATIONS_TENUES`) : 34 tenues par type d'armure (légère,
  intermédiaire, lourde), écrites à la main. On y trouve la Grèce et Rome, la
  Perse, l'Égypte, les steppes scythes et sarmates, les Étrusques, les
  Phéniciens, Carthage, Babylone, les Hittites, les Gaulois… et l'Antiquité
  fantastique (Atlantide, Tartare, champions d'Héphaïstos ou de Poséidon).
  Chacune décrit une tenue complète : culture, coupe, pièces, ornements.
  Aucune ne porte de casque ni de coiffe (l'équipement de départ garde le
  visage découvert) ni de pièce médiévale.
- **Les palettes** (`PALETTES_TENUES`) : 16 accords de couleurs, tirés en plus
  de la tenue, pour que la même tenue ne revienne jamais sous les mêmes teintes.
- **Le tirage** (`tirerVariationsTenues`) : jamais deux fois la même tenue dans
  un lot ; les 12 dernières tirées sur l'appareil, par type, passent leur tour
  (`localStorage`, sans risque s'il est indisponible). Une armure qui a déjà
  sa tenue la garde ; les armes n'en reçoivent pas.
- **L'envoi** (objets_ia.js) : `illustrerLesObjets` tire les tenues avant tout.
  La tenue part à MIA_Objets (`variation_imposee`, qu'elle doit suivre
  fidèlement) et directement au dessinateur (« DIRECTION ARTISTIQUE DE CETTE
  TENUE »), même si MIA n'a rien pu décrire.
- **Le gris (Commun)** : une armure commune est simple et sobre, mais propre,
  entière et bien entretenue, jamais déchirée, rapiécée ni miteuse. C'est dit
  à MIA (qui écrivait « simple, usé ») et au dessinateur.

Ça vaut pour le butin, l'équipement de départ et toute armure illustrée.
`tenues_variees.mjs` vérifie les listes, le tirage et ce qui part aux deux IA.

## Le moteur périmé après un déploiement : la carte des imports (version 162)

**Le symptôme.** « Assaut mortel n'a rien fait du tout », « Soin d'urgence non
plus ». La trace montrait la technique acceptée par le cerveau et notée comme
jouée, puis… rien : 2 étapes (la technique, la fin du tour), là où le moteur
actuel en produit une dizaine.

**La cause.** index.html charge `regime_cerveau.js?v=33`, mais celui-ci
importe `./cerveau_combat.js`, qui importe `./moteur_pur.js`, etc. SANS numéro
de version. Le navigateur chargeait donc chaque module du moteur DEUX fois :
une fois par sa balise (`?v=`), une fois par l'import (sans `?v=`), et c'est
le second exemplaire que le cerveau utilisait. Cette adresse sans version
restait en cache après un déploiement. Comme la page se recharge toute seule
dès qu'une version sort (mise_a_jour.js), on obtenait l'interface neuve avec
un moteur ancien : des techniques connues de l'interface mais pas du moteur.
C'est aussi un candidat sérieux pour « sur PC ça bloque, sur iPad non ».

**La correction.** Une carte des imports (`<script type="importmap">`, dans
index.html, avant tout module) renvoie chaque import interne vers la même
adresse versionnée que sa balise `<script>`. Un seul exemplaire de chaque
module, toujours à jour. **À chaque montée de `?v=` d'un module du moteur,
monter aussi son entrée dans la carte** : `versions_modules.mjs` vérifie
qu'elles sont identiques, que tout import interne y figure, et, dans la vraie
page, qu'aucun module n'est demandé sans `?v=` ni chargé deux fois.

**Aussi dans cette version.**
- Une technique de classe jouée se grise dans le volet même s'il était déjà
  ouvert : `actualiserBannieresEpuisees` (combat.js) relit
  `techniquesUtilisees` sur la fiche à chaque rafraîchissement, au lieu de
  ne le lire qu'au dessin du volet.
- Le bandeau « Sélectionner une compétence / En attente des joueurs » descend
  en bas de la fenêtre (`bottom: 24px`), il ne couvre plus la piste
  d'initiative (titre_preparation.mjs).

## Le couvre-chef des armures, et le récapitulatif des caractéristiques (version 163)

**Le couvre-chef** (variations_tenues.js `COUVRE_CHEFS`). 30 couvre-chefs par
type d'armure : casques (corinthien, attique, béotien, galea, cataphracte…),
chapeaux (pétase, tholia, kausia…) et coiffes (bonnet phrygien, némès, tiare
perse, couronnes de laurier ou d'asphodèles…). Le tirage des tenues
(`tirerVariationsTenues`) en donne un à chaque armure du butin (`casque`),
jamais deux fois le même dans un lot, et jamais à l'armure de départ d'un
héros (option `sansCasque`). Un casque qui couvre le visage se porte relevé.
- **Dessiné sur l'armure** : MIA_Objets le décrit (`couvre_chef_impose`) et le
  dessinateur le pose au sol avec la tenue, vide (`promptImageObjet`).
- **Gardé sur l'objet** : il est écrit avec l'image dans le butin, la réserve
  ou l'armure portée (`extraImageObjet`, `poserImageObjetEnBase`,
  `poserImageDansLaReserve`), pour que la question puisse être posée plus tard.
- **À l'équipement** (loot.js `equiperObjet`, `demanderCasque`), dans le butin
  comme ailleurs : une fenêtre demande « Avec le couvre-chef » ou « Tête
  nue ». Le choix part avec l'armure équipée (`casquePorte`).
- **Le portrait** (objets_ia.js `promptAvatarArmure`) : il repart toujours du
  portrait de référence, tête nue, et ajoute le couvre-chef seulement si le
  joueur l'a choisi, visage visible ; sinon la tête reste nue, même si l'image
  de l'armure montre un casque.

**L'onglet Caractéristiques** (app.js `afficherStatsFinales`). Le bandeau des
PV max est remplacé par le récapitulatif des six caractéristiques, avec leur
modificateur. Les PV restent dans l'onglet Statistiques. `caracAvecBonus`
ajoute à la base les bonus de race ou de classe (atout `caracs`) et
d'équipement (bonus de même clé : `force`, `dex`…), et le récap affiche
« dont +N » quand il y en a. Aujourd'hui aucun atout ni objet n'en donne :
la valeur affichée est la base.

## Le couvre-chef : la question à chaque armure (version 164)

Précision de Nico : chaque armure est dessinée avec son couvre-chef, et la
question se pose au moment d'équiper, c'est tout. `equiperObjet` (loot.js)
ouvre donc la fenêtre pour TOUTE armure, même une ancienne sans couvre-chef
enregistré sur l'objet (le texte devient alors « équiper aussi son
couvre-chef (casque, chapeau, bandeau…) ? »). Les armes ne demandent rien.
`promptAvatarArmure` ne regarde plus que le choix (`casquePorte === true`) :
« Tête nue », ou l'armure de départ qui n'a pas de choix, donne un portrait
explicitement SANS couvre-chef.

## Les bonus de race et de classe, dans l'onglet Statistiques (version 165)

Sous la grille des statistiques, un encart à part détaille ce que la race et
la classe du héros lui donnent (`htmlBonusRaceClasse`, app.js, rempli par
`afficherStatsCombat`, creation_personnage.js) :
- **la race**, d'un bloc (`atoutPeuple`) ;
- **la classe**, palier par palier (`paliersDeClasse`), avec son niveau ; un
  palier pas encore atteint est grisé et marqué « à venir ».

Chaque atout est écrit en clair par `texteAtout` (« +3 % d'esquive »,
« Insensible : Glacé », « Technique : Mur de bouclier », « Effet de combat :
Ténèbres », « Instinct du tueur : … »). Un atout inconnu se montre tel quel
(« clé : valeur ») plutôt que d'être caché ; `bonus_race_classe.mjs` vérifie
qu'aucun des atouts existants n'en est réduit là.

## Le bandeau de préparation, un peu à gauche (version 166)

« Sélectionner une compétence / En attente des joueurs » reste en bas de la
fenêtre, mais centré sur les 78 % de gauche de l'écran (`right: 22%` sur
#titre-preparation-zone, index.html) : il s'éloigne de la jauge en bas à
droite. titre_preparation.mjs vérifie que son milieu est avant celui de
l'écran.

## Le cerveau voit ses propres intentions (version 167)

Le bug de la table : le joueur qui tenait le cerveau déplaçait son héros, le
pion avançait puis revenait à sa case (« téléporté ») ; le second déplacement
débloquait le premier puis était refusé (« chemin discontinu »), et la
technique choisie ensuite n'était jamais jouée — combat figé.

Une intention écrite par un poste arrive dans SON cache marquée « pas encore
en base » (`hasPendingWrites` → `__pasEncoreEnBase`), et `enAttente` l'écarte.
Mais Firestore garde ce marqueur après avoir accusé réception, et l'écoute
n'était pas prévenue quand seul ce marqueur changeait. Trois chemins, désormais :
- `demander` (regime_cerveau.js) appelle `depot.confirmer(id)` dès que `lot`
  est résolu : l'écriture est en base, le marqueur ne compte plus pour elle
  (`marquerConfirmees`, depot_firestore.js) ;
- l'écoute des intentions demande les changements de métadonnées
  (`ecouterCollection(..., { metadonnees: true })` → `includeMetadataChanges`,
  app.js) : quand le marqueur tombe, le cerveau repart ;
- le battement compte aussi les intentions encore « en route » dans
  `intentionsEnAttente`, et relance le cerveau si les deux premiers ratent.

intention_confirmee.mjs le rejoue avec un Firestore de banc qui garde le
marqueur après `lot`, et ne prévient que les écoutes « métadonnées comprises ».

## Les jauges du pion sélectionné (version 168)

Un pion sélectionné sur le plateau montre, juste sous lui, sa vie (rouge) et
sa fatigue (jaune), aux teintes des jauges du bandeau (`poserJaugesSelection`,
combat.js ; style `.jauges-selection-token`). Tout est en % du pion : elles
suivent le zoom sans calcul. Elles sont gardées d'un redessin à l'autre (même
élément) : la barre glisse vers sa nouvelle valeur.

Le pion de CE poste les replie en fondu (0,45 s) dès son premier pas
(`replierJaugesSelection`, appelé par `jouerAnimationPas`, mouvement.js) ;
elles restent repliées jusqu'à ce qu'on le sélectionne de nouveau. Le pion
d'un autre (une créature surveillée) les garde et les emmène avec lui.
jauges_selection.mjs le vérifie sur la vraie page.

## L'Assaut mortel sur la case d'un mort, et les refus rendus au joueur (version 168)

Le bug de la table : la zone de l'Assaut mortel couvrait un ennemi vivant ET la
case d'une créature tombée plus tôt (pion plus dessiné, case encore dans les
Tokens). Le cerveau refusait tout (« … n'est pas un ennemi valable ») et la
partie restait figée : le repère « demande en cours » du poste ne tombait
jamais, puisque la file n'avançait pas.
- la boucle de zone (moteur_effets.js) écarte `estCombattantMort` ;
- le cerveau retire les combattants à terre ou disparus des cibles de
  l'Assaut (`ciblesDeLAssaut`, cerveau_combat.js) et joue le reste ;
- le poste qui envoie une intention l'écoute jusqu'à ce qu'elle soit traitée
  (`suivreLaReponse`, regime_cerveau.js) ; refusée, `surRefus` fait tomber le
  repère (`regimeAnnulerDemande`) et `surRefusIntention` (combat.js) affiche
  la raison au-dessus du pion et redessine le bouton de fin de tour.
assaut_cible_tombee.mjs le vérifie.

## Enchaîner les combats sans recharger : les techniques de classe reviennent (version 169)

Signalé : l'Assaut mortel, joué au combat d'avant, restait grisé pendant tout
le combat suivant (page non rechargée). Les techniques jouées descendent sur
les fiches en mémoire (`techniquesUtilisees`, fichesDepuisEtat) et y restaient.
- `techniqueClasseUtilisee` (combat.js) lit d'abord l'état du combat en cours
  (`regimeDemande.etat()`, regime_cerveau.js) ; un état d'une autre rencontre
  (`etat.combat` ≠ `PARTIE_DATA.ID_Rencontre`) n'a rien joué de celle-ci. Le
  volet (chargerCompetencesCombat) passe par la même lecture.
- `oublierLeCombatSurLesFiches` vide techniques jouées et sursis des fiches ;
  appelé par `regimeFermerLeCombat` (réinitialisation) et à l'ouverture d'une
  nouvelle rencontre.
techniques_nouveau_combat.mjs le vérifie sur la vraie page.

## La classe Vampire (version 170)

Paliers (ATOUTS_CLASSES["Vampire"], app.js) :
- **Niveau 1** : `defPhysique: 10` ; `brulureAggravee` — brûlé, il perd
  -60 % de soins reçus et 18 % de ses PV max par manche au lieu de -50 % et
  8 % (`BRULURE_AGGRAVEE` ajoutée par `regleDesEtats`, moteur_pur.js ; le tic
  de fin de manche lit `regleDesEtats(c, "pvMaxParTour")`) ;
  `premierPasGratuit` — la première case de chacun de ses tours ne coûte rien,
  même sur sol difficile ou Glacé, et compte dans le barème (`coutDuPas`,
  mouvement_pur.js ; même règle dans l'aperçu de mouvement.js).
- **Niveau 5** : l'effet **Vampirisme** (EFF_VAMPIRISME, MIGRATION_EFFETS) —
  une action de base comme Ténèbres : 1 pt, Intelligence, 1 dégât magique par
  cran, sans plafond (`estEffetVampirisme`, `estSortDeClasse`). L'attaque
  extraite porte `vampirisme: 70` ; `resoudreCarte` soigne le lanceur de 70 %
  (arrondi à l'inférieur) de tout ce que la carte inflige aux ennemis — PV
  réellement perdus + bouclier entamé, cumulé sur toutes les cibles —, puis
  applique ses soins reçus (brûlé : -60 %). Rien sur une esquive, ni sur ce
  que Ténèbres boit en énergie ou ce qu'un étalement remet à plus tard. Étape
  `soin` marquée `drain`/`vampirisme` (« +N 🩸 »).
- **Niveau 10** : **Nuée de chauve-souris** (CLASSE_NUEE_CHAUVES_SOURIS, init
  100, 0 fatigue, sur soi, une fois par combat) : état `Nuée de chauve-souris`
  (2 manches, `esquiveMin: 50`). `esquiveDe` prend le plus haut de l'esquive
  calculée et du plancher : plus haute, elle le reste ; malus compris, elle ne
  descend pas sous 50. État bienfaisant (une purification ne l'enlève pas).

Les Vargens ne peuvent pas être Vampire (`CLASSES_INTERDITES`,
`classeInterditeA`, app.js) : la carte est grisée dans la grille, un clic le
dit au lieu d'ouvrir la fiche, la validation le refuse, et un Vampire déjà
choisi tombe si l'on revient choisir Vargen (`changerRaceSelection`).
vampire.mjs vérifie le tout.

## Retouches de combat (version 172)

- **Ténèbres frappe brut** : aucune armure (résistance) ne s'applique
  (`attaque.versEnergie` met la résistance à zéro dans `chaineDeDegats`). Elle
  boit l'énergie d'abord ; plus d'énergie, le reste frappe les PV ×1,5
  (`partageTenebres`, arrondi à l'inférieur). tenebres_brut.mjs.
- **Un tir, engagé au contact, vise plus loin** : la règle d'engagement (on ne
  frappe qu'au contact) ne s'applique plus à une attaque à distance
  (`configSort.isRanged`, anneaux et clic dans moteur_effets.js). Le malus de
  30 % ne vaut que pour la cible au contact (distance à la CIBLE,
  `chaineDeDegats`). engagement_tombe.mjs, section 3.
- **Le Médicus sait où aller** : sur la case d'un allié tombé, une tête de mort
  légère (SVG, opacité 0,6), pour le seul Médicus et seulement tant que sa Prise
  en charge est disponible (`priseEnChargeDisponible`, `fantomeAllieKO`,
  combat.js). La pâleur (0,2) n'est plus que sur le portrait. medicus.mjs §5.
- **Le brouillard de l'aveuglé passe enfin devant les pions** : les pions
  vivent hors du calque zoomé (z-index 3) ; le brouillard a désormais son calque
  (#calque-brouillard-vtt, z-index 4, transform synchronisé par
  `appliquerTransformPlateau`). aveuglement.mjs mesure ce qu'on voit au centre
  d'un pion caché.

## Les valeurs à virgule (version 173)

Le grimoire peut donner « 1,5 » de dégâts par cran. La Forge calculait juste
(3 crans → 4,5) mais le moteur lisait `valeurBrute` en entier (`nombre`,
parseInt) : le demi-point tombait avant les défenses. `decimal` (moteur_pur.js)
la garde telle quelle — dégâts, soins, boucliers, nappes au sol, part du
Rempart, triche des créatures — et l'arrondi se fait une fois, AU PLUS
PROCHE, là où le moteur arrondissait déjà : 1,5 → 2, 4,5 → 5 ; un critique
double avant (1,5 → 3). La Forge écrit la valeur à la française, sans
décimales parasites (`formatterTexteEffet`, competences.js : « 4,5 », « 3,3 »).
valeurs_decimales.mjs.

## Bouton provisoire « Ajouter les effets de classe » (versions 174-175)

Retiré en version 175, une fois Lumière et Vampirisme ajoutés à la base.

Dans Paramètres → Gestion des effets. Les effets de classe (Ténèbres, Lumière,
Vampirisme) ne vivaient qu'en copie locale (MIGRATION_EFFETS) et n'apparaissaient
pas dans la liste. `installerEffetsDeClasse` (app.js) crée dans Combat_Effets
ceux qui y MANQUENT, avec les champs du jeu ; un effet déjà présent n'est
jamais réécrit, aucun autre effet n'est touché ; puis le cache de la Forge et
la liste sont rechargés. bouton_effets_classe.mjs.

## Les flèches des listes, et la portée d'arme du bon personnage (version 176)

- Une liste de héros plus longue que sa fenêtre (`.liste-persos` : liste des
  héros, choix d'un pion) montre une petite flèche en bas s'il y en a encore en
  dessous, en haut s'il y en a au-dessus ; un clic fait défiler
  (`installerFlechesDefilement`, app.js — recalculées au défilement, quand la
  liste change ou s'affiche, et au redimensionnement).
- La carte en grand calculait la portée que l'arme donne avec le héros de CE
  poste : un joueur à l'arc voyait une Distance sur les cartes des autres.
  `porteurPourApercu` (competences.js) prend le propriétaire de la carte (cache
  des compétences), sinon le personnage de la fiche ouverte, sinon le héros
  affiché en combat ; introuvable, aucune portée d'arme.
liste_fleches.mjs.

## La carte ne s'ouvre plus au lancement (version 177)

Cliquer « lancer » ouvrait la carte en grand, le temps de porter RÉSOUDRE et
ANNULER, puis elle disparaissait à la résolution. Elle ne s'ouvre plus (une
carte restée ouverte se referme) ; les deux boutons ont leur barre en bas de
l'écran (`barreCiblageResolution`, moteur_effets.js), retirée avec eux.
bouton_fintour.mjs, section 11.

## La Forge aux couleurs du jeu (version 178)

La Forge et son grimoire quittent le blanc et le bleu « appli » : parchemin,
cuir et or comme les autres fenêtres. Bandeau de cuir avec le cap et deux
médaillons (fatigue, initiative), parchemin bordé d'or, l'arme en sceau de cuir,
les caractéristiques en petits cachets, chaque action en bloc avec un liseré
d'or, ses sous-effets indentés sous « ↳ », compteurs −/+ en pastilles, menus des
sous-effets en pastilles colorées, gros bouton + de cuir, Valider en vert.
Toute la mise en page vit dans style.css (`.forge-*`) ; competences.js ne pose
plus que des classes (mêmes identifiants, mêmes actions).
Les « espaces bizarres » : les descriptions héritaient le centrage de
.modale-parchemin-jeu et flottaient au milieu de la ligne ; elles s'alignent à
gauche, sous leur nom. forge_design.mjs.

## LIA, l'aide à la création de la Forge (version 179)

Dans le bandeau de la Forge, les deux médaillons ont la même hauteur et leur
chiffre est centré dedans ; à leur droite, un bouton 🔨 « Aide à la création »
ouvre la fenêtre de LIA (lia_forge.js) : un encart pour le récit RP de la
technique, deux jauges (⚡ Coût en Fatigue / puissance, ⏱ Rapidité : Auto,
Faible, Modéré, Forte — Auto par défaut), Annuler et Créer.
LIA (Gemini, outil `forgerTechnique` imposé) reçoit le récit, les jauges (en
indications : Faible ≈ 30 % du cap, Modéré ≈ 60 %, Forte 90–100 % ; rapidité
forte = peu de points ou Initiative +), la fiche du héros (classe, race,
niveau, cap selon chaque caractéristique, armes en main) et la liste de TOUS
les effets et sous-effets qu'il peut forger (rôle, carac, fatigue par cran,
crans max, ce que fait un cran, durée réglable, armes interdites). Elle rend
un nom, une arme et des actions avec leurs sous-effets.
L'algorithme ne pose que ce que la Forge accepte, avec SES règles
(`window.outilsForge`, competences.js — dont `etatSousEffet`, désormais au
niveau du module, que les menus de sous-effets utilisent aussi) : une arme que
le héros peut manier (en main, Magie, Sans arme / Arme rp ; sinon celle qui
garde le plus d'actions), une seule attaque, deux caractéristiques au plus,
aucun sous-effet incompatible, crans et durées bornés, une forme de zone
compacte (en éventail au contact, centrée à distance), puis un rabot cran par
cran (durées d'abord, puis le poste le plus coûteux au total) jusqu'à tenir
sous le cap. La Forge est remplie (nom + effets), le joueur retouche et valide.
Une Forge déjà garnie demande « Remplacer ? ». Sans clé Gemini, LIA injoignable
ou plan sans action forgeable : un message, la Forge intacte.
Le récit part en base avec la compétence (`Recit_RP`), pour en dessiner
l'image plus tard ; une technique forgée à la main n'en a pas.
etalement_sans_degats.mjs et persistance_soin.mjs lisent maintenant les règles
dans `etatSousEffet`. aide_forge_lia.mjs.

## LIA et les effets de classe (version 180)

La liste que LIA reçoit est celle de la Forge du héros : un effet de classe
(Lumière, Ténèbres, Vampirisme…) n'y figure que si sa classe l'a débloqué à son
niveau (`effetAccessible`, à l'ouverture de la Forge). Il y est marqué
`effet_de_classe`, avec sa note, et LIA est invitée à l'utiliser quand le récit
s'y prête. Les règles qui nomment un effet de classe (la liste des attaques,
la règle de Lumière) ne sont dites que si le héros l'a ; un effet verrouillé
demandé quand même est refusé par l'algorithme.
Au passage : en Magie, `purgerIncompatibilitesArme` retirait tout sous-effet
rangé AUSSI en Physique (Lumière, Confusion, Peur, Empoisonnement…), alors que
le menu Magique les propose ; seuls les sous-effets purement physiques
tombent maintenant (`estSeulementPhysique`). aide_forge_lia.mjs, sections 8 et 9.

## L'illustration des compétences (version 181)

Une compétence forgée part en file d'illustration (illustration_competence.js) :
1. MIA_ILLUSTRATION (Gemini) lit le titre, les effets, le récit RP s'il y en a
   un, la race, le genre et la classe du héros, et la liste des images de
   référence ; elle écrit en anglais le prompt d'une scène — le héros en train
   d'exécuter sa technique, ou ce que fait la technique — dans le style des
   portraits du jeu (Cerveau_IA). Sans Gemini : un prompt assemblé à la main.
2. L'IA d'image prend les réglages des pions (gpt-image-2 puis 1.5 et 1,
   1024×1024, qualité basse, PNG) et reçoit en binaire l'avatar du héros (en
   armure) puis ses armes : celles du type de la technique (une arme à deux
   mains une seule fois), son focaliseur pour la Magie, aucune pour Sans arme.
   Les références sont posées sur un gris neutre, pas le magenta des pions.
3. Cloudinary (dossier Competences), puis `URL_Image` et `Prompt_Image` sur la
   compétence ; les caches et la carte ouverte suivent tout de suite.
La file (localStorage) tient une IA saturée (429, 5xx, « overloaded ») :
nouvel essai après 5 s, 15 s, 30 s, 1 min, puis toutes les 2 min, jusqu'à
réussite, sans redemander le prompt ni relire les images déjà acquises. Elle
survit à un rechargement et reprend au démarrage. Un sceau en bas à gauche dit
ce qui attend. Une erreur définitive (clés absentes, refus d'OpenAI, compétence
supprimée) retire la commande.
Sur la carte HD, l'image se pose sous le cadre de la carte (`htmlIllustrationCarte`),
à la place réglée par `REGLAGE_ILLUSTRATION_DEFAUT`. PROVISOIRE : le bouton
« 🖼️ Réglage image » de l'onglet Compétences ouvre des curseurs (haut, gauche,
largeur, hauteur, cadrage X/Y, zoom, arrondi, devant/sous le cadre) appliqués en
direct à la carte ouverte (gabarit hachuré si elle n'a pas d'image),
« Extraire le code » donne la ligne à recopier, « Illustrer la carte ouverte »
met une compétence existante en file. illustration_competence.mjs.

## L'illustration toujours SOUS l'image de la carte (version 182)

L'illustration se pose entre le fond de couleur de la carte et l'image de la
carte (z-index 1, sous le cadre à 2) : elle ne se voit que par la fenêtre
transparente du cadre, qui la borde. L'option « par-dessus le cadre » de l'outil
de réglage est retirée, et un ancien réglage `devant` resté en mémoire est
ignoré. illustration_competence.mjs, section 5, le vérifie au pixel : un cadre
opaque percé d'une fenêtre, une illustration rouge — rouge par la fenêtre, or
partout où l'image passe sous le cadre.

## L'illustration au format de la fenêtre de la carte (version 183)

L'image de la carte (competance_carte, 879 × 1216) a une fenêtre transparente
en haut : x 129 → 748, y 116 → 612 (14,7 → 85,2 % de large, 9,5 → 50,4 % de
haut), entre le médaillon d'initiative et la plaque vissée. Le réglage par
défaut la couvre en la débordant d'un point de chaque côté, sous le cadre
(haut 8,5, gauche 13,7, largeur 72,5, hauteur 42,9 %, sans arrondi).
UN SEUL FORMAT pour toutes les illustrations : 1000 × 800 (5:4). L'IA dessine
en carré (réglages des pions) avec la consigne de garder l'action dans la
bande centrale ; l'image est recadrée au centre en 1000 × 800 avant l'envoi,
et Cloudinary la livre en `c_fill,g_center,w_1000,h_800` quoi qu'il arrive.
illustration_competence.mjs (4 bis, 5) le vérifie avec la vraie image de la
carte (cadre_carte_competence.png, réduite) : la capture est comparée à la
transparence de la carte sur une grille — illustration visible partout où la
carte est transparente, carte intacte partout où elle est opaque.

## L'illustration suit le style des paramètres (version 184)

Le style du jeu (Cerveau_IA/INST_76839, celui de la création des personnages)
n'était donné qu'à Gemini, qui le reformulait dans sa scène. Il est maintenant
recopié MOT POUR MOT dans le prompt de l'IA d'image, dans les termes du
portrait (`assemblerPromptImage`) : « Contexte de l'univers : Antique
Fantastique… », « Directives de style artistique obligatoires : <style> »,
puis la scène de Gemini. Gemini le connaît toujours pour imaginer la scène ;
le prompt de secours (sans Gemini) passe par le même assemblage.
illustration_competence.mjs, section 3 bis.

## Cadrage figé, récit vidé après la forge, noms de LIA (version 185)

- L'outil provisoire de réglage de l'image est retiré (bouton, panneau, styles,
  gabarit) : le cadrage validé par Nico est figé dans
  `REGLAGE_ILLUSTRATION_CARTE`, et un ancien réglage local est effacé et ignoré.
  illustration_competence.mjs, section 6.
- Une technique forgée vide l'encart du récit de LIA et remet ses jauges sur
  Auto : la suivante part d'une page blanche.
- Le bouton de la Forge restait sur « Forge en cours... » après une forge
  réussie, et la Forge rouverte l'affichait encore. Il dit maintenant
  « ✔️ Forger cette compétence », au repos, après la forge et à chaque
  ouverture ; « ⏳ Forge en cours… » ne dure que le temps de l'écriture.
- LIA nomme court et parlant : 1 à 3 mots (4 max), ce que fait la technique
  (« Taille croisée », « Flèche de givre »), sans titres pompeux ni
  « de la… du… » en cascade. `nomDeTechnique` remet son nom au propre
  (guillemets, point final, article en tête, Majuscules Partout) et le coupe
  entre deux mots au-delà de 32 caractères. aide_forge_lia.mjs, sections 7 et 10.

## Illustrations nettes et vrais plans de cinéma (version 186)

Les illustrations sortaient floues : la cause principale était la génération
en qualité « low » (le réglage des pions, pensé pour un médaillon minuscule) ;
la compression ajoutait sa part (JPEG 0,92 avant l'envoi, puis q_auto).
Elles sont maintenant dessinées en paysage 1536 × 1024 (le format d'un plan de
cinéma, à peine rogné pour la fenêtre 5:4) et en qualité moyenne
(`DESSIN_ILLUSTRATION`), recadrées en 1250 × 1000 et envoyées en PNG sans
perte, livrées en `q_auto:best`. Les images déjà faites gardent leur netteté
d'origine.
MIA_ILLUSTRATION compose un vrai plan : gros plan, plan rapproché, plan
américain, contre-plongée, plongée, par-dessus l'épaule ; plan large seulement
pour une zone. Le corps entier et l'arme ne sont plus obligatoires (l'arme
n'apparaît que si le geste la montre). Le prompt décrit le plan, l'angle, la
focale, la profondeur de champ, le mouvement figé, la lumière et la
composition. illustration_competence.mjs, sections 2 bis, 3 et 4 bis.

## L'énergie sous la carte, et l'encart du repos long (version 187)

En combat, quand on choisit une compétence, la jauge d'énergie du héros
s'affiche sous la carte (`htmlJaugeEnergieApercu`, competences.js) : l'énergie
actuelle, la dépense (la carte + le trajet déjà tracé) en rouge clignotant, et
le chiffre qui restera (« il manque N » si la carte est trop chère ; le message
« Énergie insuffisante » descend sous la jauge). Pas de jauge sur une carte
retenue, pendant la résolution, sur une carte de créature ni hors combat.
Le repos long affiche, à la place de la carte, un encart « 🌙 Repos long » qui
dit combien il rend (`gainReposLong` : la règle du cerveau, Repos_Long du
combattant ou 35 % de la jauge, sans dépasser le plein), avec la même jauge et
le gain en vert clignotant (`afficherApercuReposLong`). jauge_energie_carte.mjs.

## Une compétence effacée emporte son image (version 188)

Le bouton MJ d'effacement (`supprimerCompetencePerso`) lit l'adresse de
l'illustration (cache, sinon la base) AVANT d'effacer le document, puis la
détruit sur Cloudinary (`supprimerImageCloudinary`, ia_master.js), sans faire
attendre le MJ. Si l'illustration était encore en file, sa commande est retirée
(`annulerIllustration`) ; si elle attendait une IA saturée, elle s'arrête au
prochain essai ; si elle était en plein dessin, l'image arrivée est aussitôt
détruite et rien n'est écrit sur la compétence effacée.
illustration_competence.mjs, section 8.

## Rééquilibrage des effets et des classes (version 189)

- EMPOISONNEMENT : la part des PV (8 % des PV max ; 10 % pour le poison du
  maître) frappe en dégâts BRUTS (`POISON.brut`) — ni défense, ni absorption,
  ni vulnérabilité ; seul le bouclier encaisse d'abord. L'énergie (10 % / 18 %)
  ne change pas. `chaineDeDegats` connaît désormais `attaque.brut`.
- BRÛLURE : 8 % des PV max (18 % pour un Vampire) en dégâts MAGIQUES, réduits
  par la défense magique (et l'absorption) — ils étaient physiques.
- VAMPIRE : la première case gratuite est retirée ; il devient insensible au
  gel (jamais Glacé). Le Vampirisme quitte la Forge (plus personne ne l'a ; les
  cartes déjà forgées gardent leur soin) : au niveau 5, le BAISER DU VAMPIRE,
  technique de classe (aucune fatigue, une fois par combat, initiative 100,
  sur un ennemi au contact choisi dans une petite fenêtre) : 25 % de ses PV max
  (arrondi au-dessus) en dégâts bruts, à coup sûr (ni esquive, ni critique),
  et le Vampire se soigne de 60 % de ce qu'il a infligé (bouclier compris ;
  brûlé, -60 %). La Nuée de chauve-souris descend à 40 % d'esquive.
- NÉCROMANCIEN : plus d'insensibilité au gel ; +8 PV au lieu de +5.
- CHASSEUR DE MAGES : +13 % de résistance magique au lieu de +10.
Descriptifs de classe et textes des états à jour. Bancs : vampire (1, 3, 4 bis,
5, 6, 8), necromancien, chasseur_de_mages, tableaux_nico, assassin,
cerveau_combat, moteur_pur, bonus_race_classe, aide_forge_lia.

## Saignement, Confusion, Aveuglement, Repli, poison du maître (version 190)

- MAÎTRE DES POISONS (Assassin niv. 10) : 9 % des PV max (au lieu de 10).
- CONFUSION : un seul jet sur 100 à chaque technique du confus, et une seule
  issue — 1–40 la carte part de travers (moitié sur lui, moitié sur un ALLIÉ au
  hasard à portée ; personne → sur lui ; une carte sans attaque revient sur
  lui), 41–60 il s'enfuit après la carte (comme la Peur), 61–80 il n'est plus
  confus en fin de boucle, 81–100 rien. (Avant : quatre jets de 30 %.)
- SAIGNEMENT (nouvel effet, copie locale EFF_SAIGNEMENT, réservé à personne) :
  sous-effet Physique, 1 pt, Force, 15 % par cran (max 75 %), 2 tours. 8 % des
  PV max en dégâts physiques à chaque fin de manche (armure appliquée,
  bouclier d'abord), et +2 de fatigue par case de déplacement, après les
  doublements et la division du Vargen (coutDuPas, et l'aperçu de mouvement.js).
- AVEUGLEMENT : 4 cases de noir (au lieu de 3).
- REPLI : évite TOUTES les attaques d'opportunité, sans jet (plus de 60 %).
- LE GRIMOIRE (Combat_Effets) : le jeu n'y écrit jamais seul. Un bouton
  PROVISOIRE « 🔄 Mettre à jour les règles » dans l'écran du Grimoire du moteur
  propose au MJ d'y recopier les textes changés (Empoisonnement, Brûlé,
  Confusion, Aveuglement, Repli, Vampirisme retiré) et d'y ajouter le
  Saignement s'il n'y est pas ; la liste s'affiche, rien ne part sans
  confirmation, seuls ces champs sont touchés (merge).
saignement.mjs ; confusion_cerveau, aveuglement, repli, assassin,
chasseur_de_mages et migration_effets mis à jour.

## Le Sorcier remplace le Nécromancien, l'Ensorceleur disparaît (version 191)

- RENOMMAGE : le Nécromancien s'appelle désormais SORCIER. La base garde ses
  documents (Classes/CLASSE_NECROMANCIEN) : le jeu les lit sous le nom Sorcier
  (id CLASSE_SORCIER, mêmes images), et un héros dont la fiche porte encore
  « Nécromancien » est lu comme Sorcier (CLASSES_RENOMMEES, nomActuelClasse).
- L'ENSORCELEUR n'est plus proposé (CLASSES_RETIREES), même s'il est en base.
- NIV. 1 : Ténèbres dans la Forge (dès le niveau 1) ; +1 case de portée de
  BASE sur tous ses sorts, même au contact (un sort sans Distance porte à 2
  cases et se vise comme un tir) ; aucune réduction ×0,7 au contact pour ses
  sorts tirés (attaques magiques seulement). Plus de +8 PV, de +1 compétence
  ni de sursis (le code du sursis reste, dormant).
- NIV. 5 : CHARME FRATRICIDE — init 105, 0 fatigue, une fois par combat, un
  ennemi à 3 cases. Il est « Charmé » (2 manches au plus) : sa prochaine
  compétence part sur l'un de SES alliés, au hasard, à portée de la carte et en
  vue ; personne à portée → la carte se perd. Le charme s'use sur cette carte.
- NIV. 10 : TRANSFERT — init 100, 0 fatigue, une fois par combat, un ennemi à
  5 cases, MÊME HORS DE VUE (derrière un mur) : le Sorcier se téléporte à sa
  place, l'ennemi prend la sienne (deux bonds, aucune attaque d'opportunité),
  puis il se soigne de 10 PV (réduits comme tout soin : Brûlé…).
- Fenêtre de ciblage des techniques : ennemis à portée pour les deux.
- Grimoire : le bouton provisoire du MJ recopie aussi la Classe (Sorcier) et le
  niveau requis (1) de Ténèbres.
sorcier.mjs ; necromancien, bonus_race_classe, choix_classe (13 classes),
aide_forge_lia, migration_effets, saignement et hoplite mis à jour.

## Médicus, Chasseur de mages, le Protecteur (ex-Hoplite) (version 192)

- MÉDICUS niv. 1 : +1 à chacun de ses soins (bonusSoin), ajouté à la carte
  avec les bonus d'équipement (appliquerEquipementALaCarte) — ni aux coups,
  ni aux boucliers.
- CHASSEUR DE MAGES niv. 1 : +10 % de résistance magique (au lieu de 13) et
  Lumière dans la Forge dès le niveau 1 ; un sort de lumière a 8 % de chance
  d'aveugler SA CIBLE (plus ses voisins ; l'ancien 30 % du niveau 10 n'existe
  plus).
  Niv. 5 : BOUCLIER ANTI-MAGIE — init 200, 0 fatigue, une fois par combat,
  la manche en cours et la suivante : tout coup magique qui le frappe repart
  en entier sur son lanceur (encaissé avec les défenses de ce dernier) ; lui
  n'en prend rien. Un coup renvoyé ne se renvoie plus. Les états du sort le
  touchent quand même (seuls les dégâts repartent).
  Niv. 10 : APPEL DE LA LUMIÈRE — 0 fatigue, une fois par combat : tous les
  autres combattants debout du plateau, ALLIÉS COMPRIS, sont Aveuglés 2
  manches (noir tiré par le cerveau pour chacun ; immunisés épargnés).
- L'HOPLITE s'appelle désormais PROTECTEUR (document CLASSE_HOPLITE lu en
  CLASSE_PROTECTEUR, mêmes images ; fiches « Hoplite » lues « Protecteur »).
  Niv. 1 : +7 % de parade (plus de +5 de résistance physique) et 15 % de
  chance de provoquer les ennemis que frappe chacune de ses attaques
  (provocationAttaques ; une carte qui provoquait garde la meilleure chance).
  Niv. 5 : le Rempart (au lieu du niveau 10). Le Mur de bouclier n'est plus
  donné (le moteur le sait toujours jouer).
  Niv. 10 : RÉSONANCE DU BOUCLIER — init 100, 0 fatigue, une fois par combat :
  chaque ennemi au contact est Étourdi (2 manches) et prend 5 % de ses PV max
  en dégâts physiques (armure appliquée), à coup sûr. Refusée (non gâchée)
  sans ennemi au contact.
- Grimoire : le bouton provisoire du MJ recopie aussi la Lumière (Classe,
  niveau 1, texte avec les 8 %).
hoplite, chasseur_de_mages, medicus ; bonus_race_classe, choix_classe,
aide_forge_lia, migration_effets, saignement, sorcier mis à jour.

## Appel de la lumière et Transfert : sur tout le monde (version 193)

Nico : « Appel de la lumière aveugle tout le monde sur le champ de bataille.
Transfert marche idem sur tout le monde. »
- APPEL DE LA LUMIÈRE : tous les combattants debout sont Aveuglés 2 manches,
  alliés ET Chasseur de mages compris (chacun son noir ; immunisés épargnés).
- TRANSFERT : n'importe quel autre combattant debout à 5 cases, allié ou
  ennemi, toujours sans ligne de vue ; la fenêtre de ciblage les propose tous.
sorcier et chasseur_de_mages mis à jour.

## L'Oracle (version 194)

- NIV. 1 : +10 d'initiative sur ses compétences FORGÉES (jouerCarteCombat ;
  pas sur ses techniques de classe, ni le repos long).
- NIV. 5 : ARRÊT DU TEMPS — init 200, 0 fatigue, une fois par combat. Son tour
  venu, une fenêtre montre la file de la manche (initiative, nom, compétence
  de chacun, créatures comprises) et ses compétences mémorisées (grisées si
  trop chères pour son énergie ou interdites par son arme). Il en choisit une
  et fixe son initiative (0 à 199 ; proposée : celle de la carte, +10). Le
  cerveau valide (une compétence forgée, ni technique de classe ni repos long,
  initiative entière de 0 à 199) et insère une seconde entrée dans la file,
  derrière ceux qui ont autant ou plus (resoudreTechniqueClasse) : il joue
  donc deux fois dans la manche ; la compétence coûte sa fatigue normale.
- NIV. 10 : RETOUR ARRIÈRE — 0 fatigue, une fois par combat. En préparation,
  il le choisit (rien n'est inscrit, sa bannière se surligne ; le rechoisir
  l'annule), puis une compétence forgée : le repos à venir compte déjà pour ce
  qu'il peut se payer (bannières, aperçu, jauge). Ni repos long, ni autre
  technique de classe avec lui. La file reçoit la compétence, à son initiative
  (+10), marquée `retourArriere`. Au DÉBUT de son tour (ouverture de manche ou
  clôture du tour d'avant), le cerveau prend le repos long (même rendement que
  le repos ordinaire) et consomme la technique (reposDuRetourArriere,
  combat_etat.js) : il bouge et lance avec la fatigue remise à jour.
- Les bancs qui prenaient l'Oracle pour « une classe sans rien » prennent
  maintenant le Pisteur.
oracle.mjs ; bonus_race_classe, hoplite, necromancien mis à jour.

## La Sentinelle (version 195)

- NIV. 1 : +6 aux dégâts de TOUTES ses attaques d'opportunité (8 → 14 avant
  l'armure ; le Rempart partage les 14) et +20 % de soins reçus (soinsRecus,
  comme l'Éthéré).
- NIV. 5 : DÉFENSEUR — un ennemi qui ENTRE de lui-même dans sa zone (marche,
  Bond, fuite de la Peur) : un jet de 30 %, puis l'attaque d'opportunité se
  joue normalement (esquive ou parade). Un seul jet par ennemi et par
  déplacement. Un Repli s'en dérobe sans dé ; une Poussée, une Traction ou un
  Transfert n'en déclenchent pas. Sa ZONE DE MENACE (porteeDeMenace,
  mouvement_pur.js) passe à 2 cases avec une arme à allonge (lance lourde) :
  pour le Défenseur ET pour l'attaque d'opportunité classique (qui quitte ses
  2 cases). L'allonge de l'équipement est retenue dans l'état (mod.allonge).
- NIV. 10 : FUREUR DE LA SENTINELLE — init 20, 0 fatigue, une fois par combat :
  chaque ENNEMI adjacent reçoit une attaque d'opportunité (dés du cerveau,
  esquive ou parade possible), puis ceux qui tiennent debout sont repoussés
  d'une case (un mur ou un pion l'arrête ; le feu où l'on atterrit brûle).
  Refusée, non consommée, sans ennemi au contact.
sentinelle.mjs.

## Les noms de classe au féminin (version 196)

Pour une héroïne (genre « Femelle »), le nom de la classe s'affiche au féminin
quand il en a un : Pisteuse, Assassine, Chasseuse de mages, Profanatrice,
Géomancienne, Protectrice, Sorcière. Sans féminin d'usage, inchangées :
Sentinelle, Oracle, Vampire, Mage du chaos, Médicus, Élémentariste.
AFFICHAGE SEULEMENT (window.nomClasseGenre, app.js) : la grille et la fiche du
choix de classe (selon le genre choisi juste avant), l'en-tête et l'encart des
statistiques, et la classe donnée à l'IA qui illustre les compétences. La
fiche du personnage garde le nom de la classe (« Sorcier ») : toutes les
règles le lisent ainsi. Les anciens noms suivent (Nécromancien → Sorcière,
Hoplite → Protectrice).
classes_feminin.mjs.

## Assassin pour les deux sexes ; Mage du chaos et Élémentariste « Arrive bientôt » (version 197)

- L'Assassin garde son nom pour une héroïne (plus d'« Assassine »).
- Le MAGE DU CHAOS et l'ÉLÉMENTARISTE (CLASSES_BIENTOT, classes.js) restent
  dans la grille, l'image voilée (opacité 35 %) et « Arrive bientôt » écrit
  par-dessus ; un clic ne les ouvre pas, un message le dit.
classes_feminin.mjs mis à jour.

## Le Profanateur (version 198)

- NIV. 1 : ses dégâts sur la durée font 30 % de plus, arrondis à l'inférieur
  (dotBonus) : poison (PV et énergie), brûlure et saignement au tic de fin de
  manche (l'auteur est l'`idSource` de l'état — le Saignement le retient
  désormais aussi), dégâts étalés et Ténèbres étalées dès la pose. +1
  compétence, +5 PV.
- NIV. 5 : LES ZOMBIES (combat_etat.js, zombifier, appelé par `tomber`) : une
  CRÉATURE ennemie tuée par lui (même par son poison, de loin), ou qui tombe
  sur une case adjacente à lui (quel que soit le tueur), se relève aussitôt
  dans son camp : 15 / 15 PV, plus d'esquive ni de parade, ses résistances
  gardées, ses états effacés. Étape « zombie » dans le journal (rejouée à
  l'identique), son tour de la manche en cours retiré de la file. Les boss
  aussi ; pas les héros, ni les illusions ; un zombie retué ne revient pas.
  SON TOUR (jouerZombie, cerveau_combat.js) : pas de carte ; jusqu'à 2 cases
  vers l'ennemi le plus proche, sans fatigue (coutDuPas), puis une morsure de
  7 physiques (armure de la cible, esquive/parade de la cible possibles).
  En préparation, l'IA l'inscrit à l'initiative 0 (monstres_ia.js). La
  victoire ne l'attend pas et son XP compte une fois (loot.js).
  SON PION (zombie_token.js, sans IA) : l'image du pion passée dans un canvas
  — chair vert-gris, taches de pourriture, morsures en dents de scie au bord,
  ourlées de sang, éclaboussures et coulures — tirée de l'id de la créature
  (le même zombie sur tous les écrans), gardée en cache.
- NIV. 10 : le SURSIS de l'ancien Nécromancien (2 tours debout à 0 PV, coups
  ignorés, aucun soin, une fois par combat).
profanateur.mjs.

## Les renforts : à la fin du tour, et pour un zombie aussi (version 199)

Nico : « un adversaire mort et qui se transforme en zombie : s'il y a des
ennemis en attente, ils spawn. Les renforts n'apparaissent pas direct à la
mort d'un ennemi mais à la fin du tour. »
- Une créature passée zombie libère sa place dans la réserve comme une
  créature tuée, et ne compte plus parmi les créatures debout
  (entrerRenfortMonstre, monstres.js). Une seule place par créature : le
  zombie retué ne rappelle personne.
- Le renfort entre à la FIN DU TOUR où la créature est tombée (renfortsDuTour,
  pont_combat.js, fonction pure ; appelée par le cerveau dans regime_cerveau.js) :
  une chute en plein tour (attaque d'opportunité pendant une marche) attend
  que la tête de file change ; une chute dans l'entrée qui clôt le tour entre
  aussitôt. marquerMonstreMort marque toujours la mort tout de suite, sans
  plus appeler le renfort lui-même ({ sansRenfort: true }).
profanateur.mjs (section 5 bis).

## Le Pisteur (version 200)

Nico : « un compagnon animal indépendant en combat (25 PV, 15 % d'esquive, 6
dégâts bruts), arme à distance +1 dégât ; niveau 5 Tir précis ; niveau 10
Lien de sang. Après le choix de la classe, une fenêtre demande à quoi
ressemble le compagnon (pas plus grand qu'un cheval) ; à la création du perso,
son image est créée aussi, et il a son propre pion en combat. Il apparaît avec
les joueurs. »
- NIV. 1 — LE COMPAGNON (ATOUTS_CLASSES « Pisteur » : compagnon, app.js).
  C'est un document Monstres DE SON CAMP, COMPAGNON_<héros>
  (poserCompagnonSurTerrain, monstres.js), posé au contact de son maître quand
  les héros se déploient (genererTokensCombat, combat.js) : 25 PV, 15 %
  d'esquive, parade 0, aucune résistance, mêmes chiffres à tous les niveaux.
  En combat il porte `compagnon: { idMaitre }` (combattantDepuisFiche).
  SON TOUR (jouerCompagnon, cerveau_combat.js — le même tour que le zombie,
  jouerServiteur) : 3 cases vers l'ennemi le plus proche sans fatigue
  (coutDuPas), puis 6 dégâts BRUTS au contact (aucune armure ; l'esquive et la
  parade de la cible comptent). Il joue JUSTE APRÈS SON MAÎTRE : ouvrirManche
  repose son entrée derrière celle du maître, avec la même initiative
  (placerCompagnons, combat_etat.js) ; maître KO, il garde sa place et se bat
  toujours. Les créatures le visent comme n'importe quel héros. KO, il reste
  à terre jusqu'à la fin du combat (sans renfort ni mort de la réserve :
  renfortsDuTour), et la réinitialisation efface son document — il revient
  avec 25 PV au combat suivant. Il n'empêche pas la victoire, ne la fait pas
  seul sur le plateau, et ne rapporte pas d'XP (loot.js).
- NIV. 1 — +1 dégât à chaque attaque d'une compétence à arme à distance
  (bonusDistance, appliquerEquipementALaCarte, moteur_effets.js).
- NIV. 5 — TIR PRÉCIS (CLASSE_TIR_PRECIS, init 100, 0 fatigue, une fois par
  combat) : un ennemi à 5 cases, EN VUE (le cerveau vérifie la ligne de vue
  avec le plateau), immobilisé à coup sûr pendant 2 manches.
- NIV. 10 — LIEN DE SANG (CLASSE_LIEN_DE_SANG, init 100, 0 fatigue, une fois
  par combat) : son compagnon au contact retrouve tous ses PV ; KO, il se
  relève plein (étape « reanimation ») et rejoue à la manche suivante. Un
  compagnon indemne, ou loin : la technique est refusée, pas gâchée.
- LA CRÉATION : choisir le Pisteur ouvre la fenêtre du compagnon (son nom, à
  quoi il ressemble ; classes.js), gardée dans COMPAGNON_TEMP puis jointe au
  héros (Compagnon_Nom, Compagnon_Description). Juste après le héros, en
  arrière-plan (genererCompagnonEnArrierePlan, app.js) : une image en paysage
  1536×1024, au style des portraits, fond magenta détouré, la taille d'un
  cheval au plus (promptCompagnon) → Compagnon_Image ; puis son pion rond,
  par le même chemin que celui d'un héros (sujet « animal companion ») →
  Compagnon_Token. Sur le plateau, le pion du compagnon est son image à lui,
  d'une seule case.
pisteur.mjs.

## Le Géomancien (version 201)

Nico : « Géomancien. Niv. 1 : à partir de quatre zones payantes placées, la 5e
ne coûte rien (dans la Forge) ; +10 init pour les sorts avec une zone. Niv. 5 :
Mur de terre (20 fatigue par mur, init 80, portée 5) — mur à 10 PV,
infranchissable s'il n'est pas cassé, qui casse la ligne de vue ; qui est
dessus est repoussé d'un côté et prend 3 dégâts bruts. Ses zones ne le
blessent pas, le terrain difficile ne le ralentit pas, il traverse ses murs.
Murs dessinés vus de dessus, un peu iso, en piliers de roche, parfois des
gravats à côté ; cassés, des gravats sur la case, qui devient difficile. »
- NIV. 1 : dans la Forge, la première case de zone reste offerte et, pour lui,
  la 5e case PAYANTE aussi (casesZonePayantes, app.js ; competences.js) ; ses
  compétences à Zone ont +10 d'initiative quand il les joue
  (bonusInitiativeClasse — qui porte aussi le +10 de l'Oracle).
- NIV. 5 — MUR DE TERRE (CLASSE_MUR_DE_TERRE, init 80, pas une fois par
  combat) : le joueur touche les cases sur le plateau (murs_terre.js,
  ouvrirPoseMursTerre), 20 ⚡ par mur, à 5 cases, en vue ; la seule limite est
  sa fatigue. Le cerveau lève les murs (leverMursDeTerre, cerveau_combat.js) :
  qui se tient sur une case est repoussé sur une case libre au hasard tout
  autour (3 dégâts bruts) — sans place, il reste là, sur des gravats, pas de
  mur, et prend 6.
- LES MURS vivent dans l'état (etat.murs, etat.gravats ; étape « mur ») ; le
  noyau les ajoute au terrain du plateau (plateauDeCombat, combat_etat.js) :
  un mur est une case bloquée (infranchissable, opaque), des gravats une case
  difficile. 10 PV, aucune défense : on les vise comme un ennemi (un clic sur
  la case pendant le ciblage), les zones les touchent ; leurs coups sont
  retirés de la carte avant les dés et portés après (separerMurs,
  frapperMurs). Cassé : des gravats jusqu'à la fin du combat. Une créature
  que des murs enferment (plus aucun ennemi joignable à pied,
  ennemiAtteignable, ia_pure.js) frappe le mur qu'elle touche. La
  réinitialisation du combat les efface (un nouvel état n'en a pas).
- PASSIFS (niv. 5) : ses nappes ne le touchent pas (traverserZones), le
  terrain difficile — gravats compris — lui coûte le prix normal (coutDuPas),
  il traverse SES murs sans s'y arrêter (franchissablePour, trouverChemin,
  planifierTrajet recule hors du mur, la validation refuse d'y finir). Le mur
  lui coupe la vue comme à tout le monde.
- L'ÉCRAN : window.MURS_TERRE / GRAVATS_TERRE (projetés de l'état),
  etatCaseCombat (déplacement, ligne de vue, cases d'arrivée), et le DESSIN
  sans IA : piliers de roche grise à facettes (strates, éclats, fissures),
  vus de dessus un peu en perspective, parfois des cailloux au pied ; les
  gravats en éclats sur une tache de terre. Tiré d'une graine (l'id du mur) :
  le même sur tous les écrans.
geomancien.mjs.

## Les murs de terre qui se suivent (version 202)

Nico : « quand le Géomancien crée des murs sur des hexagones adjacents, que ça
crée visuellement un mur de pierre qui se suit ; quand un morceau est pété en
bout ou entre, que ça redessine un bout pété ; que ça suive la direction et la
perspective du mur — toujours sans déborder sur les autres hexagones. »
- Chaque case de mur se dessine selon ses 6 voisines (voisinsDuMur,
  murs_terre.js) : un cœur de roche, et un BRAS vers chaque voisine murée,
  jusqu'au milieu de leur bord commun — même largeur, même hauteur, même
  teinte (celle du Géomancien qui les a levés) des deux côtés : les deux
  moitiés se rejoignent sur la frontière, dans les 6 directions, et la
  perspective suit (la roche monte vers le haut de l'écran). Trois murs qui
  se touchent deux à deux remplissent leur coin commun ; un carrefour a un
  cœur plus large.
- Vers une voisine CASSÉE (des gravats) : un moignon déchiqueté, plus bas, et
  des éclats tombés de son côté. Le mur se redessine dès que sa voisine casse.
- Rien ne sort de la case au sol ; seule la hauteur de la roche monte vers la
  case du dessus (comme avant). Un mur seul garde son pilier.
- Tous les murs sont peints ENSEMBLE dans un seul canvas
  (.murs-terre-ensemble) : une image par mur laissait un fil sombre à chaque
  raccord (le bord transparent d'une image agrandie fonce un peu). Chaque mur
  garde une balise sur sa case (nom, PV, visé) ; le mur visé est entouré de
  rouge dans le canvas.
geomancien.mjs (section 9 bis).

## Les murs de terre : au-dessus des pions, sans ombre, plus rocheux (version 203)

Nico : « les murs > l'image des tokens en dessous de l'image des murs. Enlever
l'ombre sous la roche, pour donner plus l'impression qu'ils sortent du sol. Et
dessiner plus de détails aléatoires sur les murs, qu'ils paraissent moins
lisses et plus rocheux, et plus de gravats à leur base. »
- LES MURS PASSENT DEVANT LES PIONS : un calque à eux (#calque-murs-vtt /
  #transform-murs, index.html), placé après les pions au même z-index, sous le
  brouillard de l'aveuglé, zoomé comme le plateau (appliquerTransformPlateau,
  combat.js). Un pion qui se tient derrière un mur est caché par sa roche. Les
  gravats d'un mur cassé restent au sol, sous les pions (#calque-murs-terre).
- PLUS D'OMBRE PORTÉE (ni sous les murs, ni sous le pilier seul, ni sous les
  éclats) : à la place, de la terre soulevée au pied — la roche vient de
  percer le sol (terreSoulevee).
- LA ROCHE MOINS LISSE (detaillerFace) : sur chaque face, des taches, des
  blocs fendus, des bosses en relief (éclairées en haut, ombrées en bas), des
  fissures ramifiées, des ébréchures au bord du haut et du grain ; une crête
  plus inégale, des flancs bosselés, un éclairage qui varie d'une facette à
  l'autre ; sur le dessus, des taches, des trous et plus de fissures. (Un
  défaut corrigé au passage : les strates des faces ne se dessinaient plus —
  le découpage se faisait sur le dernier trait, pas sur la face.)
- PLUS DE GRAVATS AU PIED, devant (gravatsAuPied), toujours dans la case, et
  jamais du côté d'une voisine murée (ils ressortiraient sur sa roche).
geomancien.mjs (sections 9 bis et 10).

## Renommer un héros, couper les images des cartes, la pierre des murs (version 204)

Nico : « dans l'onglet dev des fiches perso, fais-moi un champ pour changer
les noms des personnages » ; « mets dans Paramètres un bouton poussoir pour
activer ou désactiver la génération de photo dans les cartes de compétence » ;
« le dessus des murs est trop lisse, fais comme si c'était de la roche — plus
réaliste que ces traits bizarres ».
- RENOMMER (onglet DEV de la fiche, index.html) : un champ « Nom du héros »,
  rempli à l'ouverture de la fiche (afficherStatsCombat), et « Renommer » (ou
  Entrée) — renommerPersoDev (creation_personnage.js) écrit Prenom_Personnage
  sur sa fiche, puis met à jour le titre de la fiche et les listes en mémoire.
  Un nom vide est refusé ; une écriture qui échoue ne change rien à l'écran.
  renommer_dev.mjs.
- L'INTERRUPTEUR DES IMAGES DES CARTES (menu Paramètres) : allumé par défaut,
  gardé dans ce navigateur (ivalis_illustration_cartes). Coupé, une compétence
  forgée ne part pas en illustration et la file en attente se met en pause
  (illustration_competence.js) ; rallumé, elle repart. Les images déjà faites
  restent affichées. interrupteur_illustration.mjs.
- LE DESSUS DES MURS EN PIERRE (texturePierre, murs_terre.js) : plus de
  facettes ni de traits — une texture calculée pixel par pixel : un bruit
  fractal (des bosses de toutes tailles) éclairé du haut à gauche pour le
  relief, un grain fin et un réseau de fissures qui suit les creux d'un second
  bruit. Le motif est lu dans les coordonnées du plateau : deux murs voisins
  continuent la même pierre. Le pilier seul a la même pierre sur son dessus.
  geomancien.mjs (« pas un aplat » : la teinte la plus fréquente du dessus en
  couvre moins de 5 % — 83 % avec l'ancien dessus).

## La piste d'initiative : des ronds pleins (version 205)

Nico : « pour les ronds avec l'initiative dans la barre d'initiative, plutôt
que mettre la couleur sur le bord du rond en fonction du niveau du monstre,
mettre la couleur partout dans le rond, et idem pour les joueurs ».
- LE ROND EST REMPLI de la couleur du palier (contenuTuilePiste, combat.js) :
  gris pour un Petit, blanc pour un Normal, jaune pour un Élite, rouge pour un
  Boss, et l'or d'origine pour un héros. Le liseré devient un fin trait sombre,
  avec un léger relief (reflet en haut, ombre en bas).
- LE CHIFFRE RESTE LISIBLE : texteSurCouleur choisit, du sombre ou du blanc,
  celui qui contraste le plus avec le fond (luminance du WCAG). Sur les cinq
  teintes actuelles c'est le sombre — même sur le rouge du Boss (4,5 contre
  4,2 pour le blanc) ; une teinte foncée ajoutée un jour passerait en blanc.
piste_initiative.mjs (section 14 : fond de chaque palier, bord neutre, chiffre
sombre, contraste d'au moins 4 partout).

## Zombies, Retour arrière, arme et bouclier, héros confié (version 206)

Nico : « quand un token est transformé en zombie, il doit aussi apparaître
zombie dans la piste d'initiative » ; « lors de son tour, le zombie ne s'est
pas déplacé pour attaquer » ; « pour l'Oracle, la technique Retour arrière bug
un peu : on peut sélectionner une autre compétence mais après tout se grise,
on n'a pas le temps » ; « à la création, pour l'arme et bouclier, faire le
choix entre arme légère et bouclier ou arme lourde et bouclier » ; « dans le
panneau dev de la fiche perso, un encart de sélection pour changer
l'appartenance d'un personnage à un autre joueur ».
- LE ZOMBIE DANS LA PISTE (combat.js, imagePionCreature) : la piste et la
  fenêtre de tour reprennent l'image du PION — le pion grignoté de
  zombie_token.js, sous le filtre cadavérique tant qu'il se dessine, puis la
  piste se redessine seule. Le compagnon du Pisteur y montre aussi son pion.
  piste_initiative.mjs, section 15.
- LE ZOMBIE QUI NE BOUGEAIT PAS : relu dans le journal de la partie
  (Combat_Journal, lecture seule) — manche 4, « zombie : hors de portée » sans
  un pas. Il visait l'ennemi le plus proche à vol d'oiseau ; celui-là était
  cerné, aucune case n'en rapprochait, et il restait planté alors qu'un autre
  ennemi à la même distance l'attendait à un pas. Le serviteur (zombie et
  compagnon) compte maintenant les pas À PIED jusqu'au contact de n'importe
  quel ennemi (pasJusquAuContact, ia_pure.js ; jouerServiteur,
  cerveau_combat.js) : une case d'où mordre d'abord, la plus proche du contact
  sinon ; au contact de plusieurs, le plus proche puis le plus entamé. Rejoué
  sur la position réelle : un pas en (2,-2), puis la morsure.
  profanateur.mjs, section 4 bis.
- LE RETOUR ARRIÈRE QUI SE REGRISAIT : le volet était dessiné avec l'énergie
  d'après le repos, mais le rafraîchissement suivant (à chaque nouvelle de la
  partie) regrisait les bannières et désélectionnait la carte en aperçu avec
  l'énergie d'avant. actualiserBannieresEpuisees et actualiserEtatCarteCombat
  comptent maintenant le repos en attente (bonusRetourArriere). Au passage,
  ce même rafraîchissement rallumait une carte que l'arme interdit : elle reste
  grisée. oracle.mjs, section 4.
- ARME ET BOUCLIER (index.html, objets.js) : « Arme légère + Bouclier »
  (dague, couteau, épée courbée) ou « Arme lourde + Bouclier » (épée courte,
  hache, gourdin, masse, lance courte), toujours à une main ; l'ancien choix
  sans famille reste compris. equipement_depart.mjs.
- CONFIER UN HÉROS (onglet DEV, creation_personnage.js) : une liste des
  joueurs (collection Joueurs, lue une fois), le joueur actuel présélectionné,
  « Confier » après confirmation — seul ID_Joueur est écrit sur la fiche, les
  listes en mémoire suivent. Un propriétaire hors liste (le MJ) reste affiché.
  proprio_dev.mjs.

## Profanateur corrigé, Géomancien niveau 10, bagues de dégâts (version 207)

Nico : « pour le Profanateur, il y a une erreur, tu as mis ×1,3 dégâts, ce
n'est pas du tout ça. C'est étalé : la fatigue est de base divisée par 1,2,
sauf pour le Profanateur, le coût en fatigue est divisé par 1,3 » ; « Géomancien
lvl 10 : les zones persistantes durent un tour de plus » ; « les bagues qui font
des dégâts en plus : à la fois pour l'intelligence et le charisme, la plus
grande des deux pour l'équiper, et les dégâts rajoutés au brut ou au magique ».
- LE PROFANATEUR (app.js, competences.js) : plus aucun ×1,3 sur ses poisons,
  brûlures, saignements ni étalements (cerveau_combat.js, moteur_pur.js : ils
  sont ceux de tout le monde). Son atout du niveau 1 devient
  `diviseurEtalement: 1.3` : à la Forge, la part étalable de la compétence
  est divisée par 1,3 au lieu du 1,2 du grimoire (diviseurEtalement prend le
  plus avantageux des deux). Le secours, si le grimoire ne dit rien de
  lisible, passe de 1,3 à 1,2. initiative_hors_effets.mjs (1 ter),
  profanateur.mjs.
- LE GÉOMANCIEN, NIVEAU 10 (« Terre tenace ») : atout `zonesProlongees: 1`,
  porté en combat ; ses zones persistantes naissent avec 4 tours au lieu de 3
  (creerZonePure, moteur_pur.js). Celles des autres ne changent pas.
  geomancien.mjs (1 bis).
- LES BAGUES DE DÉGÂTS (objets.js, moteur_effets.js) : CARACS_MODELE ouvre
  « Bagues DPS » à l'Intelligence OU au Charisme — la meilleure des deux,
  comme une armure légère, bagues déjà trouvées comprises. Leur bonus
  (degatsMag) s'ajoute aux attaques magiques et aux attaques brutes ; une
  brute physique garde aussi les dégâts physiques de l'arme. La bague de soin
  reste à la Sagesse. bagues_dps.mjs.

## Le compagnon du Pisteur dans la fenêtre de tour (version 208)

Nico : « pour le compagnon du Pisteur, dans le descriptif de combat, on voit
l'image de son token et non de son image de personnage. De plus, dans le
descriptif de l'attaque, c'est marqué TECHNIQUE et technique inconnue de ce
poste. Fais en sorte qu'une IA crée un nom RP à cette attaque quand on crée le
compagnon. »
- SON IMAGE (combat.js, rafraichirVoileTour) : le compagnon montre son image
  de personnage en entier, comme un héros, et plus son pion rond. Elle est en
  paysage : hud_disposition.js la cale à gauche du nom de l'attaque, sans
  passer dessous.
- SON ATTAQUE A UNE CARTE (carteServiteur, combat.js) : le compagnon et le
  zombie jouent un geste fixe, sans carte — d'où « Technique inconnue de ce
  poste ». La fenêtre lit désormais une carte de lecture : le nom RP de
  l'attaque (à défaut « Attaque de <nom> »), « 6 dégâts bruts » et sa course
  de 3 cases ; le zombie, « Morsure », 7 dégâts physiques, 2 cases.
- LE NOM RP (app.js, nommerAttaqueCompagnon) : Gemini le tire de la
  description de la bête à la création du compagnon (2 à 4 mots, nettoyés),
  écrit sur la fiche du maître (Compagnon_Attaque) puis recopié sur le
  document du compagnon (Nom_Attaque → nomAttaque). Un compagnon d'avant en
  reçoit un à son prochain déploiement (poserCompagnonSurTerrain) ; l'IA
  muette, rien n'est écrit et on retentera.
fenetre_tour.mjs (le compagnon, le zombie), compagnon_attaque.mjs.

## Tir précis sur le plateau, le butin sans compagnon ni zombies (version 209)

Nico : « pour le Tir précis du Pisteur, plutôt qu'une fenêtre avec les noms de
la cible, faire cibler comme normalement sur la map » ; « le compagnon est pris
en compte dans l'attente des joueurs pour le loot ; le compagnon et les zombies
n'ont pas de loot ».
- LE TIR PRÉCIS (combat.js, moteur_effets.js) : il ouvre le ciblage du plateau,
  comme l'Assaut mortel. demarrerCiblage lui prête une Immobilisation à
  distance (5 cases) pour l'aperçu ; les refus sont ceux de tout tir (hors de
  portée, allié, vue obstruée). À la validation
  (declencherResolutionAvecBondEventuel), la cible part au cerveau comme
  technique de classe, qui pose l'état lui-même — rien d'autre ne change.
  pisteur.mjs (13).
- LE BUTIN (loot.js, estHerosDuButin) : le compagnon du Pisteur et les zombies
  du Profanateur sont du camp « Allié » mais ce sont des créatures : ils ne
  sont plus participants (ni lot, ni part de la réserve, ni XP), le butin ne
  les attend plus, et seuls debout ils ne valent pas une victoire de héros.
  butin_loot.mjs (16).

## À quoi sert chaque caractéristique (version 210)

Nico : « dans le panneau pour créer les caractéristiques d'un nouveau perso,
rajoute sous chaque carac chaque effet de combat lié, que l'on sache dans quoi
placer les points. Quelque chose de discret et joli. Et sur une ligne en
dessous, ce pour quoi cette carac pourra être jouée en RP. »
- AIDE_CARACS (app.js) : sous chaque compteur de la fenêtre « Répartition »,
  les effets de combat en petites étiquettes — ceux du Codex (feuille
  CRÉA COMP), vérifiés contre le grimoire en ligne en lecture seule ; la
  Constitution, qui n'en module aucun, affiche ses points de vie — puis une
  ligne « RP : » en italique (pour la Dextérité : saut, adresse, acrobaties…).
  Les effets de classe (Ténèbres, Lumière, Vampirisme) n'y sont pas.
- La fenêtre s'élargit un peu (520 px au plus) et défile si l'écran est trop
  bas. aide_caracs.mjs.

## Le bouton « Lever les murs », les bulles de la Forge, les barres de défilement (version 211)

Nico : « je joue mon Géomancien, j'ai posé des murs au sol mais rien ne se
passe quand je veux valider avec le bouton Lever les murs » ; « dans la Forge,
pour tous les sous-effets listés : au survol (PC) une petite bulle explique le
détail de l'effet ; sur iPad, doigt posé 2 secondes, et elle disparaît si on
appuie ailleurs » ; « les barres de défilement sont toutes grises et moches » ;
« les compétences de classe n'apparaissent dans la fiche qu'une fois une
première compétence créée ».
- LEVER LES MURS (combat.js, armerClicFrancPlateau) : pendant la pose, le
  clic franc du plateau arrête tous les clics de la page (pour qu'un toucher
  sur une case ne sélectionne pas aussi un pion) — il n'épargnait que le
  bandeau de placement des héros. Les boutons du bandeau des murs ne
  recevaient donc jamais leur clic. Exemptés. Aucune intention n'arrivait au
  cerveau (Combat_Intentions vide, relu en lecture seule). geomancien.mjs
  valide désormais d'un vrai clic.
- LES BULLES (competences.js, installerBullesEffets) : tout élément qui porte
  data-bulle-effet en a une — les sous-effets des menus, les effets posés sur
  la carte, le grimoire d'ajout. Elle dit le texte de l'effet, ses Notes du
  grimoire (le détail de l'état) et son coût. Souris : au survol. Doigt :
  2 s sans bouger (DELAI_APPUI_LONG_BULLE), sans choisir l'effet ; un appui
  ailleurs la ferme ; un toucher court choisit l'effet comme avant.
  Les menus de sous-effets ne sont plus des <select> (une option native n'a
  pas de survol et ouvre la roue d'iOS) : un menu maison dont la liste s'ouvre
  sur la page elle-même (la carte la coupait, et la Forge, centrée par un
  transform, retient le position: fixed).
- LES BARRES DE DÉFILEMENT (style.css) : une règle pour toute la page, fine,
  curseur de bronze sur rail de parchemin (scrollbar-color pour Chrome, Edge,
  Firefox ; ::-webkit-scrollbar pour Safari). Les zones qui cachaient leur
  barre la gardent cachée.
- LES TECHNIQUES DE CLASSE (competences.js) : sans compétence forgée,
  l'onglet n'affiche que l'invitation à forger. hoplite.mjs.
forge_bulles.mjs.

## Feu sans cadre ; les créatures cassent les murs trop longs à contourner ; murs plus foncés, pied caillouteux (version 212)

Nico : « pour l'effet de feu en persistance terrain, enlève juste le cadre
orange autour du bord de l'hexagone » ; « pour les murs du Géomancien, si les
contourner est trop long, les ennemis préfèrent péter les murs — 6 cases de
détour c'est ok, plus ils les pètent » ; « les murs sont moins foncés que les
piliers » ; « à la base des murs, plein de cailloux de différentes tailles pour
masquer la ligne au sol ».
- LE FEU (combat.js, dessinerHexZonePersistante) : plus de liseré autour de
  ses cases ; les autres nappes gardent le leur. zone_soin_verte_carte.mjs.
- LE DÉTOUR (ia_pure.js, detourDesMurs ; cerveau_combat.js) : le chemin à pied
  jusqu'au contact d'un ennemi, moins ce même chemin murs ôtés. Au-delà de
  DETOUR_MAX_MURS (6), une créature dont la carte ne part pas ce tour-ci
  marche droit vers le mur qui lui barre la route, et le frappe (murAFrapper :
  celui qui la rapproche le plus de l'ennemi, murs ôtés). 6 cases ou moins :
  elle contourne, comme avant. Enfermée, elle frappe toujours.
  geomancien.mjs (8 bis : muraille de 3 contournée, de 21 frappée).
- LA TEINTE (murs_terre.js, ASSOMBRIR_MUR_TERRE = 11) : à roche égale, un mur
  relié sortait nettement plus clair qu'un pilier seul (115 contre 91 de
  clarté moyenne sur douze tirages) ; sa roche est descendue d'autant.
- LE PIED (gravatsAuPied) : bien plus de cailloux, de trois tailles (quelques
  gros blocs, des moyens, beaucoup de petits), à cheval sur la ligne du pied ;
  ils vont maintenant jusqu'à 90 % du bras vers une case voisine (la terre,
  elle, garde ses 30 %) : le pied d'un mur n'est plus nu entre deux cases.
  geomancien.mjs (9 ter : clarté à 5 % près, 12 cailloux au moins au pied
  d'une case de milieu — 48 au moins mesurés).

## Les éléments des sorts, les résistances des créatures ; Profanateur 10 : zombies à 2 cases ; cailloux sur les murs (version 213)

Nico : « Une attaque magique (hors Mot de pouvoir) sera toujours liée à un
élément ; au moment où l'on sélectionne Attaque magique, une popup s'ouvre
avec un élément au choix — de beaux boutons ronds. L'attaque se met dans la
Forge avec en sous-effet gratuit 5 % de chance de brûler, électrifier, glacer
selon l'élément, qu'on peut monter comme un sous-effet classique. Si un
personnage ou un ennemi est insensible au gel, à la brûlure ou à l'électrique,
un sort de la même nature lui fait −20 % de dégâts. Une résistance aléatoire
pour chaque ennemi à partir de Normal : 1, les Élites 2, les Boss 3. » Et :
« Profanateur niveau 10 : il crée ses zombies une case plus loin (2 cases
autour de lui) » ; « pour les murs de pierre, quelques cailloux sur le
dessus, tu peux en mettre plus ».
- LA TABLE (app.js, ELEMENTS_MAGIQUES) : Feu → Brûlé, Foudre → Électrifié,
  Glace → Glacé. estAttaqueElementaire : l'Attaque Magique seule (un Mot de
  pouvoir n'a pas d'élément).
- LA FORGE (competences.js) : poser une Attaque Magique ouvre
  #modale-choix-element (trois disques) ; Annuler ne pose rien. L'action garde
  `element` ; sa pastille (un toucher pour en changer) et l'en-tête le disent.
  L'état de l'élément s'affiche en ligne « OFFERT » à 0 cran, sans coût ; son
  « + » le monte comme un sous-effet (15 % par cran + 5 % offerts, plafond du
  grimoire). Sans élément (technique d'avant), le bouton Forger s'éteint et
  la pastille demande « Choisir un élément ». Enregistré : `element` sur
  l'action, Element sur la technique, l'état offert dans Effets_Compiles.
- LIA (lia_forge.js) : champ element dans son plan ; sinon déduit du récit
  (éclair, givre…), sinon Feu. Les créatures (monstres_competences.js) : un
  élément tiré au sort sur leurs Attaques Magiques.
- LE COMBAT (moteur_effets.js) : +5 % sur l'état de l'élément (durée du
  grimoire), et l'attaque emporte element / etatElement. Le noyau
  (moteur_pur.js, chaineDeDegats 2 ter) retire REDUCTION_SORT_RESISTE (20 %)
  si la cible a cet état dans ses immunités, avant l'armure ; message
  « 🔥 Résiste au feu ». Pas sur des dégâts bruts.
- LES CRÉATURES (monstres.js) : Resistances_Elementaires tirées à la création
  selon le palier (Petit 0, Normal 1, Élite 2, Boss 3) ; une créature plus
  ancienne reçoit les siennes de son identifiant (resistancesParDefaut, même
  tirage sur tous les écrans, rien n'est écrit). atoutCreature les verse
  dans les immunités (atoutRace) : résister = être insensible à l'état, et
  −20 % de ses sorts. Ni le compagnon du Pisteur ni les héros. L'encart du
  tour (combat.js) les montre en petits ronds pointillés.
- texteAtout : « Insensible : Brûlé (−20 % des sorts de Feu) ».
  elements_magiques.mjs, bonus_race_classe.mjs.
- LE PROFANATEUR, NIVEAU 10 (app.js, rayonZombies: 2 ; combat_etat.js,
  profanateurPourZombie) : un ennemi qui meurt à 2 cases de lui (et plus
  seulement au contact) se relève en zombie. profanateur.mjs (4 ter).
- LES CAILLOUX SUR LE DESSUS (murs_terre.js) : 3 à 6 par case de mur, et un
  semis sur chaque bloc assez grand d'un pilier (canvas.nbCaillouxDessus).
  geomancien.mjs (9 ter : 8 au moins sur un mur relié, 6 sur un pilier ; la
  clarté reste à 5 % près).

## L'onglet « Aperçu » (ex-Statistiques) ; l'empoisonnement sur l'énergie max (version 215)

Nico : « vérifie que pour l'empoisonnement, la baisse de fatigue se fait bien
sur la fatigue max de la cible et non actuelle » ; « une refonte graphique
propre de l'onglet Statistiques de la fiche perso, renommé Aperçu, plus jolie
et plus lisible ; l'encart des effets de race et de classe, tu peux le
laisser, le reste change ».
- L'EMPOISONNEMENT (cerveau_combat.js, ticsDeFinDeManche) : c'était déjà
  juste — 10 % de fatigueMax (18 % pour le poison du maître). Un banc le
  fixe avec une énergie max différente de 100 et une cible presque à vide
  (150 max, 30 restants : −15, pas −3). poison_fatigue_max.mjs.
- L'APERÇU (index.html, style.css, afficherStatsCombat) : un en-tête sombre
  (blason à l'initiale, nom, puces Race / Classe / Niveau) ; « Vitalité » en
  trois tuiles (PV, fatigue max, régénération) ; « Réflexes » (esquive,
  parade, critique) et « Résistances » (défenses) en lignes avec une phrase
  d'aide et une jauge sur 100 ; une valeur nulle se grise. Plus de style en
  ligne : tout vit dans la feuille. Les tailles suivent la largeur de
  l'onglet (container queries), pas celle de l'écran : la fiche peut être
  étroite. Les identifiants stat-* sont gardés. L'encart race/classe ne
  bouge pas. apercu.mjs, fiche_race_classe.mjs, bonus_race_classe.mjs.
- LA TRACTION ×3 : vérifiée, une carte vise UNE cible (hors zone) ; trois
  crans de Traction magique font 45 % de chance (15 % par cran, plafond 60 %
  du grimoire), pas trois cibles. En attente d'une décision de Nico.

## La résistance se partage entre les éléments d'un sort (version 216)

Nico : « pour les faiblesses élémentaires, si plusieurs éléments sur une
attaque : −20 % × (insensibilités ÷ éléments) — 1 sur 3 éléments de la
technique, −6,66 % ». (La formule écrite donnait (total − insensibilités) ÷
total ; c'est l'exemple, 1/3 → 6,66 %, qui a été suivi.)
- LES ÉLÉMENTS D'UN SORT (moteur_effets.js) : l'élément choisi pour
  l'Attaque Magique, plus chaque état élémentaire que la carte pose aussi
  (Brûlé → Feu, Électrifié → Foudre, Glacé → Glace). Une Attaque de Feu
  avec Glacé et Électrifié en sous-effets est Feu, Glace et Foudre. Ils
  voyagent sur l'attaque : etatsElements / elements.
- LE NOYAU (moteur_pur.js, chaineDeDegats 2 ter) : −20 % × insensibles ÷
  éléments. Un élément : −20 % (« 🔥 Résiste au feu ») ; trois éléments dont
  un résisté : −6,67 % (« 🔥 Résiste −6,7 % »). Une attaque qui ne porte que
  etatElement (carte d'avant) se lit comme un seul élément.
- LA FORGE (competences.js, elementsDeLaCarte) : l'en-tête montre tous les
  éléments du sort (❄️ GLACE ⚡ FOUDRE).
  elements_magiques.mjs (2 bis, 4, 5).

## La Traction répartie : plusieurs crans, plusieurs cibles (version 217)

Nico : « si je mets 3 tractions magiques sur une compétence, vérifie que je
peux cibler trois cibles différentes » ; « au choix du joueur » ; « s'il y a
une attaque après les tractions, ça tape la première cible ».
- L'EXTRACTION (moteur_effets.js) : la Traction garde ses crans (crans),
  la chance d'un cran (chanceParCran, 15 % au grimoire) et le plafond
  (plafond, 60 %). Sa chance d'ensemble reste celle d'avant (45 % pour 3).
- LE CIBLAGE (cransTractionCiblage, repartirTractionCiblage) : avec plus
  d'un cran et sans zone, chaque toucher pose un cran sur la cible ;
  retoucher une cible tirée lui en ajoute un tant qu'il en reste, puis la
  retire ; une cible de trop est refusée (« Plus de traction à poser »).
  La PREMIÈRE cible porte l'attaque de la carte (cibleUnique) ; un badge
  « 🧲 30 % » (« ⚔️ » sur celle qui prend l'attaque) dit la part de chacune.
  Un seul cran : rien ne change (cible unique).
- L'ENVOI (eclaterTractionRepartie, au début de declencherResolution) : une
  Traction par cible, chance = crans × 15 % (plafond 60 %).
- LE NOYAU (moteur_pur.js) : chaque Traction tire sa cible ; une cible
  seulement tirée qui esquive voit son esquive dite (direEsquiveHorsAttaque).
- Les créatures gardent une cible unique (leur carte ne passe pas par ce
  ciblage). traction_repartie.mjs.

## Les talents (version 218)

Nico : « Dans l'onglet Aperçu, en haut, un bouton pour accéder aux talents du
joueur, avec le nombre de talents à attribuer ; en bas, sous les effets de
race, le rappel des talents pris. Le bouton ouvre une fenêtre inspirée de
l'image : séparée par carac, avec la carac requise ; case grisée quand on n'a
pas la carac ; sous le nom des caracs, le compteur des talents pris ; chaque
ligne défile à gauche et à droite (molette, doigt), avec une flèche tant qu'on
n'est pas au bout. Le talent qui réduit les blessures, plus tard, en rouge. »
Ses réponses : un point aux niveaux 3, 5, 7, 9, rien après ; seule la carac
requise compte (bonus compris) ; une ligne « Général » ; pas de retrait (une
confirmation, et une remise à zéro en DEV) ; modificateur = ⌊(carac − 10) ÷ 2⌋,
jamais négatif ; Pugiliste sans arme ou bagues seulement, Vampire/Vargen en
plus ; Impact sur les dégâts de la compétence ; Bouclier des Sages sur les
deux résistances ; Immunisé : un état d'un tour ne prend plus ; Maître des
éléments au-delà du plafond ; Dégâts illusoires sur le modificateur ; Élan
partagé aux alliés au contact du soigneur ; Diversion s'ajoute au Vargen.
- LES RÈGLES (talents.js, script simple) : les 27 talents de Talents.xlsx,
  rangés par ligne (Général, FOR, DEX, CON, INT, SAG, CHA) et par exigence ;
  pointsTalentsGagnes / Disponibles, etatTalent (prenable, verrou + raison,
  à venir, complet, plus de point), caracPourTalents (base + race/classe +
  objets, sans repasser par atoutRace), modPourTalents, resumeTalent.
- CE QU'ILS DONNENT : window.atoutTalents, fusionné dans atoutRace (app.js)
  comme la race, la classe et la créature. Clés connues (initiative,
  competences, esquive, critique, parade, defPhysique, defMagique, pvMax,
  fatigueMax, soinsRecus, bonusSoin, esquiveOpportunite) et nouvelles :
  degatsPhysiques / degatsMagiques / degatsMotsPouvoir, chanceElementaire,
  chanceEtatsCharisme, chancePoisonPhysique (appliquerEquipementALaCarte,
  moteur_effets.js) ; testsCarac (jets au d20) ; fatigueSurKO, inertieMartiale,
  impactCinetique, elanPartage, bouclierDesSages, degatsIllusoires,
  etatsRaccourcis (combat_etat.js : atouts, tomber, compterPasMarche,
  reductionInertie ; moteur_pur.js : poussée, états, fatigue ; cerveau :
  reposLongDuTour). La fiche porte Talents { id: rangs } et Talents_Choix.
- LA FENÊTRE (talents_ui.js, style.css) : parchemin, sept médaillons dessinés
  en SVG (écu, poing, aile, cœur, livre, œil, étoile à huit branches), le
  compteur pris/possible sous chaque nom, des cases à étiquette de carac
  requise ; pistes à défilement horizontal (molette tant que la ligne n'est
  pas au bout, doigt natif, flèches ‹ › seulement s'il reste à voir) ;
  confirmation « définitif » (choix de carac pour Perfectionnement) ;
  Chanceux en rouge, « à venir ». Bouton « ✦ Talents · n à attribuer » dans
  l'en-tête de l'Aperçu, rappel des talents (chiffres de CE héros) sous
  l'encart race/classe, « Remettre les talents à zéro » dans l'onglet DEV.
  talents.mjs.

## La table des blessures, la victoire et la défaite (version 220)

Nico : « Un personnage joueur tombé KO pendant un combat (sauf le Profanateur
debout grâce à son sursis) reçoit une blessure avant les loot. Une popup
s'ouvre avec marqué défaite ou victoire douloureuse, puis apparaît en fondu,
avec un bruit résonnant et en rouge foncé, le nom de la blessure, et 2 secondes
après le descriptif. Un jet de dé sur le tableau ; le talent qui baisse la
gravité retranche au jet. Dans l'Aperçu, tout en bas, un encart pour les
blessures, avec les jours / combats restants. »
Ses réponses : 1d50, les deux bouts (Égratignure 1-5, Mort 46-50) couvrent
cinq faces ; on retranche le modificateur de CON (jamais négatif) et Chanceux
(5) ; le 16 à pile ou face ; Veinard : −7 au prochain jet seulement ; les
relances (Commotion sévère +4, Estropié) AJOUTENT une blessure ; un héros
relevé n'a rien, une blessure par combat ; un gros popup Victoire / Défaite
pour tous, pas de butin à la défaite ; chacun ne voit que la blessure de ses
héros ; « jours » quand le MJ avance le temps, « combats » à chaque fin (une
réinitialisation compte) ; Soigner en DEV pour les soins en ville ; Tympan
crevé définitif −5 SAG ; Mort : il ne combat plus ; inconscient : indisponible,
décompte dans la fiche ; Amputation de la main = celle du bras ; Amnésie : 2
compétences grisées 2 combats ; « 3 déplacements » = 3 cases par tour ; Choc
cardiaque : régénération fixe à 30 ; Agonie : −3 aux six caracs.
- LES RÈGLES (blessures.js, script simple) : TABLE_BLESSURES (43 lignes, la
  table de Table_des_blessures.xlsx), retraitsJetBlessure, tirerBlessures
  (le jet et ses relances), entreeBlessure (ce que la fiche retient : combats,
  jours, soins, definitif, prochainJet, cartes oubliées), blessuresApresCombat
  / ApresJours / ApresSoins, majBlessuresFinCombat (décompte, Veinard
  consommé, nouvelles blessures, Mort_Definitive), estIndisponible,
  resteBlessure. La fiche porte Blessures [{ uid, id, … }] et Mort_Definitive.
- CE QU'ELLES FONT : window.atoutBlessures, fusionné dans atoutRace (app.js)
  après les talents — fusionnerAtouts additionne désormais les tables de
  nombres clé par clé (testsCarac, caracs). Clés : testsCarac, caracs (aussi
  dans caracPourTalents), esquive, initiative, fatigueMax, pvMaxPct /
  fatigueMaxPct (pvMaxCombattant, fatigueMaxCombattant), soinsRecus ;
  maxCasesParTour (planifierTrajet + aperçu de mouvement.js),
  coutDeplacementMult (coutDuPas), perteParCase (resoudreMouvement :
  Hémorragie), regenFixe (regenererFinDeManche), reposLongTaux /
  reposLongMoins (gainReposLong, combat_etat.js, partagé avec l'Oracle et
  l'encart du repos), fatigueDebutCombat et saignementDebut (payés à l'entrée
  dans combattantDepuisFiche, option debutCombat — un combat repris au tour
  3 ne les repaie pas ; état « Plaie rouverte », tics de fin de manche),
  degatsMelee (appliquerEquipementALaCarte), porteeDistance (porteeAvecArme,
  jamais sous 2), coutCarteMagieDistance (coutFatigueCarte, lu par le volet,
  la carte, le choix et le cerveau), interditDeuxMains / Bouclier /
  ArmureLourde / MainGauche (objetsEquipes : l'objet reste porté mais ne sert
  plus ; l'inventaire dit pourquoi ; les mains des talents aussi),
  cartesOubliees (raisonBlocageCarte, avec l'identifiant de la carte). Les PV
  et l'énergie d'une fiche au-dessus du nouveau maximum y sont ramenés.
- LA FIN DU COMBAT (blessures_ui.js) : cloturerCombat("victoire" | "defaite")
  tire les jets AVANT la transaction, pose Fin_Combat { id, idRencontre,
  issue, participants, blessures } une fois par rencontre (modifierPartie),
  et le poste gagnant écrit les fiches. La victoire (loot.js) l'appelle avant
  le butin ; verifierDefaiteCombat (rejouée avec la victoire, monstres.js)
  quand tous les héros sont à terre — pas de butin. Une réinitialisation d'un
  combat non clos décompte les combats (majBlessuresReinitialisation) ; le MJ
  qui avance le temps décompte les jours (decompterJoursBlessures). Un héros
  mort ou inconscient n'est plus « actif » (persoDocVersFront).
- L'ÉCRAN : le grand « VICTOIRE » / « DÉFAITE » pour tous (au-dessus du
  butin), puis, pour le seul joueur du héros blessé, « Victoire douloureuse »
  ou « Défaite », le nom en rouge foncé en fondu avec un gong (fabrique_sons.js,
  SONS_EVENEMENTS, à part des dix clics), le descriptif 2 s après, le jet,
  « Continuer ». Une fois par poste. L'encart « Blessures » au bas de
  l'Aperçu (reste : jours, combats, soins, définitif) ; « Blessures : soins en
  ville » dans l'onglet DEV. Chanceux devient prenable (−5 au jet).
  blessures.mjs ; talents.mjs mis à jour (Chanceux).

## La Fabrique adoucie ; le Studio d'animation (version 221)

Nico : « Dans les paramètres, la Fabrique de sons : remplace les sons
existants par dix autres plus doux et légers, certains qui s'effacent en
graduation. Ensuite, toujours dans les paramètres, un bouton Studio
d'animation : une fenêtre avec, à gauche, la réplique de la map actuelle du
mode combat, le token du joueur posé sur un hexagone central et à côté un
token ennemi inerte ; à droite la liste des futures animations de combat
que nous allons créer. Un clic sur une animation la joue en direct sur mon
token, et pour chaque animation une petite case à cocher pour me rappeler si
elle est intégrée ou non. »
- LA FABRIQUE (fabrique_sons.js) : dix nouveaux sons sans souffle d'attaque,
  à l'attaque lente et filtrée (`doux`) — Goutte de rosée, Plume, Bulle,
  Souffle de verre, Écho qui s'efface, Carillon lointain, Harpe feutrée,
  Pétale, Brume, Pluie de notes. Quatre s'effacent par paliers (`paliers` :
  la même note, ou une suite de notes, chaque reprise plus faible), deux en
  un long fondu. Le ding perle des boutons du jeu (SON_CLIC_JEU) est gardé à
  part (SONS_JEU) : il sonne toujours tant que Nico n'en choisit pas un autre.
  fabrique_sons.mjs (section 3 réécrite : légèreté, absence de « tac »,
  hauteur, paliers, fondus, dix sons distincts).
- LE CATALOGUE (animations_combat.js, script simple) : ANIMATIONS_COMBAT, une
  entrée par animation — `jouer({ lanceur, cible, calque })` rend une
  promesse, sur des pions posés par leur centre (`translate(-50%, -50%)`,
  comme les `.token-vtt` du plateau) : le jour où une animation est intégrée,
  le combat l'appelle sur ses vrais pions avec le même code
  (jouerAnimationCombat). Dix pour commencer : Coup d'épée, Coup reçu, Soin,
  Bouclier magique, Boule de feu, Esquive, Gel, Poison, Coup critique, Mise à
  terre. Chacune nettoie ce qu'elle pose.
- LE STUDIO (studio_animation.js, style.css) : bouton « Studio d'animation »
  sous la Fabrique. À gauche, la réplique de la carte du combat — la même
  image, la même taille d'hexagone, la même opacité, les mêmes cases gommées
  (une instance Plateau à lui, le plateau du combat n'est jamais touché) ;
  le pion du héros de ce poste (au choix s'il en a plusieurs) sur la case
  libre la plus proche du centre, l'ennemi au pion commun juste à côté ;
  glisser, molette, pincer, −/+, Recentrer. À droite, la liste numérotée :
  un clic joue l'animation (la ligne s'allume), la case « Intégrée » s'écrit
  dans Studio_Animations/etat (Firestore, fusion — l'iPad et le PC voient la
  même chose) et dans ce navigateur ; un compteur « n / 10 intégrées ».
  studio_animation.mjs.

## Le Studio : pions mobiles, sons, tout part du héros vers l'ennemi (version 222)

Nico : « Tu me feras un bouton pour bouger le token joueur et l'ennemi. Quand
on jouera une animation il y aura du son aussi. Et l'animation sera toujours
sur le token joueur et en direction de l'ennemi. »
- DÉPLACER LES PIONS (studio_animation.js) : le bouton « ✥ Déplacer les
  pions » arme le glisser (les pions s'illuminent, « Glisse un pion sur une
  case libre ») ; un pion suit le doigt ou la souris et se pose au centre de
  la case la plus proche — une case de la carte (ni gommée, ni mur) qui n'est
  pas celle de l'autre pion ; sinon il revient. Bouton éteint, glisser fait
  glisser la carte. Jouer une animation désarme le déplacement.
- TOUJOURS LE HÉROS, VERS L'ENNEMI (animations_combat.js) : chaque animation
  porte son `sens` (« vers l'ennemi » / « sur soi ») et calcule tout sur
  l'axe héros → ennemi au moment de jouer (axe). L'élan au corps à corps est
  borné (un ennemi loin ne fait pas traverser la carte) ; le Gel et le Poison
  partent désormais du héros (trait de glace, fiole) ; le coup reçu le fait
  reculer à l'opposé de l'ennemi, la chute aussi ; le bouclier brille côté
  ennemi ; l'esquive s'écarte perpendiculairement, le coup traverse la case.
- LES SONS (fabrique_sons.js, SONS_COMBAT, jouerSonCombat) : quinze sons
  fabriqués sur place, au volume du jeu — lame (souffle, impact), coup sourd,
  soin, bouclier, feu (départ, explosion), esquive, gel (départ, impact),
  poison (départ, bulles), critique (charge, impact), chute. Les attaques ont
  deux temps : l'élan, puis l'impact.
- UNE LECTURE À LA FOIS : les outils d'une animation (poser, son, attendre…)
  sont liés à sa lecture ; une autre animation lancée, ou le studio fermé
  (annulerAnimationsCombat), et la première se tait — plus de son en
  attente, plus d'effet posé.
  studio_animation.mjs (sections 8 à 10 : glisser, cases refusées, axe à
  l'ouest puis à l'est, sons de chaque animation, rendu des quinze sons,
  volume, coupure).

## Le Studio : les textes flottants du combat (version 223)

Nico : « Et faut aussi pour l'animation les textes flottants comme en combat
au-dessus des tokens. »
- LE MÊME DESSIN QUE LE COMBAT, PAS UNE COPIE : afficherMessageFlottantHex
  (mouvement.js) accepte `options.ecran` ({ conteneur, x, y, cle }) pour poser
  son message ailleurs que sur le plateau, et rend le message ;
  afficherFlashDegatToken (moteur_effets.js) accepte `options.pion` (l'éclat
  et la petite barre sous CE pion). Sans ces options, rien ne change en combat
  (message_flottant_taille.mjs, jauge_token.mjs inchangés).
- LES OUTILS DES ANIMATIONS (animations_combat.js) : `texte` (un mot au-dessus
  d'un pion) et `jauge` (le chiffre + l'éclat + la barre qui se vide), aux
  couleurs du combat (COULEURS de pont_combat.js ; l'état posé en violet,
  comme les zones persistantes). Épée « -12 » sur l'ennemi ; coup reçu
  « -12 » ; soin « +15 » vert ; bouclier « +12 🛡️ » cyan ; boule de feu
  « -14 » puis « Brûlé ! » ; gel « -9 » puis « Glacé ! » ; poison « -5 » puis
  « Empoisonnement ! » ; esquive « Esquivé 💨 » ; critique « Critique ! » en
  grand sur le héros AVANT le coup (comme pont_combat.js), puis « -24 ! » ;
  mise à terre « -30 » puis « À terre ! ». Ils montent et s'effacent seuls
  (2,2 s) ; une lecture interrompue les efface (classe anim-message).
  studio_animation.mjs, section 11.

## Piste d'initiative : qui a choisi ; deux sorts sur une carte ; la bulle au doigt ; le pion dans l'Aperçu (version 224)

Nico : « Dans les bulles d'initiative, quand on attend que les joueurs
choisissent une compétence : un sablier pour ceux qui n'ont pas choisi, une
coche verte pour ceux qui ont choisi. — Je ne peux pas mettre deux attaques
magiques différentes sur une même compétence. — Sur iPad, quand je laisse le
doigt sur un sous-effet dans la Forge, ça ne me met pas de bulle. — Dans
l'Aperçu, à la place du rond jaune à l'initiale, pour exactement la même
taille, l'image du token du joueur. »
- LA PISTE (combat.js, afficherPisteInitiative / badgeChoixPiste) : pendant
  la préparation, chaque héros porte en haut à droite de son portrait un
  sablier (qui se retourne) ou une coche verte. La règle est celle du titre
  « En attente des joueurs » : on a choisi dès qu'on est dans la file de la
  manche ou dans Ont_Joue_Ce_Round. Rien sur une créature (monstre, compagnon,
  zombie, illusion — estJoueurDeLaPiste), rien sur un héros hors jeu, rien en
  résolution. La coche ne rebondit qu'à son apparition (tuile.dataset.choix),
  pas à chaque notification. piste_choix.mjs.
- DEUX ATTAQUES MAGIQUES (competences.js, attaqueEncorePermise) : une carte
  ne porte toujours qu'une attaque de base, sauf l'Attaque Magique, qui peut
  s'y poser une deuxième fois (MAX_ATTAQUES_MAGIQUES = 2) dans un AUTRE
  élément. La popup des éléments grise celui que la carte a déjà (« déjà sur
  la carte »), à la pose comme au changement par la pastille. Seulement entre
  Attaques Magiques : un Mot de pouvoir ou une Attaque légère restent seuls.
  Au combat (moteur_effets.js), chaque attaque garde SON élément : l'état
  qu'une autre Attaque Magique de la carte pose (son offert, ses crans) est à
  elle ; un état élémentaire posé par une action à part reste à toute la
  carte, comme avant. Une créature insensible au gel n'encaisse donc moins
  que l'éclat de glace, pas la boule de feu. deux_attaques_magiques.mjs.
- LA BULLE AU DOIGT (competences.js, installerBullesEffets) : Safari
  abandonne le pointeur au bout d'une demi-seconde de doigt immobile
  (sélection de texte, glisser-déposer) et envoie `pointercancel`, qui tuait
  le minuteur des 2 s. Sur un écran tactile, ce sont maintenant les
  événements « touch » qui décident : touchmove au-delà de 10 px (défilement)
  ou touchend/touchcancel annulent, un deuxième doigt aussi ; pointercancel
  seul n'annule plus. Et plus rien ne se sélectionne sous le doigt
  ([data-bulle-effet] : user-select et touch-callout à none).
  forge_bulle_ipad.mjs (navigateur tactile : la séquence d'iOS rejouée, et un
  vrai appui long par le protocole du navigateur) ; forge_bulles.mjs inchangé.
- LE PION DANS L'APERÇU (creation_personnage.js, remplirBlasonApercu) : le
  blason porte l'image du pion (urlToken / URL_Token), rognée en cercle dans
  le même rond de 62 px et le même cadre doré (68 px en tout, avant comme
  après). Pas de pion, ou un pion qui ne se charge pas : l'initiale revient.
  apercu_pion.mjs ; apercu.mjs inchangé.

## La Fabrique, en sobre : dix sons à la manière d'Apple (version 225)

Nico : « Les sons que tu as faits dans la Fabrique, ça ne va pas. J'aimerais
quelque chose de plus sobre, un peu comme les bruits Apple. Refais-moi des
propositions de sons. »
- DIX NOUVEAUX SONS (fabrique_sons.js, SONS) : Tic (une touche de clavier),
  Tac (un petit coup de bois), Bascule (un interrupteur : deux clics serrés),
  Pop (une bulle qui éclate), Goutte (un « plic » qui remonte), Tinte (un
  tintement de métal), Verre (un verre effleuré), Validation (deux notes qui
  montent), Retour (deux notes qui redescendent), Envoi (un souffle qui file
  vers l'aigu). Très courts, très propres, une seule idée par son.
- TROIS MATIÈRES : le clic (un souffle de quelques millisecondes sur une note
  très brève), la note qui glisse (pop, goutte), la cloche FM (une note dont
  l'éclat s'éteint avant elle : le timbre « verre poli »). Les anciennes
  briques douces (doux, paliers) sont parties avec la série d'avant.
- Le ding perle des boutons du jeu (SONS_JEU), les sons d'événement et ceux
  du combat ne changent pas.
  fabrique_sons.mjs, section 3 : dix sons nouveaux, crête sous 0,3, aucun
  au-delà de 0,8 s, au moins cinq sous 0,2 s, la moitié de la crête en moins
  de 15 ms (sauf le souffle de l'Envoi), deux attaques au plus, dix sons
  vraiment différents.

## La Goutte, son de tous les menus (version 226)

Nico : « Ok, remplace tous les sons menu par : la goutte. »
- UNE SEULE LIGNE (fabrique_sons.js) : SON_CLIC_JEU = "goutte", la n° 5 de la
  Fabrique. Elle joue à chaque clic de bouton (jouerSonClic) et, à mi-volume,
  au survol des menus et à l'ouverture du chat ou du combat
  (jouerSonSurvolParchemin, app.js) — les deux seules portes du son des
  menus.
- LE DING PERLE S'EN VA : il n'était plus que le son des menus ; SONS_JEU
  disparaît avec lui, et jouerSonFabrique ne cherche plus que dans les dix
  sons de la Fabrique. Les sons d'événement (victoire, défaite, blessure) et
  ceux du combat ne changent pas.
  fabrique_sons.mjs, section 5 : clic, survol, vrai bouton de la page, vrai
  bouton du menu latéral — tous la Goutte ; plus aucune trace du ding perle.

## Le Studio d'animation : tout le catalogue, avec ses sons (version 227)

Nico : « Tu vas m'intégrer et me créer une animation dans le Studio
d'animation de tous ces effets que je vais te donner (certains sont déjà dans
le Studio). Pour rappel, la vue du token est une vue de haut sur la map. Tu
vas me créer l'animation et le son qui vont bien. » Suivait sa liste en neuf
sections : 142 entrées, dont les dix premières.
- LE CATALOGUE (animations_catalogue.js) : 132 nouvelles animations, dans
  l'ordre exact de la liste (ORDRE_ANIMATIONS_COMBAT), rangées en sections
  (1. Déplacements … 9. Talents) et, pour les classes, en sous-sections
  (Sorcier, Protecteur, Assassin, Médicus, Chasseur de mages, Profanateur,
  Pisteur, Géomancien, Sentinelle, Oracle, Vampire). Les dix premières y
  prennent leur place ; Empoisonnement gagne son tic (énergie puis PV), Glacé
  sa présence (le sol reste gelé), comme la liste les décrit.
- VUE DE DESSUS : ce qui s'élève grossit (le bond, à 1,42), son ombre reste
  au sol ; ce qui tombe du ciel rapetisse jusqu'à sa case (un renfort, le
  déploiement) ; un mur de terre surgit en grossissant.
- LA GRILLE (scene.grille, fournie par le Studio ; le combat fournira la
  sienne) : la marche va de centre d'hexagone en centre d'hexagone, une zone
  couvre des hexagones entiers (sauf une case gommée), un allié, un renfort,
  un zombie, un compagnon se posent sur une vraie case voisine libre.
- LE MOTEUR (animations_combat.js) : la vitesse de lecture
  (VITESSE_ANIMATIONS) passe par toutes les durées ; tout ce qu'une lecture
  pose ou anime est suivi et nettoyé à la fin (les pions reviennent tels
  quels) ; de nouveaux outils communs : chemin, parcourir/rentrer, figurant,
  icône, aura, rayon, éclair, hexagone, lien, filer, étoiles, voile,
  brouillard, mur, gravats, ombre, énergie.
- LES SONS (fabrique_sons.js, SONS_COMBAT) : 84 sons de plus (99 en tout),
  fabriqués sur place — pas, bond, réception, tir, foudre, mots de pouvoir,
  lumière, parade, bris de verre, chaînes, étourdi, zones, mur de terre,
  zombie, téléport, nuée… ; chaque animation joue les siens.
- LE STUDIO (studio_animation.js) : la liste en sections, des puces 1 à 9
  pour sauter d'une section à l'autre, un bouton 🐢 Ralenti (×0,4).
  studio_catalogue_1.mjs (la liste, la grille, le ralenti, sections 1 à 4)
  et studio_catalogue_2.mjs (vue de dessus, figurants, Transfert, Mur de
  terre, sections 5 à 9), avec _studio_commun.mjs ; studio_animation.mjs
  suit toujours de près les dix premières.

## Le Studio en vraies conditions : les déplacements restent (version 228)

Nico : « Assure-toi que, pour tester les animations qui font bouger le pion,
ça fasse bouger le pion, qu'on puisse voir l'animation dans de vraies
conditions. » Et : le Studio est à part, pour tester, puis décider de
l'intégrer ou non — rien du jeu réel n'est touché (murs de terre,
persistance des effets de terrain, mouvement, combat : aucun de ces fichiers
ne change, et seul le Studio appelle ces animations).
- UN DÉPLACEMENT RESTE (animations_combat.js, o.arriver) : un pion qui marche,
  bondit, se replie, fuit, est poussé, attiré, éjecté par un mur… finit sur sa
  nouvelle case, comme en combat. La scène la lui donne (scene.poserPion) et
  l'animation qui l'y a mené s'efface au même instant : pas de saut, pas de
  retour au départ. L'animation suivante part de là. Le Transfert échange
  vraiment les deux cases (scene.echangerPions).
- EN VRAIES CONDITIONS, la Traction attire un ennemi lointain jusqu'au
  contact (3 cases au plus) et l'Inertie martiale fait charger le héros
  jusqu'à lui ; au contact, elles gardent leur démonstration.
- LE STUDIO (studio_animation.js) : un bouton « ⟲ Replacer » ramène les pions
  sur leurs cases de départ (celles qu'on a choisies avec « ✥ Déplacer ») ;
  un pion sorti du cadre fait recentrer la caméra.
  studio_catalogue_1.mjs / _2.mjs (_studio_commun.mjs : DEPLACENT_HEROS,
  DEPLACENT_ENNEMI) : chaque animation qui déplace laisse le pion sur une
  autre case, posé net ; les autres ne bougent personne ; « Replacer » ramène
  toujours la scène ; Traction et Inertie à trois cases.

## Le Studio : le ciblage à la main, et le terrain du jeu (version 229)

Nico : « Assure-toi que pour des sorts style persistance de terrain et
autres, genre murs de pierre, on puisse cliquer sur les hexagones à cibler.
Et pour ceux-là, mets dans le Studio les mêmes que ceux qu'on a implantés
dans le jeu actuellement. On pourra les retravailler en partant de ça. »
- LE CIBLAGE (studio_animation.js) : dix animations portent `ciblage` et un
  🎯 dans la liste — Attaque de zone, Aperçu d'une zone ciblée, les quatre
  zones persistantes, Gravats, Mur de terre, Mur sous un combattant, Mur
  effondré. Les toucher ouvre un bandeau (comme la pose des murs au combat) ;
  chaque touche sur la carte prend une case ou la rend (un glissé déplace
  toujours la carte) ; une case gommée, un mur sur son propre pion… sont
  refusés, avec la raison ; « Lancer » joue l'animation sur ces cases-là,
  « Annuler » ne pose rien. Les cases visées se voient comme au combat : la
  zone teintée de rouge et cernée (dessinerHexesZoneCiblage, sorti de
  dessinerZoneAoE dans moteur_effets.js, dessin inchangé), les piliers à demi
  transparents des murs à venir, le mur à abattre cerné de rouge. Jouée sans
  cases (« jouer » direct, les bancs), chaque animation garde les siennes.
- LES DESSINS DU JEU, À L'IDENTIQUE. Les nappes : dessinerHexZonePersistante
  et ses <defs> (combat.js), exposés tels quels (RENDU_ZONES_PERSISTANTES) ;
  le Studio passe seulement le centre de la case et un suffixe d'identifiants
  (« -studio ») — le combat, lui, dessine au caractère près ce qu'il dessinait.
  Les murs : la roche de dessinerMurTerre (murs_terre.js), reliée à ses
  voisines et composée en un seul canvas au-dessus des pions, comme
  appliquerMursTerre (mêmes mesures : GEOMETRIE_MURS_TERRE). Les gravats : le
  tas de dessinerGravatsTerre. Le moteur (animations_combat.js) prend ces
  dessins quand la scène les donne (scene.terrain) : o.mur fait sortir la
  roche de terre, o.gravats pose le tas, o.nappe la nappe ; o.effondrer
  enfonce la roche ; sans terrain, les dessins d'avant.
- LE TERRAIN RESTE sur la carte du Studio, comme en combat : les zones, les
  murs (qui bloquent leur case : ni pion posé, ni marche au travers), les
  gravats. Un mur levé sur la case de l'ennemi l'éjecte sur une case voisine
  libre ; un mur qui s'effondre laisse ses gravats, et ses voisins se
  redessinent avec leur moignon cassé. « ⟲ Replacer » efface tout le terrain.
  studio_terrain.mjs : le dessin des nappes identique au jeu (6 types), le
  plateau du combat qui dessine toujours les siennes ; le ciblage à la souris
  (prendre, rendre, refuser, Lancer, Annuler) ; la zone de feu posée sur les
  cases touchées avec la nappe du jeu ; trois murs reliés qui restent,
  bloquent, et partent avec Replacer ; un héros encerclé qui ne peut plus
  marcher ; l'ennemi repoussé ; l'effondrement en gravats ; les dix
  animations ciblées jouées sans cases. studio_catalogue_1/_2 comptent
  maintenant les nappes et la roche du jeu.
  Au passage : l'aide « Glisse un pion sur une case libre » du bouton
  « ✥ Déplacer » suit la carte par `~` (le bandeau de ciblage s'est glissé
  entre la carte et la barre) ; zone_soin_verte_carte.mjs lit la nouvelle
  signature de dessinerHexZonePersistante.

## Le Studio retouché, et dix animations implantées en jeu (version 230)

Nico, à propos de la taille des pions : « on est d'accord que les animations
sont liées aux tokens, donc si on réduit la taille des hexagones ça ne
changera rien aux animations ? » — Les effets (éclats, gouttes, icônes) se
règlent sur la taille du PION à l'écran ; les déplacements, eux, vont de
centre de case à centre de case. Réduire les hexagones raccourcit donc les pas
(toujours une case pile), sans changer la taille des effets autour du pion.
La différence vue dans le Studio venait de lui : sans pion de combat pour le
héros, il prenait 92 % du rayon de case. Chaque pion du Studio prend
maintenant la taille de son pion de combat (celle du héros, celle d'une
créature posée sur la carte pour l'ennemi, 55 par défaut comme
appliquerTokensVTT), dans la même proportion qu'au combat.

Les retouches du Studio (animations_catalogue.js, animations_combat.js) :
- MARCHE : de petits sauts case par case (o.parcourir, `saut` : il grossit en
  quittant le sol, retombe un peu tassé, se redresse), un pas sur l'herbe et la
  terre (son « pas-herbe »), la fatigue garde son « -1 ⚡ ».
- TERRAIN DIFFICILE : plus de cailloux qui pop ; la même marche, plus lente,
  « -2 ⚡ », les pas lourds.
- MARCHE GELÉE : plus de teinte sur le pion ; la même marche, quelques
  cristaux de givre qui poussent sous le pion à chaque pas, la glace qui
  craque (« pas-glace »).
- REPLI : plus de logo bleu ↩️ ; FUITE SOUS LA PEUR : plus de smiley ;
  ENTRÉE DANS UNE ZONE : un vrai bruitage électrique (« decharge ») dans la
  zone électrique. Trois sons neufs (fabrique_sons.js) : 102 sons de combat.

Implantées en jeu (animations_jeu.js, nouveau ; le catalogue en garde les
gestes, « En jeu », découpés au pas) : Marche du Vargen, Bond, Repli, Pas de
retraite offert par l'arme, Fuite sous la Peur, Fuite sous la Confusion,
Hémorragie interne, Arrivée d'un renfort, Apparition d'une Illusion,
Déploiement des pions.
- LE MOTEUR joue désormais aussi des lectures « jeu »
  (jouerAnimationJeu) : plusieurs à la fois, sans couper le Studio, et leur
  ménage attend que poussière et silhouettes aient fini de s'effacer.
- LA SCÈNE DU COMBAT (sceneDeCombat) : les vrais pions, la grille du plateau
  (VTT_POS + case × VTT_SCALE), le calque des pions ; un pion arrivé est posé
  par positionnerTokenVTT.
- LE NOYAU dit la manière d'un pas : `fuite: "peur" | "confusion"`
  (resoudrePeur, et le confus de suitesDeConfusion), `offert` (la case d'un pas
  de retraite, resoudreMouvement). Le pont la transmet (pont_combat.js), avec
  le `transfert` d'un bond, la case qui saigne (`tic` Hémorragie interne →
  `hemorragie`), l'illusion qui arrive ; l'annonce du repli devient un geste
  (« Repli : sans opportunité », sans icône) ; regime_cerveau.js donne les
  effets (repli, hemorragie, arrivee).
- LES PAS (jouerAnimationPas, mouvement.js) : repli, fuite, case offerte,
  foulée du Vargen (son atout de race) passent par le Studio ; ce qui ne se
  dit qu'une fois (« Foulée du Vargen : ½ ⚡ », « Peur : il s'enfuit ! ») au
  premier pas du trajet ; la fuite garde sa teinte le temps de la fuite. Les
  autres pas gardent la marche d'avant ; l'écran qui anticipe sa marche
  marque lui aussi les cases offertes.
- LE BOND (jouerAnimationBond) : l'envol, l'ombre, la réception — le
  Transfert garde son saut.
- LES ENTRÉES EN SCÈNE : renfort et illusion annoncés par le journal, et le
  déploiement (un pion qui paraît avant que la première manche ne se joue,
  pas au chargement de la page, pas en plein combat). Le vrai pion reste caché
  (.pion-en-entree, reposée par appliquerTokensVTT) pendant que sa copie
  descend ; appliquerTokensVTT garde les effets en cours au redessin.
  animations_en_jeu.mjs : le noyau et le pont (fuite, offert, transfert,
  hémorragie, illusion), puis le vrai plateau — chaque pas son geste, ses
  sons, ses mots une seule fois, posé net sur sa case ; un humain et le
  Transfert inchangés ; renfort, illusion, déploiement, un redessin en pleine
  entrée, pas de déploiement en plein combat. studio_deplacements.mjs : les
  retouches du Studio, les sons neufs, la taille des pions. repli.mjs lit la
  nouvelle annonce ; studio_animation.mjs compte 102 sons.

## v231 — Les attaques du Studio retouchées, et huit animations de plus en jeu

Nico, au Studio d'animation : « Attaque légère : le trait qui simule le coup,
ses deux extrémités en pointes ; les dégâts une seule fois au deuxième coup ;
on garde le bruit de lame, mais pour le coup reçu un son d'entaille de chair,
et la gerbe de sang de l'animation coup reçu (mets-la pour toutes les
réceptions d'attaque physique) » ; « le nombre de dégâts qui s'envole, sur
tous les popups de dégâts » ; puis la flèche, le feu, la foudre, la glace, le
mot de pouvoir, la lumière, le coup critique ; et « marche case par case,
terrain difficile, marche gelée, entrée dans les zones persistantes, attaque
de zone, attaque d'un zombie, échec de technique (Étourdi), compétence lancée
sur soi : c'est bon, tu peux intégrer ».

Le Studio (animations_catalogue.js, animations_combat.js, fabrique_sons.js,
style.css) :
- LE TRAIT D'UNE LAME est effilé aux deux bouts : un croissant plein, que la
  lame dévoile puis emporte (un masque qui court le long de la courbe).
- LE COUP REÇU (coupRecu) : le pion recule à l'opposé du coup, s'empourpre,
  une gerbe de sang jaillit de son flanc, et l'on entend la chair entaillée
  (« entaille-chair », plus de « ding » de lame-impact). frapper et
  encaisser (un coup physique) passent par lui : attaque légère (les dégâts
  au second coup seulement), lourde, coup d'épée, attaque d'opportunité,
  coup reçu physique, Fureur, Assaut mortel, Rempart actif, compagnon, Tir
  précis… Une illusion qui se brise ne saigne pas (des éclats clairs).
- LE CHIFFRE QUI S'ENVOLE, partout : afficherMessageFlottantHex reconnaît un
  texte de dégâts (« -12 », « -24 ! ») et le fait jaillir, grossir, tourner
  et s'envoler en arc, à la taille du pion — au Studio comme en jeu.
- LA FLÈCHE : un dessin neuf (deux plumes barbées crème et rouge, un fût plus
  fin, une pointe d'acier), la corde qui se tend (« arc-tendu »), le tir sans
  note, le plantage dans la chair (« fleche-impact ») ; plantée, la pointe
  cachée dans la chair, elle vibre puis s'efface en fondu SANS TOURNER (sa
  pose est sur un élément intérieur : l'effacement ne touche que l'opacité).
- LA BOULE DE FEU : un cœur qui palpite, un halo, des langues qui tournent,
  une queue de flammes (.anim-boule-feu) ; elle part en ligne droite ; la
  flamme gronde tout le chemin (« feu-vol »), l'explosion n'est que du feu ;
  une gerbe de feu sur la cible (des langues de flamme tout autour).
- LA FOUDRE : des éclairs (deux claquements, le courant haché), et la
  décharge électrique à la réception.
- LA GLACE : cinq pointes de cristal naissent en suspension devant le héros,
  se tournent vers l'ennemi et filent une à une se planter en lui
  (« glace-formation », « glace-tir », « glace-plante »).
- LE MOT DE POUVOIR : un murmure sifflé (des sifflantes) ; LA LUMIÈRE : un arc
  de cercle s'ouvre devant le héros, le rayon en part large et s'amincit
  jusqu'à la cible, qui clignote UNE fois d'un léger jaune (plus de cercle
  jaune, ni de flash rouge : la jauge accepte `sansEclat`) ; un autre son.
- LE COUP CRITIQUE : « COUP CRITIQUE ! » tombe en rouge sous le pion (énorme et
  flou, il claque à sa taille, souligné d'un trait, des étincelles), puis
  l'attaque normale. (messageCritique, réutilisable.)
- Six sons neufs : 108 sons de combat.

Implantées en jeu (animations_jeu.js, pont_combat.js, regime_cerveau.js) :
- LA MARCHE CASE PAR CASE devient la marche du jeu : un petit saut par case,
  le pas sur l'herbe, et ce que coûte la case au-dessus du pion (« -2 ⚡ » ;
  une case gratuite ne dit rien). LE TERRAIN DIFFICILE : la même, plus lente
  et plus lourde. LA MARCHE GELÉE (Glacé) : des cristaux sous le pion, la
  glace qui craque, « Glacé : marche ×2 » au premier pas. Le noyau le dit sur
  le pas (mouvement_pur.js : `difficile` — sauf pour qui y marche comme
  ailleurs —, `glace`) ; le pion joué en avance (anticiperMarche) reçoit le
  coût de chaque case du tracé, le terrain et le Glacé. La marche d'avant ne
  sert plus que sans le Studio.
- L'ENTRÉE DANS UNE ZONE PERSISTANTE : les dégâts et l'état qu'une zone pose
  (traverserZones) disent leur zone ; le pont lit sa nature dans l'état et la
  case réagit avant le chiffre — le feu monte, la glace saisit, la décharge
  crépite, le poison bouillonne — une seule fois par entrée ; l'état posé se
  dit (« Électrifié ! »).
- L'ATTAQUE DE ZONE : le joueur envoie l'emprise de sa zone avec la carte
  (zoneVisee), la créature aussi (choisirZone) ; l'étape carte la porte
  (sauf une carte détournée ou ratée, et pas pour un soin) ; après la ruée et
  le tir, les cases rougeoient, pulsent et explosent, ceux qui y sont
  secoués.
- LE ZOMBIE titube et griffe sa proie (à la place de la ruée).
- L'ÉCHEC D'UN ÉTOURDI : l'étape carte dit `rate`, la carte ne s'élance plus ;
  l'échec a son geste (l'énergie qui fuse et retombe en fumée, 💫,
  « Échec ! (Étourdi) »). L'Immobilisation garde son mot.
- LA COMPÉTENCE LANCÉE SUR SOI (Confusion) : l'étape carte dit `surSoi` ; le
  sort part vers l'ennemi le plus proche, fait demi-tour et revient frapper
  son lanceur (« Confus : s'inflige sa propre compétence ! » suit).

Les bancs : studio_attaques.mjs (les traits en pointe, la chair et le sang,
les dégâts une fois, la flèche qui garde son angle, la boule en ligne droite
et sa gerbe, la foudre, les pics de glace un à un, la lumière qui clignote une
fois, le message du critique sous le pion, les sons neufs) ;
animations_en_jeu_2.mjs (le noyau, le cerveau et le pont, puis le vrai
plateau : les trois marches, les quatre zones, l'attaque de zone, le zombie,
l'échec, le retour sur soi, la marche jouée en avance). animations_en_jeu.mjs :
un humain marche case par case ; studio_animation.mjs compte 108 sons, lit
les chiffres qui s'envolent, le message propre du critique, et attend la fin
de la boule de feu (plus longue). Quatre bancs suivent les changements voulus :
saut_deplacement.mjs mesure l'échelle VUE (le pion fois son image : la marche
du Studio fait bondir le pion entier) ; marche_anticipee.mjs accepte un pion
déjà en marche (la marche du Studio ne pose sa case qu'en y arrivant) ;
message_flottant_taille.mjs : un message ordinaire reste à 18 px, un chiffre
de dégâts s'envole à la taille du pion. Les cristaux de la marche gelée
s'écartent en couronne pour dépasser du pion. Les deux nouveaux bancs mordent
sur l'ancien code (26 et 28 échecs) ; la suite : 207/207.

## v232 — Les attaques du Studio, en jeu

Nico : « Coup d'épée au corps à corps, attaque légère, attaque lourde,
attaque à distance, attaque magique feu : tu peux implanter. »

- LE NOYAU (moteur_pur.js, resoudreCarte) dit sur l'étape carte ce que l'écran
  doit savoir pour montrer le bon geste : la manière de frapper d'une attaque
  PHYSIQUE (`frappe` : « Attaque légère » → legere, « Attaque lourde » →
  lourde, toute autre → epee — jamais pour un sort au contact), l'élément
  d'un sort quand il n'en a qu'un (`element`), et, une fois les coups résolus,
  qui a vraiment été frappé (`touches` : ni esquivé, ni épargné ; vide si tout
  a été esquivé ; absent pour une carte sans attaque). Rien de neuf sur une
  carte de soin ; les journaux d'avant se rejouent tels quels.
- LE PONT (pont_combat.js) les transmet et appelle `attaque` (regime_cerveau.js
  → animerAttaqueCombat, animations_jeu.js) À LA PLACE de la ruée et du
  projectile ; le geste rend false quand il ne convient pas, et la ruée
  d'avant prend le relais (un autre sort, un soin, une technique de classe, le
  compagnon, un journal d'avant). La zone d'une attaque de zone suit toujours.
- LES CINQ GESTES (animations_catalogue.js, « En jeu ») : le coup d'épée,
  l'attaque légère (deux coups de dague), l'attaque lourde (l'élan, le choc
  sourd, l'onde), le tir (la corde qui se tend, la flèche qui se plante et
  garde son angle — ratée, elle file au-delà), la boule de feu (la flamme tout
  le chemin, l'explosion et la gerbe de feu — ratée, elle s'écrase sur la
  case, plus petite). Le coup reçu (le recul, le sang, la chair) ne tombe que
  sur la cible touchée ; aucun chiffre dans le geste : il vient ensuite, une
  seule fois, à l'étape des dégâts ; l'esquive à la sienne.

animations_en_jeu_3.mjs : le noyau (frappe, élément, touchés), le pont (le
geste à la place de la ruée, la ruée quand il ne convient pas, la zone après),
le choix du geste, puis le vrai plateau — chaque geste et ses sons, touché ou
esquivé, sans chiffre ; la foudre garde la ruée. Il mord sur l'ancien code
(12 échecs).

## v233 — Murs, lignes de tir, ciblage sur le plateau, butin partagé

Nico : « Réinitialiser un combat n'enlève pas de suite les murs mis par le
Géomancien. Charme fratricide : pour cibler, enlève les noms et fais un
ciblage visuel comme n'importe quel autre sort ; pareil pour le Transfert et
toutes les compétences qui utilisent le nom des ennemis. Écrasé sous la roche :
dégâts physiques, pas bruts. Un ennemi élite vient de tirer sans prendre en
compte les murs : ils doivent être sujets aux lignes de tir comme les joueurs.
Au moment de cibler un ennemi partiellement derrière un mur, les boutons
d'annulation et de validation et les points de vie/fatigue doivent apparaître
au-dessus des murs. Le Sorcier a eu le malus de -30 % au contact. Loot
partagé : j'ai gagné un habit sur lequel je m'étais placé, c'est mon ami qui a
eu la question du casque, ça devrait être moi. »

- LES MURS À LA RÉINITIALISATION (murs_terre.js : effacerMursTerre) : sur
  l'écran qui réinitialise, avant la moindre écriture en base (combat.js,
  reinitialiserCombat) ; sur les autres, dès que l'état du combat disparaît
  (regime_cerveau.js).
- LES TECHNIQUES VISÉES SUR LE PLATEAU (app.js : TECHNIQUES_VISEES) : le
  Charme fratricide, le Baiser du vampire et le Transfert ouvrent le ciblage
  du plateau comme un sort (moteur_effets.js : demarrerCiblage, comme le Tir
  précis) — anneaux, portée, ligne de vue, bulle ✔. Le Transfert vise aussi
  les alliés et passe les murs ; personne ne vise un combattant à terre ni un
  leurre. Restent en fenêtre de noms : Rempart et Prise en charge (des alliés).
- ÉCRASÉ SOUS LA ROCHE (cerveau_combat.js) : dégâts physiques, l'armure les
  réduit (« 3 dégâts physiques » dans la description).
- LES CRÉATURES ET LA LIGNE DE TIR (ia_pure.js, cerveau_combat.js) : une case
  n'est « à portée » que si la cible s'y voit (ligneDeVue : murs de la carte
  et de terre) ; sans vue, la créature se décale, ou renonce — elle ne tire
  plus à travers la roche. Une zone garde sa règle de pose.
- AU-DESSUS DES MURS (combat.js : porteurAuDessus, #calque-ciblage-haut dans
  index.html) : la bulle ✔, la croix ✖, la jauge de vie de la cible et les
  jauges vie/fatigue du pion sélectionné vivent dans un PORTEUR, cadre vide à
  la place du pion, sur un calque posé au-dessus des murs ; ils gardent leurs
  positions en % du pion, le porteur suit le pion (zoom, carte, marche), part
  avec lui. Le pion, lui, reste derrière la roche. Un redessin des pions
  pendant un ciblage remet aussi les anneaux (ils disparaissaient).
- LE SORCIER AU CONTACT (moteur_pur.js, moteur_effets.js) : aucune réduction
  pour ses attaques à distance au contact, sorts comme tirs, et plus
  d'étiquette « -30% Dégâts » au ciblage.
- LE COUVRE-CHEF D'UN BUTIN PARTAGÉ (loot.js) : l'écran qui résout le partage
  équipe l'armure d'un héros d'un autre joueur marquée `casqueAChoisir`, sans
  poser la question ; l'écran du joueur du héros la pose à l'arrivée de la
  fiche (app.js → demanderCasquesEnAttente), une fois, écrit le choix et
  redessine le portrait.

Les bancs : lignes_de_tir_creatures.mjs (le vrai noyau : sans mur il tire ;
derrière une muraille de terre il se décale pour voir ; immobile, il renonce ;
un mur de la carte pareil ; au contact, rien ne s'interpose) ;
corrections_v233.mjs (la vraie page : bulle, jauges et croix peintes
par-dessus la roche, le pion caché derrière, vrais clics sur la bulle et la
croix, porteurs qui suivent la carte et partent avec leur pion ; la
réinitialisation qui efface les murs sans attendre la base ; l'étiquette du
Sorcier ; le casque demandé au bon joueur, une seule fois). Suivent les
changements voulus : geomancien.mjs (l'écrasement réduit par l'armure),
sorcier.mjs et vampire.mjs (Charme, Transfert et Baiser visés sur le plateau),
jauges_selection.mjs et bouton_fintour.mjs (jauges et croix dans le porteur),
menage_images.mjs (equiperObjet prend ses options). Les deux nouveaux bancs
mordent sur l'ancien code (5 échecs pour les lignes de tir ; la page : bulle et
jauge balayées par le redessin, croix et jauges sous la roche, murs restés
après la réinitialisation, « -30% » du Sorcier, casque demandé au résolveur).
La suite : 210/210 — regime_cerveau.mjs a rappelé qu'un poste sans écran
(Node) passe aussi par l'effacement des murs : il ne touche à `window` que
s'il existe.

## v234 — La deuxième liste du Studio, en jeu

Nico : « attaque magique : garde juste le son de l'électricité, pas de son
quand la cible reçoit les dégâts, et ensuite intègre-la ; glace,
multi-élémentaire, mots de pouvoir, lumière : tu peux intégrer ; coup
critique : mets un son plus sourd et épique ; attaque d'opportunité ; créature
qui frappe un mur de pierre : enlève juste l'émoticône pioche ; dégâts qui
s'envolent ; coup reçu physique / magique / brut ; esquive ; parade ; contre ;
absorption ; le bouclier magique encaisse le coup, se brise ; mise à terre /
KO ; illusion brisée ; soin, soin de zone, soin étalé ; bouclier magique
création ; purification ; bénédictions magique, physique, offensive ; repos
long ; régénération de fin de manche ; dépense d'énergie d'une compétence :
tu peux intégrer. »

- LE STUDIO : la foudre n'a plus que le son des éclairs (plus de décharge à la
  réception) ; le coup critique sonne « critique-epique » (fabrique_sons.js :
  une timbale qui s'enfonce, un grondement, des cuivres sombres, un gong
  grave) ; le mur frappé n'a plus de pioche ⛏️ (ni l'icône, ni dans le mot).
- LE NOYAU (moteur_pur.js) dit ce que l'écran doit savoir : `sort` sur l'étape
  carte (« mots », « multi », « lumiere » — l'élément seul reste `element`),
  `soinZone` (les cases d'un soin de zone) et `soinEtale` ; `nature` sur les
  dégâts (physique, magique, brut) ; `absorption` sur le soin de l'Absorption ;
  `depense` sur la fatigue que coûte la carte ; `benediction` (magique,
  physique, offensive) sur l'état « Béni ». Le cerveau dit la case du mur
  qu'une créature frappe (`frappeMur`) ; le mot devient « Frappe le mur ».
- LE PONT (pont_combat.js) en tire une `reaction` par étape : le coup reçu
  selon sa nature, le Contre, le bouclier qui encaisse / se brise / se pose,
  l'esquive et la parade, l'Absorption, le soin et sa part étalée, la
  purification, la bénédiction, l'énergie (repos long, régénération,
  dépense), la chute (mise à terre ou illusion brisée), l'opportunité, la
  frappe d'un mur, le critique. Elle REMPLACE le geste d'avant quand elle a
  su se jouer (esquive, chute, opportunité, critique), sinon elle
  l'ACCOMPAGNE (sous le chiffre de la jauge) ; sans geste du Studio, rien ne
  change. Après une carte : le soin de zone fleurit, le soin étalé pose ses
  sceaux.
- EN JEU (animations_jeu.js : animerReactionCombat ; animations_catalogue.js :
  les gestes « jeu-… ») : les sorts ont leur geste selon l'élément (Feu,
  Foudre, Glace) ou le sort (Mots de pouvoir, multi-élémentaire, Lumière), au
  contact comme à distance, vers chaque cible, le coup ne portant que sur qui
  est touché. Le coup reçu d'un geste d'attaque du Studio n'est pas rejoué à
  l'étape des dégâts. Le pion mis à terre (ou le leurre brisé) ne se relève
  pas : il reste invisible jusqu'au redessin qui le retire. Les dégâts qui
  s'envolent étaient déjà en jeu (v230).

animations_en_jeu_4.mjs : le noyau (sort, soins, nature, Absorption, dépense,
bénédiction, mur frappé), le pont (chaque réaction, remplacer ou accompagner,
le geste d'avant sans Studio), puis le vrai plateau — chaque sort et chaque
réaction, leurs sons, sans chiffre de trop, la mise à terre qui ne se relève
pas — et le Studio (foudre, critique, mur ; le son du critique, grave et
long). Il mord sur l'ancien code (15 échecs, puis le pont s'arrête net).
animations_en_jeu_3.mjs suit : la foudre a désormais son geste, avec le seul
son de l'électricité.

## v235 — Renforts, marche des créatures, confusion, mise à terre, boss

Nico : « les renforts qui arrivent en combat, j'ai l'impression qu'ils
spawnent direct et pas au début du tour d'après. Change les déplacements pour
les monstres : petits 6, normal 5, élite 4, boss 4. Il y a un bug avec la
confusion : il a fait son attaque et après il a fait "confus s'enfuit".
L'attaque ne se fait que quand il est confus et le fait sur un allié à lui ou
sur soi-même ; s'il fuit il ne la fait pas. Et s'il n'est plus confus alors il
fait son attaque normale. L'animation de à terre, tu ne l'as pas implantée du
Studio, en tout cas en jeu c'est pas la même. La validation de la cible ou la
croix pour annuler se met en dessous de l'effet aveugle de l'hexagone d'à
côté : mets-les au-dessus. Les boss, mets-leur qu'ils puissent effectuer deux
compétences durant leurs tours. »

- LES RENFORTS (pont_combat.js, renfortsDuTour) : une créature abattue (ou
  relevée en zombie) libère sa place, et le renfort entre quand la MANCHE
  suivante s'ouvre — plus à la fin du tour d'un combattant. Son pion est posé
  pendant la préparation : l'IA lui choisit une carte comme aux autres. Tant
  que la réserve n'est pas vide, abattre le dernier ennemi du plateau n'est
  pas une victoire (loot.js, combatGagne).
- LA MARCHE DES CRÉATURES selon leur palier : petit 6 cases, normal 5, élite
  4, boss 4 (ia_pure.js : PAS_PAR_PALIER, pasMaxDe ; monstres_ia.js :
  pasMaxMonstre, pour juger en préparation si une carte portera). Sans
  palier, celle d'un normal. Hors de portée, la créature marche tout son
  palier : le rapprochement pèse 3,5 la case (au lieu de 2,5) et le bruit
  ±1 (au lieu de ±2) — à l'ancien barème, le prix des cases 4 à 6 et le
  bruit l'arrêtaient une case avant une fois sur trois. L'arbitrage des
  attaques d'opportunité ne bouge pas (deux cases gagnées n'en valent pas
  une encaissée, trois si).
- LA CONFUSION (moteur_pur.js, appliquerConfusion et resoudreCarte ; cerveau)
  : de travers (40 %), la carte part, sur lui ou sur un allié ; en fuite
  (20 %), il s'enfuit SANS lancer sa carte (ni dégâts, ni coût, ni zone, ni
  peur, ni repli, ni bond) ; dissipée (20 %), il n'est plus confus AVANT sa
  carte et la lance normalement ; rien (20 %), « Confus : ne fait rien », la
  carte ne part pas. Même règle pour les héros et les créatures.
- LA MISE À TERRE EN JEU : le coup qui abat (vie à zéro) le dit (`chute`) et
  l'écran RETIENT le pion (animations_jeu.js : PIONS_RETENUS, pionRetenu ;
  combat.js, appliquerTokensVTT) — avant, la vie à zéro descendue, le redessin
  le retirait aussitôt et la mise à terre du Studio n'avait plus de pion à
  faire tomber. La mise à terre (ou l'illusion brisée) le rend ; un filet le
  rend de toute façon au bout de six secondes. Un coup sans nature (poison,
  zone) qui abat retient aussi (`retenir`).
- LA BULLE ✔ ET LA CROIX ✖ (et les jauges) : leur calque (#calque-ciblage-haut)
  passe AU-DESSUS du brouillard de l'aveuglé (z-index 5, après
  #calque-brouillard-vtt).
- LE BOSS JOUE DEUX COMPÉTENCES : en préparation, il choisit une seconde carte
  (monstres_ia.js, secondeCarteBoss) sur l'énergie qui lui reste une fois la
  première payée, jamais la même, et pas s'il souffle ou n'en a plus de quoi ;
  elle part dans la même entrée de file (`idCarte2`, entreeDeFile /
  fileDepuisEtat), lue d'avance pour le cerveau (regime_cerveau.js,
  preparerLesCartes, `seconde`). Le cerveau (cerveau_combat.js, jouerCreature
  → actionDeCreature) la joue juste après la première, avec ce qu'il lui
  reste de marche (4 cases pour TOUT le tour) ; sa première marche garde de
  quoi payer les deux cartes. Abattu entre les deux, il s'en tient là.

corrections_v235.mjs : les renforts par manche, la marche de chaque palier
(cases atteignables et pas réellement faits), les quatre issues de la
confusion (créature et héros), la chute dite par le pont, le boss et ses deux
cartes (énergie, marche partagée, file), puis la vraie page — la bulle et la
croix au-dessus du noir, le pion abattu gardé puis tombé avec le geste du
Studio, la victoire qui attend la réserve, la seconde carte choisie en
préparation. Il mord sur l'ancien code (22 échecs, puis la page s'arrête net).
Mis à jour : ia_pure.mjs (les champs de 3 pas deviennent explicites, et la
marche par palier), profanateur.mjs (5 bis : le renfort à la manche
suivante), confusion_cerveau.mjs (la fuite et le « rien » ne lancent plus la
carte).

## v236 — Studio : les murs de pierre sortent ensemble, dans la poussière

Nico : « Dans le Studio, on va revoir l'animation du mur de pierre. On garde
le fait qu'il sorte de terre comme ça, juste il faut que tous les murs de
pierre sortent de terre en même temps. De plus, fais un effet de nuage de
poussière et des cailloux qui volent de partout avant de disparaître en
fondu. Pareil pour l'animation du mur détruit : nuage de poussière. »

- DEUX OUTILS D'ANIMATION (animations_combat.js) : `o.nuagePoussiere` — des
  bouffées de terre claire qui naissent au pied de la case, gonflent,
  roulent vers l'extérieur en montant, puis se dissipent en fondu ;
  `o.cailloux` — des éclats de roche projetés en cloche dans toutes les
  directions, qui tournent, retombent, rebondissent une fois et s'effacent
  en fondu.
- LE MUR QUI SORT DE TERRE (o.mur) garde sa montée (la roche du jeu qui
  monte du pied de la case en tremblant) ; la poussière et les cailloux
  remplacent l'ancienne gerbe de carrés.
- « MUR DE TERRE » : toutes les cases touchées lèvent leur roche AU MÊME
  INSTANT (avant, 180 ms d'écart de l'une à l'autre) ; les combattants sur
  une case murée sont repoussés ensemble. L'animation dure le temps que tout
  retombe (2,4 s) : rien n'est coupé net. Même attente pour « Mur de terre
  sous un combattant ».
- « MUR DE TERRE EFFONDRÉ » : l'écroulement soulève un gros nuage (plus de
  bouffées, plus large, plus long) et projette ses cailloux ; les gravats
  restent, comme avant.

studio_murs_poussiere.mjs : dans le vrai Studio, trois murs levés d'un coup
(départs à moins de 40 ms l'un de l'autre), au moins dix bouffées et douze
cailloux par mur, la poussière qui roule et monte, les cailloux en cloche
dans les quatre quarts, tout en fondu, l'animation qui attend la fin, rien
qui reste ; puis l'effondrement — gros nuage plus large que celui d'un mur
qui sort, cailloux, fondu, gravats. Il mord sur l'ancien code (11 échecs :
murs en cascade, ni poussière ni cailloux).

## v237 — Équilibrage des peuples et des classes, gravats, type d'arme

Nico : gravats en petit monticule et gros cailloux sur les murs ; Lumière
retirée des effets de combat, Maîtrise de la lumière pour le Chasseur de mages ;
Impact cinétique revu ; étalement sur les seuls dégâts et soins, à 1,3 ;
Gobs 5 % d'esquive, Ankylars 12 % de résistance physique, Ophiors 12 % de
résistance magique, Éthérés +25 % aux soins reçus, Vargens 50 % d'éviter les
attaques d'opportunité, Humains +1 compétence ; type d'arme sous le titre des
cartes ; Vampire : +20 % d'être Brûlé à la place de l'ancien malus au feu ;
Profanateur : Relève des morts au niveau 1, sa glace frappe en physique, le
reste de son niveau 1 retiré.

- LES PEUPLES (app.js, ATOUTS_RACES ; textes de creation_personnage.js) :
  Gob esquive 5 ; Ankylar défense physique 12 ; Ophior défense magique 12 ;
  Éthéré soins reçus +25 ; Vargen esquiveOpportunite 50 (sa dérobade, un jet
  à part avant l'esquive : « en plus du reste ») ; Humain competences 1 (7
  cartes, comme le Gob) en plus de sa réserve de 110.
- LA LUMIÈRE QUITTE LA FORGE (app.js, EFFETS_RETIRES_FORGE) : réservée à
  une classe qui ne la débloque jamais, quoi que dise le grimoire — ni la
  Forge, ni LIA, ni les monstres ne la proposent. Les cartes déjà forgées
  avec Lumière la gardent (passer outre la défense magique). La mise à jour
  du grimoire proposée au MJ le dit.
- LA MAÎTRISE DE LA LUMIÈRE (Chasseur de mages, niveau 1 : maitriseLumiere
  33 ; moteur_pur.js, tirerDesCarte) : un sort de FOUDRE (élément seul ou
  parmi plusieurs) a 33 % de chance d'aveugler chaque cible touchée (2
  manches, le noir de l'Aveuglement). Fixe, sans s'additionner : sur une
  cible qu'un Aveuglement de la carte vise, la plus forte des deux chances
  joue en un seul jet (chanceEtatDe) ; sinon un jet à elle. « ⚡ Ébloui par
  l'éclair ! ». Ses anciens 8 % sur les sorts de Lumière disparaissent.
- L'IMPACT CINÉTIQUE (moteur_pur.js, Poussée) : sur le COÛT EN FATIGUE de la
  compétence, en dégâts PHYSIQUES (l'armure réduit) — la cible qui percute
  une unité 10 %, l'unité percutée 6 % ; envoyée dans un obstacle, 16 % ;
  rien de percuté, elle recule sans dégâts. (Avant : 30 / 15 % des dégâts de
  la carte, en brut.)
- L'ÉTALEMENT (competences.js et monstres_competences.js) : sa ristourne ne
  porte plus que sur les dégâts et les soins (la Zone et la Distance y
  avaient droit), divisée par 1,3 pour tout le monde (le grimoire disait
  1,2 ; s'il dit plus, le plus avantageux joue). En combat, il n'étalait
  déjà que les dégâts et les soins (jamais un bouclier, une purification ou
  un état) : vérifié.
- LE PROFANATEUR (dernière demande) : au niveau 1, la Relève des morts
  (zombies) et la glace funèbre — ses attaques magiques de glace frappent en
  physique (glaceEnPhysique : l'armure les réduit, le Contre les pare ; le
  sort reste de glace à l'écran et pour la résistance au gel). Tout le reste
  de son niveau 1 est retiré : plus de ristourne d'étalement à 1,4 (demandée
  juste avant, puis retirée avec « tout le reste »), ni compétence, ni PV en
  plus. Rien au niveau 5 ; le sursis au niveau 10.
- LE VAMPIRE (niveau 1, brulureFacile 20) : +20 % de chance d'être Brûlé par
  un sort qui brûle (chanceEtatDe, sur la cible) ; plus de brûlure aggravée.
- LES CARTES (competences.js, afficherApercuCarteHD, libelleArmeCarte) : en
  petit sous le titre, l'arme qu'elles demandent — 🗡️ Arme légère, 🪓 Arme
  lourde, ⚔️ Arme polyvalente, 🏹 Arme à distance, ✨ Magie, ✊ Sans arme ;
  rien pour une carte sans type.
- LES GRAVATS EN MONTICULE (murs_terre.js, dessinerGravatsTerre) : une butte
  de terre en dôme et quatre couches d'éclats de plus en plus hautes (une
  quarantaine d'éclats, contre 12 à 19). DE GROS CAILLOUX sur les murs (1 à
  3 par case) et sur les piliers (1 ou 2).

corrections_v237.mjs : les peuples (et la dérobade du Vargen aux dés), la
Maîtrise de la lumière aux dés (33 %, sans cumul avec un Aveuglement à 20 %,
60 % avec un à 60 %), le Vampire, le Profanateur (glace physique, rien
d'autre au niveau 1), l'Impact (unité, obstacle, armure, rien), puis la vraie
page — la Forge et l'étalement, la Lumière introuvable, le type d'arme sur
la carte, les gravats et les gros cailloux. Il mord sur l'ancien code (34
échecs). Mis à jour : initiative_hors_effets, aide_forge_lia, chasseur_de_mages,
atouts_races, atouts_races_cerveau, apercu, bonus_race_classe, blessures,
experience, hoplite (et ceux que la suite a signalés ensuite).

## v238 — Studio : poussée, traction, peur, provocation ; la Confusion et l'Étourdi en jeu

Nico : « Poussée : enlève l'animation de coup d'épée, une glisse fluide sans
saccade qui laisse un nuage de poussière qui disparaît en fondu. Traction
magique : un coup d'air qui attire la cible vers soi, revois le son. Peur :
pas de smiley ; le lanceur grossit et devient légèrement mauve foncé, la
cible devient un peu plus petite, légèrement verte, trois traits rouges
verticaux rapprochés sur le coin droit de son image, avant de partir en
courant. Provocation : garde tout sauf la ligne rouge. Confusion se frappe
soi-même, attaque un allié au hasard, dissipée, Étourdi : on garde, tu peux
intégrer. Confusion s'enfuit : un point d'exclamation au lieu du dé. »

- LA POUSSÉE DU STUDIO (animations_catalogue.js) : plus d'entaille, de sang
  ni de « -5 » — un élan d'épaule et une onde de choc ; l'ennemi file d'UN
  SEUL TRAIT sur ses deux cases (glisser : une animation de 33 images qui
  ralentit, sans le petit rebond de chaque case) et sème derrière lui des
  bouffées de poussière, sous les pions, qui gonflent et s'effacent en fondu
  (l'animation attend qu'elles aient fini).
- LA TRACTION : plus de fil violet. Des filets d'air pâles et ondulés
  naissent derrière l'ennemi et filent vers le héros, qui avale l'air (trois
  anneaux qui se resserrent sur lui) ; l'ennemi est aspiré d'un trait (il
  accélère), sa traînée de poussière derrière lui, un petit choc à
  l'arrivée. Toujours jusqu'au contact (3 cases au plus) ; la démonstration
  au contact garde ses deux ennemis. LE SON (fabrique_sons.js, « traction ») :
  une bourrasque aspirée qui s'enfle, son sifflement, un second souffle, puis
  le « pouf » feutré de l'arrivée.
- LA PEUR : plus de 😱. Le héros grossit (×1,22) et se teinte de mauve foncé
  (une volute sombre autour de lui) ; l'ennemi rapetisse (×0,82) en
  tremblant, verdit, trois traits rouges serrés lui sautent au coin haut
  droit, puis il reprend sa taille et détale sur deux cases ; le héros
  reprend la sienne. Les teintes passent par un sépia presque entier (sans
  lui, un pion bleu virait au vert au lieu du mauve).
- LA PROVOCATION : l'anneau rouge, le « ❗ », l'ennemi qui vacille — plus de
  fil rouge.
- LA FUITE CONFUSE : un « ❗ » violet au lieu du dé qui roule.
- EN JEU (animations_jeu.js, pont_combat.js, moteur_pur.js) :
  • SE FRAPPER SOI-MÊME : le geste du Studio remplace l'orbe qui revenait — le
    « ❓ », « Confus : s'inflige sa propre compétence ! », l'entaille sur son
    propre pion et le coup reçu s'il se touche vraiment (`touches` de la
    carte) ; une carte sans attaque qu'il se donne : le « ❓ », le mot, la
    lueur violette. Son coup reçu ne se rejoue pas à l'étape des dégâts.
  • FRAPPER UN ALLIÉ : la carte le dit (« surAllie ») ; le pont joue d'abord
    le « ❓ », « Confus : attaque un allié ! » et la lueur violette, PUIS le
    geste de l'attaque sur l'allié.
  • LE MOT NE SE DIT QU'UNE FOIS : les mots de la Confusion portent ce qu'ils
    sont (`confusion` : soi, allie, dissipee) ; celui qui suit la carte
    n'est pas redit quand son geste l'a déjà dit (« confusion-dit »), et
    reste affiché sinon (sans le Studio, un vieux journal).
  • LA CONFUSION DISSIPÉE : les « ? » qui tournent puis éclatent, la teinte
    violette qui s'efface, « Confusion dissipée ! » en vert.
  • L'ÉTOURDI POSÉ : des étoiles autour de la tête, « Étourdi ! », il
    vacille (le choc a eu son étape ; sans coup avant, un éclat).
  Le Studio garde ses quatre animations telles quelles.

studio_controle_v238.mjs : la poussée (ni lame ni sang, une glissade d'un
trait, la traînée), la traction (filets d'air, sans fil, au contact, la
démonstration, le son rendu hors ligne), la Peur (tailles, teintes, les trois
traits au bon coin, la fuite), la Provocation sans fil, la fuite confuse au
« ❗ » ; puis les cinq jouées jusqu'au bout. corrections_v238.mjs : le noyau,
le pont (l'ordre, le mot pas redit), puis le vrai plateau. Ils mordent sur
l'ancien code (21 et 24 échecs). Mis à jour : animations_en_jeu_2 (le retour
sur soi : l'entaille au lieu de l'orbe).

## v239 — Profanateur : Pointes de glace ; ses zombies et son sursis en jeu

Nico : « Profanateur lvl5 : Compétence : Pointes de glace : 1 fois par
combat, 0 fatigue, créer en cône devant le lanceur une zone de terrain de pics
de glace (effet gelée standard, 75 % de chance de gelée, et enlève 5 % des PV
max de la cible). Pour le Studio d'animation : relève des zombies, zombie qui
marche et qui attaque, sursis, soin refusé en sursis, fin de sursis, relève
des zombies à 2 cases : on garde, tu peux intégrer. »

- LES POINTES DE GLACE (app.js : CLASSE_POINTES_GLACE au niveau 5 du
  Profanateur, cible « cone » ; moteur_pur.js : POINTES_GLACE,
  conePointesGlace, orientationCone, pointesDeGlace) :
  • LE CÔNE : trois rangs devant lui — 2, 3 puis 4 cases (9 en tout) —, entre
    deux de ses six directions ; le premier rang est celui de l'Assaut mortel.
    Il se vise comme lui (combat.js, lancerTechniqueClasse ; moteur_effets.js :
    la zone tourne autour du lanceur), et part au cerveau en CASES
    (validerZoneAoE → regimeDemande.techniqueClasse(…, { cases }) →
    demanderTechniqueClasse). Le cerveau n'accepte que le cône exact, partant
    de lui (orientationCone), à son niveau, une fois par combat.
  • LA ZONE : de glace, 3 manches (+1 pour qui prolonge ses zones), sur les
    cases du cône qui existent (pas les gommées). Qui s'y tient quand elle
    jaillit, puis qui y entre : 5 % de ses PV MAX en moins, sans défense
    (traverserZones sait maintenant les dégâts « Brut » et en part des PV
    max), et 75 % d'être Glacé (2 manches, la gelée standard). Comme toute
    zone : une esquive l'en sauve, elle ne fait pas le tri des camps, les
    insensibles au gel (le Vampire) n'y sont pas Glacés.
  • L'écran : « ❄️ Pointes de glace » sur le pion, puis la nappe de glace du
    jeu. Son animation est au Studio (« Niv.5 Pointes de glace » : le froid
    rassemblé, puis le cône qui jaillit rang après rang, gelé et hérissé de
    pics, l'ennemi pris dedans givré) — à intégrer quand elle te va.
  • La fiche de classe : « Niv. 5 · Technique : Pointes de glace ».
- EN JEU (animations_jeu.js, pont_combat.js, combat_etat.js, moteur_pur.js) :
  • LA RELÈVE : le pion tombé a quitté le plateau ; quand l'état le redessine,
    c'est sa copie, couchée et grise, qui se relève vert-de-gris sur un sceau
    vert (le vrai pion caché dessous, rendu à la fin) — « 🧟 Se relève en
    zombie ! ». À 2 cases ou plus du Profanateur (son rayon de niveau 10, ou
    tué de sa main au loin), le grand sceau part de lui et une lueur file
    jusqu'au mort (annoncerZombieCombat, comme l'arrivée d'un renfort).
  • LE ZOMBIE QUI MARCHE titube d'un pas lourd (gémissement au premier pas) ;
    sa griffe était déjà en jeu.
  • LE SURSIS QUI COMMENCE (l'étape porte `debut`) : grisé, un sablier, une
    aura sombre — « 💀 Sursis : 2 tours » ; le décompte garde son mot.
  • LE COUP IGNORÉ et LE SOIN REFUSÉ (les mots portent `sursis` : coup, soin) :
    une entaille grise et un bruit sourd — « Sursis 💀 » ; les éclats de soin
    qui retombent en cendres — « Sursis : aucun soin 💀 ».
  • LA FIN DU SURSIS : le sablier renversé, il s'effondre — « Fin du sursis ».
  Le Studio garde les siens ; la Relève et le zombie y sont rangés au niveau 1.

corrections_v239.mjs : le cône (géométrie, six directions, reconnaissance),
le cerveau (accepté/refusé, la zone, ceux qui s'y tiennent, 75 % sur 400
graines, qui y entre, l'esquive, 3 manches, les cases gommées, le rejeu), le
pont, puis le vrai plateau (le zombie qui titube, la relève au contact et à 2
cases pion absent, le sursis) et le ciblage du cône. studio_pointes_glace.mjs :
l'animation du Studio. Ils mordent sur l'ancien code (34 et 9 échecs). Mis à
jour : profanateur (niveau 5, fiche de classe).

## v240 — Les Mots de pouvoir deviennent la Distorsion mentale

Nico : « renommer l'effet de combat Mot de pouvoir par : Distorsion mentale.
Je veux que tu sois méticuleux et que tu fouilles partout pour changer ce nom
sans faire bugger tout le jeu. Et tout comme les attaques magiques qui sont
liées à un élément, la distorsion mentale sera liée à un des trois effets
d'état du charisme, à savoir : Confusion, Immobilisation et Peur, avec les
mêmes pourcentages. Je te laisse créer aussi des icônes sympas. »

- LE NOM (app.js) : NOM_DISTORSION, et estDistorsionMentale, qui reconnaît
  les DEUX noms. Le grimoire en ligne dit encore « Mots de pouvoirs » : le jeu
  le renomme au chargement (EFFETS_RENOMMES, appliqué par
  completerEffetsDeSecours — seul le Nom change, l'id EFF_MOTS_DE_POUVOIRS et
  les valeurs restent), et le bouton du MJ (MAJ_GRIMOIRE_REGLES) a une
  entrée pour l'écrire en base (Nom, Effet_Base, Notes) — le jeu n'y écrit
  toujours rien seul. Les cartes forgées avant gardent l'ancien nom dans
  leurs Effets_Compiles : nomEffetActuel les lit sous le nouveau (carte en
  grand, encart du tour, prompt d'illustration), et la surbrillance dorée,
  qui cherche la ligne par le nom de l'attaque, la retrouve.
- TOUT CE QUI RECONNAISSAIT « pouvoir » lit les deux noms : la Forge
  (attaque de base, interdite sans arme, dégâts magiques), le moteur
  (l'attaque et son type Magique, la portée magique, le talent Langage
  arcanique — clé degatsMotsPouvoir gardée), le noyau (son geste « mots »),
  les créatures (mots-clés, attaque de base, sans arme, note des patrons,
  l'IA qui compte ses dégâts), LIA (sa liste d'attaques). Textes : aide des
  caracs (Charisme), talent, Studio (« Distorsion mentale », id
  mots-de-pouvoir gardé pour sa case « intégrée »).
- L'ÉTAT DU CHARISME (comme l'élément d'une Attaque Magique) : la même
  fenêtre de la Forge, titrée « État de la Distorsion », propose Confusion,
  Immobilisation, Peur (ETATS_DISTORSION), chacun avec son icône dessinée —
  une spirale violette étoilée, deux maillons d'acier, un œil vert exorbité et
  ses trois traits rouges de frayeur (ceux de l'animation de la Peur). Les
  dégradés des icônes prennent un identifiant unique à chaque dessin. L'état
  choisi (action.etatMental) offre 5 % (CHANCE_ELEMENT_OFFERTE) : la ligne
  « OFFERT » à 0 cran, que le « + » monte comme un sous-effet (6 + 5 = 11 %
  de Confusion au premier cran) ; la pastille (icône + nom) rouvre la
  fenêtre ; l'en-tête de la carte dit l'état ; sans état, « Choisir un état »
  clignote et Forger reste éteint. Enregistré sur l'action (etatMental), et
  dans la description (« · 🌀 Confusion »). Au combat (moteur_effets.js) :
  5 % de Confusion (2 tours), d'Immobilisation (2 tours) ou de Peur ajoutés
  aux crans de la carte, sous les mêmes plafonds. Un état posé sur une
  Attaque Magique n'y compte pas, ni un élément sur une Distorsion.
- LES CRÉATURES tirent leur état au sort (poserAction), comme leur élément ;
  LIA le choisit (champ etat_mental du schéma), sinon le récit le dit
  (terreur → Peur ; chaînes, paralysie → Immobilisation), sinon Confusion.

corrections_v240.mjs : le geste du noyau, les deux noms, le grimoire renommé,
les trois états et leurs icônes, la fenêtre (titre, ronds, taille, à l'écran),
l'état offert, la pastille, le changement d'état, l'Attaque Magique qui garde
sa fenêtre, l'enregistrement, la validation, une carte d'avant affichée sous
le nouveau nom, puis le combat (5 % par état, 11 % avec un cran, une
Distorsion d'avant) et les créatures/LIA. Il mord sur l'ancien code (14 échecs
avant de tomber). Mis à jour : elements_magiques (la Distorsion ouvre la
fenêtre des états), aide_caracs (Charisme), fenetre_tour (une carte d'avant
s'y lit « Distorsion mentale »), saignement (10 effets au bouton du MJ). Les
fonctions que des bancs découpent dans le source (estUneAttaqueDeBase,
estIncompatibleAvecArme, actionADegatsMagiques, appliquerEquipementALaCarte)
reconnaissent la Distorsion sans assistant de module.

## v241 — La carte du monde fixe ; cases, bannières, surpuissance en DOT, états de la piste, triche des sorts

Nico : « La map monde en arrière-plan, quand on arrive après le charger
partie : fixe en plein écran, qu'on ne puisse plus zoomer ou dézoomer, la
hauteur de l'image toujours fixée à l'écran ; en largeur, qu'on puisse la
faire glisser à droite ou à gauche si elle n'est pas affichée en entier (clic
souris maintenu, ou le doigt sur iPad) ; et par défaut, le plus à gauche
possible. » Puis cinq points du combat.

- LA CARTE DU MONDE (app.js : bornesCarteMonde, glisserCarteMonde,
  recadrerCarte, cadrageCarteMonde ; style.css) : zoom = hauteur de l'écran
  ÷ 2160, toujours ; le décalage horizontal reste entre « bord gauche au bord
  de l'écran » (0, la place par défaut) et « bord droit au bord de l'écran » ;
  jamais de vide sur un côté, jamais de décalage en hauteur. Glissé à la
  souris (clic maintenu), au doigt, et à la molette (ou deux doigts sur un
  pavé tactile) ; ni molette-zoom, ni pincement, ni ctrl + molette, ni zoom
  de la page sur iPad (touch-action: none, gesturestart). Le clic qui finit
  un glissé ne déclenche pas le fanion ni une icône. Un écran plus large que
  la carte (rare) : centrée, immobile. Au redimensionnement (plein écran,
  iPad tourné) : recadrée, à sa place bornée. La main n'apparaît que si la
  carte glisse.
- LE VAMPIRE ANKYLAR À 6 PAR CASE (mouvement.js, regime_cerveau.js) : la
  copie locale du compte des cases marchées était rangée sous « ce héros,
  cette manche » ; la manche 1 d'un nouveau combat (ou d'un combat
  réinitialisé) retrouvait celle du combat d'avant — 7 cases, donc 6 de
  fatigue partout à l'aperçu, alors que le cerveau, lui, facturait le vrai
  prix. Elle est maintenant datée et ne vit que 15 s (le temps d'un
  aller-retour), et s'efface quand un combat se ferme ou repart
  (oublierLeCombatSurLesFiches).
- LES BANNIÈRES GRISÉES (combat.js) : le volet, dessiné pendant que
  l'énergie n'était pas encore remontée (le gain de fin de manche est animé
  après coup), écrivait le gris du texte EN DUR (#888) ; le rafraîchissement
  retirait la classe et rendait le cadre, jamais ce gris — une bannière
  « grisée » qu'on pouvait choisir. Le texte n'est plus gris que par la classe
  (.banniere-epuisee), et le rafraîchissement lit la fiche fraîche
  (combattantCourant) avec l'énergie du volet (fatiguePourChoisir).
- LA SURPUISSANCE EN DOT (competences.js : coutDUneAction, sorti de
  rafraichirForge, et fatigueDeSurpuissance ; moteur_effets.js) : la
  surpuissance se lit sur la PUISSANCE de la carte — sa fatigue avant la
  ristourne de l'étalement. 8 crans d'Attaque Magique étalés coûtent 61 mais
  pèsent 80 : ×1,25 (24 → 30). La Forge l'annonce (« — 80 avant
  l'étalement ») et l'enregistre (Fatigue_Surpuissance) ; une carte d'avant
  est relue en refaisant le compte de la Forge sur ses composants. La carte
  en grand le dit aussi.
- LES ÉTATS SOUS LES PORTRAITS (combat.js : imageEtat, medaillonEtat,
  SYMBOLES_ETATS) : un état sans image (Charmé, Rempart, Mur de bouclier,
  Nuée, Bouclier anti-magie, Ténèbres étalées, Instinct du tueur, Bouclier
  des Sages, Étalement, Soin étalé, Plaie rouverte, Béni…) ou avec l'image
  de bandeau de carte (Provocation, Peur, Élan, Repli) prend un médaillon de
  la couleur de sa bulle sur le pion, avec un symbole, et son nom au survol —
  sous le portrait de la piste comme dans l'encart du tour.
- LA TRICHE DES SORTS DES CRÉATURES (app.js : MULTIPLICATEUR_SORTS_MONSTRE,
  multiplicateurSortsMonstre ; moteur_effets.js, à la lecture de la carte) :
  +20 % sur les dégâts, les soins, les boucliers et les chances d'état d'une
  carte de créature (au-delà du plafond du grimoire, jamais de 100) ; sa
  fatigue reste celle de sa création. Le bonus fixe par stature s'y ajoute
  ensuite comme avant. Ni zombie ni compagnon.

corrections_v241.mjs : la carte (calage, molette, glissés souris et doigt,
bornes, clic après glissé, pincement, écran large, redimensionnement, PC),
le prix des cases après un combat, les bannières, la surpuissance en DOT
(carte d'avant, carte neuve, Forge, enregistrement), la triche des créatures,
les médaillons de la piste. Il mord sur l'ancien code (18 échecs avant de
tomber). Mis à jour : deplacement_repris (copie locale datée), surpuissance
(une créature : 12 × 1,2 = 14, sans surpuissance).

## v242 — Studio : poussée, traction, peur, états, présences et tics, en jeu

Nico : « Poussée, traction magique, peur, provocation, confus s'enfuit,
immobilisation : tu peux implanter c'est bon. Empoisonnement est lié à une
attaque, donc il faut garder l'effet d'empoisonnement sur la cible après
l'animation de lancer des dégâts ; brûlé, même principe : on garde juste
l'animation sur la cible, pas le sort lancé ; glacé, même truc ; électrifié,
pareil. Aveuglé, étourdi présence, immobilisation présence, confusion
présence : tu peux implanter. Peur présence : vire le smiley. Étalement (tic
des dégâts différés), plaie rouverte : tu peux implanter. Repli (état d'un
tour) : vire l'émoticône. »

- LE STUDIO (animations_combat.js : effetGlace, effetPoison, ticPoison,
  exportés dans OUTILS_ANIMATION ; animations_catalogue.js : effetBrule,
  ticBrule, effetElectrifie, presenceEtourdi, presenceConfusion,
  presencePeur, pulsationEtalement, contourRepli) : Glacé et Empoisonnement
  ne lancent plus rien (ni givre sur le héros, ni trait de glace, ni fiole) —
  l'état prend sur la cible, puis sa présence ou son tic ; ils passent dans
  la catégorie « État ». Brûlé perd ses braises qui convergeaient (le sort
  lancé) : la flamme, la lueur orange et quelques flammèches sur la cible,
  puis le tic. Électrifié était déjà sur la cible seule. Plus de smiley sur
  la Peur — présence, plus de flèche-émoticône sur le Repli. Les mêmes
  morceaux servent au Studio et au combat.
- LE CERVEAU DIT QUI (mouvement_pur.js, cerveau_combat.js, moteur_pur.js) :
  le premier pas d'une fuite sous la Peur porte celui qui effraie
  (`effroi`) ; le mot « Confus : s'enfuit ! » porte `confusion: "fuite"` ;
  un état posé par une carte porte son auteur (`acteur`). Rien d'autre ne
  change dans les règles.
- LE PONT (pont_combat.js : GESTE_DE_L_ETAT, GESTE_DU_TIC, auteurDeLEtat) :
  la poussée et la traction disent laquelle et qui pousse ou tire (jusqu'à
  versAnimationDeSaut) ; un état posé par une carte (Provocation,
  Immobilisation, Empoisonnement, Brûlé, Glacé, Électrifié, Repli, Étourdi)
  a son geste sur la cible — la Provocation part de qui a crié
  (idProvocateur), l'Immobilisation de qui l'a posée ; un état venu d'une
  zone garde le geste de la zone ; l'Aveuglé a son geste, qui dit
  « Aveuglé : 4 cases » à la place du mot ; les tics Étalement, Plaie
  rouverte, Brûlure et Empoisonnement accompagnent leur chiffre ; le venin
  sur l'énergie et l'Immobilisation de fin de manche montrent la vraie
  énergie (« -10 ⚡ », « +20 ⚡ ») ; au début de son tour, l'Étourdi et la
  Confusion qui durent se rappellent (le geste « presence »).
- L'ÉCRAN (animations_jeu.js : animerPousseeDeCombat, l'effroi dans
  animerPasDeCombat, les réactions ; mouvement.js : jouerAnimationPoussee,
  la glissade d'avant devenue glissadeDAvant, de secours) : le poussé file
  d'un trait le long de la ligne de cases que le cerveau a tranchée
  (casesEntre), dans sa traînée de poussière, après l'élan de qui pousse ;
  le tiré est aspiré dans les filets d'air que son tireur avale ; avant la
  fuite, l'effroi du Studio (qui effraie grandit et se teinte de mauve,
  l'effrayé rapetisse, verdit, trois traits de frayeur, l'aura sombre sans
  smiley), puis il détale en gardant le vert de la Peur, sans redire « il
  s'enfuit » ; le confus qui s'enfuit a son « ❗ » violet, puis sa course
  (sans les « ? » du premier pas). Dans les gestes en jeu, `sc.lanceur` est
  le pion qui subit et `sc.cible` la source, quand elle est connue. L'ancien
  journal (sequence_tour.js) dit lui aussi qu'une traction en est une.
  L'Étourdi garde son geste même posé par une zone (comme avant).

corrections_v242.mjs : ce que dit le cerveau (effroi, confusion « fuite »,
auteur de l'état), chaque geste du pont et leur ordre, le Studio sans sort
lancé ni smiley ni émoticône, puis sur le vrai plateau la poussée et la
traction (trajet d'un trait, case d'arrivée, sans la glissade d'avant),
l'effroi avant la fuite, et les dix-sept gestes (sons, mots, sans reste). Il
mord sur l'ancien code (44 échecs). Mis à jour : animations_en_jeu (la fuite
verte de la Peur, la fuite du confus sans « ? »), studio_animation (Glacé et
Empoisonnement sans lancer), corrections_v238 (Brûlé a désormais son geste).

## v243 — Studio : la zone de glace, procédurale

Nico : « Toujours dans le Studio, j'aimerais qu'on revoie l'animation des
zones de glace. Je ne veux pas de contour, mais quelque chose de plus
réaliste vu du dessus : une zone de givre qui vient un peu en transparence
au-dessus du terrain existant, avec un petit effet de brume glacée soufflée
par le vent. Si plusieurs zones sont collées, ça fait comme une grosse zone.
Quelque chose de procédural. »

- LE GIVRE (givre.js, neuf : creerCoucheGivre) : une COUCHE pour toutes les
  cases gelées, pas une nappe par case. Le dessin part de la distance de
  chaque point au bord de l'UNION des cases (les côtés qu'aucune case gelée
  ne prolonge) : deux zones qui se touchent ou se recouvrent ne font qu'une
  plaque, sans couture. Tout est du bruit (fBm, valeur hachée, déterministe)
  calculé en coordonnées de la carte, l'emprise calée sur la grille des
  pixels : une case garde son givre quand la plaque grandit.
  - le sol : une pellicule blanc-bleu translucide (99 % du givre sous 75 %
    d'opacité, en moyenne moins de 50 % — le terrain et la grille se voient
    dessous), granuleuse, plus épaisse au cœur et par grandes plaques, plus
    bleue là où elle s'amincit ; le bord ronge le terrain de façon
    irrégulière (ni droit, ni hexagonal), quelques grains de givre au-delà ;
    aucun trait, aucun liseré ;
  - les fougères de givre : de petites tiges qui se ramifient à ±60° (la
    glace est hexagonale), des étoiles de rosée gelée, découpées par le
    masque de la plaque ;
  - la brume : une tuile de bruit raccordable (calculée), deux voiles étirés
    dans le sens du vent qui dérivent sans fin (une animation de transform,
    sans calcul à chaque image), qui respirent, dans un masque un peu plus
    large que la plaque ;
  - des éclats qui scintillent, deux ou trois par case ;
  - le givre RAMPE : depuis le cœur de la zone, un front irrégulier gagne
    les nouvelles cases ; l'ancienne plaque reste en place devant lui.
  Le calcul : environ 0,1 s pour 7 cases, 0,2 s pour 19 (sur la machine des
  bancs).
- LE STUDIO (studio_animation.js : coucheGivre, givrePassager,
  terrain.givre ; animations_catalogue.js : zone-glace) : la zone de glace
  se joue avec le nouveau givre, depuis le cœur des cases visées, et reste
  sur la carte ; toute nappe de glace posée sur le terrain du Studio rejoint
  la plaque ; du feu posé sur une case gelée la fait fondre là ; la glace
  d'une démonstration (entrée de zone) a sa petite plaque, qui ne reste pas ;
  « ⟲ Replacer » efface tout. Le combat garde sa nappe de glace d'avant tant
  que Nico n'a pas validé celle-ci.

corrections_v243.mjs : la plaque (une seule, sans contour, translucide, rien
loin d'elle), le givre qui rampe, deux zones collées sans couture, la brume
au vent et les éclats, le procédural (même dessin pour les mêmes cases, une
autre graine change tout, une case garde son givre), le feu qui fait fondre,
« Replacer », la glace qui passe, la nappe du combat inchangée. Il mord sur
l'ancien code (19 échecs).

## v244 — Studio : la zone de feu, procédurale

Nico : « Ensuite, comme les zones de glace, fais aussi de façon procédurale
les zones de feu du Studio. »

- UN SEUL MOTEUR (zones_procedurales.js, qui remplace givre.js :
  creerCoucheProcedurale, et creerCoucheGivre / creerCoucheFeu pour un
  élément) : l'union des cases, la distance au bord, le bruit en
  coordonnées de la carte, l'emprise calée, le front qui avance, les voiles
  au vent, les éclats — et une RECETTE par élément. Celle du givre est celle
  de la v243, telle quelle.
- LE BRASIER (la recette du feu) : une plaque pour toutes les cases de feu,
  deux zones collées font un seul brasier, aucun contour.
  - le sol calciné : roussi sur la frange, noir de suie vers le cœur, des
    cendres claires par endroits, translucide (le terrain se devine) ;
  - les braises : des fissures fines (un bruit en crêtes) qui rougeoient,
    orange, jaunes seulement au plus chaud, plus ou moins vives, jamais sur
    la frange — sur un calque qui s'éclaire (« écran ») et respire, avec un
    halo flou qui respire à son rythme ;
  - les flammes : deux voiles de bruit chaud, couchés et emportés par le
    vent, qui vacillent vite et sans régularité (« écran ») ;
  - la fumée : deux voiles sombres qui s'en vont SOUS LE VENT, au-delà de la
    zone (son masque est lu un peu en amont : il s'étire en aval) ;
  - les étincelles : trois par case, qui s'élèvent (elles grandissent, vues
    d'en haut) et filent avec le vent ;
  - le feu gagne depuis le cœur de la zone, son front rougeoyant (une
    frange orange qui s'éteint derrière lui).
- LE STUDIO (studio_animation.js : une couche par élément, coucheDe,
  poserProcedurale, plaquePassagere, quitterSonElement ;
  animations_catalogue.js : zoneProcedurale, pour la glace et le feu) : une
  case n'a qu'un élément — le feu fait fondre la glace, la glace éteint le
  feu (d'un seul redessin, après ce qui avance encore) ; le Géomancien qui
  marche dans ses flammes a un seul petit brasier, qui ne reste pas ; le feu
  et la glace d'une entrée de zone non plus ; « ⟲ Replacer » efface tout. Le
  combat garde ses nappes tant que Nico n'a pas validé.
- Le calcul : environ 0,1 s pour 7 cases de feu (sur la machine des bancs).

corrections_v244.mjs : le brasier (une plaque, sans contour, sol calciné
sombre et translucide), les braises (fissures orange, écran, respiration,
halo), le feu qui gagne, deux zones sans couture, les flammes et la fumée au
vent (la fumée sous le vent, pas au vent), les étincelles, le procédural et
le moteur commun, la glace qui éteint le feu, « Replacer », les
démonstrations, la nappe du combat inchangée. Il mord sur l'ancien code (20
échecs). Mis à jour : studio_terrain (la zone de feu du ciblage est un
brasier, plus une nappe par case), studio_catalogue_1 (les cases de feu se
comptent sur le terrain), corrections_v243 (le moteur s'appelle
zones_procedurales.js).

## v245 — Studio : les zones de poison et de foudre, procédurales

Nico : « Après, dans le Studio, refais dans le même état d'esprit les zones
poison et électrique. »

- DEUX RECETTES DE PLUS (zones_procedurales.js) — même moteur : une plaque
  par élément pour toutes ses cases, deux zones collées sans couture, aucun
  contour, du bruit en coordonnées de la carte, l'élément qui gagne depuis le
  cœur (avec sa frange : vert acide, bleu électrique).
  - LE POISON : une boue acide translucide, vert vif sur les bords, vert
    sombre dans de larges flaques lisses, des reflets mouillés étirés ; le
    terrain jaunit (se fane) juste autour, sans trait ; des éclaboussures
    au-delà du bord ; des bulles de tailles diverses qui gonflent, tremblent
    et crèvent ; un miasme vert, lourd et lent, qui rampe sous le vent.
  - LA FOUDRE : le sol ionisé, un voile bleu nuit à peine là, quelques
    poussières chargées qui brillent ; des figures de Lichtenberg (les
    brûlures ramifiées de la foudre : des marches au hasard qui bifurquent)
    brûlées au sol, et leur lueur bleu-blanc sur un calque « écran » qui
    GRÉSILLE (une respiration rapide, irrégulière), avec son halo ; six arcs
    brisés (déplacement du milieu) entre deux points de la zone, chacun sur
    son image, qui claque un instant (un double coup) à son heure, au
    hasard ; un voile de plasma qui vacille ; des étincelles qui crépitent.
  - Le moteur gagne : un décor tracé pour la lueur (decorLueur), une
    respiration par recette, les arcs, deux gestes d'éclats (la bulle, le
    crépitement).
- LE STUDIO (studio_animation.js : quatre éléments, quatre plaques ;
  terrain.zone(type, …) ; animations_catalogue.js : zoneProcedurale pour les
  quatre — la foudre garde son id « zone-foudre » et pose des cases
  « electrique », comme au combat ; l'ancienne fabrique de nappes, devenue
  inutile, est retirée) : une case n'a qu'un élément parmi les quatre ;
  « ⟲ Replacer » efface tout. Le combat garde ses nappes tant que Nico n'a
  pas validé.
- Le calcul : environ 0,1 s pour 7 cases, poison comme foudre.

corrections_v245.mjs : le marais (une plaque, sans contour, vert,
translucide ; les bulles qui crèvent ; le miasme lent, sous le vent), le
champ (une plaque, sans contour, bleu, très translucide ; les brûlures
ramifiées, leur lueur qui grésille ; six arcs dessinés qui claquent ; le
plasma ; les étincelles), pour l'un et l'autre le cœur d'abord, deux zones
sans couture et le même dessin pour les mêmes cases, un élément par case,
les quatre ensemble, « Replacer », les nappes du combat inchangées, le
catalogue. Il mord sur l'ancien code (23 échecs). Mis à jour :
corrections_v244 (le moteur connaît désormais quatre éléments).

## v246 — En jeu : les zones de glace, de feu, de poison et de foudre, procédurales

Nico, devant le Studio : « Parfait, tu peux intégrer les zones de glace /
feu / poison et électrique, j'adore. »

- LE PLATEAU DU COMBAT (combat.js, appliquerZonesPersistantes) : la glace,
  le feu, le poison et la foudre ne sont plus des nappes SVG case par case
  mais les plaques du Studio (zones_procedurales.js) : une plaque par
  élément pour toutes ses cases, deux zones collées sans couture, aucun
  contour, avec leurs voiles au vent (brume, fumée et flammes, miasme,
  plasma), leurs éclats et leurs arcs. Elles vivent dans un calque
  #zones-procedurales, dans le plateau zoomé (#transform-plateau), juste
  sous la nappe SVG (z 3), donc sous les pions et les murs, sans capter les
  clics. Le soin garde sa nappe SVG.
- CE QUI CHANGE SE VOIT, RIEN D'AUTRE : la fonction compare les cases
  voulues à celles de chaque plaque. Une zone neuve gagne le terrain depuis
  sa case la plus centrale (1,4 s, le front irrégulier du Studio) ; une case
  qui s'en va quitte la plaque ; un élément qui n'a plus de case s'efface en
  fondu (0,6 s) puis sa plaque est détruite (elle renaît si l'élément
  revient). Rappeler la fonction sans rien changer ne redessine rien.
- UN PLATEAU RECONSTRUIT OU REDIMENSIONNÉ (le calque est parti avec lui,
  ou la taille des cases a changé) : les plaques sont refaites d'un coup,
  sans avancer — comme au tout premier dessin d'une page ouverte en plein
  combat. La retenue tient toujours : une zone n'apparaît pas avant que son
  tour soit rejoué (evenementsEnAttente, EVENEMENT_ATTENDU).
- SECOURS : si le moteur procédural manque (un script qui n'a pas chargé),
  toutes les zones retrouvent leur ancienne nappe SVG.
- Pour les bancs : window.couchesZonesDuCombat() (les plaques, par
  élément).

corrections_v246.mjs : sur le plateau du combat, Studio fermé — une plaque
de givre et plus de nappe, sans contour, qui couvre ses cases et rien
d'autre, à sa place dans le plateau (sous la nappe, sous les pions, sans
clic), sa brume et ses scintillements ; les quatre ensemble, chacun sa
plaque, deux zones de feu collées en un brasier sans couture, le soin en
SVG, les voiles, bulles et arcs ; rien de redessiné pour rien ; une zone
qui gagne depuis son centre et rejoint la plaque ; une zone qui s'éteint ;
un élément qui s'efface en fondu et revient ; le plateau reconstruit ; la
retenue ; la réinitialisation ; le secours SVG. Il mord sur l'ancien code
(18 échecs). Mis à jour : corrections_v243, v244 et v245 (le combat pose
désormais les mêmes plaques que le Studio), studio_terrain (le combat
dessine toujours ses nappes de soin).

## v247 — Studio : les gravats, procéduraux

Nico : « Ensuite, dans le même esprit que ceux-là [les zones procédurales],
refais-moi les zones de gravats, de terrain difficile, quand les murs se
brisent. »

- UNE RECETTE DE PLUS (zones_procedurales.js, « gravats ») — le même moteur :
  tous les tas forment UNE plaque, deux tas voisins sans couture, aucun
  contour, du bruit en coordonnées de la carte, l'éboulis qui gagne depuis
  le cœur (sa frange : une poussière beige).
  - LA TERRE RETOURNÉE : brune, en mottes, presque opaque ; un petit
    monticule par case, sa pente éclairée en haut à gauche et dans l'ombre
    en bas à droite ; la poussière du mur, par plaques et plus vers le bord ;
    au-delà, une poudre beige retombée, sans trait ; des grains épars, par
    amas.
  - LES PIERRES (le décor, tracé) : de gros blocs au cœur de chaque case,
    des moellons autour, des cailloux qui roulent jusqu'au bord et au-delà
    (decorDebord : ce décor n'est pas découpé par la plaque) ; chacune un
    polygone de roche cassée, gris brun, avec son ombre portée (plus haute
    elle est, plus l'ombre s'écarte), une face plate tournée vers la
    lumière, une arête vive et une arête sombre, parfois une fêlure ; les
    plus hautes (près du cœur) posées par-dessus.
  - UNE POUSSIÈRE LÉGÈRE qui traîne sous le vent (un voile beige, lent) ; de
    loin en loin, une bouffée qui se lève, s'étale et retombe.
  - Le moteur gagne : la profondeur et la case de chaque point dans les
    outils des recettes, le décor qui déborde, le geste « bouffée » ;
    creerCoucheGravats. Les gravats sont un terrain, pas une zone :
    TYPES_ZONES_PROCEDURALES reste aux quatre éléments.
- LE STUDIO (studio_animation.js) : un seul éboulis pour tous les gravats de
  la carte (#studio-gravats) ; terrain.etendreGravats(cases, { depuis,
  duree }) le fait gagner du terrain ; un mur levé sur des gravats les
  couvre (l'éboulis s'y retire) ; « ⟲ Replacer » l'efface.
  window.gravatsStudio() pour les bancs.
- LE CATALOGUE (animations_catalogue.js) : « Gravats » — l'éboulis part de
  la case la plus centrale des cases visées ; « Mur de terre effondré » —
  pendant que le mur s'écroule dans son nuage, l'éboulis gagne sa case
  depuis le pied du mur ; deux murs tombés côte à côte n'en font qu'un, et
  leurs voisins gardent leur moignon cassé. Sans le moteur, les tas d'avant.
- Le combat garde ses tas (dessinerGravatsTerre) tant que Nico n'a pas
  validé.
- Le calcul : environ 0,1 s pour 7 cases.

corrections_v247.mjs : l'éboulis (une plaque, plus d'images, sans contour,
qui couvre ses cases et rien d'autre ; la terre brune presque opaque ; les
pierres claires et leurs ombres ; le monticule éclairé en haut à gauche ;
les cailloux au-delà ; la poussière au vent et les bouffées), sans couture,
le même dessin pour les mêmes cases, depuis le cœur, le calcul ; les murs
qui se brisent (l'éboulis gagne la case du mur tombé, deux murs côte à côte
en un seul éboulis, un mur levé sur des gravats, « Replacer ») ; le
catalogue ; les tas du combat inchangés. Il mord sur l'ancien code
(17 échecs). Mis à jour : studio_terrain (le mur effondré laisse l'éboulis,
une plaque, et non plus une image de tas).

## v248 — Studio : la zone de pièges (chausse-trappes), procédurale

Nico : « Et aussi pour les zones avec juste des dégâts normaux, fais des
chausse-trappes sur le sol, en mode procédural pareil. (Rajoute cet effet
dans les zones du Studio.) »

- LA ZONE « NEUTRE » du combat (celle qui ne fait que des dégâts : « 💥
  Terrain piégé ! ») a sa recette dans zones_procedurales.js — le même
  moteur : une plaque pour toutes ses cases, deux zones collées sans
  couture, aucun contour, les pièges qui gagnent depuis le cœur.
  - LE SOL PIÉTINÉ : une terre à peine assombrie, translucide, quelques
    éraflures par endroits (du fer traîné), des traces de rouille.
  - LES CHAUSSE-TRAPPES (le décor, tracé) : semées sur un réseau régulier
    de la carte, chaque point déplacé au hasard — ni amas ni trou, pas de
    couture entre deux cases, et une case garde ses pièges quand la plaque
    grandit —, parfois deux tombées ensemble ; seules restent celles qui
    tombent franchement dans la zone. Chacune : trois pointes à plat (une
    face au clair, une à l'ombre), la quatrième dressée, vue courte vers le
    haut de l'écran (comme les murs), leurs ombres en bas à droite (la
    dressée la plus longue), un nœud au centre, l'éclat de la pointe ; une
    sur deux à peu près un peu rouillée ; chacune tournée au hasard.
  - DES REFLETS : de loin en loin, sur la pointe dressée d'une chausse-trappe
    sur trois (le moteur prend désormais les points des éclats d'une
    recette quand elle les donne).
  - Pas de voile : rien ne flotte au-dessus des pièges.
- LE STUDIO : le type « neutre » est une plaque comme les quatre éléments
  (#studio-pieges, sous les autres) ; une case n'a qu'une zone — le feu
  chasse les pièges, les pièges chassent le feu.
- LE CATALOGUE : « Zone persistante de dégâts (chausse-trappes) »
  (zone-pieges), en section 7 après le poison — 144 animations — avec son
  bruit, « zone-pieges » (fabrique_sons.js) : une poignée de fer qui tinte
  en tombant.
- Le combat garde sa nappe de pièges tant que Nico n'a pas validé :
  RECETTES_PROCEDURALES (tout ce que sait faire le moteur) et
  TYPES_ZONES_PROCEDURALES (ce que le combat dessine ainsi : les quatre
  éléments) sont désormais deux listes.
- Le calcul : environ 0,1 s pour 10 cases.

corrections_v248.mjs : la plaque (une, sans nappe ni contour, qui couvre
ses cases et rien d'autre), le sol translucide, le fer gris et opaque en
nombre, les ombres, des pièges dans chaque case et aucun au-delà, les
reflets ; deux zones collées sans couture, la case du cœur qui garde ses
pièges, le même semis pour les mêmes cases, depuis le cœur, le calcul ; le
feu et les pièges qui se chassent, « Replacer » ; le catalogue (144, après
le poison, en section 7), le son, les deux listes du moteur, la nappe du
combat inchangée. Il mord sur l'ancien code (19 échecs). Mis à jour :
corrections_v243, v244, v245, v247, studio_animation et studio_catalogue_1
(144 animations ; sept en section 7 ; 110 sons fabriqués), studio_terrain
(onze animations qui se ciblent).

## v249 — En jeu : les chausse-trappes et les gravats, procéduraux

Nico, devant le Studio (v247, v248) : « Vas-y, intègre-les. »

- LES PIÈGES (zones_procedurales.js, combat.js) : le type « neutre » rejoint
  TYPES_ZONES_PROCEDURALES — le plateau du combat pose la plaque de
  chausse-trappes du Studio à la place de la nappe SVG, avec tout ce que
  les quatre éléments ont déjà en jeu (v246) : une plaque par type, une
  zone neuve qui gagne depuis son centre, une case qui s'en va, un fondu
  quand il n'en reste rien, un plateau reconstruit reposé d'un coup, la
  retenue du tour à rejouer, le secours SVG sans moteur. Le soin garde sa
  nappe.
- LES GRAVATS (murs_terre.js, appliquerMursTerre) : tous les tas du plateau
  (GRAVATS_TERRE, sauf sous un mur) forment UN éboulis procédural, dans
  #calque-murs-terre (#gravats-proceduraux), au sol, sous les pions et sous
  la roche des murs. Plus d'images de tas. Le dessin des murs le compare à
  ce qu'il a déjà confié à l'éboulis :
  - un mur qui tombe : l'éboulis gagne sa case depuis elle (1,1 s ;
    plusieurs à la fois : depuis la plus centrale) et rejoint le reste ;
  - un mur levé sur des gravats, un tas effacé : il quitte l'éboulis ;
  - plus aucun gravat (« Réinitialiser le combat », effacerMursTerre) : un
    fondu de 0,6 s, puis l'éboulis est détruit ;
  - le plateau reconstruit ou redimensionné, une page ouverte en plein
    combat : posé d'un coup ;
  - rappeler le dessin des murs sans rien changer ne redessine rien.
  Le terrain ne change pas : les gravats restent difficiles (etatCaseCombat).
  Sans le moteur procédural, les tas d'avant (dessinerGravatsTerre).
- Pour les bancs : window.gravatsDuCombat() (l'éboulis) et
  window.casesGravatsDuCombat() (ses cases, celles qui avancent encore
  comprises : la plaque ne les prend qu'au début de leur avancée).

corrections_v249.mjs : sur le plateau du combat — une zone de dégâts simples
devenue plaque de pièges (sans contour, ses 7 cases, du fer dans chacune,
ses reflets ; le soin seul en SVG), une zone de pièges neuve qui gagne
depuis son centre ; l'éboulis (une plaque, plus d'images, ses cases libres
et pas celle sous un mur, ses pierres, le terrain toujours difficile), un
mur qui tombe (l'éboulis gagne sa case depuis elle), un mur levé sur des
gravats ; rien de redessiné pour rien, le plateau reconstruit, la
réinitialisation en fondu, le secours. Il mord sur l'ancien code
(11 échecs). Mis à jour : corrections_v247 et v248 (le combat pose
désormais l'éboulis et les pièges ; cinq types de zones), geomancien (il
compte les cases de l'éboulis).

## v250 — Studio : la zone de soin (lumière sacrée), procédurale

Nico : « Dans le même esprit que les autres, fais la zone de soin et mets-la
dans le Studio. Je verrais bien comme de la lumière blanche qui jaillit par
endroits du sol, comme un soin de paladin, tu sais. »

- LA RECETTE « soin » (zones_procedurales.js, classe « sacre ») — le même
  moteur : une plaque pour toutes ses cases, deux zones collées sans
  couture, aucun contour, la lumière qui gagne depuis le cœur (sa frange :
  un blanc chaud).
  - LA CLARTÉ : un voile blanc doré posé sur le sol, translucide, par
    nappes douces, un peu plus dense au cœur ; quelques grains qui brillent.
  - LES SOURCES : un semis régulier de la carte (chaque point déplacé au
    hasard, un sur quatre laissé dans l'ombre, seules celles franchement
    dans la zone) ; chacune une flaque de lumière — un cœur blanc, un halo
    doré un peu ovale — sur le calque « écran » qui respire lentement, avec
    son halo flou. Une case garde ses sources quand la plaque grandit.
  - LES COLONNES : de chaque source, une colonne de lumière blanche (deux
    lueurs ovales qui partent du pied et s'effilent vers le haut de
    l'écran, comme les murs montent) jaillit, s'élargit, puis s'éteint ;
    chacune à son rythme, déjà décalée dans son cycle : elles jaillissent
    tour à tour dès le début.
  - DES ÉTINCELLES qui montent doucement ; un voile de clarté (« aura »,
    écran) qui dérive à peine.
  - Le moteur gagne : plusieurs familles d'éclats par recette (le soin : ses
    colonnes et ses étincelles), les gestes « jaillit » et « monte »,
    creerCoucheSoin.
- LE STUDIO : le soin est une plaque comme les autres zones (#studio-soin) ;
  une case n'a qu'une zone — le feu chasse la lumière, la lumière chasse le
  feu.
- LE CATALOGUE : « Zone persistante de soin (lumière sacrée) » (zone-soin),
  en section 7 après les pièges — 145 animations —, avec le son
  « soin-zone ».
- Le combat garde sa nappe de soin tant que Nico n'a pas validé
  (TYPES_ZONES_PROCEDURALES n'a pas le soin). NB : depuis la règle « plus de
  nappe qui soigne » (moteur_pur.js), le combat ne pose de toute façon plus
  de zone de soin.
- Le calcul : environ 0,12 s pour 10 cases.

corrections_v250.mjs : la plaque (une, sans nappe ni contour, ses cases et
rien d'autre), la clarté blanc doré translucide, les sources (des taches,
pas une nappe) qui respirent, les colonnes (une par source, posées sur
elle, dressées depuis leur pied, qui jaillissent en boucle, tour à tour),
les étincelles qui montent, le voile ; sans couture, la case du cœur qui
garde ses sources, le même dessin, depuis le cœur, le calcul ; le feu et la
lumière qui se chassent, « Replacer » ; le catalogue (145, après les
pièges), le combat inchangé. Il mord sur l'ancien code (18 échecs). Mis à
jour : corrections_v243, v244, v245, v247, v248, studio_animation et
studio_catalogue_1 (145 animations ; huit en section 7), studio_terrain
(douze animations qui se ciblent).

## v251 — Corrections après une partie (jauges, mort, défaite, monstres, éclair, arc)

Nico, après une partie : « animation de contre, enlève les émoticônes » ;
« l'animation de fin de tour où tout le monde regagne sa fatigue, fais-les
tous jouer en même temps » ; « un ennemi brûlé, empoisonné et qui saignait :
j'ai vu la jauge réaugmenter pour appliquer les dégâts » ; « quand on fait un
critique, l'étalement de dégâts prend le critique en compte » ; « sur iPad
Air, quand je déplace la caméra, j'ai des sortes de traits » ; « je n'ai plus
qu'un seul perso debout, j'ai choisi ma compétence, et pourtant il me met en
attente des joueurs ; le perso mort (un Profanateur niveau 1) a disparu de
la piste d'init mais je peux encore lui sélectionner les compétences » ; « le
combat est terminé, pourtant ça ne met pas combat perdu » ; « l'animation
d'éclair à distance ne se dirige pas tout le temps vers sa cible » ; puis
« en cas de défaite, gain d'XP des monstres vaincus », « assure-toi que
Paramètres > Outils > Monstres soit bien relié aux stats réelles des
monstres en jeu » et « la distance en plus accordée par l'arc ne devrait pas
se mettre sur les compétences magie ».

- LE CONTRE (pont_combat.js) : le coup rendu s'écrit « -4 », sans « ↩️ ».
- LE REGAIN DE FIN DE MANCHE (spectateur_combat.js, groupeDeRegeneration) :
  les étapes de régénération qui se suivent, chacune sur un combattant
  différent, s'animent ensemble, puis s'appliquent. Le repos long garde son
  geste à lui.
- LES TICS DE FIN DE MANCHE (moteur_effets.js, afficherFlashDegatToken) : le
  calcul était juste (100 → 92 → 84 → 76). C'est l'écran qui trompait : le
  poison vide d'abord l'ÉNERGIE, sa barre (dorée) se posait à la place de la
  vie, et la barre de vie repartait PLEINE juste par-dessus. On voyait la
  jauge remonter avant de descendre. Chaque barre a maintenant sa ligne
  (`data-voie`) : la vie sous le pion, l'énergie juste en dessous (comme les
  jauges du pion sélectionné). Une barre neuve REMPLACE celle de sa ligne
  (elle repart d'où l'autre s'arrêtait, sans fondu d'entrée) au lieu de
  s'empiler dessus.
- LE CRITIQUE ET L'ÉTALEMENT : le calcul le faisait déjà (le brut est doublé
  AVANT d'être partagé : 10 étalés sur 2 tours → 5 et 5, sur un critique →
  10 et 10). Mais au lancement, l'écran disait « -0 ! », comme si le
  critique n'avait servi à rien. Le coup étalé porte maintenant `etale` (ce
  qui est rangé) : on lit « ⏳ -20 ! » (« ⏳ -10 » sans critique), avec le
  geste du coup reçu. L'état Étalement (et Soin étalé, Ténèbres étalées)
  retient `critique` : chaque part le redit (« -10 ! », « +10 ! »).
- LES TRAITS SUR iPad Air : sur la photo, ils restent DANS des cases — les
  voiles des zones procédurales (brume, fumée, flammes, poussière : une
  texture qui dérive au vent, découpée par un masque, sous un plateau zoomé).
  Pendant que la caméra bouge (appliquerTransformPlateau, combat.js), le
  plateau porte `camera-en-mouvement` et les voiles sont cachés (style.css) ;
  ils reviennent en fondu 450 ms après le dernier mouvement. Le sol des
  zones, leurs éclats et leurs lueurs restent. Non vérifiable ici : à
  confirmer sur l'iPad Air.
- LE HÉROS TOMBÉ ENCORE ATTENDU : Combattants_Hors_Jeu n'était tenue que par
  l'écran du poste qui tient le cerveau, quand il REJOUE la chute — retenu
  derrière la fenêtre sombre, il ne la rejouait qu'après le OK, et la manche
  suivante attendait la carte d'un mort.
  - rendreLaPreparation (regime_cerveau.js) écrit la liste avec la manche
    qui s'ouvre, depuis l'état publié (horsJeuSelonLEtat : les tombés
    entrent, un allié relevé sort).
  - combattantsAttendus (combat.js) écarte aussi les tombés de l'état publié
    (tombesSelonLeCerveau), seulement pour la manche qu'il prépare (même
    rencontre, même numéro, en préparation).
  - Un héros à terre (herosATerre) : sa carte est refusée (« ce héros est à
    terre »), son deck s'éteint, et le panneau passe au héros encore debout.
- LA DÉFAITE NON DÉCLARÉE : verifierDefaiteCombat n'était appelée qu'à une
  notification des fiches (recomposerCombattants) — et plus aucune écriture
  ne touche la vie d'un héros sous le régime du cerveau. Elle est maintenant
  cherchée à chaque projection (rafraichir, regime_cerveau.js), sur chaque
  poste ; la transaction de cloturerCombat n'en retient qu'une.
- L'XP DE LA DÉFAITE (blessures_ui.js, cloturerCombat) : la somme « XP pour
  le groupe » des créatures tombées (xpDeLaVictoire), à chaque héros du
  combat, distribuée une fois par le poste qui écrit la fin ; le bandeau
  « Défaite » l'annonce (« ✨ +140 XP pour chaque héros »).
- LE TABLEAU DES MONSTRES : deux colonnes n'arrivaient pas jusqu'au combat.
  - « Repos long » : la fiche d'une créature ne le recopiait pas
    (ecouterMonstresPartie, monstres.js) : le combat reprenait 35 % pour
    tout le monde.
  - « Nombre d'action » : seul le palier Boss donnait une seconde
    compétence. C'est maintenant ce chiffre (jouerCreature, cerveau_combat.js ;
    secondeCarteBoss, monstres_ia.js) ; une créature d'avant ce champ garde la
    règle du palier.
  - Les autres colonnes (PV, résistances, parade/esquive, fatigue, regen,
    XP) étaient déjà branchées. Le tableau vaut pour les créatures générées
    ENSUITE : celles déjà sur le plateau gardent leurs chiffres.
- L'ÉCLAIR (animations_combat.js) : redessinerPions remplace chaque pion par
  un neuf (même id) — une notification pendant le geste suffit. La lecture
  mesurait l'ancien, retiré de la page : un rectangle nul, en haut à gauche,
  et l'éclair partait là. centre(), o.bouger et o.teinter reprennent le pion
  vivant du même id (vivant). Vaut pour tous les gestes du catalogue.
- L'ARC ET LA MAGIE (objets.js, bonusEquipPourCarte) : une carte « Magie »
  ne prend ni la portée d'un arc ou d'une fronde, ni l'allonge d'une lance.
  Elle garde ses propres portées (Distance de la Forge, atout de portée des
  sorts).
- LA ZONE PERSISTANTE DE DÉGÂTS : vérifiée, une créature qui la traverse
  prend ses dégâts à chaque case franchie (3 cases → 3 × 6). Elle ne mord
  pas qui y reste sans bouger : c'est la règle actuelle (question posée à
  Nico).

corrections_v251.mjs : le Contre sans émoticône ; les regains groupés (et
lancés ensemble par le vrai spectateur) ; les trois tics (la barre de vie ne
remonte jamais, l'énergie sur sa ligne) ; le critique étalé (« ⏳ -20 ! »,
« -10 ! », « +10 ! ») ; la caméra (voiles cachés, puis rendus) ; le vrai
regime_cerveau.js sur un Firestore en mémoire (le tombé dans
Combattants_Hors_Jeu à l'ouverture de la manche, la défaite cherchée à chaque
projection) ; combattantsAttendus, le deck éteint, la carte refusée, le
panneau qui passe au héros debout ; l'XP de la défaite (140, une fois,
annoncée) ; le tableau des monstres (Repos_Long, Nombre_Actions, la seconde
compétence) ; l'éclair après un redessin ; l'arc et les sorts. Il mord sur
l'ancien code (32 échecs).

## v252 — La triche et la marche des créatures, réglables ; Paramètres en bas ; Cloudinary ; glace au contact

Nico : « Dis-moi combien de dégâts on a rajouté en triche aux monstres ? Tu
peux mettre dans Paramètres > Monstres, en haut du tableau, la valeur de
dégâts qu'on pourra modifier à la volée comme on veut, et mets aussi leur
nombre de déplacements qu'on puisse modifier aussi » ; « le bouton
Paramètres sur la page principale, mets-le en bas, en dessous de Combat et
Mission » ; « les images des compétences des personnages doivent s'effacer
de Cloudinary si on détruit le personnage ; vérifie que les images de leurs
objets sont aussi bien effacées » ; « pour les Vargens, vérifie que leur
déplacement divisé par deux retire bien la fatigue divisée par deux » ;
« l'animation d'une attaque magique de glace au CàC va un hexagone plus loin
que sa cible ».

- LA TRICHE DES CRÉATURES, telle qu'elle était : +0 / +1 / +2 / +3 (Petit /
  Normal / Élite / Boss) ajoutés au brut de chaque attaque et de chaque soin,
  avant les résistances (bonusMonstreDe, moteur_pur.js) ; +20 % sur tous les
  effets de leurs sorts — dégâts, soins, boucliers, chances d'état
  (multiplicateurSortsMonstre, app.js) ; et +8 de chance de poser la Peur et
  l'Étourdi (BONUS_CHANCE_ETAT_MONSTRE, inchangé, non réglable).
- RÉGLABLE À LA VOLÉE (Paramètres > Outils > Monstres, en haut, au-dessus des
  gabarits) : les dégâts et soins en plus par stature, la marche par stature
  (6 / 5 / 4 / 4 cases), et le bonus des sorts (20 %). Chaque case s'écrit dès
  qu'on la quitte (Monstres_Modeles/_REGLAGES, fusionné) ; chaque poste écoute
  ce document (ecouterReglagesMonstres) et l'applique aussitôt — combat en
  cours compris, c'est le poste qui tient le cerveau qui calcule.
  - Le moteur : reglerBonusMonstres (moteur_pur.js), reglerPasMonstres
    (ia_pure.js — zéro permis, une créature qui ne bouge plus), la préparation
    (pasMaxMonstre, monstres_ia.js) et le % des sorts
    (MULTIPLICATEUR_SORTS_MONSTRE). Bornes : dégâts −20 à +50, sorts −50 à
    +200 %, marche 0 à 15 ; une case vidée garde sa valeur.
  - Le document « _REGLAGES » n'est pas un gabarit : chargerGabaritsMonstres
    ignore les documents en « _ ».
- LE BOUTON PARAMÈTRES (index.html) : en bas du menu, sous Rencontre (combat)
  et Journal (missions).
- CLOUDINARY, UN PERSONNAGE DÉTRUIT (supprimerPersonnageBDD, app.js) : les
  illustrations de ses compétences (URL_Image, relevées avant d'effacer la
  sous-collection) partent avec lui, et une illustration encore en file est
  annulée ; le portrait et le pion de son compagnon (Pisteur) aussi. Les
  objets : un héros n'a que ses trois emplacements (armure, deux mains) —
  leurs dessins partaient déjà (vérifié).
- LE VARGEN (vérifié, rien à changer) : le coût de chaque case est divisé par
  deux après le terrain difficile et le Glacé, à l'écran (mouvement.js) comme
  dans le cerveau (coutDuPas, mouvement_pur.js) : 8 cases, 15 ⚡ au lieu de 30.
- LA GLACE AU CONTACT (animations_catalogue.js, jeu-attaque-glace) : touchés,
  les pics se plantaient bien dans la cible ; RATÉS, ils filaient 1,3 pion
  au-delà — presque une case entière au contact. Ils frôlent maintenant la
  cible et se brisent au sol juste à côté d'elle, tous du même côté.

corrections_v252.mjs : la triche et la marche réglées dans le moteur (la
frappe, la marche, zéro, le retour aux chiffres d'origine) ; un personnage
détruit (le vrai supprimerPersonnageBDD, le vrai ménage : dix images, ses
illustrations annulées) ; le bloc du tableau (au-dessus, les chiffres
d'aujourd'hui, une case changée qui vaut tout de suite pour le cerveau et la
préparation, la borne, l'écriture fusionnée, un autre poste suivi, le
document ignoré comme gabarit) ; l'ordre du menu ; le Vargen avec les vraies
formules du jeu ; les pics ratés au contact et à distance, touchés. Il mord
sur l'ancien code (24 échecs).

## v253 — Trois Tractions, trois cibles ; les zones de dégâts se superposent et mordent ceux qui restent ; le tableau des rencontres ; la blessure à la défaite ; la triche des sorts sur les états seulement

Nico : « j'ai un sort avec trois fois Traction magique ; au moment de la
sélection de cible, j'ai sélectionné ma première cible et ça a lancé direct la
traction sans avoir pu faire les deux autres — on devrait pouvoir sélectionner
les trois cibles une à une et ensuite ça tracte les trois en même temps » ;
« fais en sorte que les zones persistantes de dégâts puissent se mettre avec
les autres zones persistantes » ; « les ennemis n'ont toujours pas reçu les
dégâts des zones persistantes, en tout cas ceux qui sont en statique dans la
zone d'un tour à l'autre » ; « dans Paramètres > Outils, crée-moi un bouton
avec dedans le tableau des possibilités de rencontre des monstres par
difficulté, que je puisse modifier comme bon me semble » ; « le jet de
blessure : qu'il ne se fasse que quand le combat est perdu ; si le perso tombe
KO mais que le combat est gagné, il n'aura aucune blessure » ; « la triche des
monstres : 20 % uniquement sur leurs effets d'état ».

- LES TRACTIONS EN LOTS (moteur_effets.js). La carte en cause, lue en base
  (lecture seule) : « Traction de masse » de Yasmina, TROIS lignes Traction
  magique (×4, ×1, ×1 : 60, 15 et 15 %). Le ciblage fondait leurs crans en un
  seul tas de six crans à 15 % — le premier toucher posait 15 % sur la cible,
  « 5 à poser » — et la bulle ✔ apparaissait aussitôt sous elle : la toucher
  (ou la frôler en visant la cible d'à côté) lançait tout. Désormais, une
  carte à plusieurs lignes Traction en pose UNE par cible, dans l'ordre de la
  carte (tractionEnLots, poserLotTraction) : 1re cible 60 %, 2e 15 %, 3e 15 %.
  Retoucher une cible la retire, les suivantes remontent d'un lot ; une 4e est
  refusée. À l'envoi, chaque Traction part sur SA cible avec SA chance, toutes
  en tête de carte (eclaterTractionRepartie).
  - LA BULLE ✔ ATTEND QUE TOUT SOIT POSÉ (tractionRestanteCiblage) — lots ou
    crans d'une même ligne ×3. RÉSOUDRE, dans la barre du bas, part plus tôt
    si l'on veut moins de cibles.
  - ENSEMBLE À L'ÉCRAN (spectateur_combat.js, groupeDeTractions) : les tirées
    qui se suivent, une par cible (jets ratés compris), s'animent d'un coup,
    comme la régénération de fin de manche.
- LES ZONES DE DÉGÂTS SE SUPERPOSENT (poserZone, moteur_pur.js). Les
  chausse-trappes (type « neutre ») et les nappes d'un élément (feu, glace,
  poison, foudre) ne s'effacent plus l'une l'autre : sur une même case, chacune
  frappe, avec son propre jet d'esquive. Deux zones de la même famille se
  remplacent toujours (familleDeZone).
- QUI RESTE DANS UNE ZONE LA SUBIT (zonesDeFinDeManche, appelée par
  cloturerTour à chaque fin de manche, cerveau_combat.js). Une zone ne frappait
  qu'au pas qu'on y posait : la créature restée dedans n'en sentait plus rien.
  Désormais, à chaque fin de manche, chaque combattant debout sur une de ses
  cases la subit — une fois par manche et par zone : celui qui y est entré
  pendant la manche l'a déjà subie (zone.subies, remis à zéro quand la zone
  vieillit). Après le vieillissement des états (un état posé garde toute sa
  durée), avant celui des zones (une nappe à sa dernière manche mord encore).
  Les Pointes de glace ne frappent, en jaillissant, que par leur propre zone.
- LE TABLEAU DES RENCONTRES (Paramètres > Outils > Rencontres par
  difficulté, monstres.js). Normale, Difficile, Très difficile : chaque ligne
  est une rencontre possible (Petit / Normal / Élite / Boss), toutes aussi
  probables ; « + Ajouter une possibilité », ✖ pour en retirer une,
  « Rétablir l'origine ». À l'origine : les cinq répartitions de Nico, plus une
  Élite (Difficile) ou un Boss (Très difficile). Chaque case s'écrit dès qu'on
  la quitte (Monstres_Modeles/_RENCONTRES, fusionné), chaque poste l'écoute
  (ecouterTableRencontres) ; le bouton 💀 tire dans cette table
  (tirerCompositionRencontre) — Boss et Élites devant, puis Petits et Normaux.
  Une ligne sans créature ne se tire jamais (« jamais » dans la colonne).
- LA TRICHE DES SORTS DES CRÉATURES : LES ÉTATS SEULEMENT (Nico : « tu as
  mis 20 % sur tous leurs effets, alors que ça doit être uniquement sur leurs
  effets d'état, style Glacé, Peur… pas les dégâts ni les soins » ;
  demarrerCiblage, moteur_effets.js). Le +20 % ne touche plus que les
  chances d'état de leurs cartes (jamais au-delà de 100) ; dégâts, soins et
  boucliers restent ceux de la carte — la triche fixe par stature (+0 à +3,
  bonusMonstreDe) s'y ajoute toujours. Le réglage de Paramètres > Outils >
  Monstres le dit : « Chances d'état de leurs sorts ». corrections_v241.mjs
  (section 5) et surpuissance.mjs (la créature frappe à 12) suivent la règle.
- LA BLESSURE À LA DÉFAITE SEULEMENT (cloturerCombat, blessures_ui.js). Une
  victoire ne tire plus aucun jet, même pour un héros à terre ; ses vieilles
  blessures « combats » se décomptent quand même. blessures.mjs (sections 8 et
  9) joue désormais un combat perdu.

corrections_v253.mjs : le cerveau qui tire chaque cible de son lot et le
spectateur qui les joue ensemble ; les zones superposées (pièges sur feu,
glace sur feu, pièges sur pièges, les deux qui frappent) ; la fin de manche
(l'immobile brûle, l'entré pendant la manche pas deux fois, la manche d'après,
la dernière manche, pas en pleine manche, le KO) ; le vrai ciblage de la vraie
carte au doigt (60 / 15 / 15, pas de ✔ avant la 3e, la 4e refusée, le retrait,
l'envoi) et la ligne ×3 ; le tableau des rencontres (bouton, origine, case
écrite et fusionnée, tirage, ajout et retrait, ligne vide, autre poste,
rétablir) ; la victoire sans blessure et la défaite avec ; la créature qui
frappe et soigne comme sa carte, sa Confusion à +20 %, le libellé du réglage.
Il mord sur l'ancien code (37 échecs).

## v254 — Les tours qui se jouent seuls (DEV) ; retirer les blessures (DEV)

Nico : « quand le bouton DEV est activé, fais un petit bouton coche à côté du
bouton œil en combat ; quand coché, plus besoin d'appuyer sur l'écran pour voir
les tours se jouer : dès que c'est prêt, ça lance les animations » ; « rajoute
dans le panneau DEV la possibilité de retirer les blessures d'un personnage ».

- LA LECTURE AUTOMATIQUE (sequence_tour.js, regime_cerveau.js). En mode DEV,
  une petite case ▶ se pose juste à gauche de l'œil d'or (index.html,
  #btn-hud-lecture-auto ; actualiserDevMode la montre ou la cache). Cochée,
  chaque tour qui attend le toucher s'ouvre de lui-même (lancerLectureAutoDev,
  appelée par surFenetre du régime à chaque tour annoncé) : jouerSequenceTour
  ({ auto: true }), sans le son du clic, au tour d'après de la boucle —
  jamais au milieu d'elle. Cochée devant un tour qui attend, il part tout de
  suite. Le choix reste sur ce poste (localStorage, ivalis_LECTURE_AUTO) ; il
  ne vaut que tant que le mode DEV est actif. Toucher l'écran marche toujours.
- RETIRER LES BLESSURES (onglet DEV de la fiche, blessures_ui.js). Le bloc
  « Blessures » liste désormais TOUTES les blessures du héros, avec ce qu'il
  leur reste : « Retirer » pour chacune (retirerBlessureDev — même une
  définitive), « Soigner » toujours pour celle qui attend les soins en ville,
  et « Retirer toutes les blessures » (retirerToutesBlessuresDev). Un héros
  mort de ses blessures se relève avec (Mort_Definitive à faux, Statut
  « Vivant ») — « Tout retirer et le relever ». Écrit en base, et tout de suite
  à l'écran (fiche, encart de l'Aperçu, liste).

combat_complet.mjs accepte LECTURE_AUTO_DEV=<poste> : ce poste-là passe en mode
DEV, coche la case et ne touche jamais l'écran ; trois contrôles en plus
(la case, les tours ouverts seuls sans un tap, l'écran à jour comme celui d'un
poste qui tape). blessures.mjs (section 11) suit la nouvelle liste DEV.

corrections_v254.mjs : la case (cachée hors DEV, à gauche de l'œil, à sa
hauteur) ; décochée le tour attend, cochée il part — tout de suite, sans clic,
le suivant aussi —, le toucher marche toujours, le mode DEV coupé l'arrête, le
régime la déclenche ; le panneau DEV (toutes les blessures, Soigner/Retirer,
retirer une définitive, tout retirer et relever, sans fiche) ; puis un vrai
combat complet à trois postes où Adrien ne touche jamais l'écran. Il mord sur
l'ancien code (18 échecs).

## v255 — Plus de marche après la compétence ; la jauge qui monte ; le Contre sur soi ; la triche des créatures en % ; le nom sous les jauges

Nico : « une fois la compétence jouée, on ne doit plus pouvoir sélectionner de
déplacement avec son perso pour le tour en cours » ; « je viens de me faire un
soin et la jauge affichée en dessous a monté direct, sans animation de
transition » ; « l'effet Contre ne peut être mis que sur soi-même » ; « les
dégâts triche des monstres, mets plutôt en % sur tous leurs dégâts et soins
existants, change le tableau et mets 10 % à chaque » ; « quand on clique sur un
token, des jauges apparaissent en dessous ; fais apparaître en plus, en
dessous des jauges, en tout petit, le nom du personnage ou monstre, avec une
ombre portée pour donner un effet de relief ».

- PLUS DE MARCHE APRÈS LA COMPÉTENCE (combat.js, mouvement.js). Entre l'envoi
  de la carte et le tour rejoué, toucher le plateau traçait encore un chemin.
  competenceDejaJouee(id) lit le régime (regimeDemande.enVol : la demande de ce
  combattant est partie) ; tant qu'elle l'est, un toucher sur une case ne trace
  plus rien et le pion dit « Compétence jouée : plus de déplacement ». Un
  chemin tracé avant et validé après est annulé (validerMouvement) : rien n'est
  envoyé. Seul le combattant qui a joué est bloqué ; au tour suivant, tout
  repart.
- LA JAUGE QUI MONTE (poserJaugesSelection, combat.js). Le redessin du pion
  remplaçait les jauges sous lui : la nouvelle barre naissait à sa largeur
  finale. Avant de l'ôter, on lit la largeur AFFICHÉE de chaque barre
  (offsetWidth sur la largeur du cadre — sans la bordure ni le zoom du
  plateau), et la nouvelle glisse de là jusqu'à sa valeur en 600 ms. Un
  redessin pendant le glissement repart d'où la barre en est : ni saut au
  bout, ni recul.
- LE NOM SOUS LES JAUGES (même fonction, style.css .jauges-selection-nom). En
  tout petit (16 % de la largeur du pion, 7 px au moins), en Cinzel, beige,
  avec trois ombres empilées dessous pour le relief : le prénom du héros, le
  nom du monstre.
- LE CONTRE SUR SOI SEULEMENT (moteur_effets.js, moteur_pur.js). L'altération
  Contre porte soiSeulement : un seul anneau, sur le lanceur ; toucher un allié
  est refusé (« Sur soi seulement ») ; sur une carte Soin + Contre, le Contre
  n'a plus sa phase de ciblage, il part sur le lanceur pendant que le soin
  garde sa cible. Le moteur le garantit aussi (ciblesSurSoi, en tête de
  tirerDesCarte et de resoudreCarte) : une ancienne demande qui viserait un
  allié se pose sur le lanceur, dés compris.
- LA TRICHE DES CRÉATURES EN POURCENTAGE (appliquerBonusMonstre, moteur_pur.js ;
  Paramètres > Outils > Monstres, monstres.js). Le bonus fixe par stature
  (+0 à +3) devient un pourcentage de TOUS leurs dégâts et soins : 10 % pour
  chaque stature à l'origine (20 → 22, 40 → 44, un soin de 10 → 11 ; arrondi
  au centième, jamais sous zéro). La ligne s'appelle « Dégâts et soins en plus
  (%) », bornée de −50 à 200, écrite en Bonus_Degats_Pct ; l'ancien champ en
  points (Bonus_Degats) n'est plus relu. La chance d'état de leurs sorts
  (+20 %) ne change pas. moteur_pur.mjs (sections 14 et 17) et
  corrections_v252.mjs (1a, 1b) suivent la nouvelle règle.

corrections_v255.mjs : la triche en % (l'origine à 10 %, le coup, le soin, le
héros intact, un réglage à 50 %, le retour sans réglage) ; le Contre ramené au
lanceur par le moteur ; sur le vrai plateau, au doigt : le chemin avant la
compétence, plus rien après, le chemin validé trop tard, l'autre combattant
libre ; la barre qui monte, le redessin en route, l'arrivée, le nom et son
ombre, celui du monstre ; le ciblage du Contre (un anneau, l'allié refusé, soi,
Soin + Contre) ; le tableau des réglages en %. Il mord sur l'ancien code
(24 échecs).

## v256 — Le menu qui se range ; la montée de niveau ; les blessures qui se voient

Nico : « sous les boutons du menu, fais une petite flèche beige pour remonter en
animation tous les boutons vers le haut ; s'affiche alors le même bouton que
dans la page chatbox, en plus petit, dans le coin haut droit ; si on clique
dessus, ça rouvre le menu » ; « quand un personnage monte de niveau, fais une
popup avec l'avatar, et en dessous l'animation de la jauge d'XP qui arrive au
bout avec un bruit de trompette, et le niveau I qui change en grossissant pour
le niveau II, etc. » ; « blessures visibles : quand une blessure peut se voir
sur le long terme et reste dans la chair, refais une image du personnage actuel
avec cette blessure, et rajoute-la dans sa description, car l'IA se base sur le
perso de référence : la blessure va disparaître si on change d'armure ; ne le
fais que pour les blessures qui restent ».

- LE MENU QUI SE RANGE (index.html, app.js, style.css). Sous Paramètres, une
  petite flèche beige (#btn-replier-menu, centrée sous les icônes). Touchée,
  les boutons s'envolent un à un hors de l'écran, ceux du bas d'abord
  (replierMenuLateral) ; le menu rangé reste dans la page, invisible et
  intouchable (classe menu-replie). Dans le coin haut droit apparaît alors le
  bouton de la page de narration, en plus petit (#btn-rouvrir-menu) : touché,
  les boutons redescendent, le premier en tête (deplierMenuLateral). Les
  fenêtres qui cachent ou montrent le menu (narration, combat, monstres…)
  n'ont rien à savoir : un observateur sur le menu tient le petit bouton à jour
  (affiché seulement menu rangé ET menu affiché). « Afficher l'interface » de
  la narration ramène un menu rangé. Le choix reste sur le poste
  (localStorage, ivalis_MENU_REPLIE) ; mouvement réduit : sans animation.
- LA MONTÉE DE NIVEAU (montee_niveau.js, nouveau ; fabrique_sons.js). Chaque
  lecture des fiches (ecouterPersonnagesDeLaPartie) passe par
  surveillerMonteesDeNiveau : un héros de CE joueur qui a pris un niveau depuis
  la dernière fois (niveau retenu sur le poste, ivalis_NIVEAU_VU_<id>) ouvre
  sa popup — l'XP arrive par la base, quel que soit le poste qui l'a écrite
  (butin, défaite, ▲ du DEV). Au premier passage, le niveau est retenu sans
  fête ; un niveau perdu (DEV ▼) se retient en silence ; jamais deux fois.
  La popup : l'avatar dans un cadre d'or, le nom, « Niveau I » ; la jauge part
  de l'XP déjà gagnée et glisse jusqu'au bout ; la trompette sonne
  (« trompette-niveau » : trois brèves qui montent puis la tenue, en cuivre) ;
  le chiffre romain change en grossissant ; ce que le niveau apporte s'inscrit
  dessous. Deux niveaux d'un coup : deux fois. Puis la jauge prend l'XP du
  nouveau niveau, et « Continuer ». Si la fin d'un combat ou le butin occupe
  l'écran, la popup attend qu'ils se ferment.
- LES BLESSURES QUI SE VOIENT (blessures.js, blessures_ui.js, objets_ia.js).
  Huit blessures définitives marquent le corps et portent `visible`, la phrase
  du dessinateur : Coupure fine, Mâchoire fracassée, Amputation de doigt(s),
  Œil borgne, Défiguration, Amputation d'une main, Amputation du bras entier,
  Mutilation multiple. Pas ce qui guérit (lèvre fendue, coup au visage,
  brûlures soignées), pas ce qui reste sous la peau (tympan, poumon, organe,
  colonne), pas le pied amputé (le portrait est coupé aux genoux).
  - À LA FIN D'UN COMBAT PERDU (cloturerCombat), une blessure visible que le
    héros n'avait pas rejoint sa description (Signes_Distinctif,
    signesAvecBlessures : « Œil borgne : un œil crevé, laiteux et aveugle… »),
    dans la même écriture que la blessure, une seule fois.
  - SON PORTRAIT EST REDESSINÉ (dessinerBlessuresSurAvatar) : une seule image
    envoyée, le héros tel qu'il est (armure comprise), avec un prompt « à
    l'identique, une seule différence : ces marques, anciennes et
    cicatrisées », fond magenta détouré comme les autres. Le résultat devient
    l'avatar affiché (URL_Avatar_Equipe) ; le portrait de référence ne bouge
    pas. Lancé par le poste qui écrit la fin du combat ; sans clés d'API, la
    description est quand même écrite.
  - LE RHABILLAGE S'EN SOUVIENT (promptAvatarArmure) : le portrait de
    référence est d'avant la blessure ; le prompt de chaque changement
    d'armure redit les marques du héros (promptBlessuresVisibles).
  - Retirée par le DEV, une blessure retire aussi sa phrase de la description
    (signesSansBlessure) ; le portrait, lui, reste tel quel.

corrections_v256.mjs : la table (les huit, toutes définitives, aucune autre),
la description (ajout, une seule fois, retrait, deux phrases), le passage du
prompt ; sur le vrai menu, au doigt : la flèche (place, couleur), l'envol, le
menu rangé, le petit bouton (même image, plus petit, coin haut droit), la
mémoire, le menu caché par une fenêtre, la redescente, la narration ; la
popup (premier passage muet, I → III d'un coup, l'avatar, la jauge, le
chiffre qui grossit, deux trompettes, les gains, la jauge finale, Continuer,
l'autre joueur, le DEV, l'attente derrière la fin du combat, le son, le
branchement) ; la fin de combat perdue (description, écran, portrait ; déjà
borgne ; tympan), le prompt du rhabillage, le retrait DEV ; le portrait blessé
avec un dessinateur simulé (une image, le prompt, l'avatar posé, rien pour
une blessure invisible). Il mord sur l'ancien code (39 échecs).
blessures.mjs (section 12) compte la trompette parmi les sons d'événement.

## v257 — Les régions de la carte du monde (éditeur DEV)

Nico : « sur la page principale de jeu, une fois la partie chargée, un bouton
rouge qui n'apparaît que quand DEV est activé, avec les boutons en bas à droite.
Il ouvre une petite popup au-dessus, qui reste à l'écran tant qu'on ne la ferme
pas. Dedans, une case pour afficher ou masquer les boîtes, un bouton pour créer
une nouvelle boîte. Ces boîtes sont des zones cliquables attachées à la map en
fond d'écran, avec chacune un numéro unique, que je puisse te dire quoi faire
quand on clique sur telle ou telle boîte. En mode DEV, boîtes apparentes, le
clic ne se fait pas : on est en mode édition. Clic maintenu et on bouge : la
boîte se déplace. Un petit carré dans chaque coin qu'on peut étirer ou
rétracter. Un clic sur un bord crée un nouveau point qu'on peut étirer, pour
une forme sur mesure. Le numéro affiché dans la boîte. Ce seront les régions
du jeu. »

- LE BOUTON ROUGE (index.html, #btn-regions-dev ; regions_carte.js, nouveau).
  Rond, rouge, une petite forme à poignées blanche dessus, le premier des
  boutons du bas à droite (#menu-navigation-bas). Il n'existe qu'en mode DEV
  (actualiserDevMode, app.js, appelle actualiserRegionsDev). Il ouvre la popup
  juste au-dessus, alignée à droite ; elle reste ouverte jusqu'à son ✕ (ou un
  second appui sur le bouton). Dedans : « Afficher les boîtes », « + Nouvelle
  boîte », la boîte sélectionnée (numéro, nombre de points), « Supprimer cette
  boîte » (avec confirmation), le nombre de boîtes, et un rappel des gestes.
- LES BOÎTES. Des polygones dessinés en SVG DANS la carte (#calque-regions,
  dans #carte-fond-jeu), en coordonnées de la carte (3840 × 2160, comme la
  grille hexagonale) : elles glissent avec elle et ne dépendent pas de l'écran.
  Une nouvelle boîte naît rectangle (360 × 240), au milieu de ce qu'on voit, et
  coche « Afficher les boîtes ».
- LE NUMÉRO, UNIQUE ET DÉFINITIF. Tiré dans une transaction (Prochain_Numero) :
  deux postes qui créent en même temps n'ont jamais le même, et une boîte
  supprimée ne rend pas le sien. Il s'écrit au centre de gravité de la boîte,
  en blanc liseré, à la même taille à l'écran quel que soit le zoom.
- L'ÉDITION (mode DEV + case cochée). Rouges, numérotées, avec leurs poignées :
  - clic maintenu sur la boîte et on bouge : elle se déplace toute entière,
    sans sortir de la carte — et la carte, elle, ne glisse pas ;
  - le petit carré d'un point, tiré : ce point seul s'étire ou se rétracte ;
  - un clic sur un bord : un nouveau point, posé là, aussitôt saisi — on le
    tire pour faire une forme sur mesure (un simple clic le pose aussi) ;
  - double-clic sur un point : il s'en va (trois points au moins restent) ;
  - un clic sur une boîte ne déclenche rien ; la carte glisse toujours depuis
    un endroit sans boîte.
  La boîte touchée est sélectionnée (dorée). Chaque geste fini s'écrit dans la
  base, une fois le doigt levé.
- LE JEU (case décochée, ou hors DEV). Les boîtes sont invisibles. Une boîte
  qui a une action la joue au clic : ACTIONS_REGIONS[numéro] = (numero) => …
  (surClicRegion) — c'est là qu'on branchera ce que fait chaque région. Une
  boîte sans action laisse passer le clic à la carte, au fanion, aux icônes.
- LA BASE : un seul document, Carte_Monde/Regions — { Prochain_Numero,
  Regions: { "<n>": { Numero, Points: [{ x, y }, …] } } } — écouté par tous les
  postes. Une écriture d'un autre poste qui arrive pendant un glissé attend
  qu'il finisse. Le choix « Afficher les boîtes » reste sur le poste
  (localStorage, ivalis_REGIONS_VISIBLES).

corrections_v257.mjs, au vrai pointeur sur le vrai écran de jeu : le bouton
(absent hors DEV, en bas à droite, rouge), la popup (au-dessus, dans l'écran,
qui reste ouverte, son ✕) ; la création (n° 1, rectangle, ses quatre coins, le
numéro, au milieu de la vue, la case cochée), le numéro jamais réutilisé, la
suppression écrite, la boîte d'un autre poste et la numérotation qui suit ;
le déplacement (exact, la carte immobile, l'écriture), le coin étiré seul, le
point né d'un bord et tiré, le numéro dans la boîte, le point posé d'un simple
clic, le double-clic qui retire ; l'édition sans clic, le jeu sans numéros ni
poignées, l'action jouée, le clic qui traverse ; la boîte qui glisse avec la
carte, la carte qui glisse encore en édition ; le ✕, la sortie du mode DEV. Il
mord sur l'ancien code (24 échecs).

La suite complète passe. Seul bémol, déjà là avant : le contrôle de fondu de
corrections_v246 (l'opacité lue 200 ms après le début d'un fondu de 450 ms) est
sensible à la charge de la machine ; il échoue parfois, sur l'ancien code comme
sur le nouveau, et passe relancé seul.

## v258 — Les zombies ne restent que quatre tours

Nico : « fais que les zombies ne restent sur le terrain que pendant 4 tours. »
(Une demande juste avant — retirer les immunités des petits monstres — a été
annulée par Nico lui-même : rien n'a changé de ce côté.)

- QUATRE TOURS (combat_etat.js, ZOMBIE.tours = 4). Une créature qui se relève
  en zombie du Profanateur reçoit ses 4 tours ; l'étape « zombie » du journal
  les porte (un journal d'avant, qui n'en dit rien, en donne 4 aussi).
- CHACUN DE SES TOURS EN RETIRE UN (cloturerTour, cerveau_combat.js), comme le
  sursis : le RÉSULTAT voyage dans une étape neuve, « zombieTours » (les tours
  qui restent), que tous les postes rejouent à l'identique. La manche où il se
  relève ne compte pas : son tour de cette manche-là tombe, il ne le joue pas.
  Il joue donc quatre tours pleins — quatre morsures — puis, au bout du
  quatrième, il retombe : une « chute » (finZombie) le met à terre, 0 PV, et
  le plateau le retire comme une créature tuée (sa mise à terre, puis plus de
  pion). Il ne revient pas, n'appelle aucun renfort de plus (sa place était
  libérée dès qu'il s'est relevé) et ne rapporte rien une seconde fois.
- À L'ÉCRAN (pont_combat.js) : au bout de chacun de ses tours, au-dessus de
  lui, « 🧟 Encore 3 tours », « 2 tours », « 1 tour », puis « 🧟 Retombe en
  poussière » et sa mise à terre.
- ÉCRIT EN CLAIR : le descriptif du Profanateur (classes.js) — « Il ne reste
  sur le terrain que 4 tours, puis retombe en poussière » — et son atout sur
  la fiche (app.js) — « …se relèvent en zombies à son service, pour 4 tours ».
  Le Codex suit.
- Un zombie qu'on retue avant tombe toujours aussitôt, sans plus de décompte.

corrections_v258.mjs, sur le vrai moteur : relevé avec 4 tours (et au
journal, et rejoué, et depuis un journal d'avant) ; la manche du relèvement
qui ne compte pas ; quatre tours joués par le cerveau (quatre morsures, 3, 2,
1, 0, debout puis à terre, l'état cohérent à chaque pas, « 0 tour » puis la
chute au journal, le rejeu identique, les quatre messages, la mise à terre) ;
plus de cinquième tour, ni joué ni choisi ; sa fiche à 0 PV ; aucun renfort
de plus ; le zombie retué ; toute étape du moteur a sa mise en scène ; le
descriptif et l'atout. Il mord sur l'ancien code (19 échecs).

## v259 — Les comptes des joueurs

Nico : « remplace le "Qui es-tu, étranger ?" par une connexion avec son mail,
nom d'utilisateur et mot de passe perso et protégé, sans avoir à se reconnecter
à chaque mise à jour ; les boutons qui vont bien sur le menu principal ;
enregistre Nico, Ben et Adrien pour que nos persos restent utilisables avec nos
anciens noms ; et les nouvelles demandes d'inscription, Nico ou Ben doit les
valider. » Ses réponses : connexion par e-mail ; la Clé de Rune pour reprendre
un ancien nom ; seuls Nico et Ben valident ; la base fermée aux comptes non
validés ; « mot de passe oublié » par e-mail ; le mot de passe des Paramètres
inchangé.

- LE COMPTE, C'EST FIREBASE AUTH (comptes.js, nouveau). L'e-mail et le mot de
  passe ne passent jamais par nos documents. La session reste sur l'appareil :
  une mise à jour (un rechargement) ne la touche pas, on n'a plus rien à taper.
  (Safari efface les données d'un site non ouvert depuis 7 jours, sauf s'il
  est ajouté à l'écran d'accueil.)
- L'ÉCRAN DE CONNEXION remplace la liste des noms à toucher (que n'importe qui
  pouvait toucher à la place d'un autre) : « PRÉSENTE-TOI, VOYAGEUR », une
  carte de parchemin à deux onglets — Se connecter (e-mail, mot de passe,
  « Mot de passe oublié ? ») et Créer un compte (e-mail, nom d'utilisateur,
  mot de passe deux fois). Un compte déjà reconnu sur l'appareil est salué
  (« BIENVENUE, NICO ») et passe au menu. Les erreurs sont dites en français.
- LES ANCIENS JOUEURS : un compte qui prend le nom Nico, Ben ou Adrien voit
  paraître la Clé de Rune (« Tu reprends Nico et ses personnages ») ; avec la
  bonne, il reprend P_01, P_02 ou P_03 — et leurs personnages — et il est
  validé d'emblée. Nico et Ben sont administrateurs. Un nom ne sert qu'une
  fois (Noms_Utilisateurs) : « Nico a déjà été repris par un compte ».
- LES NOUVEAUX : leur demande attend (« Nico ou Ben doit l'accepter : cette
  page s'ouvrira d'elle-même »). Sur le menu de Nico et de Ben, « Demandes
  d'inscription » et une pastille rouge ; Accepter donne le numéro suivant
  (P_04…, en transaction : jamais deux fois le même) et la page du nouveau
  s'ouvre toute seule ; Refuser (confirmé) le lui dit.
- LE MENU : en haut à gauche, « ⚜ Nico », Mon compte (nom, e-mail, rôle,
  changer de mot de passe — l'actuel d'abord), Se déconnecter (la session
  s'en va, la page repart de zéro).
- LA PORTE DU JOUEUR (porte_joueur.js, nouveau, avant tout module) : tout ce
  que le démarrage lisait dans la base — la date en jeu, les parties, les
  effets, les lieux et les factions (app.js), les réglages et la table des
  rencontres des monstres (monstres.js), les régions (regions_carte.js), et
  les effets du préchargement — attend qu'un compte VALIDÉ soit reconnu. La
  porte ne s'ouvre que sur un compte que la base a ENREGISTRÉ (et non sur la
  copie locale qu'en montre Firestore juste après une inscription : ouverte
  sur celle-là, elle lançait tous les écouteurs une fraction de seconde trop
  tôt, et les règles les refusaient — trouvé par le banc à l'émulateur).
  Seul comptes.js écrit désormais ID_JOUEUR_COURANT : le reste du jeu le lit
  comme avant.
- LES RÈGLES (firestore.rules) : le jeu entier n'est lisible et modifiable que
  par un compte validé ; un compte en attente ne lit que le sien ; seuls Nico
  et Ben valident ; la Clé de Rune est comparée côté serveur, sans que le
  navigateur puisse la lire ; personne ne se valide ni ne se fait admin
  lui-même. ELLES SONT À COLLER DANS LA CONSOLE (Firestore Database > Règles)
  quand Nico, Ben et Adrien auront leur compte. Avant, la base reste ouverte
  comme hier, et le jeu marche pareil (la page vérifie alors elle-même la
  Clé de Rune, avant de créer le compte).
- LES BANCS : un faux Firebase sans Auth (pas de getApp, ou BANC_IVALIS, que
  firestore_partage.mjs déclare) est reconnu : la porte s'ouvre, la page se
  comporte comme pour un compte validé, celui que le banc a posé.

corrections_v259.mjs (dans la suite) : la porte (fermée, ouverte dans
l'ordre, une erreur isolée, rien deux fois) ; la page d'un banc (porte
ouverte, joueur gardé, plus de liste des noms ni d'écoute des Joueurs,
« BIENVENUE » puis le menu, les noms, les erreurs, les anciens) ; la page SANS
compte, qui ne lit RIEN dans la base, préchargement compris — puis lit les
huit choses du démarrage dès que la porte s'ouvre ; le menu et ses fenêtres ;
les règles et le code qui disent la même chose. Il mord sur l'ancien code
(23 échecs).

_comptes_emulateur.mjs (HORS suite : il lui faut l'émulateur Firebase, voir
son en-tête) : les règles (29 cas : sans compte, la reprise de Nico, Ben,
Adrien, une demande, la validation, ce qui doit être refusé), puis le jeu de
bout en bout, avec les vrais modules Firebase et quatre appareils : la
mauvaise Clé, la bonne, la session après un rechargement, la demande de
Gaston acceptée par Nico et sa page qui s'ouvre d'elle-même, Hugo refusé,
Nico déjà repris, le mauvais mot de passe, le changement de mot de passe,
l'oubli (l'e-mail part), la déconnexion — 71 contrôles. Et avec
REGLES_OUVERTES=1, la période de transition (la base encore ouverte) : tout
pareil, la Clé de Rune vérifiée par la page.

## v260 — Distorsion brute, résistances au lieu d'immunités, l'Engagement, les pools des créatures, la couleur des chiffres

Nico, en une liste : la Distorsion mentale en dégâts bruts, sans esquive ni
parade (et plus de choix d'état) ; l'étalement sans critique ; les zombies
3 tours, à 2 cases dès le niveau 1 ; les pools des créatures de soutien et des
mages (60/20/20), les combattants, tanks et tireurs seulement physiques ; la
couleur des chiffres par type ; les immunités des classes, des peuples et des
créatures remplacées par une résistance de 25 % sur tous les états ; un effet
« Engagé » avec ses flèches ; −15 % au tir de loin quand on est engagé, et le
−30 % au contact seulement si on est engagé ; un engageur étourdi ou confus
n'engage plus. Ses réponses : les peuples aussi ; « résister au brûler =
−25 % de chance d'être brûlé ET −15 % de dégâts des sorts de Feu, −15 % aussi
pour les autres » ; une attaque esquivée ou parée engage quand même.

- LA DISTORSION MENTALE (moteur_pur.js, moteur_effets.js) : `distorsion` +
  `brut` sur l'attaque. Ni armure, ni esquive, ni parade : le jet de défense
  de la carte la saute, la cible la prend entière (l'anti-magie non plus ne
  l'arrête pas). La popup des états du charisme disparaît de la Forge
  (competences.js) et de la LIA (lia_forge.js : plus d'`etat_mental`) ; une
  technique d'avant qui en porte un n'en tient plus compte. Grimoire à jour.
- L'ÉTALEMENT NE CRITIQUE PAS : une carte toute en étalement (dégâts ou soins)
  ne tire jamais le critique (carteToutEtalee, cerveau_combat.js) ; et dans
  une carte mixte, la part étalée n'est jamais doublée (chaineDeDegats, soins).
- LES ZOMBIES (combat_etat.js, app.js, classes.js) : 3 tours au lieu de 4 ;
  le rayon de 2 cases passe au niveau 1 (rayonZombies sur le palier 1 seul,
  puisque les atouts s'additionnent), le niveau 10 garde le sursis.
- LES CRÉATURES (monstres_competences.js) :
  · une VOIE tirée à la fabrication, écrite sur la créature (Voie_Magique) :
    combattant, tank et tireur → « physique » : ni Attaque Magique, ni
    Distorsion, ni Brûlé/Électrifié/Glacé ; les mages → 60 % intelligence
    (Attaque Magique, jamais de Distorsion), 20 % charisme (Distorsion, jamais
    d'Attaque Magique, les états du charisme en tête), 20 % mixte (une carte
    sur deux) — PART_VOIES_MAGES, réglable ;
  · LE SOUTIEN : un patron « defense » (Bouclier, Contre ou Absorption, parfois
    deux), un « faible » (petite attaque, dans la tranche la moins chère), deux
    « soutien » (un vrai Soin, souvent avec une Purification), un
    « soutienZone » (soin de zone), un « etat ».
- LA COULEUR DES CHIFFRES (pont_combat.js) : rouge physique, bleu magique,
  blanc Distorsion mentale, vert clair pour les soins. Chaque étape de dégâts
  porte sa `nature` (natureDuCoup) : une carte qui mêle plusieurs types sort
  un chiffre par catégorie, chacun dans sa couleur. Les tics d'étalement
  gardent la nature de la carte d'origine.
- LES RÉSISTANCES (moteur_pur.js, app.js, monstres.js) : plus aucune
  immunité. Résister à un état retire 25 points à sa chance (chanceFaceA) —
  dans le dé de la carte, des zones, de la Lumière, d'Appel, du Charme, du Tir
  précis, de la Résonance ; même un « à coup sûr » (critique) passe à 75 %.
  Un jet sauvé par la seule résistance le dit : « 🛡️ Brûlé résisté ».
  Résister au Brûlé, à l'Électrifié ou au Glacé retire aussi 15 % des sorts
  de l'élément (×résistés ÷ éléments du sort). Peuples (Ankylar, Ondari,
  Éthéré), Vampire (le gel) : `resistances` au lieu d'`immunites` (un ancien
  champ est relu comme résistance). Les créatures : 1 (Normal), 2 (Élite),
  3 (Boss) tirées parmi TOUS les états (ETATS_RESISTIBLES : Provocation,
  Saignement, Empoisonnement… compris) — Resistances_Etats ; une créature
  d'avant garde ses Resistances_Elementaires, une plus ancienne les reçoit de
  son identifiant. L'encart du tour les montre ; la fiche écrit « Résiste
  (−25 % de chance) : … (−15 % des sorts de …) ».
- L'ENGAGEMENT (moteur_pur.js, combat.js, style.css, moteur_effets.js) :
  toute attaque AU CONTACT d'un ennemi (pas un tir, pas un soin, morsure de
  zombie comprise) pose « Engagé » sur sa cible pour la manche, avec QUI
  l'engage (`par`) — même esquivée ou parée. Un engageur à terre, étourdi ou
  confus n'engage plus, tant qu'il l'est. Un tireur engagé perd 30 % sur une
  cible au contact, 15 % sur une cible éloignée ; non engagé, rien (le Sorcier
  n'a jamais de malus). Le ciblage affiche « -30% Dégâts » / « -15% Dégâts »
  sur chaque cible. Un pion sélectionné montre ses engagements : des flèches
  courbes rouges semi-transparentes, une lueur et un flux, de chaque engageur
  vers lui (#svg-engagements).

corrections_v260.mjs (dans la suite), sur le vrai moteur et le vrai
générateur : la Distorsion brute (à travers 50 % de défense et 100 %
d'esquive), sans popup ni état ; l'étalement jamais doublé ; les zombies
(3 tours, 2 cases au niveau 1) ; les pools (aucune magie chez les physiques,
les trois voies des mages, le soutien et sa défense, sa petite attaque, ses
soins) ; les couleurs et les chiffres dissociés ; les résistances (peuples,
Vampire, créatures, tous les états, le −15 %, le critique à 75 %, les zones,
les techniques) ; l'engagement (posé, même esquivé, levé par l'Étourdi et la
Confusion, tombé en fin de manche, −30/−15 %, seulement engagé, le Sorcier) ;
les versions. Il mord sur l'ancien code (68 échecs).

Les anciens bancs qui vérifiaient les règles d'avant (immunités, −20 %,
−30 % sans engagement, choix d'état de la Distorsion, rayon des zombies au
niveau 10, 4 tours, critique d'un étalement) ont été remis aux règles v260 :
atouts_races_cerveau, bonus_race_classe, chasseur_de_mages, corrections_v233,
v239, v240, v251, v258, cout_et_tir, deux_attaques_magiques,
elements_magiques, etat_combat, hoplite, moteur_pur, necromancien, pisteur,
profanateur, sorcier, tenebres_brut, tir_monstre_contact, traction_repartie,
vampire, zones_cerveau.

## v261 — Les cases d'apparition des ennemis (pinceau SPAWN)

Nico : « dans les paramètres de combat, à côté des dessins de murs etc., fais
moi un bouton pour générer des hexagones de spawn ennemis. »

- LE BOUTON (index.html, style.css) : un quatrième losange, « SPAWN ☠ », juste
  après GOMME, MURS et DIFFICILE dans la barre des paramètres de combat.
  Allumé, il rougeoie. Les quatre losanges ont été un peu resserrés : la
  barre tient toujours sur la largeur d'un iPad (1194 px), « Fermer » compris.
- LE PINCEAU (combat.js) : il se manie comme les murs — un appui sur une case
  vide peint toutes les cases que le geste traverse (souris ou doigt), un
  appui sur une case déjà peinte les efface. Un seul pinceau en main à la
  fois : prendre SPAWN repose les autres, et chacun enregistre sa couche en
  se reposant (basculerPinceauVTT, partagé par les quatre). Reposé, SPAWN
  écrit Tuiles_Spawn_Ennemis dans Combat_VTT (en fusion, comme les murs) ;
  tous les postes la reçoivent par l'écoute du terrain — le cerveau, qui fait
  entrer les renforts, compris. Fermer le combat sans reposer le pinceau
  revient à la couche enregistrée. Les cases peintes survivent à
  « Réinitialiser le Combat », comme les murs : elles font partie de la carte.
- À L'ÉCRAN (Plateau.js) : pinceau SPAWN en main seulement, chaque case est
  rouge sang avec une tête de mort ☠ au centre. Au repos, et sous l'œil d'or
  des joueurs, elles restent invisibles : c'est une affaire de MJ.
- OÙ ENTRENT LES CRÉATURES (combat.js caseApparitionEnnemi, monstres.js) :
  une créature de la rencontre, un renfort, un ennemi déployé par le bouton
  PIONS entre sur une case peinte LIBRE, tirée au sort. Toutes prises, elle
  déborde sur une case libre voisine de l'une d'elles. Un mur ou une gomme
  peints par-dessus retirent la case. Sans aucune case peinte, rien ne
  change : autour du repère des ennemis, comme avant.
- LA DEMANDE DES REPÈRES : avec des cases peintes, le repère des ennemis est
  déjà connu (le cœur des cases) — la demande du début de combat ne réclame
  plus que celui des héros, en un seul clic, et seul Spawn_Allies s'écrit.
  Sans case peinte, elle demande les deux, comme avant.

corrections_v261.mjs (dans la suite), sur la vraie page : le bouton et sa
place ; un seul pinceau en main (et les couches reposées qui s'enregistrent) ;
peindre et effacer à la souris ; l'écriture dans Combat_VTT ; le rouge et la
tête de mort, pinceau en main seulement (ni au repos, ni sous l'œil d'or, ni
avec le pinceau des murs) ; l'écoute d'un autre poste, le pinceau en main
qui n'est pas écrasé, la fermeture sans valider ; les créatures sur les cases
(300 tirages, la dernière libre, le débordement, le mur par-dessus, le cœur
des cases, l'ancien comportement sans case), la vraie pose de monstres.js,
un vrai renfort, le bouton PIONS ; la demande des repères avec et sans
cases ; les versions. Il mord sur l'ancien code (35 échecs).

## v262 — Petits, Normaux, Boss ; le Leader ; les apparitions

Nico : « On va refondre les types de monstres : Petits, normaux, boss » ; le
statut « Leader » ; « dans le bouton qui réinitialise et demande le type de
difficulté de rencontre, il n'y a plus de difficulté : demande apparition 1,
2, 3, 4 ou aléatoire » ; les règles de chaque apparition et de leurs
archetypes ; « mets à jour le tableau dans Paramètres > Monstres et enlève les
lignes Élite » ; les bonus du leader, réglables.

- LES STATURES (monstres.js) : Petit, Normal, Boss. Le bestiaire ne s'amorce
  plus en Élite, et les anciennes lignes Élite restées en base ne s'affichent
  ni ne se tirent plus. La triche et la marche par stature n'ont plus que trois
  colonnes (le noyau garde le chiffre Élite pour une créature d'avant).
- LA PISTE D'INITIATIVE (combat.js) : le rond d'un Petit est blanc, celui d'un
  Normal or, celui d'un Boss rouge. Un leader porte en plus un liseré rouge
  autour de sa couleur (un anneau d'ombre : le rond garde sa taille).
- LE LEADER : un Petit ou un Normal, jamais un Boss. Son pion porte une aura
  rouge qui respire et dont les éclats scintillent en tournant (style.css,
  .aura-leader), sous son image. Au combat : +15 % de dégâts et de soins (en
  plus de la triche de sa stature, bonusMonstreDe), +15 points de chance à
  chaque état que sa carte peut poser (chanceEtatDe — 30 % deviennent 45 %),
  +15 points de défense physique et magique (20 % deviennent 35 %) et +15 PV,
  posés sur sa fiche à sa création (champsLeader). Les quatre chiffres se
  règlent dans Paramètres > Monstres, encart « 👑 Leader », sous la triche :
  ils s'écrivent dans Monstres_Modeles/_REGLAGES (champ Leader) et valent tout
  de suite sur chaque poste — les PV et défenses pour le prochain leader posé.
- LES APPARITIONS (monstres.js, APPARITIONS ; la fenêtre 💀) : Apparition 1, 2,
  3, 4 et plus, ou Aléatoire (choisi d'office). Le nombre est celui des
  ennemis engagés au départ, dans le récit.
  · 1 — 40 % : un Normal leader, et au bout de 1 tour (manche 2) quatre Petits,
    dont un soutien. 60 % : un Normal qui, mis KO, se relève en leader (tous
    ses PV et toute son énergie, +15 PV et +15 de défenses, ses états effacés)
    et appelle 1 Normal + 2 Petits, ou 3 Petits, ou 2 Normaux + 1 Petit (un
    soutien au plus). Le premier est toujours un tank, un combattant (DPS CAC)
    ou un mage au contact (DPS MAGE CAC).
  · 2 — 2 Normaux ou 1 Normal + 1 Petit : un tank et une créature au hasard,
    pas un soutien. Au bout de 2 tours (manche 3) : 1N + 2P, 3P ou 2N + 1P, un
    soutien au plus. Un leader parmi toutes, renforts compris.
  · 3 — 3N, 1N + 2P, 2N + 1P ou 4P, un soutien au plus, un leader parmi elles.
    Au bout de 4 tours (manche 5) : 1N + 1P, 3P ou 2N, un soutien au plus.
  · 4 et plus — 4N, 3N + 1P, 2N + 2P ou 5P, un soutien au plus, un leader.
  Tout le départ entre (plus de limite « joueurs + 1 »), sur les cases
  d'apparition peintes, au hasard ; toutes prises, sur une case libre au
  contact de l'une d'elles. Toute la rencontre est nommée d'un seul appel,
  renforts compris. La partie retient Apparition_Rencontre (effacée à la
  réinitialisation) ; plus de difficulté : le butin tire sur la ligne Normale.
- LES RENFORTS À LEUR HEURE : chaque renfort de la réserve sait quand il entre
  (entreeManche) ou ce qui l'appelle (surReleve). Le poste qui tient le
  cerveau les fait entrer au début de leur manche (apparitionsDuTour,
  pont_combat.js ; regime_cerveau.js ; entrerRenfortsPrevus) — et si plus
  aucune créature ne tient debout avant, la vague suivante n'attend pas : elle
  entre à la manche qui vient. La relève en leader (combat_etat.js, tomber →
  releveLeader) n'est jamais une chute : la créature ne passe pas « à terre »
  entre le coup et la relève, son tueur reçoit ce qu'un KO rapporte, elle passe
  avant le zombie du Profanateur, et ne se relève qu'une fois. Le cerveau
  l'inscrit dans son document (enregistrerReleveLeader) et fait entrer ses
  renforts (entrerRenfortsDeReleve) — au début de la manche suivante, comme
  tout renfort. Une réserve d'avant la v262 (sans heure) entre toujours à la
  place d'un mort. La victoire attend la réserve ; la coupe de victoire de test
  la vide.
- PARAMÈTRES > OUTILS : le bouton « Rencontres par difficulté » devient
  « Apparitions » : la fenêtre montre, sans rien à remplir, ce que chaque
  apparition fait entrer, lu dans la même table que le tirage.

corrections_v262.mjs (dans la suite), en deux parties. Dans le noyau : le
leader au combat (dégâts, soins, chances, réglages) ; la relève pas à pas (le
rejeu jamais à terre, une seule fois, avant le zombie, sa mise en scène, sa
fiche) ; apparitionsDuTour ; LE VRAI CERVEAU sur un Firestore en mémoire (la
relève n'est pas une mort, elle s'inscrit et appelle ses renforts ; chaque
manche appelle les renforts prévus ; le terrain vidé le dit). Sur la vraie
page : les statures (bestiaire, tableau, réglages) ; l'encart du leader ; la
piste et l'aura ; 400 tirages par apparition, règle par règle ; la génération
(tout le départ, les cases peintes, le leader et ses bonus, la réserve et ses
heures, les noms) ; les renforts à leur heure, le terrain vidé, la relève,
la réserve d'avant, la victoire ; la fenêtre 💀 et celle des apparitions ; les
versions. Il mord sur l'ancien code (96 échecs).

Les anciens bancs remis aux règles v262 : corrections_v252, v253 (la table par
difficulté a cédé la place aux apparitions), v255, v259 (la table des
rencontres n'est plus écoutée), v260 et v261 (versions au moins),
piste_initiative (les couleurs), renforts (il monte une réserve d'avant pour
garder vivante l'entrée à la place d'un mort), campagne_complete (trois
apparitions, la ligne Normale du butin, les renforts appelés comme le ferait
le cerveau).

## v263 — Les repères à chaque combat ; le niveau du groupe ; la triche et les résistances qui le suivent ; l'encart en symboles

Nico : « Quand on réinitialise un combat, on choisit encore les spawn joueur et
ennemi qui arrivent en premier sur la map. Ensuite les renforts viendront par
les hexagones spawn » ; « le niveau du groupe, quelque part, qui se met à jour
dès un changement de niveau, un départ ou une arrivée, car il va être lu par
plusieurs choses — le niveau du personnage le plus fort » ; les résistances
des monstres selon ce niveau ; la triche des monstres selon ce niveau,
réglable dans le panneau Monstres ; les dégâts de distorsion en violet clair ;
l'encart de la compétence jouée en symboles.

- LES REPÈRES (combat.js) : pointApparition ne lit plus que le repère posé —
  plus de « cœur des cases peintes » à sa place. Une réinitialisation efface
  les deux repères ; la demande du début de combat les redemande donc tous les
  deux, héros puis ennemis, cases peintes ou non. LE DÉPART (la rencontre de
  la fenêtre 💀, le bouton PIONS) entre autour du repère des ennemis
  (casePremiereArriveeEnnemi ; poserMonstreSurTerrain avec premiereArrivee) ;
  LES RENFORTS entrent par les cases peintes (caseApparitionEnnemi, comme en
  v261). Une partie sans repère (d'avant) pose son départ sur les cases
  peintes, faute de mieux.
- LE NIVEAU DU GROUPE (monstres.js) : window.NIVEAU_GROUPE, le niveau du héros
  le plus fort (window.NIVEAU_GROUPE_HEROS) parmi ceux de la partie — ni
  créature, ni illusion, ni héros mis de côté. Recalculé à chaque recomposition
  des combattants (une fiche reçue, un héros qui monte, arrive ou part) ;
  chaque changement s'annonce par l'événement « niveau-groupe » et règle tout
  de suite la triche. window.niveauDuGroupe(persos) le calcule pour qui veut.
  Il s'affiche dans la fenêtre 💀 et dans l'encart de la triche : « Niveau du
  groupe : 3 (Aldric) — créatures +10 % de dégâts et de soins, +10 PV ».
- LA TRICHE SELON LE NIVEAU : du niveau 1 à 4, 7 + 1 × niveau ; à partir du 5,
  5 + 2 × niveau (8, 9, 10, 11, puis 15, 17, 19, 21, 23, 25). Ce chiffre est le
  % de dégâts et de soins en plus pour TOUTES les statures (il remplace la
  triche par stature de la v255 : reglerBonusMonstres reçoit le même % pour
  chacune), et autant de PV en plus, posés à la création de la créature (et
  sous les +15 PV d'un leader). Paramètres > Monstres : la ligne « Dégâts et
  soins en plus » du tableau des statures est partie (le bloc s'appelle
  « Déplacement des créatures ») ; un encart « Triche selon le niveau du
  groupe » porte les quatre chiffres (base et pente de chaque tranche, bornés)
  et la table des dix niveaux, celui du groupe surligné. Ils s'écrivent dans
  Monstres_Modeles/_REGLAGES, champ Triche_Niveau (Base_1_4, Par_Niveau_1_4,
  Base_5_10, Par_Niveau_5_10), et valent tout de suite sur chaque poste.
  L'ancien Bonus_Degats_Pct n'est plus relu.
- LES RÉSISTANCES DES CRÉATURES (app.js, RESISTANCES_SELON_NIVEAU ;
  nbResistancesCreature) : niveaux 1 à 4 : Petit 0, Normal 1, leader ou Boss 2 ;
  5 à 8 : 1, 1, 3 ; 9 et plus : 1, 2, 4 (une Élite d'avant compte comme un
  chef). Tirées à la création, au niveau du moment. Celle qui se relèvera en
  leader (Apparition 1) tire aussi celles de son futur rang
  (Resistances_En_Leader : les siennes, plus les suivantes) ; la relève
  (releverEnLeader, combat_etat.js) les lui donne, et le cerveau les écrit sur
  sa fiche (enregistrerReleveLeader → Resistances_Etats).
- LES CHIFFRES QUI S'ENVOLENT (pont_combat.js, COULEURS_CHIFFRE, offerte sur
  window.pontCombat) : la Distorsion mentale en violet clair (#c9a2ff), les
  dégâts magiques en bleu ciel (#7fd0ff) ; rouge pour le physique, vert clair
  pour les soins, comme avant.
- L'ENCART DE LA COMPÉTENCE JOUÉE (combat.js, ligneEffetsCarte) : un montant
  de dégâts ou de soin n'a plus de texte, mais un symbole et son chiffre, de la
  couleur de son chiffre qui s'envole (la même palette) — une explosion rouge
  (physique), une baguette bleu ciel (magique), une tête violet clair qui
  ondule (Distorsion mentale), une croix verte (soin). Le nom de l'effet passe
  dans la bulle (title). Un étalement n'a plus sa ligne : « (Sur 2 Tours) »
  s'écrit sur le montant étalé (sur tous, s'il est posé sur une Distance ou une
  Zone, comme dans le moteur). La surpuissance d'une technique de héros
  s'écrit en or, juste à côté de chaque montant (v264 : le mot seul, et le
  montant la compte déjà, voir plus bas). Les états gardent
  leur ligne, sans pourcentage, comme avant ; un bouclier, une purification,
  un Contre aussi (ce ne sont pas des montants).
- LA DISTANCE, EN HAUT À DROITE (#voile-tour-distance ; distanceEncartCarte) :
  une petite cible et le nombre, en blanc, sur la ligne du nom de la technique.
  La même portée que la carte en grand (distanceAAfficher), sinon celle
  qu'écrit la carte ; rien pour une technique de contact. Sa place se règle
  dans hud_disposition.js (REGLAGES_HUD.encartDistance : bord droit, hauteur,
  taille, écart) ; le nom de la technique s'arrête avant elle et rétrécit s'il
  est trop long.

corrections_v263.mjs (dans la suite), en deux parties. Dans le noyau : les
couleurs des chiffres ; la triche du niveau, la même pour toutes les statures ;
la relève en leader qui emporte ses résistances (et le rejeu). Sur la vraie
page : le niveau du groupe (le plus fort, à jour à chaque montée, départ,
arrivée, ni créature ni illusion ni héros écarté, annoncé, affiché) ; la
triche (le calcul, le moteur, les PV) ; son encart (champs, table, surlignage,
saisie bornée, écriture, autre poste) ; les résistances (la grille, à la
création, la relève) ; les repères redemandés, le départ autour du repère, les
renforts par les cases peintes, le bouton PIONS ; l'encart en symboles
(montants, couleurs, une seule palette, étalement, surpuissance, états) ; la
distance en haut à droite ; les versions. Il mord sur l'ancien code (79 échecs).

Les anciens bancs remis aux règles v263 : corrections_v252 et v255 (la triche
a quitté le tableau des statures pour l'encart du niveau du groupe), v260 (les
nouvelles couleurs ; le tirage des résistances passe par une variable), v261
(plus de cœur des cases ; le bouton PIONS et la demande des repères), v262 (la
triche du niveau 1, 8 %, sous le leader et ses PV), elements_magiques (le
nombre de résistances suit le niveau), cout_et_tir et fenetre_tour (la
distance en haut à droite, les montants en symboles).

## v264 — L'encart dit le montant qui tombera

Nico, sur l'encart de la compétence jouée : « la triche et la surpuissance
doivent être prises en compte directement. Et la surpuissance, tu indiques
juste "surpuissance", pas le calcul. »

- LE MONTANT AFFICHÉ (combat.js, ligneEffetsCarte → montantReel) est celui
  que le moteur fera tomber, avant les défenses de la cible : pour un héros,
  la valeur de la carte multipliée par sa surpuissance (×1,25 dès 70 de
  fatigue, ×1,35 dès 100, arrondie à l'unité comme dans moteur_effets.js) ;
  pour une créature, sa triche selon le niveau du groupe, leader compris (la
  même fonction que le moteur, bonusMonstreDe), arrondie à l'unité. Un zombie
  ou un compagnon (sans stature) garde le chiffre de sa carte.
- LA SURPUISSANCE se dit d'un mot, « Surpuissance », en or à côté du montant :
  plus de « ×1,25 ». Une créature n'en a jamais.

corrections_v264.mjs (dans la suite), sur la vraie page : un héros à 80, 100
et 30 de fatigue (les montants comparés au calcul du moteur, le mot, plus de
« × ») ; une créature au niveau 1 et 5 du groupe, un leader, un zombie (les
montants comparés à appliquerBonusMonstre) ; les versions. Il mord sur
l'ancien code (9 échecs). corrections_v263 remis à cette règle (montants
surpuissance comprise, le mot au lieu de « ×1,25 »).

## v265 — L'aura du leader ; le nom des états ; le nom dans l'encart ; les zones physiques ; la Distorsion mentale

Nico : « Refais l'anneau rouge autour des tokens des leaders, plus organique et
joli, un peu plus discret, qui ondule doucement autour. Quand je zoome ou
dézoome, ça déplace ce cercle : corrige ça » ; « les symboles des états à
gauche du bouton fin de tour : en plus du nombre de tours restants, indique
aussi le nom de l'état quand on clique dessus » ; « déplace un peu vers la
droite le nom du personnage dans l'encart, pour qu'il n'empiète pas sur les
états » ; « pour l'animation d'une attaque légère ou lourde en zone, enlève les
zones rouges qui explosent au sol, ne garde que le coup sur chaque ennemi
touché » ; « refais l'animation de Distorsion mentale : des ondes psychiques
qui déforment l'image en dessous vers la cible, et à la réception la cible se
déforme un peu sur elle-même avant de redevenir normale ».

- L'AURA DU LEADER (combat.js, auraLeader ; style.css) : un anneau rouge pâle,
  dessiné en SVG — un halo large, un trait moyen et un fil vif qui suivent une
  même forme ronde légèrement bosselée, et passent d'une forme à l'autre en
  boucle (il ondule sans tourner d'un bloc), plus un fil pointillé très pâle qui
  glisse lentement ; le tout respire à peine. LE DÉCALAGE AU ZOOM venait du
  centrage par translate(−50 %, −50 %) DANS une animation CSS de transform :
  Safari garde ce pourcentage calculé sur l'ancienne taille du pion pendant
  que l'animation tourne. Plus aucune animation de transform : la boîte se cale
  par ses bords (−30 %, 160 %), et tout ce qui bouge vit dans le SVG, en unités
  de son repère. Un pion redessiné reprend l'animation là où le temps en est
  (setCurrentTime), sans saut.
- LA BULLE D'UN ÉTAT (montrerDureeEtat) : le nom de l'état en or, ses tours
  restants dessous, deux secondes.
- LE NOM DANS L'ENCART : un peu plus à droite (REGLAGES_HUD.encartNom.x 2 au
  lieu de −5). Les rangées d'états en plus montent vers le portrait au lieu de
  descendre sur le nom (wrap-reverse, la boîte remonte de ce qui dépasse sa
  première rangée, --ligne-etats). Et si une icône touche encore le nom (la
  hauteur de l'image de la plaque en décide), il glisse juste à droite de la
  dernière (eviterEtatsNomEncart).
- LES ZONES PHYSIQUES (pont_combat.js) : la zone d'une attaque légère ou lourde
  n'explose plus au sol quand son geste du Studio a frappé chaque ennemi touché.
  Les sorts de zone gardent leurs cases qui flamboient ; un geste qui n'a pas pu
  se jouer (la ruée) aussi, pour que rien ne reste invisible.
- LA DISTORSION MENTALE (animations_catalogue.js, ondesPsychiques et
  tordreCible ; en jeu et dans le Studio) : trois ondes en arc roulent du lanceur
  vers la cible, un fil violet clair sur chaque crête. La carte (l'image de fond
  et la grille) est recopiée sur la bande dans un canevas posé SOUS les pions ;
  au passage de chaque onde, la copie est redessinée en fines couronnes, chacune
  légèrement agrandie ou rétrécie autour du lanceur : le sol gonfle puis se
  creuse comme sous une lentille, et redevient lui-même derrière (aucune lecture
  de pixels, aucun filtre sur tout le plateau). À l'arrivée, la cible se tord :
  son pion s'écrase et se penche dans un sens puis dans l'autre, et son image
  ondule (un filtre de turbulence sur l'image seule, le temps du coup) ; tout
  est rangé après.

corrections_v265.mjs (dans la suite) : dans le noyau, le pont (légère et lourde
en zone sans cases au sol, un sort de zone avec, un geste raté avec) ; sur la
vraie page, l'aura (SVG qui ondule, sans animation CSS ni transform, centrée à
×1, ×3, ×0,6, ×1,4, reprise du temps) ; la bulle d'un état (nom, tours, une
seule à la fois) ; le nom dans l'encart (place réglée, six états sur deux
rangées sans en toucher aucun, les rangées qui montent) ; la Distorsion (la
voix, trois ondes, le sol copié sous les pions, la cible qui se tord et ondule,
rien qui reste) ; les versions. Il mord sur l'ancien code (19 échecs).

Les anciens bancs remis aux règles v265 : corrections_v262 (l'aura ondule au
lieu de scintiller en tournant), encart_fige (le nom à 2 %), hud_heros (la
bulle porte le nom de l'état au-dessus des tours).

## v266 — La distance de l'encart plus grosse ; la fenêtre des Monstres qui tient dans l'écran

Nico : « l'icône de distance et son chiffre sur le visuel de la compétence qui
va être jouée : fais-les 1,5× plus gros » ; « sur iPad, la fenêtre Paramètres >
Monstres est tronquée, on ne voit pas le haut : fais-la tenir selon la taille
de la fenêtre ».

- LA DISTANCE (hud_disposition.js, REGLAGES_HUD.encartDistance) : 4,8 % de la
  largeur de la plaque au lieu de 3,2 % ; l'icône suit (0,95 em). Elle remonte
  d'un demi-point pour rester sur la ligne du nom de la technique, et le nom
  s'arrête plus tôt avant elle (écart 12 % au lieu de 8). LE NOM SE RÉAJUSTE
  (combat.js, rafraichirVoileTour) : jusqu'ici il ne rétrécissait que quand le
  titre changeait ; s'il avait été mesuré pendant que l'encart n'avait pas
  encore de taille, ou si la place qu'on lui laisse changeait (la distance
  plus grosse, un réglage), il passait sous la distance. Il se réajuste
  désormais aussi quand sa largeur permise change, et tant qu'il déborde.
- PARAMÈTRES > MONSTRES (style.css, index.html, monstres.js) : la fenêtre ne
  dépasse plus la hauteur de l'écran (--app-h moins 20 px) et défile dedans —
  au lieu d'un tableau qui défilait à 70 % de la hauteur dans une fenêtre
  centrée plus haute que l'écran, dont le haut (titre, Enregistrer, Retour)
  sortait par le haut sur iPad. L'en-tête de la fenêtre reste collé en haut
  pendant qu'on défile, et l'en-tête du tableau se colle juste dessous (sa
  hauteur mesurée à l'ouverture et au redimensionnement, calerEnteteMonstres).

corrections_v266.mjs (dans la suite) : sur la vraie page, la distance (réglage
1,5×, 4,8 % de la plaque à l'écran, l'icône qui suit ; un titre court à sa
taille pleine, un titre long qui rétrécit avant elle sur une ligne ; la place
du titre qui rétrécit puis revient, il suit) ; la fenêtre des Monstres en iPad
paysage (1180×820) et portrait (820×1180) : tout son haut et son bas à l'écran,
c'est elle qui défile, son en-tête reste en haut, celui du tableau se colle
dessous ; les versions. Il mord sur l'ancien code (14 échecs : le haut de la
fenêtre y est à −126 px en paysage).

## v267 — Vingt-trois demandes : le combat, le menu, les effets, les créatures

Nico : (21 demandes, puis 2 en cours de route — voir l'en-tête de
corrections_v267.mjs pour leurs mots exacts).

LE COMBAT
- LA CONSIGNE DU OK (combat.js, rafraichirVoileTour ; index.html
  #voile-tour-consigne) : « Touchez l'écran pour voir ce tour » se lit en haut,
  juste sous la piste, et le OK se pose dessous ; le bas de la plaque ne la
  répète plus (les autres messages y restent).
- LES RÉSISTANCES ET LES ÉTATS DE L'ENCART SE TOUCHENT (brancherBullesEncart,
  montrerBulleEncart) : le toucher s'arrête à l'icône — la fenêtre, dessous,
  lançait le tour — et une bulle dit « Résiste : Glacé » ou « Brûlé — 2 tours ».
- ENGAGÉ : plus aucun symbole (ETATS_SANS_SYMBOLE, etatsAffiches : pion, piste,
  encart, piste du héros ; les flèches restent). Frappé au contact, on est
  engagé à cette manche ET à la suivante (MANCHES_ENGAGE = 2, chaque agresseur
  garde sa manche, `depuis`). Quitter le contact de son agresseur DÉSENGAGE,
  pour de bon (desengagerLesEloignes au début de chaque carte, desengagerEloignes
  à chaque pas rejoué, combat_etat.js) ; engageursDe ne compte d'ailleurs que les
  agresseurs encore au contact.
- TRACTION MAGIQUE, ENGAGÉ (moteur_effets.js, contactInterditLaCible) : la
  cible qu'une Traction en tête va ramener se vise jusqu'à sa portée, même
  collé à un ennemi ; les trois chemins de ciblage (anneau, clic, mur) lisent
  cette seule règle.
- LES SYMBOLES D'ÉTAT EN LOSANGE (medaillonEtat : un cadre doré en losange, la
  couleur de l'état dedans ; les gouttes du pion, des petits carrés tournés).
  Les pastilles de résistance restent rondes : ce ne sont pas des états.
- LE CONTRE RENVOIE TOUJOURS AU MOINS 1 (chaineDeDegats) : 10 % d'un coup de 9,
  arrondis à l'inférieur, ne renvoyaient rien — d'où « l'ennemi ne prend pas
  les dégâts ».
- LES JAUGES DU PION SÉLECTIONNÉ PORTENT LEURS CHIFFRES (poserJaugesSelection :
  « 34/50 », « 80/120 »), un peu plus hautes pour qu'on les lise.
- LE COMBAT FINI VIDE LA CARTE (verifierNettoyageFinCombat, appelé à chaque
  notification de la partie) : une défaite 9 s après le grand « Défaite », une
  victoire 5 s après « Butin réparti » ; un seul poste réclame le nettoyage
  (Nettoyage_Fin_Combat, transaction) et lance reinitialiserCombat({ finDeCombat })
  — sans question, et sans effacer le butin réparti, qui se lit encore.

LES RENFORTS ET LES APPARITIONS
- LES RENFORTS ENTRENT À LA FIN DE LA MANCHE, APRÈS LA RÉGÉNÉRATION
  (regime_cerveau.js, accueillirLesRenfortsMaintenant) : posés quand la manche
  change, ils n'entraient dans le combat qu'à l'ouverture de la suivante, une
  fois les cartes choisies. Le cerveau les accueille maintenant tout de suite :
  leur « arrivée » s'écrit juste après la fin de manche, et se rejoue après la
  régénération. Ceux de la relève en leader attendent eux aussi la fin de la
  manche. Un renfort posé reste caché jusqu'à son arrivée (pionAttendSonEntree,
  10 s au plus).
- UNE À UNE, LA CAMÉRA SUR ELLES (animations_jeu.js, apparaitreAuCentre) : les
  créatures du déploiement et les renforts font la queue — la caméra glisse
  jusqu'à chacune (même zoom), elle entre, 2 s (PAUSE_APPARITION_MS), la
  suivante ; la file vide, la caméra revient sur le héros du poste. Les héros
  descendent toujours ensemble.

LES EFFETS
- RÈGLES IMPOSÉES AU GRIMOIRE (app.js, REGLES_EFFETS_IMPOSEES, appliquées par
  completerEffetsDeSecours et ajoutées au bouton de mise à jour du grimoire) :
  ÉLECTRIFIÉ 15 % par cran, 75 % au plus, plus de baisse d'initiative (combat.js
  et monstres_ia.js ne retirent plus 35 ; l'état ne fait plus que +20 % de
  dégâts magiques subis, et il dure ses tours) ; PURIFICATION 7 pts (35 de
  fatigue) et deux états retirés. Les cartes déjà forgées gardent la fatigue
  écrite à leur forge (re-forger la met à 35).
- L'ARCANE (ELEMENTS_MAGIQUES) : un quatrième élément de l'Attaque Magique,
  sans état offert ni état lié — donc sans résistance possible ; son geste
  (jeu-attaque-arcane : un sceau violet, une orbe, deux cercles runiques). La
  Forge, LIA et le générateur de créatures le connaissent.
- L'ÉTALEMENT D'UNE MÊME COMPÉTENCE NE SE CUMULE PAS (empilerEtalement,
  `sources`) : relancée, elle retire ce qui lui restait et repose ses parts — son
  temps repart ; une autre compétence s'ajoute comme avant ; deux coups étalés
  d'une même carte, au même lancer, s'additionnent. Les sources avancent avec
  les tics (avancerSourcesEtalement). Vérifié : un étalement ne critique jamais.
- LA SURPUISSANCE D'UN DOT SE JUGE APRÈS L'ÉTALEMENT (fatigueDeSurpuissance,
  SURPUISSANCE_APRES_ETALEMENT) : 70 et 100 doivent être atteints par la fatigue
  payée. Vérifié : une créature ne fait jamais de surpuissance.

LES CRÉATURES
- UN LEADER RAPPORTE 40 % D'XP DE PLUS (xpDeLaCreature).
- UN LEADER DANS 60 % DES COMBATS (tirerApparition, CHANCE_LEADER_COMBAT) :
  sans leader, l'Apparition 1 est toujours « le chef et sa meute » (une relève
  sans leader n'appellerait jamais ses renforts).
- PLUS DE CHANCE D'ÉTAT EN PLUS POUR LE LEADER : la colonne « 15 pts » est
  retirée des réglages et du combat (LEADER_DEFAUT, CHAMPS_LEADER, chanceEtatDe).

LE MENU
- LE NOM DU JOUEUR EST UN BOUTON (index.html, comptes.js basculerMenuCompte) :
  en haut à droite, à gauche de la croix, avec une petite flèche beige ; dessous,
  Mon compte, Autorisation de création (Nico et Ben, avec sa pastille) et
  Déconnexion ; un toucher ailleurs le referme.
- LA CARTE DU MONDE S'OUVRE MENU DROIT REPLIÉ (rangerMenuALArrivee, et au
  chargement).

corrections_v267.mjs (dans la suite) : dans le noyau, l'engagement (deux manches,
le second agresseur, le désengagement par un pas), le Contre, l'étalement
(non-cumul, autre compétence, même lancer, soin étalé, jamais de critique), le
leader ; LE VRAI CERVEAU sur un Firestore en mémoire : le renfort de la manche 2
est dans le combat avant les cartes, et le journal dit régénération → manche 2
→ arrivée ; sur la vraie page, les effets imposés et leur extraction
(Électrifié, Purification, Arcane, surpuissance du héros, du DOT, de la
créature), la Traction, Engagé et les losanges, la consigne du OK, les
résistances touchées, les jauges chiffrées, le menu du joueur, le menu replié,
l'XP et les 60 % du leader, ses trois réglages, le nettoyage de fin de combat,
le renfort caché, les apparitions une à une, le geste de l'Arcane, les
versions. Il mord sur l'ancien code (65 échecs, sans planter).

Les anciens bancs remis aux règles v267 : animations_en_jeu (la caméra avant le
renfort ; un son par créature au déploiement), corrections_v242 (l'Électrifié
dit « +20 % dégâts magiques »), corrections_v262 (plus de chance d'état du
leader, trois réglages, la relève appelle ses renforts à la fin de la manche,
les tirages de composition à 100 % de leader), corrections_v265 (le Glacé au
lieu de l'Engagé dans la piste), engagement_tombe (une seule règle,
contactInterditLaCible), etalement_tours (deux compétences se cumulent, la
même non), _comptes_emulateur (le menu du joueur s'ouvre avant ses boutons).

À SAVOIR POUR LES BANCS : depuis les comptes (v259), la base refuse les lectures
anonymes — `tirer_effets.mjs` ne peut plus régénérer `effets_reels.json`,
`gabarits_reels.json`, `persos_reels.json` (ignorés par git). Sans eux, 54 bancs
ne démarrent pas (ENOENT) ; ils tournent sur un poste qui a gardé ses copies.
studio_catalogue_1 (« la puce 8 amène la liste aux Classes ») échoue aussi
sans ces changements, dans ce conteneur : un défilement qui n'arrive pas au
bout en 900 ms.

## v268 — Le système d'apparition revu (le tableau de Nico), réglable ; poison, brûlure et saignement sous le bouclier

Nico : « Revoir le système d'apparition : je te donne le tableau mis à jour » ;
« dans Paramètres > Apparitions, fais en sorte que l'on puisse modifier les
valeurs du tour d'apparition des renforts, et qu'on puisse changer ou non les
compositions de monstres » ; « poison / brûlure / saignement infligent des
dégâts aux PV même si un bouclier est actif ; les DOT, c'est au bouclier ».

LE TABLEAU (apparitions.js, nouveau fichier, chargé avant monstres.js) :
APPARITIONS_DEFAUT, 5 / 5 / 3 / 5 cas, chacun sa chance. Un cas dit qui mène
(un Normal imposé, deux Normaux, tout le départ, « possible » au départ / parmi
les renforts / parmi tous — 60 %, CHANCE_LEADER_COMBAT —, personne, ou la
relève), son départ (compositions N/P, règle d'archetype : au contact, tanks,
à distance, sans soutien, ni tank ni soutien…, PV réduits, fuyards, ancre) et
ses vagues de renforts, chacune à son heure : un tour fixe, tous les N tours
(X fois, ou X à Y), chaque tour tant que l'ancre vit, à la relève, quand tous
sont morts — et ce qu'elle fait si le terrain se vide avant : elle avance, ou
elle ne vient plus (« ou que tous les monstres soient vaincus »).
Interprétations : « au tour 2 » = la manche 2, donc à la fin du tour 1 (v267) ;
« au bout de N tours » = la manche N+1 ; les deux murailles (2.3) : un Petit
tous les 2 tours, 5 fois, comme la horde (3.3) — tout se règle dans la fenêtre.

LES MÉCANIQUES NEUVES
- LES FUYARDS (Apparition 2, cas 2 et 4 ; ia_pure.js deciderFuite) : ils filent
  loin des héros (sans finir au contact, un peu à l'écart l'un de l'autre),
  puis tirent si leur carte porte et qu'il leur reste de l'énergie, sinon se
  reposent (le repos long, cerveau_combat.js). Ils se dérobent à 70 % des
  attaques d'opportunité (mouvement_pur.js). Ceux du cas 2 cessent de fuir au
  tour 8 (`jusqua`, fuyardActif) : la vague de l'Apparition 4 entre — sauf si
  tous ont été vaincus avant.
- L'ANCRE (Apparition 1, cas 5) : le tank du départ ; un Petit à chaque fin de
  tour tant qu'il vit (au plus 12), plus rien quand il tombe.
- LES CASES PIÉGÉES (Apparition 2, cas 4) : 25 % des cases libres, tirées à la
  génération (tirerCasesPiegees, ni sous un pion ni à côté), reprises par l'état
  du combat. Un héros qui y pose le pied (mouvement_pur.js declencherPiege)
  s'arrête, l'étape « piege » dit « ❗ Piège ! » (le grand « ! » jaillit), et le
  poste du cerveau fait surgir 2 Petits à −50 % de PV autour de la case
  (declencherPiegeApparition), qui entrent tout de suite dans le combat, en
  fumée (« Pouf ! », jeu-apparition-fumee). Une case ne sert qu'une fois.
- LES COHUES (Apparition 4, cas 3 à 5) : −25 / −40 / −50 % de PV au départ ;
  2 objets au hasard par joueur, pas d'étape de partage (« pas d'autres
  loots ») ; −10 / −20 / −30 % d'expérience (xpDeLaVictoire).
- « QUAND TOUS SONT MORTS » (Apparition 4, cas 2) : 4 Petits entrent quand le
  terrain se vide ; une créature qui meurt n'appelle plus cette vague.
- La rencontre écrit sur la partie ce que son cas change (Apparition_Cas,
  Apparition_Butin, Pieges_Apparition, Pieges_Renfort) ; la réinitialisation
  l'efface.

PARAMÈTRES > OUTILS > APPARITIONS SE RÈGLE : chaque chance, qui mène, chaque
composition (N et P, une composition s'ajoute ou se retire), chaque règle
d'archetype, chaque heure de renfort (tour, intervalle, nombre de fois,
maximum), les PV, les pièges (%, ce qui surgit, ses PV), le butin et l'XP des
cohues. Chaque changement s'écrit tout de suite (Monstres_Modeles/_REGLAGES,
champ Apparitions) et gagne les autres postes ; « Rétablir le tableau de Nico »
efface le réglage. La forme du tableau (les cas, leurs mécaniques) reste celle
de Nico : on en règle les valeurs (normaliserTableApparitions borne tout).

LE BOUCLIER (cerveau_combat.js, TICS_SOUS_LE_BOUCLIER) : l'Empoisonnement, la
Brûlure et le Saignement rongent la vie directement ; l'Étalement (et la
Ténèbres étalée) frappe le bouclier d'abord.

corrections_v268.mjs (dans la suite) : dans le noyau, le bouclier et les tics ;
le fuyard (s'éloigne, tire, se repose, 70 % de dérobade, fin de fuite au
tour 8) ; les cases piégées (le pas, l'arrêt, une seule fois, le rejeu, rien
pour une créature, l'état les reprend) ; le tableau tiré 6000 fois, cas par
cas (compositions, archetypes, heures, leaders, fuyards, pièges, cohues, les
chances, les 60 %), et son réglage ; la mise en scène (« ! », fumée) ; sur la
vraie page, la fenêtre qui se règle et s'écrit, les renforts à leur heure (en
avance, annulés, l'ancre, quand tous sont morts), la pose (PV, fuyard, ancre,
autour du piège), les pièges (25 %, loin des pions, deux Petits à −50 %), le
butin et l'XP des cohues ; les versions. Il mord sur l'ancien code (63 échecs).

Les anciens bancs remis aux règles v268 : corrections_v262 (le tableau de
Nico remplace le sien ; sa génération regarde l'escouade, le chef, la relève
et la patrouille, leader sûr ; la fenêtre se lit en champs), corrections_v267
(le leader « possible » à 60 %), cerveau_combat et tableaux_nico (la brûlure
et le poison passent sous le bouclier), campagne_complete (apparitions.js
chargé avant monstres.js).

## v269 — Le butin par monstre vaincu (tableau « Vierge 1 » de Nico)

UN MONSTRE VAINCU = UN OBJET DE SA CATÉGORIE (loot.js, composerButin). La
rareté se tire sur la ligne de sa stature, Petit ou Normal (un Boss lit la
ligne Normal), au niveau du groupe (objets.js, CHANCES_BUTIN_NIVEAU : 10
niveaux × Petit/Normal × Commun/Rare/Très rare/Épique, les chiffres de Nico ;
au-delà du 10, la ligne du 10). Chaque joueur reçoit 2 objets : 3 joueurs,
6 au moins. Moins de 6 créatures : des objets « au hasard » complètent (leur
ligne : Petit ou Normal à pile ou face). Plus de 6 : le surplus part
directement à la mise en commun (Butin.commun, qui ouvre la mise en commun
avant les objets laissés). Un leader, ou plusieurs, ajoute UN objet de plus à
la mise en commun, tiré sur la stature du plus grand (👑 « Bonus du leader »
sur sa carte). La cohue de l'Apparition 4 garde sa règle : 2 par joueur, ni
mise en commun ni bonus.

LA RÉSERVE TIRÉE D'AVANCE SUIT : au début du combat, preparerButinEnAvance
tire une « prévision » (une rareté par créature du plateau, le complément au
hasard, le bonus) et range dans la réserve des objets de ces raretés, que le
dessinateur illustre pendant le combat. À la victoire, chaque créature tombée
reçoit sa rareté prévue et l'objet de cette rareté dans la réserve ; une
créature sans prévision (renfort de la dernière seconde, pose à la main) tire
la sienne à ce moment-là, et ce qui manque à la réserve se tire à neuf (la
fouille le dessine). La mise en commun d'office est dessinée par le poste du
premier héros du butin.

corrections_v269.mjs (dans la suite) : les 80 cases du tableau ; le tirage
sur 20 000 jets ; la composition (minimum, hasard, surplus, un seul bonus de
la stature du plus grand, la prévision servie telle quelle, la cohue) ; la
prévision (complétée, stable, renforts, combat d'avant) ; la scène réelle à
3 héros et 9 créatures dont 2 leaders (10 objets en réserve, dessinés ;
2 chacun, 4 d'office ; le partage à 6) ; 4 Petits (4 + 2 au hasard) ; un
renfort sans prévision ; la cohue ; ce que la fenêtre annonce ; les versions.
Il mord sur l'ancien code (40 échecs).

## v270 — Réglage du butin, déblocages par niveau, jauges, étourdi, ±5 %, piste

PARAMÈTRES > OUTILS > BUTIN (loot.js, ouvrirTableButin) : les 80 cases du
tableau de Nico (10 niveaux × Petit/Normal × 4 raretés), le total de chaque
ligne (rouge s'il ne fait pas 100 : le tirage lit les lignes comme des
poids). Une case changée reste un brouillon ; « Mettre à jour » l'écrit
(Monstres_Modeles/_REGLAGES, champ Butin_Niveaux, en fusion — monstres.js,
enregistrerTableButin) et l'applique (objets.js, appliquerTableButin, que
appliquerReglagesMonstres rejoue sur chaque poste). « Rétablir le tableau de
Nico » efface le champ. normaliserTableButin borne chaque case de 0 à 100 ;
une ligne toute à zéro reprend celle de Nico.

LES DÉBLOCAGES (experience.js, talents.js) : niveau 1 la création du
personnage ; un talent aux niveaux 2, 4, 6, 8 et 10 (NIVEAUX_TALENT) ; une
compétence à créer aux niveaux 3, 5, 7 et 9, puis à chaque niveau après le 10
(competencesDeNiveau).

LES CHIFFRES DES JAUGES (combat.js, poserJaugesSelection ; style.css) : plus
de taille en pixels posée à la main. La barre est un conteneur
(container-type: size) ; le chiffre prend min(88 % de sa hauteur, 92 % de sa
largeur ÷ (0,58 × nombre de caractères)) : le plus grand possible dans la
barre, à tout zoom, sans déformation.

ÉTOURDI (moteur_pur.js, resoudreCarte ; cerveau_combat.js) : une technique
ratée ne laisse plus sa zone persistante, ni sa Peur, son bond ou son repli
(`ratee` rendu par resoudreCarte, traité comme une carte annulée, pour un
héros comme pour une créature) ; sa fatigue est payée (étape fatigue, avec
sa dépense).

L'APPARITION 4 (apparitions.js, loot.js) : plus de « pas de partage » — ni
dans le tableau, ni dans le menu, ni dans le butin (sansPartage disparu). Les
cohues gardent 2 objets par joueur et leur XP réduite ; leur surplus et le
bonus du leader vont à la mise en commun, comme partout.

±5 % (monstres.js, varierStatsMonstre, appelée par creerMonstreDepuisGabarit) :
PV, fatigue, résistances, esquive, parade, régénération, repos long,
initiative et critique tirent chacun leur écart entre −5 % et +5 %, arrondi à
l'unité, leader compris ; la créature entre au plein ; l'XP et le nombre
d'actions ne bougent pas ; les écarts restent sur la fiche (Variation_Stats).

LA PISTE D'INITIATIVE (combat.js, ECHELLE_PISTE_INITIATIVE = 2) : tout son
dessin grandit d'un bloc (transform: scale, ancré en haut au centre) ; la
largeur disponible se lit à cette échelle, donc elle se resserre et ne sort
jamais de l'écran.

corrections_v270.mjs (dans la suite) : l'étourdi dans le vrai cerveau
(ratée : ni zone, ni dégâts, fatigue payée ; réussie : zone et fatigue) ; sur
la vraie page, la fenêtre du butin (brouillon, écriture, tirage, autre poste,
bornes, Rétablir), les déblocages, les jauges à trois zooms, l'Apparition 4,
60 créatures à ±5 %, la piste ×2 (et à 14 combattants) ; les versions. Il
mord sur l'ancien code (40 échecs).

Les anciens bancs remis aux règles v270 : experience (la grille), talents
(niveaux pairs), corrections_v268 et corrections_v269 (la cohue garde la
mise en commun ; versions « ou plus »).

## v271 — L'aura du leader : le feu rouge de Nico

Nico, une image à l'appui : « pour les monstres leader, exactement cet effet
sous le token, en mouvement ». combat.js, auraLeader (même place, même nom
qu'en v265) dessine désormais, sous l'image du pion (z 1 contre 2), dans une
boîte deux fois grande comme lui (style.css, .aura-leader, calée par ses
bords à −50 %) :
  · trois nappes de langues de fumée rouge (dégradé du bord vers le bout,
    translucides), plus une nappe de filets sombres à crochet, qui tournent
    chacune à sa vitesse — deux dans un sens, une dans l'autre — À TRAVERS un
    champ de turbulence fixe (feTurbulence + feDisplacementMap) : les langues
    se tordent et se reforment en passant ; elles vont jusqu'à une fois et
    demie le rayon du pion, et un peu au-delà, plus pâles ;
  · un halo rouge qui respire ;
  · un anneau rouge vif collé au bord du médaillon (rayon 51 pour 50), en
    trois traits (un flou large, le rouge, un cœur presque blanc), et deux
    éclats de lumière, en haut et en bas, qui palpitent ;
  · 22 gouttelettes : 10 éparses qui scintillent, 12 qui s'échappent du bord
    et s'éteignent.
Toujours aucune animation CSS (le décalage au zoom de Safari, v265) : tout
bouge dans le SVG, dans son propre repère ; le dessin vient d'une graine fixe
(chaque leader a la même aura) ; un pion redessiné reprend où le temps en
est.

corrections_v271.mjs (dans la suite) : sur la vraie page, qui la porte (le
leader, pas un ordinaire, pas un zombie), sous l'image, ×2 ; la turbulence,
les nappes qui tournent dans les deux sens, le dégradé rouge, l'anneau, les
éclats, les gouttelettes ; aux pixels sur le plateau sombre, l'anneau, la
couronne de fumée, le bout des langues, rien au-delà de deux rayons ni autour
d'un monstre ordinaire, et la fumée qui change en 0,9 s ; centrée et ×2 à
quatre zooms ; les versions. Il mord sur l'ancien code (13 échecs).
corrections_v262 et corrections_v265 regardent maintenant ce mouvement-là
(les nappes qui tournent dans la turbulence) au lieu de l'anneau qui
ondulait.

## v272 — Les cartes régionales

cartes_regionales.js (nouveau module, chargé après regions_carte.js). Les
boîtes cliquables 1 à 13 de la carte du monde ouvrent chacune sa carte
régionale (ACTIONS_REGIONS) ; Volcanisse (4) et Arcaï (9), sans image encore,
annoncent « … — carte à venir ». Chacun pour soi (Nico) : ouvrir une carte ne
bouge que l'écran de celui qui clique.

L'ALLER (ouvrirCarteRegionale) : la carte du monde plonge vers le centre de la
boîte (×2,4) ; la traversée des nuages (jouerTraverseeNuages : des couches en
perspective, de plus en plus épaisses, et un voile qui couvre l'écran) ; au
cœur, l'écran couvert, la carte régionale prend la place ; les nuages se
dissipent et la carte arrive à ×1,12 pour revenir à ×1. LA BOUCLE : le cœur
se rejoue tant que `auCoeur` n'est pas tenu (ou qu'il reste des `boucles`) —
une seule boucle aujourd'hui, rejouée seulement si l'image n'est pas encore
chargée ; c'est la mécanique qui masquera le chargement des icônes. LE RETOUR
(fermerCarteRegionale, le bouton beige à flèche à gauche de celui qui rouvre
le menu) : la carte recule, les nuages, puis la carte du monde, encore plongée
sur la région, se dézoome jusqu'à son cadrage d'avant. Le menu se range à
l'arrivée.

LA VUE : calée sur la hauteur de l'écran (zoom = hauteur ÷ hauteur de
l'image), centrée, glisse en largeur sans jamais montrer de vide ; molette
(autour du pointeur) et deux doigts (autour de leur milieu) zooment, de la
hauteur de l'écran (jamais moins) à ×4.

LA BASE : Cartes_Regionales/{numéro} — Numero, Nom, Image, Description,
Titre {x, y, taille} (en fractions de l'image), Nuages {colonnes, lignes,
cases} (une grille de 240 colonnes, ses bits en base64). Nom et image ont
leur valeur par défaut dans le code (CARTES_REGIONALES_DEFAUT) ; la fiche
l'emporte. Un poste DEV crée les fiches qui manquent (jamais sur une lecture
tirée du cache). Les nuages valent pour toutes les parties.

LE DEV (popup du bouton rouge, qui montre sur une carte régionale ses outils
à elle) : le pinceau peint en rouge semi-transparent, la gomme efface (taille
réglable, en pixels d'écran) ; c'est provisoire jusqu'à « Valider les
nuages », qui écrit la grille et la change en nuages ; « Annuler la
peinture » revient à l'enregistré. LES NUAGES : un corps tiré de la grille
adoucie, au bord rongé de bourrelets (bruit fractal et sa valeur absolue),
éclairé d'en haut à gauche, beige foncé (ombre 112/93/66, 150/128/96, clair
204/186/152) ; deux corps qui se fondent lentement l'un dans l'autre (le
bord ondule) et deux textures (reflets, creux) qui dérivent par-dessus, à
trente images par seconde. LE TITRE : le nom de la carte dans l'or brossé et
la police du nom des combattants (#voile-tour-nom), accroché à la carte ;
« Édition du titre » : le glisser le déplace, le carré du coin haut droit le
grandit (vers le haut à droite) ou le rétrécit ; décocher l'enregistre.

corrections_v272.mjs (dans la suite) : sur la vraie page, avec des cartes
générées : les treize cartes et leurs boîtes ; Volcanisse à venir ; l'aller
mesuré image par image (plongée, couverture des nuages, carte posée sous les
nuages, ×1,12 → 1), le menu rangé, le bouton retour à sa place ; le cadrage
(hauteur, glissement, molette autour du pointeur, ×4 au plus, jamais sous la
hauteur, deux doigts) ; le pinceau, la gomme, l'annulation, la validation
(grille relue de la base), les nuages aux pixels (beige foncé, nulle part
ailleurs, en mouvement) ; le titre (police et or du nom de combattant,
déplacé, rétréci, agrandi, enregistré en sortant, relu, zoomé) ; le retour
mesuré (plongée puis dézoome jusqu'au cadrage d'avant) ; la réouverture ;
les versions. Il mord sur l'ancien code (14 échecs).

## v273 — Les villages des cartes régionales (MIA_VILLAGE)

lore_ivalis.js (nouveau, script simple) : le classeur LORE_IVALIS de Nico,
rangé par numéro de carte régionale ; Volcanisse et Arcaï ont leur fiche,
jointe aux régions qui les abritent ; l'Ordre d'Ivalis vaut partout.
loreDeLaRegion(n) rend le tout prêt pour un prompt.

villages_regionaux.js (nouveau module). EN DEV, sur une carte régionale, la
popup du bouton rouge a sa partie « Villages » : un nombre et « Générer les
villages » posent des pastilles carrées rouges semi-transparentes (8 % de la
hauteur), au hasard, hors des nuages validés, loin des bords et des autres
carrés ; on les glisse, le carré du coin haut droit règle leur taille.
« Créer ces villages » lance, village après village, sous un grand
« Patientez » (le nom du village en cours) :
  1. MIA_VILLAGE (Gemini) invente le village selon le lore de la région et
     les noms déjà posés : nom, description, sécurité, peuple, visuel (en
     anglais, pour le dessin) ;
  2. le carré est découpé dans l'image de la carte (chargée en CORS), agrandi
     à 1024 ;
  3. MIA_VILLAGE (OpenAI, images/edits, gpt-image-2, qualité « low ») dessine
     le village au centre, avec un masque qui lui laisse le cœur du carré
     (sans masque si le modèle le refuse) ;
  4. le calque ne garde que le centre du dessin, en fondu vers des bords
     entièrement transparents (la carte d'origine y reste intacte), ses
     couleurs accordées à la carte sur une couronne (gain par canal, borné
     0,8–1,25) ; deux fois la finesse de la carte, 256 à 1024 px ;
  5. Cloudinary (envoi signé, dossier Villages_Regions), puis le lieu dans
     Monde_Lieux : Nom_Du_Lieu, Description_Global, Niveau_De_Securite,
     Peuple_Dominant, Visuel_Village, Type_Lieu « Village », Carte_Regionale,
     Position_Region {x, y, taille}, URL_Calque_Region, URL_Cloudinary vide
     (pas d'image de lieu pour le RP), pas de Tuile_ID (rien sur la carte du
     monde).
Une panne n'arrête pas le lot (sa pastille reste à revalider) ; sans clé
(Gemini, OpenAI, Cloudinary), rien ne part et la popup dit ce qui manque.
EN JEU : les calques sont posés sur l'image, sous les nuages (un village sous
les nuages est caché, sans nom) ; le survol dit le nom (l'infobulle des lieux,
en étiquette compacte quand il n'y a pas d'image — app.js, v273). EN DEV, un
appui relâché sans bouger choisit un village : « Redessiner » (nouveau
dessin, même village) ou « Supprimer » (la fiche part ; le fichier Cloudinary
reste). La popup DEV ne dépasse plus la hauteur de l'écran (elle défile).

corrections_v273.mjs (dans la suite) : Gemini, OpenAI et Cloudinary sont de
faux serveurs qui enregistrent ce qu'on leur envoie. Le lore par région ; les
pastilles (nombre, taille, couleur, hors des nuages, sans chevauchement,
entières, glissées sans faire glisser la carte, agrandies, retirées) ; la
création (Patientez, deux villages, les fiches et leurs champs, la place, le
calque) ; ce qui part aux IA (le lore et les noms à Gemini ; à OpenAI la
retouche, le modèle, « low », 1024, le carré, le masque, la consigne) ; le
masque ; le calque (bords transparents, centre plein, couleurs accordées,
reposé à la place exacte) ; le survol et les nuages ; le choix, le redessin,
la suppression, la panne, les clés manquantes, la fermeture. Il mord sur
l'ancien code (14 échecs). corrections_v272 : la popup, plus haute, se
referme pendant qu'on manipule le titre.

## v274 — Les descriptifs RP des régions

descriptifs_regions.js (nouveau module). LA BASE : le descriptif RP d'une
région vit dans la fiche de sa carte, Cartes_Regionales/{numéro de la boîte},
champ Description (cartes_regionales.js : descriptifRegion,
enregistrerDescriptifRegion ; descriptifRPRegionPourMJ rend le texte, le nom
et le lore — ce que l'IA maître du jeu lira plus tard). Une boîte sans fiche
(au-delà des treize cartes) reçoit la sienne à son premier descriptif.

LE MODE (DEV, carte du monde) : le bouton « ✎ Éditer les descriptifs de
région » de la popup du bouton rouge. Activé : un contour rouge tout autour de
l'écran (fixe, z 29000, sans prendre le doigt) avec son étiquette ;
l'édition des boîtes est coupée (case décochée et grisée, « Nouvelle boîte »
et « Supprimer » grisés) ; toutes les régions prennent le clic et se
montrent au survol. Un clic sur une région ouvre son descriptif au lieu de sa
carte (regions_carte.js, surClicRegion) — même Volcanisse et Arcaï, qui n'ont
pas encore de carte. Réafficher les boîtes, re-cliquer le bouton ou éteindre
le DEV fait sortir du mode (et ferme la fenêtre).

LA FENÊTRE : pleine page, le titre de la région (l'or brossé des titres), une
grande zone de texte, un compte de mots, « ✕ » et « Fermer » (Échap aussi).
L'enregistrement est automatique 0,9 s après la dernière frappe, et à la
fermeture (rien ne se perd) ; un descriptif changé sur un autre poste arrive
dans la fenêtre, jamais par-dessus ce qu'on est en train d'écrire.

corrections_v274.mjs (dans la suite) : le bouton, le contour (couleur,
épaisseur, plein écran, transparent au doigt), l'exclusion des modes ; le clic
qui ouvre la fenêtre (titre, texte de la base, ni carte ni nuages, pleine
page, prête à écrire) ; la frappe (rien pendant, l'écriture en fusion après,
l'état, les mots), le maître du jeu, l'autre poste (et pas par-dessus la
frappe), la fermeture qui enregistre, la réouverture, Échap ; Volcanisse et
une boîte sans fiche ; la sortie (DEV éteint, bouton), la carte qui se rouvre
hors du mode ; les versions. Il mord sur l'ancien code (11 échecs).

## v275 — Le déplacement des PJ

L'ANCIEN VOYAGE EST RETIRÉ : la grille hexagonale (dessin, tuiles exclues,
distance), le fanion et son clic, la pop-up « Long Périple »
(Proposition_Voyage, executerVoyage, deplacerPionVers), MIA_CARTO qui
inventait un lieu à chaque arrivée (creerNouveauLieu, ia_master.js), et les
icônes de lieux sur la carte du monde (dessinerIconesCarte). Les fiches des
lieux restent en base (Monde_Lieux). corrections_v241 vise désormais une
cible posée sur la carte, plus le fanion.

LA POSITION (voyage_groupe.js, nouveau module) : Systeme_Parties/{partie}.
Position_Groupe { Region, x, y } — la boîte de la carte du monde, et la place
sur sa carte régionale (fractions de l'image). Sans position, le village du
Lieu_Actuel la donne ; sans rien, pas d'image (le DEV téléporte). Sur le
monde, l'image de Nico au centre de la boîte de la région ; sur la carte
régionale ouverte, le marqueur de Nico à sa place. Les deux tailles (DEV,
Carte_Monde/Groupe : Taille_Monde en pixels de carte, Taille_Region en part
de la hauteur de la carte) valent pour toutes les parties.

LE BOUTON VOYAGE : l'image de Nico, à gauche du bouton qui déplie le menu, la
même taille ; il se montre avec lui (menu rangé) ; le retour au monde passe
un cran plus à gauche. Il ouvre le mode voyage chez celui qui clique
(bandeau en haut ; Échap ou Annuler en sortent) :
  · MONDE : on touche une région → un pointillé rouge droit qui se dessine,
    une croix rouge à l'arrivée ; la région ne s'ouvre pas.
  · RÉGION (si le groupe est sur cette carte) : on touche un point du terrain
    praticable (hors terrain : « Terrain impraticable ») ou un village (sa
    place exacte). La route : la ligne droite déformée par des ondulations au
    hasard, nulles aux deux bouts, tirée jusqu'à rester sur le terrain.
    Une journée de marche = 45 % de la hauteur de la carte ; jours =
    max(1, ⌈longueur / 0,45 − 0,1⌉), en étapes égales.
« Valider » crée Voyage_Groupe (en transaction ; un seul voyage à la fois).

LE VOTE : votent les joueurs qui ont un héros actif (ni illusion, ni mort) et
celui qui propose (oui d'office ; seul, il part aussitôt). La boîte, en haut
à droite, chez tous : qui propose, où, les votes ; Partir / Refuser
(Annuler pour l'initiateur) ; « Forcer le départ (DEV) ». Un non efface le
voyage (Voyage_Annule : chacun lit qui a refusé). Chacun est amené sur la
carte du voyage (la carte régionale s'ouvre, ou on revient au monde),
centrée sur le trajet à gauche de la boîte.

LA MARCHE : le dernier oui passe en marche (Jour 1, Debut_Marche, durées),
vide Lieu_Actuel, avance Voyages_Effectues. Chaque poste joue la marche
(l'image glisse, se balance) ; le premier qui finit fait avancer le voyage
en transaction. Un voyage laissé en marche (tous partis) s'achève au retour
sans rejouer. MONDE : 3,5 à 9 s de route, aucun jour ; à l'arrivée, le
groupe apparaît sur le terrain de la région d'arrivée, à son BORD, du côté
d'où il vient (terrains_regionaux.js, pointArriveeRegion : un rayon du cœur
du terrain vers la région quittée ; sans terrain, le bord de la carte rentré
de 6 %). RÉGION : « JOUR k » en grand à chaque départ ; à la fin d'une étape,
la nuit : le camp (la position est enregistrée), le voile de nuit sur la
carte, le feu sous le groupe, le message du campement posé par le Destin (le
texte de Nico), la boîte « Nuit k » : Repartir / Rester ici, rien ne bouge
tant que tous ne sont pas d'accord (DEV : forcer l'un ou l'autre). La nuit
finie, la date en jeu avance d'un jour (Date_En_Jeu, dans la même
transaction). Rester : le voyage s'arrête au camp. À l'arrivée : la place,
et Lieu_Actuel = le village s'il y en a un. Le narrateur n'est pas réveillé.

LE CHAT (ia_master.js, nettoyerChatVoyage) : au départ de chaque voyage et à
chaque Repartir. Sans un mot des joueurs (seulement DESTIN et
SYSTEME_TEMPS) : pas d'IA, on efface. Sinon processusArchivageChat (la
chronique, les souvenirs des PNJ du lieu QUITTÉ — passé en option, la partie
ne le porte plus). Le cimetière (incinererPnjMorts, sorti de l'archivage)
tous les 4 voyages ; le bouton « archiver » le garde toujours.

LES TERRAINS PRATICABLES (terrains_regionaux.js, nouveau module) : en DEV,
sur une carte régionale, la section « Terrains praticables » de la popup
rouge : afficher (édition), nouveau terrain, sélection, suppression ; les
gestes des boîtes du monde (déplacer, coins, point sur un bord, double-clic
pour retirer), en vert. Cartes_Regionales/{n} : Terrains { k: { Numero,
Points } } en fractions, Prochain_Terrain, Aspect. Prendre le pinceau ou le
titre range les terrains.

LE DEV (popup rouge) : « Le groupe » sur le monde et sur la carte régionale —
la taille (curseur, enregistrée au lâcher) et « Déplacer le groupe
(téléport) » : une région du monde (le cœur de son terrain), ou un point / un
village d'une carte régionale (Lieu_Actuel) ; le voyage en cours est annulé.

corrections_v275.mjs (dans la suite, Firestore en mémoire avec transactions) :
l'ancien voyage retiré ; l'image du groupe (place, taille, doigts, village,
absence) ; le bouton (image, taille, place, rangé avec le menu) ; le mode
monde (bandeau, régions, sa propre région, trait droit pointillé rouge,
croix, pas de carte ouverte, Échap) ; le vote (base, votants, boîte, boutons
de chacun, bouton pris) ; le refus ; la marche du monde (départ, compteur,
nettoyage, glissé, durée, arrivée, aucun jour, bord ouest) ; l'apparition
(est, nord, sud-ouest, sur le terrain, sans terrain, terrain en U) ; les
terrains DEV (section, visibilité, création, coin, bord, double-clic,
écritures, suppression, pinceau) ; le mode régional (marqueur, taille,
impraticable, route compliquée sur le terrain, jours, hasard, village) ; la
marche régionale (JOUR 1, marqueur sur le pointillé, nuit et camp, message
du Destin, voile et feu, boîte, désaccord, JOUR 2, date, nettoyage, rester) ;
le village (Lieu_Actuel, forcer, un jour sans nuit) ; amener chacun sur la
carte (région, monde, centrage) ; le chat (sans IA, archivage avec le lieu,
cimetière, tous les 4 voyages) ; le DEV (tailles, base, téléports, hors
DEV) ; le voyage laissé en marche ; les versions. Il mord sur l'ancien code
(24 échecs).

## v276 — La journée de marche à 30 % ; ce que le maître du jeu sait du décor

LA JOURNÉE (voyage_groupe.js) : DISTANCE_JOUR passe de 0,45 à 0,30 de la
hauteur de la carte régionale (window.DISTANCE_JOUR_VOYAGE) — les nuits
viennent plus souvent. corrections_v275 lit la constante.

« DANS LA NATURE » : chaque écriture du lieu par le voyage (départ, camp,
arrivée, rester, téléport) écrit aussi Situation — « Dans la nature »
(Lieu_Actuel vide) ou « Dans un lieu ».

MIA_TERRAIN (environnement_mj.js, nouveau module) : le carré (25 % de la
hauteur de la carte, centré sur le groupe, rentré dans l'image près des
bords) tiré de l'image de la carte régionale, les calques des villages
dessinés dessus, puis le point rouge cerclé de blanc au point EXACT du
groupe ; envoyé en JPEG (768 px au plus) à Gemini, froid (0,2), avec le nord
en haut, l'échelle (≈ 0,8 journée de marche d'un bord à l'autre), les lieux
connus proches ; il rend { terrain, sous_le_groupe, alentours, elements_
notables, resume_mj }. UNE FOIS PAR POSITION : gardé dans la partie
(Analyse_Terrain { Cle "région:x:y", Region, x, y, Terrain, Descriptif, Le
}) ; le voyage le prépare dès qu'il s'arrête (camp, arrivée, rester,
téléport) ; un tour du MJ sur une position sans analyse la fait d'abord.

LE MJ (ia_master.js, declencherTourIA → contexteEnvironnementMJ) : « Type :
Dans la nature » hors d'un lieu ; le bloc « OÙ SE TROUVE LE GROUPE » : la
région, la position (en mots et en x, y), le terrain lu, les lieux connus à
moins de deux jours (direction, temps de marche), la consigne (des
rencontres, oui ; aucun bâtiment, village, ruine ni lieu construit
inventé) ; dans un lieu connu, le lieu (sa fiche reste jointe, la réputation
aussi — en nature, plus de réputation locale). Dans les deux cas « LA
RÉGION » : son descriptif RP (v274) et son lore. Le bloc envoyé s'écrit dans
la console à chaque tour (« 🧭 [MJ] Environnement envoyé… »), l'analyse aussi
(« 🗺️ [MIA_Terrain] … »). DEV : « 🔍 Ce que le MJ voit (console) » dans la
section « Le groupe » (relit le terrain, forcé).

corrections_v276.mjs (dans la suite, Gemini simulé) : 30 % et les jours ;
Situation ; le carré (taille, bord, JPEG, point rouge à sa place) ; MIA_
TERRAIN (départ automatique, consigne, échelle, lieux proches, froid, gardé,
console, pas refait, forcé, pas dans un lieu) ; le bloc du MJ (région,
position, terrain, lieux proches, consigne, descriptif, lore, console, lieu
connu) ; le tour du MJ (consigne du narrateur, pas de réputation en nature,
analyse gardée, réponse, analyse faite d'abord, lieu connu) ; le voyage
(analyse au camp, pas refaite) ; le bouton DEV ; les versions.

## v277 — Les points d'intérêt en cours de voyage

LE CATALOGUE (poi_catalogue.js, script simple) : 11 familles, 114 types, 470
variantes, 7 états, 28 ambiances, 40 accroches (≈ 3,7 millions de graines).
Chaque type a un poids, ses terrains (×3 s'ils vont, ×0,25 sinon), ses
régions (le lore : nomades et Éthérés au désert d'Etheria, Gobs dans la forêt
des murmures, pirates à la crique du Pendu, Confrérie de la Cendre vers
Volcanisse…), 0 à 4 bâtiments. tirerGrainePoi tire famille → type → variante,
état, ambiance, accroche ; motsTerrainPoi lit les terrains dans l'analyse.
CATALOGUE_POI.md (le document de Nico) en est tiré :
node tests_monstres/_catalogue_poi_md.mjs.

LA CHANCE ET LA PLACE (voyage_groupe.js) : au départ de chaque journée de
marche régionale (en transaction), planifierPoi tire le POI avec la chance
Chance_POI (Carte_Monde/Groupe, 50 % par défaut, curseur DEV) : un moment
entre 20 % et 85 % de la journée, une place à 0,07–0,15 hauteur de carte du
groupe, sur le terrain praticable, hors des nuages, à plus d'une taille de
marge de tout lieu posé (placePoiValable). Jamais sur le monde.

LES ÉTATS : marche (le tronçon s'arrête au POI prévu) → poi (le point
d'exclamation doré qui saute, la boîte « Il vous semble apercevoir quelque
chose… » : Aller voir / Passer son chemin ; un non → la journée reprend,
« X préfère passer son chemin » ; tous oui → detour) → detour (un chemin à
légères ondulations, son pointillé ; le lieu se crée) → halte (le groupe au
POI ; quand le lieu est né : Lieu_Actuel, le chat s'ouvre chez tous, le
Destin pose l'arrivée et le poste créateur réveille le MJ ; avant : l'attente
RP qui tourne ; Reprendre la route / Rester ici, tous d'accord) → retour (le
même chemin à l'envers ; le chat se nettoie avec le lieu quitté) → marche
(la journée reprend au point quitté ; le détour, aller et retour, compte
dans la journée : replanifierApresPoi redécoupe la suite — et si le détour l'a
mangée, la nuit tombe au retour sur la route). Les tronçons ont chacun leur
clé (cleAnimation) ; « JOUR k » n'est annoncé qu'au départ d'une journée.

LA CRÉATION (poi_creation.js, MIA_POI) : par le poste du dernier oui s'il a
les cinq clés, sinon un poste qui les a la réclame (Poi.Createur, en
transaction). Le terrain du point (lireTerrainA), la graine, puis Gemini à
température tirée 0,80–1,20 avec la région, son descriptif, son lore, les
lieux proches, la graine et les RÈGLES (Antique Fantastique, peuples
d'Ivalis seulement, jamais de ville, rien d'anachronique, cohérence terrain
et lore, noms antiques, originalité, sobriété). En base : Monde_Lieux
(Origine "POI", Type_Lieu, Famille_POI, Graine_POI, Accroche_MJ, Carte_
Regionale, Position_Region taille 0,08…) et ses Monde_Batiment. En fond :
le calque sur la carte (la fabrique des villages, « this small landmark »),
l'illustration (le peintre de MIA_CARTO), les images des bâtiments. Une
panne : Poi.Echec, la halte le dit, la route reste ouverte.

LA CARTE : le lieu apparaît comme un village (son calque) ; le survol montre
son image ; un toucher (hors DEV) l'ouvre en grand (afficherApercuLieu) ; la
bulle du chat suit l'illustration quand elle arrive.

corrections_v277.mjs (dans la suite, Gemini, OpenAI et Cloudinary simulés) :
le catalogue (taille, variantes, poids du terrain et de la région, graine,
document) ; la place (chance, 0 %, moment, terrain, monde, lieux, nuages) ; le
POI qui apparaît (tirage, arrêt, signe doré, boîte) ; le refus ; le détour
(ondulations, créateur, fiche, bâtiments, prompt, règles, température,
terrain, calque, illustration, images des bâtiments) ; la halte (lieu, chat,
Destin, MJ et ses données, boîte, carte) ; la reprise (unanimité, chat,
journée reprise, route gardée, redécoupage, les deux cas) ; l'attente RP et
le poste sans clés ; la panne ; le survol et l'aperçu ; le curseur DEV ; les
versions. Il mord sur l'ancien code (20 échecs). corrections_v275 et v276
coupent les POI (Chance_POI 0).

## v278 — Les combats branchés sur le récit

LE BOUTON DE COMBAT (modale-pre-combat) : deux encarts. « Combat en cours » —
le combat du récit de CETTE partie (inactif sans lui ; « le champ de bataille
se prépare… » puis « la bataille fait rage », un toucher y mène) — et « Arène
de combat », la fenêtre de combat telle qu'on la connaît. Ils partagent le
plateau : l'arène est fermée tant que le combat du récit n'est pas terminé.
En DEV : lancer un combat du récit sans le MJ, l'abandonner.

L'ÉTAT : Systeme_Parties/{id}.Combat_RP — Etat detection | aucun | preparation
| en_cours | narration, Message (l'horodatage du message du MJ jugé),
Createur {id, t}, Remise, Lieu {Titre, Description, Interieur}, Carte,
Regleurs, Apercu_Grille, Grille {Taille, Par}, Ennemis {Apparition, Tirage,
Visuels}, Tokens, Peinture, Peint, Deploye, ID_Rencontre, Issue. Chaque étape
écrit son résultat : un poste qui reprend repart de là.

LA DÉTECTION (combat_rp.js, MIA_COMBAT) : declencherTourIA annonce le verdict
(Etat detection) AVANT d'écrire le message du MJ, puis MIA_COMBAT juge les
actions des joueurs depuis la réponse précédente et la nouvelle réponse,
pendant que les IA d'arrière-plan tournent. La fin du parchemin
(recit_dynamique.js → finRecitCombat) attend le verdict (« Le destin
hésite… », 30 s au plus), puis montre COMBATTRE (rouge, gouttes de sang) ou
se referme. Pendant un combat, le MJ se tait et le chat ne s'écrit plus : un
bandeau « Combat en cours » remplace la saisie, avec « Rejoindre le combat ».

LA PRÉPARATION (le poste qui a lancé le MJ ; un poste muet plus de 60 s est
relayé par un poste qui a les clés) :
  · remise : l'arène mise de côté (Combat_VTT.Arene_Sauvegarde : carte,
    grille, couches), reinitialiserCombat({ rp: true }) — sans question, sans
    demander les repères —, le plateau vidé ;
  · MIA_CHAMP_DE_BATAILLE : les 15 derniers messages, le lieu (Monde_Lieux /
    Monde_Batiment) ou, dans la nature, le terrain et la région → titre,
    description spatiale, intérieur ;
  · la carte : l'instruction « Style map crea » de Cerveau_IA (cherchée par
    son titre) + la description ; gpt-image-2, qualité medium, 1536×1024 ;
    Cloudinary (Combats/Cartes) ; sans dessin, la carte de l'arène ;
  · MIA_ENNEMIS : combien d'adversaires (→ Apparition 1 à 4), qui (un PNJ
    nommé présent garde son nom), des idées de renforts ; le cas tiré par
    tirerApparition, selon ses règles ; puis chaque créature habillée (nom,
    visuel partagé — cinq au plus) ;
  · les pions (app.js, fabriquerTokenIA) : le médaillon des héros
    (promptPionMedaillon), en direct d'après l'apparence, ou depuis l'avatar
    d'un PNJ nommé ; qualité low comme les héros ; Tokens/Ennemis ;
  · la grille : la boîte pour les joueurs en mode DEV, la main à P_01 (Nico)
    puis P_02 (Ben), sinon au premier arrivé ; les autres voient l'aperçu ;
    personne en DEV pendant 60 s : la taille de l'arène ;
  · MIA_PEINTURE_MURS, _INACCESSIBLE, _DIFFICILE : la carte avec sa grille
    numérotée (casesGrilleCombatRP, la géométrie de Plateau.js ;
    imageGrilleNumerotee, les cases déjà classées teintées) → Tuiles_Murs,
    Tuiles_Supprimees, Tuiles_Difficiles ; une réponse sur plus de 75 % des
    cases est écartée ;
  · MIA_SPAWN : la même image et les 6 derniers messages → Spawn_Allies,
    Spawn_Ennemis, Tuiles_Spawn_Ennemis (cases praticables ; repli sur les
    bords) ;
  · le déploiement : genererTokensCombat, puis genererRencontreMonstres
    (apparition, { tirage }) : les créatures portent URL_Token, et un PNJ
    nommé PNJ_Nomme + son avatar (URL_Cloudinary) — la fenêtre de tour le
    montre en pied. Le « Tour 1 » attend que tout soit prêt.

LA FIN : victoire — Butin réparti et refermé (ou la croix de sa dernière
fenêtre) ; défaite — le grand « Défaite » refermé : chacun revient au récit.
UN poste qui a les clés réclame la narration (Etat narration), pose un
message du Destin et appelle declencherTourIA({ issueCombat }) avec
resumeCombatPourMJ : l'issue, les adversaires, les blessures (Fin_Combat),
la mort, la consigne (suite à inventer pour les vivants ; lieu saccagé si
intérieur). Puis l'arène retrouve sa carte et Combat_RP disparaît. Un
combat effacé du plateau clôt le combat du récit.

LA SECONDE CLÉ (cles_gemini.js) : GEMINI_API_KEY_2 dans l'onglet des clés et
le fichier JSON. clesGeminiPour("combat") : la seconde, puis la première ;
fetchGemini passe à l'autre clé sur un 429/503. Les IA du combat la prennent :
MIA_COMBAT, le lieu, les ennemis, les peintures, MIA_BESTIAIRE, les
techniques des créatures (MIA_AFFINITES, MIA_TECHNIQUES), MIA_Objets.

corrections_v278.mjs (dans la suite, Gemini, OpenAI et Cloudinary simulés) :
la seconde clé (champ, fichier, import, ordre, relais sur 429) ; les encarts ;
le parchemin (attente, COMBATTRE, refus, délai) ; la détection (ordre,
messages lus, clé) ; la préparation (arène gardée, lieu et ses 15 messages,
style + description, réglages de la carte, apparition, noms, PNJ nommé,
visuels, pions) ; la boîte de la grille (DEV, priorité, lecture, aperçu,
validation) ; la grille numérotée et les peintures ; MIA_SPAWN ; le
déploiement (héros, créatures, pions, réserve, PNJ en pied) ; le chat ; la
victoire (retour, Destin, MJ, arène rendue) ; la défaite (blessures, mort,
retour, MJ) ; le relais et les replis ; les versions. Il mord sur l'ancien
code (45 échecs). fiche_race_classe.mjs lit le médaillon dans
promptPionMedaillon.

## v279 — Le butin attend tout le monde ; la grille sans minuteur ; des nuages réalistes

LE BUTIN (combat_rp.js) : plus de minuteur. Le récit reprend quand CHAQUE
joueur du combat a quitté sa fenêtre de butin (ou son « Défaite ») ; tant
qu'un seul y est encore, le récit reste en pause. Les joueurs attendus
(joueursAttendusCombatRP) : ceux des héros du combat (fin.participants →
PERSOS_JOUEURS_PARTIE), à défaut ceux des héros actifs. Chacun qui revient
écrit Combat_RP.Sortis.{idJoueur}. « Fermer » (fermerFenetreButin) ne
referme le butin que pour soi ; c'est le poste qui raconte la fin qui le
referme pour de bon, une fois tout le monde revenu. Le DEV « Abandonner »
reste l'échappatoire si un joueur a quitté la partie.

LA GRILLE : plus de minuteur non plus. Elle attend qu'un joueur passe en mode
DEV (la main à P_01, puis P_02, sinon au premier arrivé) et valide. Les
réglages grilleSansRegleurMs et butinOublieMs ont disparu.

LA TRAVERSÉE DES NUAGES au clic sur une région : elle était sautée quand le
navigateur demandait de réduire les animations (prefers-reduced-motion,
réglage d'accessibilité de l'iPad). Elle se joue désormais toujours (seul
{ sansTransition: true } la saute). Refaite en WebGL
(NuagesRealistes.creerTraversee) : sept couches de nuages qui foncent vers la
caméra, éclairées et voilées de brume ; entrée 1150 ms (elles s'épaississent),
cœur 520 ms (l'écran blanc : la carte régionale prend la place dessous),
sortie 1250 ms (elles se dissipent). Sans WebGL : un voile blanc. Le bouton
de retour (fixe, au-dessus de tout) n'apparaît qu'une fois les nuages
dissipés. Sonde : window.SONDE_TRAVERSEE (phase, couverture, voile).

LES NUAGES DES CARTES RÉGIONALES, refaits de zéro (nuages_realistes.js,
script simple chargé avant cartes_regionales.js) : un shader WebGL.
  · la zone peinte (DEV pinceau) devient une distance au bord
    (NuagesRealistes.zoneDouce : chanfrein 1 / √2, bande de 18 cases de
    chaque côté) — 1 au cœur, 0,5 sur le bord, 0 au-delà. Un trait fin reste
    une zone ; il n'y a plus de bord net ;
  · la zone ne fait que doser LA QUANTITÉ de nuages (quantiteDe : 30 % à 70 %
    du ciel) ; c'est la matière — un bruit fractal déformé, avec des cellules
    « en crête » — qui décide OÙ ils sont : des amas au cœur avec des trouées
    où la carte transparaît, des nuages épars au-delà du bord ;
  · la lumière : le relief des masses éclairé du nord-ouest (sommets blancs,
    flancs gris-bleu), les voiles minces plus gris, une ombre portée au sol ;
    jamais beige ;
  · le vent : la matière dérive lentement, l'enveloppe ondule plus lentement
    encore ;
  · l'écran : la toile ne couvre que la partie visible de la carte (plus 12 %
    de marge), à 0,6 × la résolution de l'écran, 900 000 pixels au plus,
    25 images par seconde ; zoomée, le grain fin arrive (u_detail) ;
  · une perte du contexte WebGL refait la toile ; sans WebGL, l'ancien rendu
    2D fixe.
Sondes : dessinerNuagesRegionMaintenant(t), pixelsNuagesEcran(x0, y0, x1, y1, t).

corrections_v279.mjs (dans la suite ; le navigateur demande de réduire les
animations, comme l'iPad) : la victoire (chacun revient, la pause, aucun
minuteur, « Fermer » pour soi, le MJ une fois tous revenus, le butin refermé) ;
la défaite (pareil) ; la grille sans minuteur (elle attend, un joueur en DEV
valide) ; zoneDouce (cœur, bord, bande, trait fin) ; les nuages lus à l'écran
(couverture du cœur sans masse opaque, contraste, couleur, profil du bord sans
saut, nuages épars au-delà, rien loin des zones, fluidité, dérive, couverture
stable, toile au zoom, ordre des calques) ; la traversée, lue à horloge
pilotée (page.clock : les mêmes images quelle que soit la vitesse du banc) —
phases, couverture qui monte puis descend, la carte qui change sous l'écran
blanc, le bouton de retour après, la toile retirée ; les versions. Il mord
sur l'ancien code (14 échecs).
corrections_v272.mjs lit la traversée par SONDE_TRAVERSEE et les nuages par
pixelsNuagesEcran ; corrections_v278.mjs fait revenir Ben (Sortis) et valide
la grille en DEV.

## v280 — Les nuages là où on a peint, jusqu'au bord de l'image

Nico, captures à l'appui : « les nuages font des trucs bizarres sur les bords
de l'image et n'y vont pas jusqu'au bout » ; « regarde où j'ai peint et
regarde les nuages que ça me met, ça ne couvre pas des masses ».

LES CAUSES (nuages_realistes.js, v279) :
  · masque() valait 0 hors de l'image, et le bord de la zone ondulait de
    ±6 % de la carte : la lecture sortait de l'image avant son bord → une
    coupure nette, en biais, un bon centimètre avant le bord ;
  · la zone ne faisait que doser une quantité (30 à 70 % du ciel) : là où la
    matière fractale creusait, une zone peinte restait à moitié vide ;
  · les parties minces étaient grises et l'ombre au sol noire (0,30) : sur le
    parchemin, un voile brun qui brouille la carte.

LA NAPPE (nuages_realistes.js) :
  · la zone est lue en bornant la coordonnée (texture2D(clamp(uv))) : hors de
    l'image, elle garde la valeur de son bord ; zoneDouce ne traite pas le bord
    de la grille comme un bord ; le bord de la zone n'ondule plus que de
    ±1,5 % (ONDULATION) ;
  · deux bandes (zoneDouce(grille, colonnes, lignes, bande, bandeDehors)) :
    9 cases du bord peint au cœur (BANDE_NUAGES), 14 du bord aux derniers
    nuages épars (BANDE_NUAGES_DEHORS) ;
  · la densité : socle(zone) — -1 loin, +0,55 sur le bord peint, +1,6 au cœur
    — plus les masses (atténuées au cœur quand elles creusent : une petite
    zone tombée dans un creux restait vide), le grain, et sur la frange des
    BOUFFÉES (un bruit « gonflé », sommets ronds et plis, d'une dizaine de
    cases) : baies et petits nuages détachés autour du bord ;
  · la lumière : le relief des masses éclairé du nord-ouest, l'épaisseur tirée
    de la matière (pas de la zone : le cœur, tout couvert, garde ses
    contrastes), les plis du grain en gris-bleu ; le mince est blanc (une
    brume) ; l'ombre au sol (0,16) ne vient que des nuages épais.

Banc de réglage (hors suite) : la scène de Nico — ses zones peintes sur le
désert d'Etheria, 1920 × 1080 — rendue avant / après, avec la couverture des
cases peintes (v279 : 44 à 75 % selon l'instant ; v280 : 98 %).

corrections_v280.mjs (dans la suite) : zoneDouce à deux bandes, le bord de la
grille qui n'en est pas un ; sur la vraie page, lus pixel par pixel : le cœur
couvert, son relief, la couleur, le bord sans saut, les nuages épars au-delà,
rien au loin, une zone peinte contre le bord haut de l'image couverte jusqu'à
la dernière ligne, un petit coup de pinceau couvert, pas de voile brun (la
brume claire, l'ombre légère), la fluidité, la dérive, le zoom, l'ordre des
calques ; les versions. Il mord sur l'ancien code (7 échecs).
corrections_v279.mjs : son cœur « pas une masse opaque » devient « bien
couvert ».

## v281 — Le POI où l'on est, les carrés de moitié, le nom à la plume, le « ! » doré, l'image du groupe réglable, la connexion automatique, le feu de camp, le tour de parole, la journée à 20 %

ARRIVÉS AU POI, ILS Y SONT (voyage_groupe.js). Nico : « une fois arrivés,
ils y sont : pas besoin de demander s'ils veulent rester une fois le RP
lancé ». Le détour fini et le lieu né, le voyage s'achève au lieu
(arriveeAuLieu : Voyage_Groupe effacé, Voyage_Termine.Poi { Id, Lieu, Nom,
Type }, Lieu_Actuel, Position_Groupe au bord du lieu — placeHalte). Chacun
ouvre le chat ; le poste qui a créé le lieu pose l'arrivée (le Destin) et
réveille le MJ (arriverAuPoi, lu sur Voyage_Termine.Poi, deux minutes au
plus). Pour repartir : un nouveau voyage. Tant que le lieu se révèle : la
halte, sans question (« Vous approchez… »). Un lieu qui n'a pas pu naître
(Echec) : la halte garde « Reprendre la route » / « Rester ici ».

LES CARRÉS DES VILLAGES ET DES POI (villages_regionaux.js, poi_creation.js) :
4 % de la hauteur de la carte au lieu de 8 % ; le modèle peint jusqu'à 86 %
du demi-côté (MASQUE_DESSIN, au lieu de 60 %), le calque est plein jusqu'à
80 % puis fondu (CALQUE_PLEIN, CALQUE_FONDU), la consigne demande de remplir
l'image. Les nouveaux lieux portent Calque_Plein. Un lieu d'avant (sans
Calque_Plein) : son carré est montré à moitié (coteAffiche), et son calque à
la même échelle — on n'en voit que le centre, fondu en disque
(.village-calque.ancien, mask-image) : son dessin garde sa taille.
« Redessiner » le refait dans son nouveau carré (Calque_Plein, taille /2).
Plus de contour jaune au survol (DEV) ; la sélection garde le sien.

LE NOM DE CHAQUE LIEU (villages_regionaux.js, etiquette) : sous son dessin,
en petit (0,24 × le côté), IM Fell English en italique, marron foncé
(#3a220f), un léger halo de parchemin ; le long d'un arc « inversé » (∪) —
une courbe de Bézier dont le milieu descend —, assez large pour tout le nom
(le long d'un chemin, ce qui dépasse ne s'écrirait pas). La courbure vient du nom du
lieu (hacher → courbureEtiquetteLieu : de 0, tout droit, environ un sur
quatre, à l'arc franc) : toujours la même pour un lieu. Caché avec le lieu
sous les nuages. La police est chargée (Google Fonts) et passe en !important
(la police du jeu est imposée à « * »).

LE « ! » DES POI : le signe seul, sans pastille ni halo ; doré (un dégradé
dans la lettre, background-clip: text, liseré brun) ; il se tasse, bondit un
peu et retombe, en boucle (@keyframes poi-sursaut).

L'IMAGE DU GROUPE, RÉGLABLE (DEV, les deux panneaux « Le groupe ») :
« ✛ Régler l'image du groupe » montre une croix rouge à la place exacte du
groupe (croix-groupe-region, d'une taille d'écran fixe ; croix-groupe-monde)
et deux curseurs de décalage ; l'image se glisse aussi du doigt. Le décalage
(Decalage_Region, Decalage_Monde, en parts de la largeur de l'image, ±1,5)
s'ajoute à la taille dans Carte_Monde/Groupe, pour toutes les parties
(ecrireReglages).

LA CONNEXION AUTOMATIQUE (comptes.js, menu du compte) : une case, cochée par
défaut (ivalis_CONNEXION_AUTO sur l'appareil). Cochée : la session Firebase
est locale et durable (indexedDBLocalPersistence) — on entre sans retaper
ses identifiants ; décochée : elle ne dure que le temps de l'application
(browserSessionPersistence). Appliquée avant la lecture de la session, et à
chaque changement (Firebase déplace la session en cours). Le mot de passe
n'est jamais gardé par le jeu.

LA NUIT EN VOYAGE : « Repartir à l'aube », « Rester ici », et « 🔥 Discuter
autour du feu de camp » (discuterAutourDuFeu) : le chat s'ouvre (un second
toucher ne le referme pas), le vote de la nuit attend.

LE TOUR DE PAROLE (app.js, tourDeParole) : l'avatar de celui qui parle ne
s'affichait pas quand l'ordre désignait une créature (le mélange d'après la
réponse du MJ prenait tous les combattants de la partie) ou un héros sorti
du jeu — et personne ne pouvait plus écrire. Ceux qui ne parlent pas sont
sautés : le tour va au héros suivant de l'ordre, sinon au MJ ; les bulles,
l'envoi d'un message et le jet de caractéristique lisent tous ce tour-là.
relancerInitiativeChat ne mélange plus que les héros (ni créature, ni leurre,
ni héros inactif). Les bancs affichent les bulles par afficherBullesChat.

LA JOURNÉE DE MARCHE : 20 % de la hauteur de la carte (DISTANCE_JOUR) ; le
MJ connaît les lieux à 3 jours (PROXIMITE_JOURS, environnement_mj.js) : le
même rayon qu'avant (60 % de la carte).

corrections_v281.mjs (dans la suite, faux Firestore à transactions, IA
simulées) : la journée et le rayon du MJ ; le « ! » (seul, doré, son
sursaut) ; l'arrivée au POI (la halte sans question, puis le voyage achevé,
le chat, le Destin, le MJ, le bord du lieu) ; les carrés (4 %, plein, le
village d'avant montré à moitié et son dessin gardé, le masque, le calque, la
consigne, plus de contour au survol) ; le nom à la plume (le texte, la police,
la couleur, la place, l'arc qui va jusqu'au droit, stable, inversé, caché sous
les nuages, un nom long écrit en entier) ; la nuit (les boutons, le feu de camp qui ouvre le chat sans
voter) ; le tour de parole (créature, leurre, absent, MJ ; le mélange ; les
bulles et l'avatar) ; l'image du groupe (la croix, sa taille d'écran, les
curseurs, l'enregistrement, le glisser, la base, la fin du réglage, le monde) ;
la connexion automatique ; les versions. Mis à jour : corrections_v273
(4 %, le redessin), v275 (le village à moins d'une journée, « Repartir à
l'aube »), v276 (20 %, le rayon), v277 (l'arrivée sans question, le retour
par un lieu qui n'a pas pu naître, le « ! »), v272 (5 images de la traversée
suffisent : leur nombre suit la vitesse de la machine du banc). Il mord sur
l'ancien code (32 échecs).

## v282 — Pendant un combat du récit, le groupe ne bouge pas ; les bords de parchemin

LE COMBAT BLOQUE LE VOYAGE (voyage_groupe.js). Nico : « quand un combat RP
est en cours, bloque la possibilité de se déplacer sur la map ». Tant que
combatRPActif (préparation, combat, narration) : le bouton voyage s'éteint
(.btn-voyage.bloque, son titre le dit) ; « Voyager » ne s'ouvre pas, une
proposition est refusée, un « oui » au vote, au POI, « Repartir à l'aube »,
« Reprendre la route » et les « Forcer » (DEV) aussi — avec une annonce.
Ce qui ne déplace pas reste permis (« non », « Rester ici »). Un combat qui
commence ferme le mode voyage ouvert. Le téléport DEV reste permis (il
répare). deplacementBloqueParCombat() le dit.

LES BORDS DE PARCHEMIN (bords_parchemin.js, script simple). Nico : « sur les
bords de mes maps globale et régionales, un bord de parchemin usé, un peu
déchiré, noirci à quelques endroits, parfois un peu de trous, aléatoire et
procédural ». Deux images par carte, calculées une fois, d'après sa graine
(1 pour le monde ; graineParcheminRegion(n) = 7919 n + 13) — le même bord
pour tous, chaque carte le sien :
  · le MASQUE (mask-image sur #carte-fond-jeu, sur #carte-region : l'image,
    ses nuages, ses lieux) : une déchirure — grandes ondulations, morsures,
    fibres déchiquetées, çà et là une déchirure profonde, coins usés — et
    zéro à trois trous près des bords (neuf cartes sur dix en ont) ;
  · l'USURE (.parchemin-usure, juste sur l'image, sous le reste) : le bord
    bruni partout, brûlé (presque noir) par tronçons, en taches ; une frange
    claire de fibres là où il n'a pas brûlé ; le pourtour noirci des trous ;
    elle s'éteint avant la limite de la bande calculée (13 % du petit côté).
Le fond derrière (#conteneur-carte-fond) devient sombre, comme une table.
Le calcul, pur, tourne dans un Worker (fabriqué à partir de son propre code ;
à défaut, sur place) : la traversée des nuages ne s'arrête pas. Celui d'une
carte régionale part dès que son image est chargée (pendant la plongée) et
se pose à l'installation ; une autre carte retire d'abord l'ancien bord.

corrections_v282.mjs (dans la suite) : le combat (bouton éteint, voyage
refusé, proposition refusée, la nuit — repartir refusé, rester permis —, le
retour au voyage après le combat, le mode voyage fermé par un combat qui
commence) ; les bords, mesurés sur 12 graines (cœur intact, coins rongés,
déchirure qui ondule et se déchiquette, des trous sur certaines cartes,
noirci par endroits et bruni ailleurs, stable et propre à chaque carte) ; sur
la page (le monde, la carte régionale, l'ordre des calques, le fond, le
Worker) ; les versions. Il mord sur l'ancien code (19 échecs).

## v283 — Le bord de parchemin plus discret ; le pinceau d'usure (DEV)

Nico : « rends la carte usée sur les bords, que ça aille moins sur la carte,
au risque de plus voir la carte ; que ça fluctue, mais que sur les bords.
Attends, encore mieux : crée-moi un pinceau dans DEV pour que je puisse
peindre les zones où tu peux brûler, faire des trous, etc. »

PAR DÉFAUT, UN BORD FIN (bords_parchemin.js). La déchirure mord en moyenne
1 % du petit côté (1,5 % au plus creux, un peu plus aux coins) et ondule ;
le liseré bruni change de largeur le long du bord et ne passe jamais 6 % ;
un léger roussi par tronçons. Ni trou, ni brûlure, ni grande déchirure.

LES ZONES PEINTES. calculer(W, H, graine, zones) reçoit une grille
{ colonnes, lignes, cases } : adoucie (deux flous), lue de travers (un champ
de bruit la tord : ni rond de pinceau, ni escalier de cases). Là où c'est
peint :
  · sur un bord, la déchirure plonge (de 3 à 15 % du petit côté), brûlée et
    déchiquetée ;
  · plus loin dedans, la brûlure gagne le cœur de la zone en taches
    (roussi autour, charbon serré au bord du trou), et le plus brûlé se perce
    (neuf cartes sur douze pour un petit disque).
Loin de ce qui est peint, le bord est pixel pour pixel celui par défaut. Les
images sont gardées par carte ET par peinture ; un aperçu (provisoire) ne
l'est pas, et ses adresses sont libérées une fois remplacé. La grille arrive
en cases ou en base64 (même codage que les nuages : BordsParchemin.encoder /
decoder / normaliserZones).

LE PINCEAU DES CARTES RÉGIONALES (cartes_regionales.js). Dans la popup DEV,
deux calques : « ☁ Nuages » et « 🔥 Usure du parchemin » (choisirCalqueRegion).
Le même pinceau, la même gomme ; l'usure se peint en orange. Chaque calque
garde son brouillon (l'autre attend de côté). Un instant après chaque trait
d'usure, le bord est recalculé en aperçu. « Valider l'usure » écrit
Cartes_Regionales/{n}.Usure { colonnes, lignes, cases } (et seulement elle) ;
« Annuler la peinture » rend le bord enregistré. Une usure changée ailleurs
(la base) se pose aussitôt. grilleNuagesRegion() ne rend que les nuages ;
grilleUsureRegion() l'usure.

LE PINCEAU DE LA CARTE DU MONDE (usure_monde.js, nouveau module). Dans la
popup DEV de la carte du monde, « 🔥 L'usure du parchemin » : pinceau, gomme,
taille, « Valider l'usure », « Annuler la peinture ». Une grille de 240 × 135
cases (16 pixels de carte). Une toile orange au-dessus des boîtes ; elle ne
prend la souris et le doigt qu'avec un outil en main (la carte ne glisse
pas pendant qu'on peint ; sans outil, elle glisse comme avant). Aperçu après
chaque trait. Enregistré dans Carte_Monde/Parchemin.Usure, écouté par tous
(derrière la porte du joueur) ; le pinceau se lâche quand le DEV s'éteint ou
qu'une carte régionale s'ouvre.

corrections_v283.mjs (dans la suite) : le bord par défaut mesuré sur 12
graines (fin, jamais profond, qui fluctue, ni trou ni brûlure, bruni
seulement le long du bord) ; les zones peintes (déchirure qui plonge et
noircit sur un bord, brûlé et souvent percé au milieu, intact ailleurs, la
grille en base64) ; le pinceau régional (les calques, l'orange, l'aperçu,
les brouillons côte à côte, Usure puis Nuages écrits séparément, l'usure
effacée ailleurs, l'annulation) ; le pinceau du monde (la popup, un vrai
glissé de souris qui peint sans faire glisser la carte, l'aperçu, la base,
le pinceau rangé, la carte qui glisse sans outil, l'usure effacée ailleurs,
le DEV éteint) ; les versions. Mis à jour : corrections_v282 (sans zone
peinte, plus de trou ni de brûlure). Il mord sur l'ancien code (20 échecs).

## v284 — Sans peinture, un bord fin de parchemin, tout autour

Nico : « et sans peinture, fais juste un bord fin en mode parchemin sur tout
le bord, et pas épais ».

bords_parchemin.js : sans zone peinte, la déchirure ne mord plus que 0,4 % du
petit côté en moyenne (0,55 % au plus creux, les coins à peine plus : moins
de 0,7 %) ; plus de petites morsures ni d'ondulation marquée, seulement des
fibres. Le liseré bruni a la même largeur partout (0,3 % du petit côté, plus
de largeur qui fluctue, plus de roussi par tronçons) ; il est un peu plus
appuyé, pour se voir tout le long ; la frange claire des fibres reste. Les
zones peintes en DEV (v283) gardent leurs déchirures, brûlures et trous.

corrections_v284.mjs (dans la suite) : le bord sans peinture, mesuré à la
taille réelle (2048 × 1280) sur 6 graines : fin en moyenne, nulle part épais
(coins compris), un liseré sur chacun des 20 tronçons des quatre côtés, rien
de marqué au-delà de 2 %, ni trou ni brûlure ; un bord peint qui se déchire
toujours ; les versions. Mis à jour : corrections_v283 (le bord ne fluctue
presque plus), v282 (la déchirure moyenne peut descendre sous 1 %). Il mord
sur l'ancien code (5 échecs).

## v285 — Un bord un peu plus varié ; la table en bois ; le titre au-dessus des brûlures

Nico : « pour l'effet parchemin de base sur tous les bords des maps, faire un
tout petit peu plus de variation dans la taille. J'aimerais qu'en
arrière-plan, derrière les maps globale et régionales, tu me fasses la
texture d'une table en bois nervuré, un bois marron foncé vraiment réaliste,
avec des nœuds. Un seul fond pour toutes les maps, qui s'adapte à tous les
écrans. » — « et les titres des maps ne doivent pas être impactés par les
trous des brûlures : le titre apparaît au-dessus. »

bords_parchemin.js : la largeur de la déchirure de base ondule environ deux
fois plus (longues vagues et vagues plus courtes ; écart type de 0,0005 à
environ 0,0011 du petit côté) et le liseré bruni varie un peu en largeur.
Le bord reste fin : moins de 0,6 % en moyenne et jamais plus de 1 %.

La table : images/table_bois.jpg (2560 × 1600, 350 Ko) est fabriquée une
fois par tests_monstres/_fabriquer_table_bois.mjs (graine 21, hors de la
suite). On y voit des planches de noyer sombre :
- des cernes en arches, parce que le tronc est coupé de biais et s'effile ;
- des nœuds que le fil contourne, avec leurs propres cernes et parfois une fente ;
- des fibres et des pores le long de la planche, et des veines de couleur ;
- des joints entre les planches et des bouts de planche aboutés ;
- un vernis usé, une lumière douce et le pourtour dans l'ombre.

style.css pose ce même fond sous la carte du monde (#conteneur-carte-fond)
et sous les cartes régionales (.vue-carte-region). Il est centré et couvre
l'écran quelle que soit sa taille (cover). Le brun d'avant reste en couleur
de fond, en attendant que l'image arrive.

Le titre : il quitte #carte-region, que le masque du parchemin découpe, pour
un calque jumeau #carte-region-dessus. Ce calque a la même taille et le même
cadrage (poserCarte règle les deux). Les calques qui s'inséraient « avant le
titre » s'ajoutent maintenant à la fin de la carte : les pastilles des
villages, les terrains et ceux du voyage. Le DEV déplace toujours le titre
à la souris.

corrections_v285.mjs (dans la suite), sur la vraie page, vérifie :
- le bord de base varie davantage tout en restant fin (6 graines, 2048 × 1280) ;
- le titre, avec une usure peinte en plein sur lui : aucun masque au-dessus
  de lui ; le calque jumeau à sa place ; le DEV le déplace à la souris ; il
  suit la carte qui glisse ; les pastilles des villages sont toujours sur la carte ;
- la table : l'image est là ; le même fond, en cover, sous les deux vues ;
  sur un écran très large, on voit du bois sur les côtés ;
- les versions.

Il échoue sur l'ancien code (10 échecs).

## v286 — Lieux entourés à la plume ; vent des nuages ; table liée à la carte ; plus de nuages régionaux

Nico :
- « sur les maps rapprochées, le nom des lieux plus vers le haut, dans la
  partie basse du carré de découpe de l'image générée » ;
- « la sélection d'un lieu : un rond ou un ovale imparfait rouge, comme
  entouré à la main ; le bruit d'une plume qui entoure quelque chose sur un
  parchemin ; un clic ailleurs, et la sélection disparaît en fondu » ;
- « pour les transitions entre la map globale et les régionales, un bruit de
  vent, comme si on traversait des nuages » ;
- « les rainures entre les planches sont trop droites, trop parfaites et trop
  noires » ;
- « la table doit être liée à l'image : si on déplace l'image, la table bouge
  avec, et pareil pour le zoom » ;
- « enlève le bouton des nuages des maps régionales, et tous leurs nuages ; on
  garde juste les nuages des transitions ».

Le nom du lieu (villages_regionaux.js, etiquette) : le creux de son arc tombe
à 93 % du carré, et l'arc est plus doux (sa flèche est limitée à 16 % du
carré). Le nom reste donc dans le bas de l'image, quelle que soit sa courbure.

La sélection (DEV), dans villages_regionaux.js :
- cercleMain trace un trait rouge qui fait un peu plus d'un tour sans se
  refermer. Son rayon ondule et il penche un peu. Chaque nouvelle sélection
  donne un nouveau geste.
- Le trait se dessine en 0,55 s, au son « plume-entoure ». Un nouveau dessin
  de la carte reprend l'animation où elle en est, sans la recommencer.
- Un toucher ailleurs sur la carte, sans glisser, efface la sélection en
  fondu (0,52 s). Faire glisser la carte ne la défait pas.
- Le carré jaune a disparu.

Les sons (fabrique_sons.js, SONS_EVENEMENTS) :
- « plume-entoure » : un grattement d'accrocs serrés, filtré, qui tourne avec
  la main pendant 0,6 s, et un frottement sourd de papier.
- « vent-nuages » : un bruit grave qui enfle, tient puis retombe (3,4 s), avec
  des rafales et un sifflement d'air. Il joue au début de chaque traversée des
  nuages (jouerTraverseeNuages), à l'aller comme au retour.

La table :
- images/table_bois.jpg est maintenant un carreau répétable, sans couture.
  Le générateur (_fabriquer_table_bois.mjs) utilise des bruits périodiques
  et fait passer les nœuds et les rayures de l'autre côté du bord.
- Les joints sont ondulés, d'ouverture inégale (tantôt presque fermés, tantôt
  ouverts), ébréchés, brun très sombre plutôt que noirs. Leurs arêtes sont
  usées par endroits.
- La table est un calque jumeau de la carte, posé dessous : #table-monde
  (dans index.html) et #carte-region-table (dans la vue régionale). Elle a le
  même coin, la même taille et le même transform que la carte.
  - poserCarteMonde (app.js) et poserCarte règlent les deux.
  - La plongée vers une région et la remontée animent la carte et la table
    ensemble (animerMonde, poserTransformMonde).
  - La table déborde de deux cartes de chaque côté. Le carreau y est posé en
    mosaïque, à la hauteur de la carte.
- Une ombre douce et fixe (.table-ombre) assombrit les bords de l'écran.

Plus de nuages régionaux :
- Le bouton « Nuages » et la toile #carte-region-nuages sont retirés. Le
  pinceau ne peint plus que l'usure (« Valider l'usure »).
- Les Nuages déjà en base sont ignorés : ni village ni POI ne s'y cachent
  plus. grilleNuagesRegion rend null et sousLesNuagesVoyage rend false.
- nuages_realistes.js ne garde que la traversée (creerNappe et zoneDouce
  sont retirés).

corrections_v286.mjs (dans la suite), sur la vraie page, vérifie :
- plus de nuages régionaux : ni toile, ni bouton, des Nuages en base qui ne
  cachent rien, « Valider » qui n'écrit que l'Usure, seule la traversée reste
  dans le moteur ;
- le nom dans le bas du carré, sur 10 courbures ;
- la sélection, par de vrais clics de souris : un trait rouge sans carré
  jaune, un ovale ouvert autour du lieu, tracé au son de la plume ; un
  nouveau dessin ne le retrace pas ; un clic ailleurs le fait partir en
  fondu ; un glissé de la carte ne le défait pas ;
- les deux sons, rendus hors ligne (durée, forme, sans saturation), et le
  vent à l'aller et au retour d'une vraie traversée ;
- la table : le carreau se raccorde (ses bords ne font pas plus d'écart que
  les frontières de blocs JPEG de l'intérieur), aucune rangée sombre d'un
  bout à l'autre, pas de noir ; le calque jumeau au même cadrage ; le bois
  qui glisse et zoome avec la carte (comparé au pixel près) ; la table du
  monde qui suit la carte, et pendant la plongée ;
- les versions.

Il échoue sur l'ancien code (23 échecs).

Tests mis à jour :
- corrections_v272 : le pinceau peint l'usure, le titre est sur son calque.
- corrections_v273 : les pastilles ne fuient plus de nuages, aucun village
  n'est caché.
- corrections_v277 : des nuages d'avant n'empêchent plus un POI.
- corrections_v279 et v280 : les sections sur les nuages posés sur une carte
  deviennent un contrôle « plus de nuages régionaux, la traversée reste ».
- corrections_v281 : le nom remonte dans le bas du dessin, plus de nom caché.
- corrections_v283 : plus de calque « Nuages ».
- corrections_v285 : la table est un calque lié à la carte.
- blessures : deux sons d'événement de plus.

## v287 — Voyage plus fin ; POI près du groupe ; chat ; ennemis du monde antique ; zones ; défaite

Nico :
- « la croix rouge de déplacement et le trait pointillé, moins épais (divise
  par trois) » ;
- « les POI doivent être à côté du chemin, et surtout du pion là où il est, et
  jamais après l'arrivée » ;
- « quand le chat est ouvert, à la place du bouton déplacement, une croix pour
  fermer le chatbox » ; « dans le chatbox, un bouton pour que ton perso passe
  son tour, il ne dit rien » ;
- « la génération des tokens ennemis : suivre les races et le RP, dans un
  monde antique » ; « les noms des ennemis représentatifs du RP » ;
- « réduis un peu la taille des tokens sur la piste d'initiative » ; « réduis
  l'effet sous les tokens leaders » ;
- « l'IA qui génère les zones (mur, terrain difficile) a fait n'importe quoi,
  fais un truc mieux ficelé » ;
- défaite : « Uncaught TypeError: Cannot set properties of null (setting
  'file') at tour (combat_etat.js) … et ne lance pas de demande de spawn » ;
  « le RP nous dit qu'on a tué des mercenaires alors qu'on n'a rien tué :
  envoie au MJ le bilan des pertes et blessures ».

Le voyage (voyage_groupe.js) :
- Le pointillé, son ombre, le point de départ et les traits de la croix sont
  trois fois plus fins. La croix garde sa taille et les tirets leur rythme.
- Le POI se pose à côté du groupe, entre 6 et 8,5 % de la hauteur de la carte
  (jusqu'à 13 % si le terrain l'exige ; avant, 10 à 20 %).
- Il est sur le côté de la route, entre un peu en avant (17°) et franchement
  en arrière (34°), jamais devant le groupe.
- Jamais après l'arrivée : le point de la route le plus proche du POI
  (partProcheDuVoyage) n'est pas plus loin que le groupe.

Le chat :
- Quand il est ouvert, le bouton voyage devient une croix beige qui le ferme.
  Elle se place à gauche du bouton « Afficher l'interface » du chat, et le
  retour au monde se décale d'une place.
- « Passer » (app.js, passerTourChat) fait avancer le tour de parole sans
  rien écrire, et seulement quand c'est son tour.

Les ennemis :
- lore_ivalis.js gagne les sept peuples d'Elyria et une consigne d'Antiquité
  (armes et tenues antiques, rien de médiéval). contexteEnnemisIvalis(région)
  les joint au lore de la région du groupe.
- MIA_ENNEMIS et l'habillage (combat_rp.js) les reçoivent, avec leurs règles :
  - le peuple vient du récit, sinon de la région ;
  - compagnons et renforts appartiennent à la même bande ;
  - tout est antique ;
  - le nom dit qui ils sont dans le récit : leur bande, leur peuple ou leur
    métier, ou un nom propre de leur peuple ; jamais un nom de bestiaire
    générique.
- MIA_BESTIAIRE (renforts, pièges, arène, monstres.js) n'est plus
  « médiéval-fantastique sombre ». Il reçoit le monde, le combat du récit
  et les ennemis déjà sur le terrain. Ses noms de secours sont de ce monde.
- Le dessin du pion précise « Greco-Roman antiquity ».

Combat :
- La piste d'initiative passe de ×2 à ×1,7.
- L'aura du leader est réduite dans son dessin (combat.js, ETENDUE_AURA =
  0,55) : tout ce qui déborde du pion (fumée, halo, gouttelettes) va un peu
  plus qu'à moitié moins loin. L'anneau reste collé au bord du médaillon, et
  la boîte garde son repère (200 %).

Les zones (combat_rp.js) :
- Avant, trois IA lisaient des centaines de numéros sur la grille.
  Maintenant, MIA_TERRAIN_COMBAT regarde la carte nue (et la description du
  lieu) et encadre chaque mur, chaque zone infranchissable et chaque terrain
  difficile (box_2d, de 0 à 1000).
- zonesDepuisCadres passe ces cadres sur la grille :
  - une case est prise quand au moins la moitié de ses sept points tombe dans
    un cadre ; mur, puis infranchissable, puis difficile ;
  - un cadre de plus du tiers de la carte est écarté ;
  - plafonds : 45 % de cases bloquées et 40 % de cases difficiles, en
    retirant les plus grands cadres.
- MIA_SPAWN reçoit la carte aux cases teintées et répond en coordonnées. Les
  repères et les entrées des renforts se posent sur la plus grande étendue
  praticable, donc les deux camps sont toujours reliés.

La défaite :
- appliquerEtape ne fait plus rien sur un combat effacé. C'était le
  « Cannot set properties of null ».
- Le spectateur s'arrête si le combat est effacé pendant une animation.
- Tous les héros à terre ou le combat clos : combatPerduOuClos, et plus
  aucun renfort n'entre (prévu, de relève ou d'un piège). C'était la
  « demande de spawn ».
- La fin du combat garde un bilan (Fin_Combat.bilan) : chaque créature
  engagée (debout ou tombée, avec ses PV) et chaque héros.
- resumeCombatPourMJ le transmet au MJ, avec la consigne de le respecter
  exactement, et de ne raconter aucun ennemi tué si personne n'est tombé.

corrections_v287.mjs (dans la suite), sur la vraie page, vérifie :
- les épaisseurs du trait et de la croix, sur un vrai voyage ;
- 150 tirages de POI : leur distance au groupe, leur angle à la route, et
  qu'ils ne sont jamais au-delà de l'arrivée ;
- la croix du chat, au clic, et « Passer » (refusé hors de son tour, sans
  message) ;
- le contexte du monde et la consigne de MIA_BESTIAIRE, les noms de secours
  et les consignes de combat_rp ;
- l'échelle de la piste, l'étendue de l'aura et son anneau ;
- zonesDepuisCadres : la couverture, le cadre démesuré, les plafonds, la
  priorité du mur ;
- la défaite : l'étape sur un état nul, aucun renfort, le bilan, et le
  résumé au MJ ;
- les versions.

Il échoue sur l'ancien code (22 échecs), dont le « Cannot set properties of
null » d'origine.

Tests mis à jour :
- corrections_v278 : la section 7 suit MIA_TERRAIN_COMBAT et les coordonnées
  de MIA_SPAWN ; les faux Gemini de v278, v279 et v280 répondent au nouveau
  format.
- corrections_v270 : piste à 1,7.
- corrections_v271 : les langues de fumée, réduites, ne dépassent plus une
  fois et demie le rayon.

## v288 — Du sable sous les cartes

Nico : « pour le fond derrière les maps, plutôt que la table en bois, fais-moi
du sable réaliste et irrégulier, comme si les cartes étaient posées à même le
sable ».

images/sable.jpg (1600 × 1600, 530 Ko) remplace images/table_bois.jpg. Il est
fabriqué une fois par tests_monstres/_fabriquer_sable.mjs (graine 5, hors de
la suite), qui remplace le générateur du bois. C'est un carreau carré
répétable, sans couture : ses bruits sont périodiques dans les deux sens et
ses cailloux passent de l'autre côté du bord. On y voit :
- de larges ondulations ;
- des rides de vent dissymétriques (douces au vent, raides dessous), qui se
  tordent, s'écartent, bifurquent et s'effacent par plaques ;
- un second réseau de rides, plus faible, et des micro-rides ;
- des grains de toutes couleurs (sombres, quartz, roux), plus ou moins triés
  par le vent ;
- quelques cailloux à moitié enfouis, sous une lumière rasante venue du haut
  à gauche.

Le sol reste le calque jumeau de chaque carte (v286 : #table-monde,
#carte-region-table, qui gardent leur nom). Sa classe devient .sol-carte, et
il se pose toujours en mosaïque, un carreau de la hauteur de la carte. Son
::after porte l'ombre du parchemin sur le sable : un peu en retrait du bord
déchiré, portée vers le bas à droite, en pixels de la carte (elle zoome avec
elle). L'ombre fixe vers les bords de l'écran est plus douce et tire sur le
brun.

corrections_v288.mjs (dans la suite) vérifie :
- l'image : carrée et assez grande ; un beige doré clair, pas un brun de bois ;
  des grains ; du relief irrégulier (des plaques ridées, d'autres lisses) ; un
  raccord sans couture ; la table en bois a disparu ;
- sous les deux cartes, le même sable en mosaïque, avec l'ombre du parchemin ;
- sur un écran très large, le sable plus sombre au ras de la carte du monde
  que plus loin ;
- les versions.

Il échoue sur l'ancien code (11 échecs).

Tests mis à jour : corrections_v285 et v286 (le sol est le sable ; son
raccord et l'absence de noir restent vérifiés).

## v289 — Les pas du Maraudeur et la croix à la plume

Nico : « on va changer la croix rouge et le trait pointillé des déplacements.
Garde l'animation progressive, et à la place du pointillé, mets des petits pas
qui avancent vers la destination, un peu comme la carte du Maraudeur dans
Harry Potter. La croix, plus en mode manuscrite, comme si c'était une plume
qui dessinait, mais pas trop épaisse. Pour la couleur des pas et de la croix,
du marron foncé. »

voyage_groupe.js (dessinerTraceDans), sur la carte du monde, sur les cartes
régionales et pour le chemin vers un POI :

Les pas (pasLeLong, dessinPied) :
- Pied gauche et pied droit alternent, de part et d'autre de la route et tout
  près d'elle. Chacun est fait d'une semelle et d'un talon, tourné dans le
  sens de la marche (un peu ouvert vers l'extérieur).
- Ils se suivent d'un pas régulier (1,45 longueur de pied) et s'arrêtent
  avant la croix.
- Ils paraissent un à un, chacun quand la marche l'atteint : c'est
  l'animation progressive d'avant, au même rythme (1,4 s sur le monde, 1,8 s
  sur une région).

La croix (traitDePlume) :
- Deux traits de plume pleins, effilés (la plume se pose, appuie puis se
  relève), un peu courbes, la croix un peu penchée.
- La plume les trace l'un après l'autre, une fois les pas arrivés.
- Le geste est tiré du tracé lui-même : la même croix d'un dessin à l'autre.
- L'épaisseur reste au plus 0,42 fois l'épaisseur de référence.

Le reste :
- Tout est en marron foncé, #3a220f (l'encre des noms de lieux). Le chemin
  vers un POI a des pas plus pâles et pas de croix.
- Avec « réduire les animations », tout paraît d'un coup.
- La route reste dans le dessin, invisible (.trace-voyage), pour qui veut sa
  géométrie.

corrections_v289.mjs (dans la suite), sur la vraie page, vérifie :
- les pas à la place du pointillé, qui avancent : une partie seulement à
  mi-chemin, tous à la fin ;
- la croix, rien à mi-chemin puis tracée ;
- les pieds qui alternent de part et d'autre, près de la route, tournés dans
  le sens de la marche, réguliers, s'arrêtant avant la croix, en deux formes
  marron foncé ;
- la croix : deux traits effilés, pas trop épais, courbes et penchés,
  marron foncé, avec le même geste quand on la redessine ;
- la carte du monde ;
- « réduire les animations » ;
- les versions.

Il échoue sur l'ancien code (13 échecs).

Tests mis à jour : corrections_v275 (des pas marron foncé, une croix tracée à
la plume) et corrections_v287 (sa section 1 est remplacée par ce test).

## v290 — L'ombre du parchemin suit ses trous

Nico, une capture à l'appui : « l'ombre portée se fait sur les contours de mon
image seulement ; il faudrait que l'ombre portée de la carte prenne en compte
les trous faits par les brûlures, sinon ce n'est pas réaliste ».

Avant, l'ombre était un rectangle (le ::after du sol, en box-shadow) : elle
ignorait les bords déchirés et les trous de brûlure. Maintenant :
- Le sol de chaque carte (#table-monde, #carte-region-table) porte une
  silhouette, .ombre-parchemin > .ombre-parchemin-forme.
- bords_parchemin.js (poserOmbre) lui recopie le MÊME masque que le
  parchemin, bords déchirés et trous compris, à chaque nouveau bord (aperçu
  du pinceau compris), et l'en retire avec lui.
- Le flou s'applique au parent, donc après la découpe. L'ombre est décalée
  vers le bas à droite, puisque la lumière du sable vient du haut à gauche,
  et donnée en pixels de la carte : elle glisse et zoome avec elle.
- Elle tombe sur le sable autour de la carte ET au fond de chaque trou, au
  pied de ses bords haut et gauche.
- La carte du monde (3840 px, bien plus réduite à l'écran) a une ombre plus
  grande d'autant.

corrections_v290.mjs (dans la suite), sur la vraie page et avec un grand
trou de brûlure, vérifie :
- la silhouette porte le même masque que la carte (régionale et monde) ;
- elle est floutée, décalée vers le bas à droite et placée sous la carte ;
- il n'y a plus d'ombre rectangulaire ;
- aux pixels (avec et sans l'ombre, et le sable seul pour repérer le trou) :
  le sable des trous est assombri, et bien plus au pied des bords haut et
  gauche qu'à l'opposé ;
- les versions.

Il échoue sur l'ancien code (8 échecs).

Test mis à jour : corrections_v288 (l'ombre est la silhouette floutée).

## v291 — Le narrateur plus vif : Gemini 3.8 Flash, le parchemin qui s'ouvre pendant que le MJ écrit

Nico : « met moi Gemini 3.8 Flash en réflexion moyenne, avec possibilité
dans paramètre de mettre en low la réflexion. Ou de changer pour essayer
Argon. » Et, pour les PNJ : lancer le parchemin tout de suite ; quand un
nouveau venu parle, afficher son nom et attendre son portrait s'il n'est
pas fini.

- Le narrateur (ia_master.js) parle à `gemini-3.8-flash`, réflexion
  moyenne (`thinkingConfig.thinkingLevel`). Paramètres > Outils > « Réglages
  du narrateur » : le modèle (3.8 Flash, 4 Argon, Flash-Lite) et la réflexion
  (moyenne, basse), à côté de la température. Les filtres restent coupés
  (BLOCK_NONE). Si le modèle choisi est refusé (400, 403, 404, 429 : nom
  inconnu, Argon sans forfait payant, quota épuisé), Flash-Lite prend le
  relais aussitôt.
- La réponse arrive en flux (`streamGenerateContent?alt=sse`). Le message
  du MJ part dès le premier paragraphe fini (`Recit_En_Cours: true`) et
  grandit à chaque paragraphe : le parchemin s'ouvre pendant que le MJ
  écrit. Les pensées du modèle ne s'écrivent pas.
- Une fois le texte fini, le bâtiment (MIA_Batiment) et la recherche des
  nouveaux PNJ partent ensemble. Les noms trouvés sont annoncés dans le
  message (`PNJ_Attendus`). Les portraits se peignent en même temps, et
  chacun est posé dans le texte dès qu'il est prêt. `PNJ_Prets` : tout est là.
- Le chat redessine un message modifié à sa place, et passe chaque version
  au parchemin (`majRecitDynamique`).
- Le parchemin (recit_dynamique.js) :
  - au bout du texte reçu, il affiche « Le Maître du Jeu écrit… » au lieu
    de se fermer ;
  - quand un nouveau venu parle avant son portrait, son nom s'affiche avec
    « Le portrait se dessine… », puis la réplique s'écrit à l'arrivée du
    portrait ;
  - un toucher passe l'attente, qui a aussi une limite (45 s pour un
    portrait, 15 s pour la liste des noms, 2 min pour l'écriture) ;
  - les répliques des héros et les anciens messages n'attendent jamais.

corrections_v291.mjs (dans la suite), sur la vraie page, avec un Gemini
simulé qui répond en flux (trois morceaux espacés d'une demi-seconde),
vérifie :
- les réglages : par défaut, dans la fenêtre, sauvegardés, et le repli
  d'un réglage inconnu ;
- la requête : le modèle, le flux, la réflexion, les filtres coupés ;
- le message : parti dès le premier paragraphe (1,5 s d'avance), puis
  complet, sans les pensées ;
- les PNJ : la recherche et la peinture après l'ouverture ; Myrto annoncée,
  puis son portrait posé, puis « prêts » ; la fiche rangée au bon lieu ; le
  verrou relâché ;
- les modèles : réflexion basse, Flash-Lite sans réflexion, Argon refusé
  puis relayé par Flash-Lite, Argon accepté ;
- le parchemin : le nom et l'attente du portrait, l'arrivée du portrait, un
  toucher qui passe l'attente, un héros qui n'attend pas, un ancien
  message, le MJ qui écrit encore, la mise à jour d'un autre message ignorée,
  la fermeture à la fin ;
- le chat qui suit le message, et les versions.

Il échoue sur l'ancien code (28 échecs).

## v292 — Les visages préparés avant le MJ, peints seulement s'il les cite

Nico : « les pnj doivent être créés avant que le mj réponde car il les
intègre au rp » ; « créer l'image que si le pnj créé est utilisé sinon trop
de frais » ; « créer que les pnj qui ont un nom ».

- Avant le MJ, MIA_CASTING (Flash-Lite, ia_master.js `preparerNouveauxPNJ`)
  lit la scène et les dernières actions. Elle prépare au plus deux fiches,
  seulement pour un personnage nommé que les joueurs vont aborder (jamais
  un figurant, un héros ni un PNJ connu ; race validée sur le Grimoire).
  Elle tourne en même temps que Mia (les PNJ sollicités). Rien n'est rangé
  ni peint.
- Le MJ reçoit ces fiches (« PERSONNAGES PRÊTS À ENTRER EN SCÈNE ») avec la
  consigne de garder le nom, le physique et le caractère.
- Pendant le flux, dès que le MJ cite un visage préparé (nom complet ou
  prénom), son portrait est lancé, le message l'annonce (`PNJ_Annonces`), et
  sa fiche est rangée au lieu tranché par MIA_Batiment (dans le bâtiment où
  le MJ a fait entrer les héros). Un visage non cité : ni fiche, ni image.
- Le rattrapage d'après (les noms que le MJ invente quand même) ne prend que
  les vrais noms propres, trois au plus. La forge ne peut rien ajouter, et
  les visages adoptés ne sont pas recréés. `PNJ_Attendus` réunit les deux.
- Le parchemin attend aussi le portrait d'un visage annoncé.
- Fonctions communes : `lireRacesConnues`, `validerRacePNJ`,
  `enregistrerFichePNJ`, `memeNomPNJ`, `nomCiteDans`.

corrections_v292.mjs (dans la suite), sur la vraie page et deux tours de MJ
complets (flux en morceaux espacés d'une demi-seconde), vérifie :
- MIA_CASTING consultée avant le narrateur, en même temps que Mia, avec la
  scène, les actions, les races, les connus, et sa consigne ;
- les fiches remises au MJ ;
- Myrto citée : portrait lancé pendant l'écriture, annoncée au parchemin,
  fiche rangée dans la nouvelle taverne, conforme et avec son portrait ;
  Damon, non cité : ni portrait ni fiche ;
- le rattrapage : vrais noms, trois au plus (4 détectés → 3), pas de
  « bonus » de la forge, pas de seconde Myrto, 4 portraits en tout ;
  `PNJ_Attendus`, `PNJ_Prets`, le verrou ;
- le tour suivant : Myrto parmi les PNJ présents (MJ, Mia, MIA_CASTING),
  aucun portrait de plus ;
- les garde-fous : MIA_CASTING en panne, cinq fiches réduites à deux (sans
  héros ni PNJ connu), races corrigées ;
- le parchemin qui attend un visage annoncé, et les versions.

Il échoue sur l'ancien code (26 échecs). Test mis à jour : corrections_v291
(versions en minimum).

## v293 — Les dépenses du MJ : chaque réponse, ses tokens, son coût en euros

Nico : « dans paramètre outils j'aimerais un bouton pour voir toutes les
dépenses à chaque réponse de mon IA MJ : le nb de tokens envoyés, et si
possible le coût en euros de cet envoi ».

- depenses_ia.js (script simple, chargé avant les modules). Chaque tour du
  MJ ouvre un relevé (`DEPENSES_IA.debutTour`), refermé une fois les IA
  d'arrière-plan finies (`finTour`), ou aussitôt s'il n'y a pas de réponse.
  Il compte :
  - le narrateur : il note lui-même son usage, arrivé avec le dernier
    morceau du flux (envoyés, reçus, réflexion, cache) ;
  - les IA d'appoint du tour, relevées au passage sur les réponses de
    Gemini (`usageMetadata`). Les appels de la seconde clé (le combat) ne
    comptent pas ;
  - les images d'OpenAI, comptées sur leur demande (qualité, taille).
- Les tarifs (dollars par million de tokens, la réflexion payée comme la
  sortie, selon la date) :
  - 3.8 Flash : 0,75 / 3,75 jusqu'au 31/12/2026, puis 1,50 / 7,50 ;
  - Argon : 2 / 10 jusqu'au 30/11/2026, puis 4 / 20 ;
  - Flash-Lite : 0,30 / 2,50 ;
  - images gpt-image-2 (estimation) : 1024² à 0,006 / 0,053 / 0,211 selon
    la qualité, au prorata de la surface.
  Un modèle inconnu : tokens comptés, coût non compté (signalé).
- Les euros : taux de la BCE (api.frankfurter.dev, gardé 12 h), noté sur
  chaque ligne ; taux de secours 0,87 si la BCE ne répond pas (signalé).
- Paramètres > Outils > « Dépenses du MJ » ouvre la fenêtre :
  - quatre cumuls (dernière réponse, aujourd'hui, 30 jours, depuis le
    début) ;
  - une ligne par réponse (date, modèle et réflexion, tokens du narrateur,
    IA d'appoint, images, coût) ;
  - le détail au toucher (extrait, narrateur, appoint, images, taux) ;
  - « Effacer l'historique ».
  L'historique (300 lignes au plus) vit sur l'appareil.

corrections_v293.mjs (devenu corrections_v294.mjs en v294), sur la vraie page avec Gemini, OpenAI
et la BCE simulés, vérifie :
- le bouton et la fenêtre ;
- les tarifs selon la date, la réflexion, les images ;
- un tour complet : le narrateur (12 000 / 600 / 400), les 8 IA d'appoint
  (sans la seconde clé), le portrait, les totaux en dollars et en euros,
  l'extrait ;
- la fenêtre : cumuls, ligne, détail, note ;
- les garde-fous : BCE muette, tour sans appel, 300 lignes, effacer ;
- les versions.

Il échoue sur l'ancien code (8 échecs).

## v294 — Les dépenses du MJ : le même compteur pour tout le monde

Nico : « il faut que les coûts soient pour tout le monde peu importe qui
clique sur MJ. Même compteur pour tout le monde. »

- Chaque tour est rangé dans Firestore (Depenses_MJ/{id}) avec qui l'a lancé
  (`lancePar` : le nom du compte) et la partie. Un même lot ajoute le tour au
  compteur commun (Depenses_MJ_Compteur/global, par increment : tours,
  dollars, euros, tokens envoyés, images). Les règles Firestore l'autorisent
  déjà (toute collection pour un compte validé).
- Le dépôt Firestore (`DEPOT_DEPENSES_MJ` : ecrire, lire, effacer) est fourni
  par ia_master.js. depenses_ia.js ne garde plus rien en local, sauf un tour
  qui n'a pas pu être rangé : il attend sur l'appareil
  (`ivalis_DEPENSES_MJ_ATTENTE`) et repart avec le tour suivant.
- La fenêtre lit les 300 tours les plus récents et le compteur commun
  (« Depuis le début ») ; une colonne « Lancé par ». Si Firestore ne répond
  pas, elle le dit et montre ce qui attend sur l'appareil.
- « Effacer l'historique » efface pour tout le monde et remet le compteur
  à zéro (la confirmation le dit).

corrections_v294.mjs (dans la suite) remplace corrections_v293. Firestore en
mémoire, avec de vrais increment. En plus de tout ce que vérifiait v293, il
vérifie :
- le tour de Nico rangé dans Firestore, avec son nom et la partie ;
- le compteur commun, et rien en attente ;
- Ben lance le tour suivant : même historique, compteur additionné ;
- un autre appareil (rien en local) voit les deux tours et le total ;
- Firestore en panne : le tour attend puis repart, rien ne se perd ;
- « Effacer » pour tous.

Il échoue sur la v293 (9 échecs).

## v295 — L'Arbitre des dés : avant le MJ, une IA rapide dit s'il faut un jet

Nico : « quand on cliquera sur MJ, une IA hyper rapide analyse juste les
derniers messages des joueurs et dit si oui ou non il faut un lancer de dés.
Si non, ça lance le MJ narrateur. Si oui, elle dit aux joueurs concernés
quel lancer faire. Ça doit être rapide. »

Au début du tour du MJ (ia_master.js, `arbitrerAvantLeMJ`), sauf après un
combat :
1. Un jet demandé et pas encore lancé ? Un avertissement (« En attente : le
   jet de Thorin (Force) ») ; « Lancer le MJ quand même » ou rien.
2. Les actions des héros écrites depuis la dernière demande de jets (ou la
   dernière narration), hors jets de dés, partent à MIA_DES : Flash-Lite,
   sans réflexion, température 0, 12 s au plus. Elle reçoit la dernière
   narration et les jets déjà demandés.
3. Des jets à faire : « Arbitre des dés » les écrit dans le chat (une ligne
   par jet : « 🎲 Thorin : jet de Force — difficulté difficile (…) », et
   `Jets_Demandes`), le tour de parole repart, le MJ ne parle pas. Un
   bandeau doré l'annonce à toute la table (« À toi… » pour le joueur
   concerné). Dans la fiche, le d20 de la bonne caractéristique brille tant
   que le jet n'est pas lancé (`JETS_DEMANDES`, suivi par le chat).
   Aucun jet : le narrateur part aussitôt, sans rien écrire.

Le prompt de MIA_DES couvre :
- les six caractéristiques et leurs usages ;
- la manière qui change la caractéristique ;
- les trois conditions d'un jet (tenté, incertain, conséquence) ;
- les cas sans jet (banal, impossible, combat, déjà arbitré) ;
- un jet par héros, et les cinq difficultés expliquées.
Ses réponses sont filtrées : héros réel et auteur d'une action, carac qui
existe, difficulté connue, pas de doublon. En cas de panne, le MJ raconte
directement.

corrections_v295.mjs (dans la suite), sur la vraie page, vérifie :
- MIA_DES en premier, rapide, avec ce qu'elle lit ;
- la demande dans le chat, les jets filtrés, le tour de parole relancé, le
  verrou relâché ;
- son prompt ;
- le bandeau, le d20 qui brille (et lui seul) ;
- l'avertissement sans jet (non, puis oui) ;
- le jet lancé, puis le narrateur qui lit la demande et le résultat ;
- un tour sans jet (narrateur dans le même clic) ;
- la panne, l'absence d'action, l'après-combat, la même demande jamais
  refaite ;
- les versions.

Il échoue sur l'ancien code (20 échecs).

## v296 — Les dés se lancent à tout moment, l'Arbitre ne relance pas le tour

Nico : « il faut que les joueurs puissent faire leurs lancers de dés peu
importe à qui c'est de parler. Quand l'arbitre demande des lancers de dés,
on ne refait pas un tour de parole. Une fois les lancers faits, les joueurs
relancent le MJ et basta. »

- `lancerJetDeCaracteristique` (app.js) ne consulte plus le tour de parole :
  plus de « Action impossible : c'est à … de parler ». Le tour de parole ne
  règle plus que le chat.
- `arbitrerAvantLeMJ` (ia_master.js) n'appelle plus `relancerInitiativeChat`
  après sa demande de jets. Le bandeau dit « À toi : ouvre ta fiche et
  touche le d20 de … », sans parler du tour de parole.

corrections_v296.mjs (dans la suite) : Lyra a la parole, Thorin lance quand
même son jet de Force depuis sa fiche (Action_Des écrit, pas de refus) ;
l'Arbitre ne relance pas le tour ; le lancer ne consulte plus le tour ; les
versions. Il échoue sur l'ancien code (5 échecs).

Test mis à jour : corrections_v295 (le tour de parole ne repart plus ; le
bandeau ne parle plus du tour de parole).

## v297 — Le grimoire : l'accueil devient un vieux livre (StPageFlip)

Nico : « tout le jeu aura comme interface un vieux grimoire : on l'ouvre au
début et on navigue à travers ses pages, avec StPageFlip pour l'animation
des pages sur PC et iPad ». Première partie : l'accueil.

- StPageFlip 2.0.7 (MIT) est dans le dépôt (vendor/page-flip : le script,
  sa CSS, sa licence). Le grimoire s'ouvre donc sans CDN, et dans les bancs.
- Les images de Nico sont dans images/grimoire : la couverture, le livre
  ouvert (2000 × 1117, les deux pages en x 251 → 1765, y 62 → 1046, le dos à
  x 1008) et la texture de page. La texture a son bord lisse à gauche : elle
  est retournée en CSS pour la page de gauche. Les deux dernières colonnes
  du livre ouvert (un liseré opaque) sont rognées en CSS.
- grimoire.js / grimoire.css, #ecran-grimoire. Après l'écran noir de
  connexion (comptes.js, accueillir), le grimoire remplace l'ancien menu
  (#ecran-menu, gardé dans la page) :
  - sur fond beige, le livre fermé, couverture seule, centrée et un peu plus
    petite ;
  - un toucher : la couverture tourne, le livre ouvert apparaît et grossit,
    une petite marge en haut ;
  - page de gauche : « Les Chroniques — Ivalis — le jeu de rôle », « Imaginé
    par Benjamin et Nicolas Duval » ;
  - page de droite, bordée à la plume noire : « Journal de » et le nom du
    compte surligné, puis Nouvelle partie, Charger partie et Compte dans des
    cadres tracés à la main (SVG, tracés irréguliers fixés par une graine).
- Les pages : 0 couverture (rigide), 1-2 titre et journal, 3-4 la double
  page du chapitre choisi (remplie au clic, le livre y tourne tout seul),
  5 quatrième de couverture (jamais atteinte : le livre revient au
  chapitre). Tourner en arrière (glisser, ou « ← Revenir au journal »)
  ramène au journal. Jusqu'à la couverture, le livre se referme.
- Les chapitres :
  - Nouvelle partie : la Clé de Rune, puis le nom du groupe et son mot de
    passe ;
  - Charger partie : les sessions en cours (la liste suit Firestore), puis
    le sceau (mot de passe) ;
  - Compte : nom, e-mail, rôle, connexion automatique, demandes
    d'inscription (Nico et Ben, l'ancienne fenêtre), déconnexion, et le
    changement de mot de passe (comptes.js, `changerMotDePasseCompte`).
- Les pages passent par `PORTES_GRIMOIRE` (app.js), les mêmes vérifications
  que les anciennes modales. Une partie fondée ou réveillée appelle
  `lancerPartieChargee` : l'ancienne interface, et le grimoire s'efface par
  fondu. « Retour au menu » rouvre le grimoire sur le journal.
- Les champs, cases et boutons des pages arrêtent le doigt et la souris :
  StPageFlip n'y voit pas une page à tourner, et le clavier y écrit.
- La mise en page : le livre est posé en pixels (`autoSize` coupé). --u vaut
  1 % de la largeur d'une page, pour que le texte suive. Double page sur
  tous les écrans, au redimensionnement aussi.
- L'écran noir de connexion ne prend plus le doigt pendant son fondu.

corrections_v297.mjs (dans la suite), sur la vraie page (banc), vérifie :
- après la connexion, le grimoire (pas l'ancien menu), fond beige, livre
  fermé et couverture centrée ;
- l'ouverture (StPageFlip, zoom levé, marge en haut, pages posées au pixel
  sur le livre dessiné) ;
- la texture retournée à gauche, le titre, les auteurs, le journal (nom
  surligné, bordure à la plume, trois cadres) ;
- Charger partie : la page tourne seule, la liste en direct, le sceau, le
  champ tapé au clavier sans tourner la page, le mauvais puis le bon mot de
  passe, l'entrée en partie ;
- le retour au menu sur le journal ;
- Nouvelle partie : clé, groupe, fondation ;
- Compte : la case, le mot de passe, les demandes ;
- glisser en arrière jusqu'au journal, pas au-delà du chapitre, « Revenir »,
  refermer ;
- trois tailles d'écran ; les portes ; les fichiers.

Il échoue sur l'ancien code (8 échecs).

## v298 — Le grimoire, retouches : plus vif, la pliure, les bruits de pages, posé en bas, le doigt sans délai

Nico : « quand on clique, fais un peu plus rapide l'animation de tourner la
page » ; « il n'y a pas d'ombrage au centre du livre au niveau de la
pliure » ; « des bruits de pages tournées, quand on commence à prendre un
bout de page et quand la page se tourne complètement » ; « le livre,
descends-le au max — ne l'agrandis pas, juste descends-le » ; « sur iPad le
toucher ne se déclenche pas tout de suite, il y a un décalage ».

- Une page tourne en 0,7 s (`flippingTime`, au lieu de 1,1 s). Le zoom
  d'ouverture passe à 0,85 s, et le livre ouvert apparaît plus tôt.
- La pliure : chaque page de papier porte une ombre (::after) qui monte vers
  le dos — un creux sombre, puis la lumière qui revient — et elle tourne avec
  la page.
- Les bruits (fabrique_sons.js, sons d'événement, volume Interface ×
  Général) :
  - « page-prise » : un froissement sec de 0,2 s, quand le doigt saisit le
    coin (StPageFlip passe en user_fold) ;
  - « page-tourne » : un souffle de papier de 0,7 s qui monte avec la page,
    puis la page qui retombe (un flap sourd). Il part quand une page tourne
    toute seule (état flipping), ou, à la main, quand le doigt se lève
    au-delà du dos (c'est là que StPageFlip finit la page). Relâchée avant,
    elle retombe sans lui.
  - La couverture ne joue plus le son de clic : le bruit de page suffit.
- Même taille qu'en v297 (tout le livre tient à l'écran), mais posé en bas :
  1,2 % de marge dessous.
- Au doigt, tout de suite : les boutons et la couverture agissent au
  pointerup (posé et levé sur la même cible, sans glisser), sans attendre le
  « click » que Safari retarde. Le « click » qui suit est ignoré ; seul (souris,
  clavier), il agit. touch-action: manipulation sur la couverture et les
  boutons.

corrections_v298.mjs (dans la suite), sur la vraie page (banc), vérifie :
- 0,7 s par page, le zoom à 0,85 s ;
- la même taille qu'avant, posé en bas, les pages toujours au pixel ;
- l'ombre de pliure (styles, puis pixels : creux sombre et lumière qui
  revient) ;
- les bruits : la prise, la tourne à la main, la page relâchée qui retombe
  sans tourne, la tourne au clic, et le rendu des deux sons (durée,
  énergie) ;
- le toucher : action sans « click », pas de doublon, un click seul agit, un
  glissé n'agit pas, la couverture s'ouvre aussitôt et sans son de clic,
  touch-action ;
- les versions.

Il échoue sur l'ancien code (14 échecs). Test mis à jour : corrections_v297
(posé en bas au lieu d'une marge en haut).

## v299 — Le grimoire, partie 2 : la page prise par le bord, le vieux parchemin, les boutons du bas, l'index, le marque-page, le livre sur la carte

Nico : « je ne peux saisir la page que par les coins » ; « accélère encore » ;
« pour le bruit de posage, récupère mon vieux son de parchemin » ; « les
boutons du bas dès que l'on voit le livre » ; « la maison fera revenir à la
page principale du livre » ; « l'index : Carte du monde, Le récit, Les fiches
personnages, Les combats, Le village, Les paramètres, écrits gros, pas bien
droits, à la main, en gras, surlignés » ; « garde la map en dessous du livre,
une fois la partie chargée le livre se met par-dessus ; les boutons menu
restent en doublon à droite » ; « un petit marque-page parchemin, au-dessus du
livre à gauche, sous les pages, une feuille à lignes manuscrites dessinée à la
plume, penché ; il tourne jusqu'à l'index (éteint hors partie) ».

- La prise (grimoire.js, brancherPrise) : le grimoire suit lui-même la souris
  et le doigt (useMouseEvents coupé). Posé n'importe où dans la moitié
  extérieure d'une page puis glissé de 8 px, le geste est rejoué à StPageFlip
  (startUserTouch / userMove / userStop) comme s'il tenait le coin de ce
  côté. Un simple toucher ne tourne rien ; boutons, champs et listes gardent
  le doigt. touch-action: none sur le livre (les listes : pan-y). La feuille
  que StPageFlip injecte (.stf__parent, pan-y) est battue par l'identifiant.
- 0,5 s par page (0,7 s), zoom d'ouverture 0,75 s.
- Le parchemin (fabrique_sons.js) : clik_bouton_aniy88.mp3 se télécharge à la
  page prête et se décode à l'ouverture du son ; « page-tourne » le joue quand
  la page s'est posée (l'événement flip). Tant qu'il n'est pas là : un
  froissement bref et le « flap ». La prise reste un son fabriqué.
- Les boutons du bas (#menu-navigation-bas) : hors partie dans le grimoire,
  en partie dans l'écran de jeu. La maison, hors partie, tourne le livre
  jusqu'au journal (ou l'ouvre dessus) ; en partie, elle demande comme avant
  s'il faut quitter, puis rouvre le livre au journal.
- La partie chargée : le grimoire entre dans #ecran-jeu (z 30 : sur la carte,
  sous les fenêtres et les menus), le fond beige s'efface, la double page
  devient l'index. Les boutons du voyage se cachent sous le livre levé.
  « Nouvelle / Charger partie » du journal, en partie, posent d'abord la
  question de la maison.
- L'index : trois chapitres par page, Almendra gras italique, chacun penché et
  décalé à sa façon, surligné ligne par ligne (un trait SVG en fond,
  box-decoration-break: clone). Carte du monde : le livre se range (il descend,
  il n'en reste que le marque-page et un liseré). Récit, fiches, combats,
  paramètres : il se range et ouvre l'ancienne fenêtre. Le village : une note,
  « ce chapitre s'écrira bientôt ».
- Le marque-page : entre le livre et les pages, il dépasse au-dessus, à
  gauche, penché de 6°, texture des pages, bout en queue d'aronde, dessin SVG à
  la plume. Éteint (pâli, sans effet) hors partie, invisible livre fermé. Le
  livre rapetisse un peu sur un écran très large pour qu'il reste visible.

corrections_v299.mjs (dans la suite), sur la vraie page (banc), vérifie :
- le parchemin demandé à son adresse, décodé, joué par « page-tourne » (un la
  à 440 Hz servi à sa place), la fabrication de secours ;
- 0,5 s, zoom 0,75 s, le parchemin à la fin de la tourne ;
- la prise au milieu du bord droit, au tiers du bord gauche, au doigt ; rien
  près du dos ni sur un simple toucher ; touch-action ;
- les boutons du bas dans le grimoire, le DEV rouge, la maison (chapitre →
  journal, fermé → ouvert), le volume, la porte ;
- le marque-page : position, penche, texture, dessin, sous les pages, éteint,
  caché livre fermé ;
- la partie : livre dans l'écran de jeu, fond effacé, index, menu de droite
  au-dessus, boutons du bas, marque-page allumé, voyage caché ;
- l'index (textes, taille, police, penches, surligneur, titre), chaque
  chapitre, le livre rangé et le marque-page qui le ramène (depuis rangé, le
  journal, « Compte »), « Nouvelle partie » en partie ;
- la maison en partie, puis le retour au journal sur fond beige ;
- six tailles d'écran (marque-page dans l'écran, pages au pixel) ; versions.

Il échoue sur l'ancien code (28 échecs). Tests mis à jour : corrections_v297
(la partie ne cache plus le livre ; le fond beige sur ::before ; tourne plus
rapide), corrections_v298 (au plus 0,7 s et 0,85 s ; « page-tourne » bref).

## v300 — Le grimoire : retouches, puis le récit dans le livre (partie 3)

Retouches. Nico : « Journal d'un aventurier, sans surlignage, un peu plus
gros » ; « l'index : plus de jaune, un trait grossier à la plume sous chaque
ligne » ; « les 4 petits boutons en haut à droite » ; « le marque-page index,
plus petit » ; « en partie, le livre à la même place que dans le menu, sur le
fond beige ; il masque la carte et l'ancienne interface » ; « sur PC, une marge
raisonnable au-dessus » ; « les anciennes fenêtres s'ouvrent au-dessus ».

- Marge du haut 12 % (le livre ne rapetisse que sur un écran large).
- En partie, le grimoire entre dans #ecran-jeu (z 30) avec son fond : la carte,
  le menu de droite, les jetons, le chat et les boutons du voyage se cachent
  (#ecran-jeu.livre-leve) ; les fenêtres de z > 30 (fiches, paramètres,
  combat…) passent devant. Plus de livre « rangé » (v299).
- Index : « Le récit » va au récit ; fiches, combats, paramètres ouvrent
  l'ancienne fenêtre ; carte et village : « bientôt ».

Partie 3 (grimoire_recit.js, grimoire_recit.css, module à part) :
- Pages du livre : 3-4 l'index, 5-6 le sommaire du récit, 7… le chapitre (pair),
  puis la quatrième de couverture. grimoire.js expose window.GRIMOIRE
  (definirSuite, allerALaPage…) ; une seule mise à jour des pages s'applique
  (compteur de génération) quand plusieurs attendent la fin d'une tourne.
- Un second marque-page, une plume, décalé et penché de l'autre côté : il va
  au chapitre en cours.
- Les messages de la partie (Messages_Chat) sont relayés par app.js
  (livreRecitMessages, livreRecitPartie) sans nouvelle lecture. Le livre en
  fait des entrées : la narration (formaterTexteMJ → paragraphes, PNJ et héros
  en noms touchables), la ligne d'un joueur (Texte_Livre), l'ancienne ligne
  (« Nom : « … » »), le Destin et le Maître du Temps (récrits par un seul poste,
  réservés par transaction). L'Arbitre ne s'écrit pas ; un jet se range dans
  la marge de l'action de son héros (un petit d20 et le total, rouge sur un 1,
  violet sur un 20).
- Mise en pages : un mesureur caché de la taille d'une page ; un paragraphe
  qui déborde est coupé au mot et continue (« suite ») ; la ponctuation reste
  collée au mot ; la page de droite garde 27 % en bas pour le parchemin.
- L'encre : ce qui était là à l'arrivée est posé d'un coup ; le texte nouveau
  s'écrit à 17 mots/s (fondu d'encre), avec le grattement de la plume
  (« plume-ecrit », Fabrique) ; le lecteur sur la dernière double page suit.
- Le parchemin d'écriture sort du livre côté droit (sur les pages du
  chapitre, pour mes héros, choix si j'en ai plusieurs) ; Entrée ou la plume :
  les lettres partent en poussière vers la fin du récit (« poussiere-envol »)
  pendant que le Narrateur lite (Flash-Lite, les 4 dernières lignes du livre,
  consigne dans le code) récrit la ligne à la première personne ; la ligne
  part avec Texte (les mots du joueur, pour l'Arbitre) et Texte_Livre (pour le
  livre et le Narrateur). Sans réponse : « Nom : « mots » ».
- Le post-it « Narrateur » (côté droit) lance declencherTourIA (l'Arbitre
  d'abord). Pendant qu'il écrit (IA_En_Cours), que des dés attendent ou qu'un
  combat du récit est en cours, le parchemin rentre et le post-it s'éteint.
  L'ancien parchemin du MJ, l'écran d'attente et le bandeau des dés se taisent.
- Une note par jet demandé sort du haut du livre, penchée ; le joueur du héros
  touche son d20 → window.lancerJetPourHeros (app.js : le même jet que la
  fiche, Action_Des, la scène du dé) ; le jet tombé, la note rentre. Le dernier
  dé lancé par un de mes héros : le Narrateur repart tout seul.
- Le combat du récit (combat_rp.js) : sa note rouge sort du livre (« Le destin
  hésite… », puis « Combattre » / « Rejoindre le combat »).
- Un nom touché : une bande de papier sort à gauche avec le portrait (héros)
  ou une silhouette (PNJ sans portrait) ; un toucher ailleurs la rentre.
- Les chapitres : l'archivage du chat (ia_master.js) appelle archiverChapitre
  avant d'effacer : titre par Flash-Lite, Recits_Chapitres (numéro, titre) et
  Recits_Textes (les entrées) ; le sommaire les liste, un chapitre ne se charge
  qu'ouvert, en lecture seule. Rien ne clôt un chapitre pour l'instant (Nico).
- ia_master.js : PROMPT_NARRATEUR_LIVRE par défaut (INST_10895 en base passe
  devant) ; ligneDuLivre (le Narrateur lit Texte_Livre) ; portraits des PNJ en
  pause (PORTRAITS_PNJ_EN_PAUSE).

corrections_v300.mjs (dans la suite), sur la vraie page (banc, base en
mémoire, Gemini simulé), vérifie les retouches (journal, soulignés, boutons,
marque-page, marges à trois tailles, livre à sa place, fond, fenêtres
par-dessus), le récit (marque-page plume, index, sommaire, prose, noms, ancien
chat muet), l'encre (vitesse, texte qui grandit, plume), le parchemin
(position, poussière, Narrateur lite et ses 4 lignes, panne, post-it, verrou),
les dés (notes, propriétaire, verrou, lancer, marge, relance automatique, 1
naturel), le combat, le portrait, la mise en pages (pair, sans débord, sans
ponctuation orpheline, le lecteur suit), les chapitres (archive, titre,
sommaire, relecture), le Maître du Temps récrit, le prompt, le vrai lancer, le
retour au menu.

Il échoue sur l'ancien code (27 échecs). Tests mis à jour : corrections_v297
(« Journal d'un aventurier »), corrections_v299 (fond gardé, menu caché,
boutons dans le livre, souligné, plus de livre rangé), blessures (deux sons).

## v301 — Le parchemin d'écriture devient un marque-page ; le portrait sort du haut de la page gauche

Nico : « le parchemin où les joueurs écrivent, de la même taille mais en
marque-page au-dessus de la page droite » ; « l'image joueur / PNJ, qu'elle
sorte en haut de la page gauche et derrière les marque-pages ».

- Le parchemin d'écriture (575 × 250, en unités du livre) est glissé sous les
  pages de droite ; sur les pages du récit, il sort par le haut, légèrement
  penché, son bord supérieur irrégulier ; rentré, il disparaît tout entier
  derrière la page. La page de droite ne garde plus de marge basse.
- La bande du portrait est glissée sous les pages de gauche ET sous les deux
  marque-pages : elle sort par le haut, le nom puis le portrait ; les
  marque-pages restent devant et se touchent toujours.
- grimoire.js garde 175 unités au-dessus de l'image du livre pour ce qui en
  sort (HAUT_DES_MARQUES) : le livre ne rapetisse que si l'écran manque de
  hauteur.
- Le parchemin attendait parfois un nouvel événement pour sortir (la page
  posée après son événement « flip ») : l'interface se revérifie tant que la
  page bouge.

corrections_v301.mjs (dans la suite) vérifie : la position au-dessus de la
page droite, la taille, sous les pages, qu'on y écrit, qu'il rentre ; la
bande au-dessus de la page gauche, derrière les marque-pages (qui se touchent)
et la page, qu'elle rentre ; cinq tailles d'écran (tout reste dans l'écran,
livre posé en bas) ; les versions. Il échoue sur la v300 (9 échecs).
corrections_v300 mis à jour (positions v301).

## v302 — La carte du monde dans le grimoire ; le bouton DEV : Ancien / Nouveau ; les boîtes des zones de clic

Nico : « raccordons la carte du monde : Carte du monde dans l'index mène à la
bonne page ; côté gauche, en biais droit, un marque-page avec le dessin au
trait noir d'une terre ; à gauche cette partie de la map (IMG_2203), à droite
celle-là (IMG_2207), qui remplissent l'espace, centrées. Dans le bouton DEV
rouge : Ancien et Nouveau ; dans Nouveau, mes nouveaux outils, à commencer par
les boîtes des zones de clic, pareil qu'avant. »

- grimoire.js : en partie, la double page de la carte vient juste après
  l'index (pages 5-6) ; le sommaire du récit passe en 7-8, le chapitre en 9…
  (grimoire_recit.js). Les deux images (Cloudinary, adresses de Nico) en
  object-fit: contain, centrées, sur toute la page ; préchargées à l'entrée.
  Un troisième marque-page : une terre (globe, méridiens, parallèles, terres
  esquissées), à droite de la plume, penché de 9° vers la droite ; éteint hors
  partie. L'index et ce marque-page tournent jusqu'à la carte.
- grimoire_carte.js (module à part) + grimoire_carte.css :
  · la popup du bouton rouge reçoit deux onglets ; « Ancien » garde tout ce
    qu'elle avait (déplacé tel quel), « Nouveau » les outils du livre ;
    l'onglet est retenu (ivalis_DEV_ONGLET) ; la popup s'ouvre vers le bas
    (les petits boutons sont en haut) ;
  · les boîtes : un calque SVG posé sur la double page (unités de l'image du
    livre, 1514 × 984), visible sur la carte seulement ; mêmes gestes que
    regions_carte.js (glisser, étirer un coin, un point par clic sur un bord,
    double-clic pour l'ôter), numéros uniques tirés en transaction, jamais
    réutilisés ; base Carte_Livre/Zones ; ACTIONS_ZONES_LIVRE[numéro] pour
    les actions à venir (les cartes régionales).

corrections_v302.mjs (dans la suite) vérifie : hors partie pas de carte et le
marque-page éteint (dessin, position, penche) ; en partie, l'index et le
marque-page mènent à la carte, les deux images (adresses, chargées, contain,
centrées, page pleine), le récit en page 9 ; les onglets (popup vers le bas,
Ancien intact, Nouveau par défaut, retenu) ; les boîtes (naissance sur la
carte, transaction, calque calé, popup, glisser, étirer, point ajouté et
ôté, numéros 1-2-3, suppression en base, boîte reçue de la base, masquées,
calque caché ailleurs) ; le retour au menu (6 pages). Il échoue sur la v301
(10 échecs). Tests mis à jour : corrections_v299 et v300 (la carte en 5-6, le
récit en 9) ; corrections_v257, v274, v275 et v283 choisissent l'onglet
« Ancien » (ils cliquent les anciens outils de la popup).

## v303 — Le récit d'un seul souffle : la plume du Narrateur, la poussière plus lente

Nico : « le texte qui part dans le parchemin, réduis un peu la vitesse de
l'animation pour que ça coordonne bien » ; « l'IA qui retravaille le texte des
joueurs commence toujours par "Je vois Untel faire…", et tous les paragraphes :
ça casse le récit. J'aimerais que le récit soit fluide et continu, en
intégrant ce que disent ou font les joueurs — quitte à mettre la version
payante. »

- La poussière : chaque lettre vole 1,5 à 2,4 s (0,85 à 1,45 s avant), le vol
  entier 2 à 3,5 s ; la ligne part quand la poussière est posée ET la plume a
  fini (25 s au plus, puis la ligne telle quelle).
- La plume du Narrateur (l'ancien Narrateur lite) : Gemini 3.8 Flash (le
  modèle du Narrateur), réflexion basse ; refusé (400, 403, 404, 429),
  Flash-Lite reprend. Nouvelle consigne : écrire la suite de la dernière
  ligne du livre, dans le même paragraphe, sans la répéter ; raconter
  directement l'action ou la réplique ; jamais « Je vois / Je regarde /
  J'observe… », des débuts variés ; le « je » seulement s'il apporte quelque
  chose. Les annonces du Destin et du Temps passent par la même plume.
- La mise en pages : la ligne d'un joueur continue le paragraphe qui précède
  (narration ou autre joueur) au lieu d'en ouvrir un. Chaque mot porte son
  entrée (data-e) et son rang (data-i) : l'encre écrit chaque entrée à son
  tour, même au milieu d'un paragraphe ; le petit dé de la marge se pose sur
  la ligne du premier mot de son action (position statique, sans « top »).

corrections_v303.mjs (dans la suite) vérifie la durée du vol, la ligne qui
part après lui, le modèle et la réflexion de la plume, la consigne, le relais
de Flash-Lite, la ligne qui continue le paragraphe (et s'y écrit), le dé sur
la ligne de son action. Il échoue sur la v302 (12 échecs). corrections_v300
mis à jour (paragraphes, sélecteurs des mots, modèle de la plume).

## v304 — La clé du combat, les pages qui défilent, la flèche de suite, le nouveau Narrateur

Nico : « mets que cette IA-là utilise la même clé API que le narrateur » ;
« il va finir la page en cours et laisser le joueur tourner la page lui-même
… une toute petite flèche noire dans le coin droit de la page en bas » ; « les
noms des joueurs : juste en gras » ; « une animation de pleins de pages qui
défilent très vite, comme si la page était loin dans le livre » ; « après
avoir chargé la partie, ouvre sur la page map globale » ; « enlève le son
quand on clique sur un marque-page ou un bouton des index » ; « l'IA qui
détermine les lancés de dés semble ne pas fonctionner… le destin hésite… je
devrais pas voir ça » ; et son guide de style du Narrateur.

- La clé : l'erreur 402 venait de MIA_COMBAT (la détection d'un combat après
  chaque page du Narrateur, Gemini Flash-Lite), qui passait par la seconde
  clé. Les IA du combat (MIA_COMBAT, MIA_CHAMP_DE_BATAILLE, MIA_ENNEMIS…)
  prennent désormais la clé du Narrateur, la seconde en relais ; un 402
  (crédits épuisés) passe la main comme un 429 ou un 503.
- Les pages qui défilent : un marque-page ou un lien du livre qui mène loin
  (plus d'une double page) fait voler une liasse de 6 à 14 feuilles (42 ms
  d'écart, 0,3 s chacune), vers la gauche en avant, vers la droite en
  arrière ; le livre saute à sa page sous les feuilles. Nouveau son de la
  Fabrique : « pages-defilent ». La double page voisine se tourne comme
  avant. Plus de son de clic sur les marque-pages et l'index.
- L'ouverture sur la carte : la partie chargée, le livre tourne jusqu'à la
  double page de la carte (5-6), dès qu'il est posé.
- La flèche de suite : la plume n'écrit que dans la double page ouverte ; un
  mot plus loin attend que le lecteur tourne (le livre ne tourne plus tout
  seul). Une toute petite flèche noire au coin bas-droit de la page de droite
  dit qu'il y a une suite.
- Les héros en gras (<b class="nom-heros">), sans lien ni portrait ; les PNJ
  restent touchables.
- Le combat : la détection ne sort plus de note (« Le destin hésite… ») et
  n'empêche pas d'écrire ; la note n'apparaît qu'en préparation ou en combat.
- L'Arbitre des dés : consigne élargie (« DEMANDE UN JET dès qu'un héros
  TENTE… », « DANS LE DOUTE, DEMANDE UN JET »), Gemini 3.8 Flash réflexion
  basse (Flash-Lite en secours), 20 s au plus.
- Le Narrateur (PROMPT_NARRATEUR_LIVRE) réécrit d'après le guide de Nico : un
  membre à part entière du groupe, jamais un narrateur extérieur ; « je » pour
  ses perceptions, « nous » pour le groupe ; sens, émotions, réactions des
  compagnons ; varié, naturel, sans poésie forcée ; jamais les pensées des
  autres ; impliqué, observateur, émotif, complice ; l'exemple du chêne. La
  plume et l'annonce suivent la même voix. Le cerveau de la base
  (INST_10895) passe toujours devant le code : à recoller dans Paramètres.

corrections_v304.mjs (dans la suite) vérifie l'ouverture sur la carte, la
liasse (nombre, sens, page d'arrivée, son, pas de clic), la double page
voisine, les héros en gras, la pause de la plume, la flèche, la reprise après
la tourne, la détection muette, la note du vrai combat, l'ordre des clés et
le relais sur 402, l'Arbitre, les consignes du Narrateur et de la plume. Il
échoue sur la v303 (27 échecs). Tests mis à jour : corrections_v278 (clé du
combat), blessures (le son), v299, v300, v301, v302 (ouverture sur la carte,
héros non cliquables, pause et flèche, détection muette).

## v305 — La table : le livre posé dessus, la table suit le zoom, l'ombre portée

Nico : « voilà l'image que j'aimerais en background (la table vide) … et
l'exemple pour te montrer où placer le livre fermé dessus. Quand on ouvre et
que ça zoome un peu, la table suit le mouvement. Que l'image s'adapte à tous
les écrans ; le plus important, que le livre reste à la même place sur la
table, peu importe où l'image est tronquée » ; « l'ombre portée à droite et en
bas du livre, refais la même entre la table et le livre » ; puis « grossis un
peu la taille du livre posé sur la table ».

- La table (Cloudinary BG_tjiigl, q_auto/f_auto) est le premier enfant de la
  scène du livre : elle prend sa transformation (fermé → ouvert), donc le zoom.
- grimoire.js, TABLE : la boîte de l'image de la couverture fermée, en pixels
  de l'image (1672 × 941) : x 623, y 150, 630 de haut (560 d'abord, grossie à
  la demande), à gauche de l'encrier. Sa vraie taille est relue au chargement
  (les proportions restent).
- mesurer() : fermé, la table couvre l'écran (« cover »), recadrée autour du
  livre sans découvrir son bord ; un écran extrême garde le livre entier (le
  plancher sombre prolonge). L'échelle et le décalage de la scène fermée en
  découlent (plus de ZOOM_FERME fixe) ; ouvert, la mise en page du livre ne
  change pas. Les bords de l'image se fondent (masque) dans le plancher
  (#130c06, la couleur de son bord), visible si le livre ouvert montre plus
  que l'image.
- L'ombre : la couverture elle-même, noircie et floutée, glissée en bas à
  droite sous le livre fermé ; elle s'efface à l'ouverture. Le livre ouvert a
  la même ombre (drop-shadow en bas à droite). « Touchez le grimoire » passe en
  clair sur le bois.
- Avec le livre grossi, l'ouverture zoome peu sur iPad (× 1,01), plus sur un
  écran 16/9 (× 1,1) ; sur un 4/3 elle recule à peine.
- Corrigé au passage : depenses_ia.js écartait les IA du combat par leur clé
  (la seconde) ; depuis v304 elles ont celle du Narrateur. fetchGemini porte
  maintenant l'usage dans la requête (ivalisUsage, ignoré par fetch) et le
  relevé écarte l'usage « combat ».

corrections_v305.mjs (dans la suite) vérifie l'image et sa place dans la
scène, le plancher, la couverture à sa place sur la table (8 écrans, du
portrait au 21/9), la table qui couvre l'écran, le livre entier visible, la
table qui suit le zoom (le livre ne glisse pas dessus, pendant ni après), une
image d'une autre taille, l'ombre (forme, sens, force, effacée à
l'ouverture). Il échoue sur la v304. Tests mis à jour : corrections_v297 (la
table au lieu du beige, plus de zoom 0,82), v294 (les IA du combat repérées par
leur nom, l'Arbitre aux tarifs de 3.8 Flash), v295 (l'Arbitre de la v304),
v300 et v302 (attendre la carte après le chargement).

## v306 — L'ouverture sur la table, les pages qui défilent pour de vrai, les papiers des avatars, un seul leader

Nico : « le zoom quand le livre s'ouvre ne va pas car les tailles diffèrent :
le livre dépasse de la table et est sur la plume et l'encrier » ; « quand les
pages défilent vite, tu n'utilises pas la bibliothèque des pages… fais défiler
des pages de texte au hasard » ; « les noms cliquables ne marchent toujours
pas » ; « qu'on ne puisse pas fermer la dernière page du livre » ; « les
marque-pages grisés, range-les cachés dans le livre » ; « les avatars sortent du
côté gauche du livre, en biais, sur un parchemin usé ; le sien reste sorti dans
la partie RP ; un nom cliqué, un autre papier par-dessus, légèrement décalé » ;
« deux leaders dans le même combat : un seul par combat max » ; « il doit y
avoir une intention de combattre ; on lance le combat dès qu'il y a un acte
agressif évident ».

- L'ouverture : les deux images ne s'accordent pas (une moitié du livre ouvert
  est presque carrée, la couverture étroite) ; le livre ouvert a sa propre
  place sur la table (TABLE.ouvert : la reliure x 200, y 232, 905 de large, à
  gauche de l'encrier, sous la plume). La table a deux cadrages ; fermée, une
  transformation (--table-ferme) la ramène sous la couverture ; elle glisse de
  l'un à l'autre au rythme du zoom (0,75 s).
- Le défilement : de vraies pages de StPageFlip. 12 feuillets manuscrits
  (pageManuscrite : des phrases au hasard, parfois un croquis) ; entre la double
  page ouverte et celle qu'on cherche, le livre reçoit 2 à 6 doubles pages de
  feuillets (updateFromHtml), les tourne à 0,15 s la page (flipNext/flipPrev,
  coin du bas), puis retrouve ses vraies pages (les mêmes à l'écran) ; la
  durée revient à 0,5 s. Silencieux pendant (surTourne et la plume du récit
  attendent), un seul bruit « pages-defilent ». La double page voisine se tourne
  comme avant.
- Les noms : depuis la v304 les héros étaient en gras mais muets — ils sont de
  nouveau des liens (<b class="nom-livre nom-heros">), sans souligné. Le doigt
  posé sur un nom n'attrape plus la page (brancherPrise).
- Six pages vierges avant la quatrième de couverture (hors partie et en
  partie) ; la dernière double page vierge ne se tourne pas : le livre ne se
  referme jamais par la fin.
- Les marque-pages éteints descendent sous les pages (translateY 110 unités) ;
  allumés, ils remontent.
- Les papiers des avatars (#recit-avatars) : un étui du bord gauche de l'écran
  jusqu'à la tranche des pages ; les papiers y sont glissés à droite (cachés),
  sortis ils dépassent à gauche, penchés, parchemin déchiré (clip-path),
  bruni. #recit-avatar : son héros, sorti tant qu'on est dans le récit.
  #recit-portrait : le nom touché (héros ou PNJ), par-dessus, décalé, penché
  de l'autre côté ; un toucher ailleurs le range. Sur iPad, la place à gauche
  du livre est étroite : les papiers y font ~160 px.
- Un seul leader : apparitions.js n'en garde qu'un après le tirage (« Les deux
  chefs », « Les éclaireurs qui fuient » ; libellés des réglages mis à jour) ;
  un leader tiré, personne ne se relèvera en chef ; combat_etat.js : une
  créature « à relever en leader » tombe si un autre leader est debout.
- MIA_COMBAT (combat_rp.js) : un combat seulement sur un ACTE AGRESSIF ÉVIDENT ;
  des ennemis qui menacent, encerclent, barrent la route ou sortent leurs armes
  sans avoir frappé, c'est encore marchander, soudoyer, convaincre, fuir…

corrections_v306.mjs (dans la suite) vérifie la place du livre ouvert (loin de
l'encrier, la table couvre l'écran), les marque-pages rangés puis sortis, les
feuillets (dans le livre, écrits, différents, tournés vite, réglage rendu,
vraies pages revenues, un bruit, pas de clic, en avant et en arrière), les
papiers (le sien, à gauche, penché, déchiré ; le nom touché par-dessus,
décalé ; un héros aussi ; rangé au toucher ailleurs ; hors du récit), les pages
vierges et la dernière qui ne tourne pas, 1 500 rencontres sans deux leaders,
la relève bloquée par un leader debout, la consigne de MIA_COMBAT. Il échoue
sur la v305 (14 échecs). Tests mis à jour : v268 (un leader), v297 (les pages
vierges), v299 (marque-page rangé), v300 et v301 (les héros touchables, les
papiers à gauche, 12 pages), v302 (12/18 pages), v304 (les feuillets), v305
(le livre ouvert à sa place).

## v307 — Le récit aéré, les pages d'après déjà écrites, le post-it qui rentre, passer un combat, les peuples du monde

Nico : « quand les joueurs écrivent, fais que l'IA saute quand même une ligne
pour aérer » ; « les pages d'après : fais-les écrire directement » ; « ne replie
pas de suite le papier quand un joueur écrit ; on le replie quand le narrateur
écrit » ; « le marque-page du narrateur : qu'il rentre complètement, qu'il
ressorte quand le narrateur a fini » ; « un bouton DEV pour skip un combat,
comme gagné » ; « l'animation rouge sous les leaders à 60 % » ; « les monstres
ne suivent pas les races de mon monde : un orc » ; « le marque-page du récit :
une deuxième fois, l'index des chapitres ».

- La ligne d'un joueur ouvre son paragraphe (paragraphesDuChapitre) ; la plume
  écrit « en ouvrant un nouveau paragraphe (pour aérer le texte) » qui est la
  suite directe de la dernière ligne.
- L'encre (ecrireUnMot, placeDuMot) : hors de la double page ouverte (avant,
  après, ou le lecteur ailleurs), les mots se posent d'un coup ; seule une page
  en mouvement (ou le défilement) fait attendre la plume. Le livre ne tourne
  toujours pas seul ; la petite flèche reste.
- Le papier d'écriture reste sorti pendant l'envoi (la zone de texte en lecture
  seule) ; il rentre quand le Narrateur a la main (son tour, les dés, sa page
  qui s'écrit).
- Le post-it du Narrateur, touché, rentre tout entier sous la page (et pendant
  que le Narrateur réfléchit, attend les dés ou écrit) ; il ressort ensuite.
- Le marque-page du récit : sur la dernière double page du récit, il mène au
  sommaire (page 7) ; sinon à la dernière page (marqueDuRecit).
- DEV, onglet Nouveau : « Passer le combat (compté gagné) » (passerCombatRP,
  combat_rp.js) : le plateau se vide, l'arène revient, un message du Destin et
  le Narrateur raconte la victoire (resumeCombatPourMJ + « réglé vite »).
- .aura-leader : opacité 0,6.
- Les peuples : contexteEnnemisIvalis (lore_ivalis.js) dit « les SEULS peuples
  qui existent » et interdit orcs, elfes, nains, gobelins, trolls, ogres… (une
  bête de la région ou une créature de la mythologie antique, sinon) ; le
  dessin des pions ennemis (fabriquerTokenIA, app.js) l'interdit aussi.

corrections_v307.mjs (dans la suite) vérifie la poussière avec le papier qui
reste, la consigne de la plume, le paragraphe du joueur, le post-it rentré
(touché, verrou, page qui s'écrit) puis ressorti, les pages d'après écrites
(le livre resté page 9), le marque-page du récit une, deux, trois fois, le
bouton DEV et la victoire racontée, le halo, les peuples. Il échoue sur la
v306 (15 échecs). Tests mis à jour : v300 (5 paragraphes, le papier qui reste,
les pages d'après écrites), v303 (le paragraphe du joueur), v304 (la suite
déjà écrite).

## v308 — Les cartes régionales dans le livre

Nico : « nous allons remettre les maps régionales avec le système de
déplacement et tout ce qu'on avait fait. La map régionale va s'afficher sur une
double page qui est à elle, côté page de droite ; côté gauche le nom de la
région. Pas d'effet de nuages, juste le défilement des pages. Les cartes
régionales se trouvent sur les pages d'après la map globale. Quand la carte est
en mode paysage, tu peux l'afficher en double page. » Ses réponses : A (une
double page par région, dans l'ordre des boîtes) ; titre à la plume en haut de
la page gauche sur une carte en paysage ; pincement et molette pour zoomer, un
doigt pour glisser une carte zoomée, sinon il tourne la page ; les fenêtres du
voyage par-dessus le livre ; le livre suit le groupe et s'ouvre sur sa région ;
les outils DEV régionaux dans « Nouveau » ; l'usure gardée.

- grimoire_regions.js (nouveau) : les boîtes de la carte du livre (Carte_Livre/
  Zones) et leurs régions (1 forêt → 1, 2 vallée → 2, 3 désert → 5, 4 enclave →
  6, 5 pointe → 10, 6 Aurelya → 11, 7 Pletia → 3, 8 île → 7, 9 Atrium → 8,
  10 îlots → 13, 11 crique → 12 ; Arcaï et Volcanisse n'en ont pas). Les fiches
  gardent leurs anciens numéros (villages, terrains, POI, position du groupe).
  Une double page par boîte qui a une carte, dans l'ordre des boîtes, après la
  carte du monde (pages 7, 9, …) ; le récit vient après elles (premiereDeLaSuite
  = 7 + 2 × régions ; grimoire_recit.js lit ce décalage). Sans boîte (les tests
  d'avant), le livre ne change pas.
- Les pages : en portrait, le nom à la plume sur la page de gauche, la carte
  « contenue » sur la page de droite ; en paysage (largeur / hauteur > 1,15, lu
  sur l'image), la carte sur la double page, le nom posé en haut à gauche.
- La carte vivante : sur la double page ouverte, la vue de cartes_regionales.js
  (mode « dans le livre » : options.livre, posée dans #grimoire-livre à la place
  de la carte, cadrage « contenu », ni plongée ni nuages, ni sol ni titre) ; elle
  se cache le temps qu'une page tourne (l'image de la page tourne). Les pions,
  le tracé, les villages, les POI, le voile de nuit, l'usure suivent.
- Les gestes : la carte à sa taille, un doigt est rendu au livre (la page se
  prend) ; zoomée, ou à deux doigts (GRIMOIRE.annulerPrise), la carte garde le
  geste ; la molette zoome.
- ouvrirCarteRegionale / fermerCarteRegionale (le voyage les appelle) : le livre
  va à la région (les pages défilent) ou revient à la carte du monde. Les boîtes
  de la carte du monde (ACTIONS_ZONES_LIVRE) mènent aux régions ; en mode voyage
  « monde », elles choisissent la destination.
- La partie chargée : le livre s'ouvre sur la région du groupe (sinon la carte
  du monde) ; les pages arrivées, il y va.
- Le voyage : son bouton sur les cartes du livre (#ecran-jeu.livre-carte), rangé
  à gauche des petits boutons du haut ; ses fenêtres (vote, nuit, halte, jour)
  par-dessus le livre.
- DEV : les outils de la carte régionale (#regions-dev-carte) passent dans
  « Nouveau » quand le livre tient la partie, et retrouvent leur place dans
  « Ancien » hors du livre.
- Pas encore : le tracé d'un voyage d'une région à l'autre ne se dessine pas
  sur la carte du monde du livre (il vit sur l'ancienne carte du monde) ; le
  groupe y arrive, le livre va à la région.

corrections_v308.mjs (dans la suite) vérifie les pages (ordre, noms, paysage,
le récit décalé), l'ouverture sur la région du groupe, la carte vivante (place,
cadrage, titre, pion), sans nuages, le zoom à la molette, le glisser zoomé, la
page prise à un doigt (la carte cachée pendant la tourne), la région suivante
en portrait, les boîtes du monde, ouvrir/fermer, le bouton du voyage (monde,
région, pas dans le récit), les outils DEV dans « Nouveau », une destination
proposée d'un toucher, la sortie de partie. Il échoue sur la v307 (13 échecs).
Tests mis à jour : v302 (les boîtes masquées restent des liens).

Après la suite complète (v308) :
- grimoire_regions.js ne touche plus à rien hors partie (sa veille de 0,18 s
  déplaçait la fenêtre du descriptif d'une région assez pour faire partir son
  enregistrement trop tôt : corrections_v274). Les outils DEV régionaux changent
  d'onglet seulement en entrant et en sortant de la partie.
- allerALaPage : demandée pendant qu'une page tourne (ou que les pages
  défilent), la page voulue attend que le livre se pose (3 s au plus, la
  dernière demande l'emporte) ; l'ouverture d'une partie (vers la carte ou la
  région du groupe) cède la place à une navigation du joueur.
- corrections_v299 : le bouton du voyage se montre sur la carte du monde du
  livre (le livre posé).

## v309 — Le Grimoire des Races dans les combats du récit

Nico : « le descriptif des races est inscrit dans la BDD, et je les rentre dans
les Paramètres, onglet Race. Récupère l'accès ici. »

- combat_rp.js : window.chargerRacesDuMonde() lit Monde_Races (Nom,
  Descriptif_Physique, Place_Monde) avec le compte du joueur, à chaque combat
  (une race modifiée dans les Paramètres compte au combat suivant), et range les
  fiches nommées dans window.RACES_MONDE. Les fiches sans nom sont ignorées.
- lore_ivalis.js : window.peuplesDuMonde() — les fiches du Grimoire d'abord
  (« - Vargen : APPARENCE : … — PLACE DANS LE MONDE : … »), puis les peuples
  écrits dans le code que le Grimoire n'a pas encore (Vargen et Vargens sont le
  même peuple : singulier, pluriel et accents confondus). contexteEnnemisIvalis
  s'en sert ; l'interdit (orc, elfe, nain, gobelin…) demeure. Sans fiche lue
  (base injoignable), la liste écrite dans le code reste.
- MIA_ENNEMIS (le récit, puis l'habillage) : une règle « L'APPARENCE D'UN
  PEUPLE » — la description physique suit fidèlement l'apparence du Grimoire,
  puis ce qui est propre à l'individu.
- Les pions : window.racesNommeesDans(texte) retrouve les peuples du Grimoire
  qu'une description nomme (« un guerrier vargen », pas « gobelin ») ; leur
  apparence s'ajoute au prompt du médaillon (« What a Vargen looks like in this
  world: … », deux peuples au plus). Une bête sans peuple garde sa description.
- monstres.js : window.nommerMonstresIA (MIA_BESTIAIRE) relit aussi le
  Grimoire avant de composer le monde.

corrections_v309.mjs (dans la suite), monté sur le banc du combat RP (v278) avec
trois fiches Monde_Races (Vargen, une race inventée « Sylvaride », une fiche
vide), vérifie la liste sans Grimoire, la lecture, le monde donné aux IA (un
seul Vargen, la race inventée, les peuples restants, l'interdit), la recherche
d'un peuple dans un texte, un combat forcé jusqu'aux pions (le Grimoire relu,
la règle de MIA_ENNEMIS, l'apparence ajoutée aux pions vargens et pas au loup),
monstres.js et les versions. Il échoue sur la v308 (14 échecs).

## v310 — Papier d'avatar entre les feuillets, défilement plus vif, pliure et brûlures sur les cartes du livre, marque-page de la marche

Nico : « l'image des avatars sur le bord gauche : le double en hauteur et
toujours coincée dans les pages du dessous ; enlève la bordure cadre, juste un
vieux morceau de parchemin qui dépasse ; le nom en titre, gros, en bas » ;
« le défilement rapide : un tout petit peu plus vite » ; « sur les maps
régionales sur les deux pages, l'ombre de la pliure par-dessus l'image » ;
« remplace le bouton de marche par un marque-page en haut à droite du livre,
qui ne se montre que quand il peut être utilisé » ; « au dézoom d'une carte
régionale, pas plus petit que l'image à l'ouverture de la page » ; « l'effet de
brûlure au pinceau se fait très très mal sur la page ».

- Les papiers d'avatar (grimoire_recit.css/js) : le portrait fait 2,5 fois sa
  largeur en hauteur (deux fois l'ancien), sans cadre ni ombre, ses bords fondus
  dans le parchemin (masque radial, image en « multiply ») ; le nom en titre
  (Almendra, 5,2 % de page) en bas. Les couches hautes de la tranche (x 200 →
  251 de l'image du livre, .recit-tranche) repassent par-dessus les papiers :
  ils sortent d'entre les feuillets ; leur contenu se centre sur la part visible,
  une ombre marque l'entrée sous les feuillets.
- Le défilement des pages (grimoire.js) : 0,12 s la page (0,15 s avant).
- La pliure (grimoire_regions.js/css) : #region-pliure, posée dans le livre
  par-dessus la carte vivante (z 42), la même ombre que les pages ; les deux
  moitiés en paysage, la droite seule en portrait ; elle part pendant les
  tournes (la veille suit maintenant les changements d'état du livre).
- Les brûlures : sous la carte vivante, l'image de la page (intacte) se voyait
  dans chaque trou brûlé — d'où « très très mal ». Les images des pages sont
  maintenant dans une boîte exacte (.region-carte-cadre, plus d'object-fit) qui
  porte le même bord de parchemin (bords_parchemin.js, même graine, même usure,
  rebrûlée quand l'usure validée change) ; sous la carte vivante, elles
  s'effacent (.sous-la-vue) : les trous montrent le papier du livre. Pendant une
  tourne, c'est la page brûlée qu'on voit.
- Le dézoom (cartes_regionales.js) : dans le livre, la taille de la place de la
  carte se lit sans le zoom de la scène (offsetWidth/Height) — mesurée pendant
  l'ouverture du livre, la base était trop petite et le dézoom allait sous la
  taille de la page. La veille recadre aussi quand cette place change de taille.
- Le marque-page de la marche (grimoire.js/css, voyage_groupe.js) :
  #grimoire-marque-marche, des pas de sandales à l'encre, en haut à droite du
  livre (x 1636). window.etatVoyageLivre() dit s'il sert : une partie, ni voyage
  en route, ni combat. Il sort sur les cartes du livre (le monde, une région),
  rentré ailleurs ; le toucher bascule le choix de la destination (doré pendant
  le choix, retouché il annule). Le bouton du voyage est caché sur le livre.

corrections_v310.mjs (dans la suite) vérifie la pliure (paysage, portrait,
pendant une tourne, la carte toujours touchable), les pages brûlées (bord sur
chaque image, effacées sous la carte vivante, rebrûlées après validation, un
trou qui montre le papier — au pixel —, revenues pendant une tourne), le dézoom
borné (mesuré pendant l'ouverture, à la molette), le marque-page de la marche
(place, toucher, annulation, combat, monde, récit), les papiers d'avatar
(hauteur, sans cadre, nom en bas, la tranche par-dessus, celui d'un nom touché)
et le défilement. Il échoue sur la v309 (18 échecs). Tests mis à jour : v306
(le défilement à 0,12 s).

## v311 — L'arrivée au POI dans le livre, le récit ouvert là où on n'a pas lu, les fenêtres qui défilent, les ciseaux des cartes

Nico : « mon groupe s'est déplacé vers un POI : l'avatar de mon perso est apparu
en gros à droite de l'écran » ; « le narrateur a écrit sur 3 pages, ça m'a ouvert
direct à la troisième ; si je n'ai pas lu la suite, que ça s'ouvre là où je n'ai
pas encore lu » ; « sur iPad, l'onglet Paramètres s'ouvre beaucoup trop grand ;
dans Outils, mets une barre de défilement ; pareil pour la popup DEV rouge » ;
« à côté du pinceau pour brûler les maps, crée-m'en un pour supprimer des
morceaux de map ». (La brûlure : « en dessous de la map brûlée il y a la map
intacte » — c'était bien ça, corrigé en v310.)

- L'arrivée au POI (voyage_groupe.js), le feu de camp, le retour d'un combat
  appelaient window.ouvrirChatbox : l'ancien chat s'ouvrait par-dessus le livre
  (avec le grand avatar du héros). grimoire_recit.js l'enveloppe comme les autres
  morceaux de l'ancien chat : dans le livre, c'est le récit qui s'ouvre.
- Là où on n'a pas lu (grimoire_recit.js) : le livre retient, sur ce poste et
  pour chaque partie (localStorage ivalis_livre_lu_<partie>), le dernier mot écrit
  qu'on a eu sous les yeux (la double page ouverte, posée, sur le récit). Le
  récit (marque-page, index, POI) s'ouvre sur la double page du mot suivant ;
  tout lu, ou rien de retenu, la dernière. Retouché sur cette double page, le
  marque-page mène au sommaire (v307).
- Les Paramètres (style.css) : chaque étape de #conteneur-parametres tient dans
  l'écran (hauteur visible − 110 px) et défile, au doigt (pan-y), avec une barre
  de défilement fine et brune ; la popup DEV rouge aussi (sa barre ; ouverte vers
  le bas sur le livre, elle s'arrête avant le bas de l'écran, grimoire_carte.css).
- Les ciseaux (cartes_regionales.js, bords_parchemin.js, index.html) : un second
  calque « coupe » (✂️ Morceaux retirés, peint en bleu), enregistré dans la fiche
  (Cartes_Regionales/{n}.Coupe, même codage que l'Usure). Le bouton Ciseaux est
  juste à côté du pinceau : le pinceau brûle (l'usure), les ciseaux retirent ; la
  gomme efface sur le calque en cours ; « Valider les morceaux retirés ». Dans le
  calcul du bord (même graine), au-delà du seuil le papier manque : un bord
  d'arrachement tordu, effiloché, avec sa frange de fibres et un liseré bruni. La
  carte vivante et les pages du livre (grimoire_regions.js) sont découpées.
- Le bandeau des erreurs (index.html) n'affiche plus une image ou un son qui ne
  se charge pas (« erreur inconnue », sans rien d'utile) ; les modules qui ne se
  chargent pas, oui.

corrections_v311.mjs (dans la suite) vérifie ouvrirChatbox et le feu de camp
dans le livre, le dernier mot lu retenu, le récit ouvert sur la première double
page non lue (trois pages écrites pendant qu'on était sur la carte), puis la
dernière une fois tout lu, puis le sommaire ; les Paramètres (Outils) et la popup
DEV sur un petit écran (dans l'écran, défilement, barre) ; les ciseaux (le calcul,
le bouton à côté du pinceau, le calque, la peinture, l'enregistrement, la carte et
les pages découpées, le papier vu au pixel, le pinceau qui brûle toujours) ; une
image introuvable sans bandeau. Il échoue sur la v310 (13 échecs).

Après la suite complète (v311) : corrections_v299 et corrections_v308 vérifient
maintenant le marque-page de la marche (v310) sur les cartes du livre, à la place
de l'ancien bouton du voyage (caché sur le livre). Les autres échecs de la suite
sont ceux d'avant (v274 passe seul ; v289, v243, v251, v254, v256, v267,
animations_en_jeu_2, jauges_selection, saut_deplacement, fabrique_sons, studio_* :
connus, au timing ou sans Internet).

## v312 — Le grand lot : menu et sommaire du livre, arbitre des dés, Narrateur plus sobre, dictée, piste d'initiative

Les demandes de Nico (un long message, puis trois ajouts) et ce qui a été fait :

- Le livre ouvert ne se referme plus (grimoire.js) : la prise à la main sur le bord
  gauche de la première double page est refusée ; arrivé malgré tout à la
  couverture, il se rouvre sur la page 1.
- Le menu principal (la page du journal) : Nouvelle partie, Charger partie,
  Paramètres, Compte, Quitter le jeu (« Quitter la partie » en partie). Les
  Paramètres passent sur la page entière (body, au-dessus du livre) : hors
  partie, ils vivaient dans l'écran de jeu caché. Les réglages du son sont dans
  leur première fenêtre, pour tous, avant le mot de passe. Les boutons du haut à
  droite (volume, maison, porte) disparaissent sur le livre ; le DEV reste.
- Le sommaire (l'ancien Index) : le titre de la partie dessous ; I- Aventuriers,
  II- Carte du monde, III- Le village, IV- Les combats, V- Le récit (les Paramètres
  en sont sortis) ; l'image de Nico (IMG_2057) en fond, à 20 %, étirée sur la
  double page (200 % × 100 %, une moitié par page). La police des titres :
  Berkshire Swash (OFL, images/polices/berkshire_swash.woff2), avec !important —
  style.css impose « * { font-family: Almendra !important } », qui écrasait déjà
  les polices du livre.
- Les marque-pages : plus de marque-page de la carte ; le sommaire, une étoile ; le
  récit, une plume redessinée ; un nouveau, ≡ (trois traits), le plus à gauche, qui
  ramène à la page principale (en partie ou non).
- iPad : sous 900 px de haut, 4 % de marge sous le livre (au lieu de 1,2 %) : il
  remonte.
- Le papier d'avatar (grimoire_recit) : l'image descend jusqu'au bord déchiré (et
  un peu au-delà) ; le nom, doré, en Berkshire Swash, sur une seule ligne dont la
  taille s'ajuste à la largeur ; un toucher ouvre la fiche du héros
  (window.ouvrirFichePerso).
- Les éléments autour du livre (avatar, post-it, encart d'écriture) ne bougent
  plus pendant une tourne ni un défilement : leur état se fige jusqu'à ce que le
  livre se pose.
- La dictée : une tête qui parle, à l'encre, au-dessus de la plume. L'ancien bouton
  du chat ne recopiait que la phrase en cours (depuis resultIndex) : une pause
  effaçait le reste. Ici, toutes les phrases de la séance restent, et une écoute
  coupée par un silence reprend toute seule, à la suite ; un toucher l'arrête.
- L'arbitre des dés (ia_master.js) : il passe par window.fetchGemini (les deux
  clés, relais sur 402/429/503), essaie le modèle du Narrateur 12 s puis
  Flash-Lite sur n'importe quel échec (délai, coupure, 500, réponse sans outil),
  lit aussi une réponse en texte JSON. Le Narrateur relaie aussi la seconde clé,
  et relance en 0,4 s (au lieu de 4 s) après une coupure réseau
  (ERR_QUIC_PROTOCOL_ERROR). window.__arbitreDesBanc pour les bancs.
- Le Narrateur (environnement_mj.js, toujours ajouté au contexte, même avec le
  prompt des Paramètres) : la région est un décor de fond, pas une usine à
  rencontres ; au plus un événement à la fois ; dans un lieu, le récit tourne
  autour de lui ; un bluff de héros n'est pas un fait ; l'Antiquité, sans
  arbalète. Les héros du groupe (genre, peuple, classe au féminin, allure) lui
  sont envoyés ; la plume du Narrateur lite accorde aussi le genre.
- Les PNJ (MIA_CASTING, le détecteur de MIA_PNJ) : seulement ceux qui comptent ;
  pas de fiche pour un nom inventé dans un bluff ; MIA_PNJ : équipement antique.
  MIA_BESTIAIRE n'a plus « arbalétrier » ; le dessin des pions refuse l'arbalète.
  MIA_POI : « un lieu, pas une foire ».
- Le combat : la piste d'initiative ×1,14 (au lieu de ×1,7), sans jauges ;
  MIA_TERRAIN_COMBAT avec le modèle du Narrateur (et sa réflexion), une consigne
  de sobriété (dans le doute, pas de mur), 30 éléments au plus, plafond des cases
  bloquées 30 %.
- La carte du monde du livre (grimoire_regions.js) : le pion du groupe au centre
  de la boîte de sa région, la route en pointillé d'une boîte à l'autre pendant un
  voyage (ou sa proposition), le groupe qui y avance.
- Abandonné à la demande de Nico : les morceaux de vieux scotch.

corrections_v312.mjs (dans la suite) vérifie tout cela ; il échoue sur la v311
(36 échecs). Tests mis à jour : v299 (boutons du haut, ≡, son, sommaire, étoile,
marge), v300 (marge, cinq entrées), v302 et v306 (plus de marque-page de la
carte), v310 (le papier d'avatar), v287 et v270 (la piste ×1,14).

## v313 — Les Aventuriers dans le livre, l'écriture des titres au choix, le début des combats

- Les fiches dans le livre (grimoire_fiches.js, grimoire_fiches.css) : « I- Aventuriers »
  mène aux clans (un par joueur, « Clan de Benjamin », le sien d'abord), leurs héros
  dans l'ordre de création (« Nom - Classe » ; Cree_Le sur les nouveaux héros). Un
  toucher ouvre le héros : l'avatar en pleine page et son nom doré qui s'ajuste ; le
  niveau et sa jauge au crayon (sans XP), la race et la classe, les caractéristiques,
  PV / fatigue max / régénération, les talents, réflexes et résistances, les
  blessures — un appui long dit ce que c'est. Puis les compétences (bannières dessinées
  en code, sans couleur de joueur ; la carte monte à l'encre sur la page de droite,
  « Mémoriser pour le combat »), la Forge sur sa double page (la Forge de
  competences.js rangée dans le livre ; à droite le codex des effets), l'inventaire
  (richesse en laiton et bronze, 30 bronzes = 1 laiton, pièces dessinées ; armure,
  mains, stockage d'une arme : Ranger / Prendre en main) et, en mode DEV, un « Dev »
  souligné qui mène aux pages du panneau DEV (l'onglet DEV de l'ancienne fiche, rangé
  dans le livre). window.ouvrirFichePerso ouvre le livre quand il est là (pas en
  combat) ; l'ancienne fenêtre reste derrière, cachée, et garde ses rôles. Les pages
  des Aventuriers viennent après le récit (il s'arrête à sa dernière page).
- Plus d'image générée pour une compétence (window.ILLUSTRER_COMPETENCES la rallume).
- L'écriture des titres (police_titres.js) : Paramètres → « Choisir l'écriture », 25
  écritures manuscrites (Google Fonts) ; Homemade Apple par défaut ; --police-titres,
  --echelle-titres, --poids-titres. Berkshire Swash ne sert plus que de repli.
- Le livre s'ouvre sur le sommaire en partie ; « V- Le récit » mène au sommaire des
  chapitres (le marque-page plume, à la page à lire).
- Les voyages : seulement vers une région limitrophe ou une île proche (contours de la
  carte du monde à 3 % près ; Carte_Monde/Regions.Voisins corrige, en DEV).
- Le lieu (POI) qui ne naissait pas : transactions réessayées (failed-precondition…),
  création relancée par le poste rechargé, reprise par un autre au bout de 4 min,
  bouton « Réessayer de révéler le lieu ».
- Le combat : la note du récit refaite à l'encre (sans animation) ; la grille validée
  d'office ; une page « Qui vous fait face ? » où un joueur valide les ennemis avant que
  leurs pions ne soient dessinés.

corrections_v313.mjs vérifie tout cela (16 échecs sur la v312). Tests mis à jour :
v278, v279 (grille, ennemis), v299, v300, v302, v304, v308, v310, v311, v312 (ouverture
sur le sommaire, écriture, Aventuriers, récit), v309 (validation des ennemis).

## v314 — Le livre retouché, MIA_ILLUSTRATEUR, les ennemis à décocher, les images des combats effacées

- Le marque-page du Narrateur : moins large (150 au lieu de 190), le coin du haut
  arraché (déchirure en dents de scie, liseré bruni) ; l'icône au-dessus du mot.
- Le papier où l'on écrit et le papier de l'avatar : vieillis (bords roussis, anneaux
  et auréoles de café, en gradients CSS par-dessus la feuille).
- Les taches de café du récit (grimoire_recit.js, tacheDeCafe) : une page sur quatre
  environ, légères (opacité 0,13 à 0,25), taille et place au hasard, stables d'un
  affichage à l'autre (graine = partie + page, mélangée FNV-1a + mulberry32 : le
  petit hasard du récit donnait des suites voisines pour des graines voisines).
- La couverture : l'image de Nico (IMG_2214) ; ses proportions sont relues au
  chargement (la place du livre fermé sur la table en dépend).
- Le combat : la page « Qui vous fait face ? » n'est plus qu'une liste à décocher
  (un décoché quitte le combat, son pion n'est pas dessiné ; au moins un adversaire au
  départ). À toute fin d'un combat du récit (gagné, perdu, passé ou abandonné en DEV),
  la carte dessinée (Combats/Cartes) et les pions des ennemis (Tokens/Ennemis)
  s'effacent de Cloudinary (effacerImagesDuCombat ; jamais l'arène ni le portrait
  d'un PNJ ; oublierImages accepte seulementHeros).
- MIA_ILLUSTRATEUR (illustrations_recit.js) : après chaque réponse du Narrateur (le
  poste qui l'a fait parler), Gemini lit les derniers messages des joueurs et la
  réponse : un moment drôle, dramatique, attachant ou un lieu saisissant ? Si oui (et
  au plus une fois toutes les deux réponses), un croquis à la plume sur fond magenta
  (gpt-image, qualité « low » comme les pions ; les portraits des héros présents — et
  des PNJ connus — en références nommées, comme pour les avatars ; détouré par
  televerserImageDetouree), rangé sur le message (Illustration : Url, Ratio, Taille au
  hasard 0,42-0,82). Le livre le pose après les paragraphes, à gauche, au milieu ou à
  droite, et il monte à l'encre la première fois. Les PNJ nommés de la réponse sans
  portrait (deux au plus) : leur croquis en pied (1024 × 1536), rangé dans leur fiche
  Monde_PNJ (créée s'il le faut), et posé en pleine page (Portraits_PNJ), leur nom
  dessous. window.REGLAGES_ILLUSTRATIONS (actif, ecart, qualite, tailles).

corrections_v314.mjs vérifie tout cela (9 échecs sur la v313). Tests mis à jour :
v278 (la liste à cocher), v297 et v305 (la nouvelle couverture ; v297 la sert en local).

## v315 — La fiche à l'aquarelle, les talents dans le livre, la carte aux symboles du combat, l'illustrateur qui voit les héros

- Le sommaire : les chiffres romains (I-, II-…) prennent l'encre des titres (`color: inherit`),
  au sommaire du livre comme à celui du récit.
- Les taches de café des pages du récit sont retirées (tacheDeCafe, .tache-cafe) ; les
  papiers vieillis (écriture, avatar) restent.
- La fiche : sous le nom de l'avatar, une ombre noire (plus le papier clair qui remontait),
  ombres portées du nom en noir.
- Les lavis d'aquarelle (grimoire_fiches.js, lavis) : un SVG sous le texte (z-index -1,
  encart isolé), deux ou trois flaques aux bords déplacés par un bruit (feTurbulence +
  feDisplacementMap), le pigment plus dense au bord, un grain qui marbre ; graine fixe.
  Points de vie rouge, fatigue jaune très léger, régénération vert très léger, blessures
  rouge tacheté (un voile et des gouttes), race et classe beige nuancé (trois tons).
- La carte de compétence : les symboles du combat (ligneEffetsCarte : l'explosion, la
  baguette, la tête qui ondule, la croix des soins, le chiffre vrai), repeints pour le papier ;
  la petite cible et la portée (distanceEncartCarte) ; la zone en hexagones à l'encre
  (dessinZoneCarte) ; un lavis gris léger qui déborde sur un bord tiré au hasard.
- Les talents : une double page après la fiche (tal-g, tal-d) — les sept lignes de
  talents.js sous leur médaillon, valeur de la carac, compte ; chaque talent coché s'il est
  pris, cerclé d'or s'il peut l'être (un toucher : demanderTalent pour ce héros), pâli et
  cadenassé s'il manque la carac ; un appui long : son effet. « Talents » sur la fiche y mène.
- MIA_ILLUSTRATEUR : les héros se lisent dans PERSOS_JOUEURS_PARTIE ET PERSOS_PARTIE (la
  première pouvait être vide : aucun héros, aucune référence, trois inconnus) ; ceux du croquis
  = nommés par l'agent + nommés dans sa description (+ ceux que cite le Narrateur s'il parle
  du groupe sans nommer) ; même procédé que l'avatar rhabillé (portrait de référence en PNG
  sur le magenta, image[] vers /images/edits, nom + genre/race/classe annoncés) ; un portrait
  existant mais illisible : pas de croquis ; un héros sans portrait : décrit en mots. Qualité
  « medium », dépôt q_auto:best. Prompt : seulement l'essentiel, pas de décor sauf s'il sert.

corrections_v315.mjs vérifie tout cela (19 échecs sur la v314). Tests mis à jour : v313 (les
effets de la carte), v314 (plus de taches ; qualité medium).
- (v315, suite) Les talents : leur effet écrit en toutes lettres à côté du nom (pour ce héros
  s'il l'a pris, la règle sinon), une colonne façon table de manuel ; donc deux doubles pages
  (tal-g, tal-d, tal2-g, tal2-d : Général + Force | Dextérité + Constitution, Intelligence +
  Sagesse | Charisme + légende). La carte de compétence : le lavis gris remplit presque tout
  le rectangle (une grande flaque superelliptique, des reprises plus sombres) et déborde
  toujours sur un bord. corrections_v315 : les effets visibles, les quatre pages sans
  débordement, le lavis couvrant ≥ 85 % de la carte.
  Suite complète : rien de nouveau ; v267 échouait déjà sur la v314 (caméra du combat),
  v274 passe seul (minuterie), v238/v249/v286 passent seuls.

## v316 — Le détail des pourcentages (fiche, Forge), le papier où l'on écrit, abîmé

- ligneEffetsCarte(data, lanceur, { pourcentages: true }) (combat.js) : écrit aussi les
  descriptions chiffrées en % (et, sous un montant, ce qu'il porte en % : « 20 % de chance de
  renverser ») ; sans l'option (l'encart du combat), rien ne change.
- La carte de la fiche (grimoire_fiches.js, corpsDeCarte) l'emploie ; la Forge du livre montre
  sous l'enclume l'aperçu de l'encart de la technique en cours (window.carteEnCoursDeForge,
  competences.js : ce qui serait forgé, sans rien écrire), à chaque retouche.
- Dans le livre, le bandeau de la Forge (cap, fatigue, initiative) ne colle plus en haut de la
  page qui défile (il recouvrait les effets).
- Le papier où l'on écrit (grimoire_recit.js, papierDechire) : une découpe déchirée calculée
  (graine fixe) — le haut arraché en dents irrégulières avec deux accrocs, le coin haut gauche
  mangé, des entailles sur les côtés —, le liseré de fibres claires et le roussi qui suivent la
  déchirure, des fibres qui dépassent ; le grain du papier (bruit SVG), des rousseurs, un pli
  de coin, des bords plus foncés.

corrections_v316.mjs vérifie tout cela (13 échecs sur la v315).

## v317 — Les jets de dés demandés pour de bon : le filet des mots sous l'Arbitre IA

Nico : « je n'ai pas encore vu une seule fois le MJ demander des jets de dés pour les
actions de mes joueurs ». L'Arbitre IA (MIA_DES) parlait seul : s'il échouait (délai,
refus, réponse sans décision) ou répondait « aucun jet », le Narrateur racontait
directement, sans rien laisser voir.
- jetsParLesMots (ia_master.js) : une lecture sans IA de la dernière action de chaque héros ;
  une tentative nette demande son jet, par la caractéristique de sa manière (se cacher,
  crocheter, voler, sauter, sans bruit → DEX ; enfoncer, forcer, escalader, nager → FOR ;
  convaincre, mentir, intimider, marchander → CHA ; déchiffrer, se souvenir, enquêter → INT ;
  fouiller, chercher un indice, écouter aux portes, pister, soigner → SAG ; résister au
  poison, retenir son souffle → CON). Jamais pour un combat, une parole entre guillemets,
  une question, un regard, ouvrir ou pousser une porte ordinaire.
- arbitrerAvantLeMJ : les jets de l'IA, plus ceux du filet pour les héros que l'IA n'a pas
  servis ; window.DERNIER_ARBITRAGE garde le diagnostic (actions lues, jets par l'IA, par
  les mots, l'erreur de l'IA s'il y en a eu une) ; la console le dit aussi.

corrections_v317.mjs vérifie tout cela (3 sections en échec sur la v316). Test mis à jour :
v295 (« MIA_DES en panne : le MJ raconte quand même », avec une action sans risque : une
tentative nette reçoit maintenant son jet même l'IA en panne).

## v318 — L'illustrateur sans inconnus, la Forge retouchée, Palatino, le marque-page plume, les vraies dépenses, l'ordre des pages

- MIA_ILLUSTRATEUR : le chroniqueur (le « je », le « nous » du Narrateur) n'est jamais
  dessiné (consigne à l'agent, et sansLeNarrateur retire de la description les phrases qui
  parlent de lui) ; le dessinateur reçoit le compte exact des figures et leurs noms
  (« EXACTLY 3 figures: Kaya, Varos, a stray wolf »), personne d'autre ; un lieu : « No person
  at all ». Que du noir sur le magenta : aucun blanc, l'intérieur des figures reste magenta.
  Le croquis toujours centré sur la page.
- La Forge du livre : le bandeau défile avec la page ; un lavis léger dans ses bulles (cap
  beige, fatigue jaune, initiative bleue, aide verte ; caché hors du livre) ; plus de rond
  « + » ; le codex sans fond blanc (chaque effet dans un cadre d'encre, voile beige léger).
- Le récit en Palatino (Palatino, Palatino Linotype, Book Antiqua…, !important).
- Le marque-page du récit : exactement la plume du papier d'écriture (SVG_PLUME), un peu
  plus petit que les autres.
- L'ordre des pages de la fiche : avatar et caracs, compétences, inventaire, talents (deux
  doubles pages), Forge, puis le DEV.
- Les dépenses (depenses_ia.js) : tout compte — hors d'un tour du MJ aussi (relevé « Hors
  MJ » refermé après 90 s de calme : avatars, pions, cartes du combat, croquis, portraits,
  IA du combat) ; les images au coût exact lu dans la réponse d'OpenAI (texte 5 $, images de
  référence 8 $, image produite 30 $ le million), sinon la grille d'OpenAI par format (et
  1 600 tokens par référence jointe) ; les IA du combat comptées à part ; les tokens en
  cache chez Gemini à 10 % ; la TVA de 20 % ajoutée à l'affichage (case cochée d'office).

corrections_v318.mjs vérifie tout cela (15 échecs sur la v317). Tests mis à jour : v294
(les nouveaux prix, le cache, la TVA décochée pour comparer, les libellés), v315 (l'ordre
des pages).

## v319 — La création de personnage dans le livre

- Page du clan : « + Un nouvel aventurier » encadré à la main, une aquarelle ocre dedans.
  Le clic ouvre la création dans le livre (grimoire_creation.js / .css) ; l'ancienne
  fenêtre reste en secours si le module manque.
- Les pages de la création sont éphémères : insérées après les clans, retirées dès que le
  héros est né (ou qu'on renonce, « Renoncer à ce héros » en bas de chaque page).
- Les peuples (window.DONNEES_RACES, tiré de creation_personnage.js) : page de gauche le
  lore, l'encart « En jeu » et l'atout, le choix Mâle / Femelle / Se cherche ; page de
  droite vide (les images viendront). Des marque-pages aquarelle (une couleur par peuple)
  dépassent du bord droit, pas alignés (décalage et angle tirés une fois).
- Les classes : l'image de fond de la classe sur la double page, page de gauche estompée
  en dégradé sous le descriptif (paliers niv. 1 / 5 / 10 à l'encre) ; « Choisir cette
  classe », ou la raison si le peuple l'interdit. Leurs marque-pages remplacent ceux des
  peuples (une section à la fois).
- Le Pisteur : une double page « Votre compagnon » (nom, description, « Il me suit ») avec
  un loup à la plume en emblème, couronné de laurier, page de droite.
- Les champs : les blocs de l'ancienne fenêtre (Identité, Visage, Détails, Corps,
  Apparence, Équipement, Autres) déplacés dans deux doubles pages, puis rendus à la
  fenêtre ; la logique (champs du peuple, validation) est la même.
- La naissance : « Donner vie à ce héros » → page de gauche la plume et la barre d'encre
  du portrait avec les phrases ; page d'en face la répartition des caractéristiques (sans
  « Annuler »). Validée, les pages s'effacent et la fiche du héros s'ouvre dans le livre.

corrections_v319.mjs vérifie tout cela (9 échecs sur la v318).

## v320 — Les marque-pages de la création sortent de sous les pages

- Les marque-pages des peuples et des classes ont leur racine sous la page de droite
  (cachée par elle, avec l'ombre de la page posée dessus), passent sur la tranche et
  dépassent de la couverture. Ils pivotent là où ils sortent de la page.
- Pas tous droits : environ un sur trois presque droit (moins de 1°), les autres penchés
  (2,6° à 6° pour les peuples, 2° à 4,2° pour les classes, d'un côté ou de l'autre).
- Retouches v319 : l'atout du peuple à la taille du texte ; le descriptif des classes à
  l'encre (plus de boîtes dorées ni de texte clair hérités de l'ancien écran), un peu plus
  serré pour que « Choisir cette classe » tienne sur la page ; les noms des marque-pages
  plus grands ; le laurier du loup refait (une branche par côté) ; l'aquarelle du bouton
  « + Un nouvel aventurier » plus colorée.

corrections_v320.mjs vérifie les marque-pages (5 échecs sur la v319).

## v321 — Le nom des marque-pages de la création en grand

- Le nom occupe toute la partie visible du marque-page (de la sortie de sous la page jusqu'au
  bout), centré, haut de 62 % du papier. Un nom trop long pour cette hauteur (« Chasseur de
  mages », « Élémentariste ») est réduit juste assez pour tenir en largeur (ajusterNoms, refait
  quand les écritures sont chargées). Plus de points de suspension.

corrections_v321.mjs vérifie cela, en plus des marque-pages de la v320 (2 échecs sur la v320).

Suite complète (v319) : en dehors des échecs connus (fichiers effets_reels absents,
animations_en_jeu_2, v246, v251, v254, v256, v276, fabrique_sons, stats_fiche, studio_*,
titre_preparation), seul atouts_races échouait : il cherchait le texte de l'Humain dans
l'ancien « if (race === "Humain") » ; il le lit maintenant dans DONNEES_RACES.

## v322 — Le récit toujours à la fin du livre, six pages vierges après

- En partie, le livre va dans cet ordre : couverture, titre, journal, sommaire, carte du
  monde, cartes régionales, les aventuriers (clans, fiche du héros, pages éphémères de la
  création), puis le récit (son sommaire et ses pages), six pages vierges et le dos.
  Avant, les aventuriers venaient entre le récit et les pages vierges.
- premiereDeLaSuite compte maintenant les pages des aventuriers : le récit retrouve ses
  pages (marque-page, page à lire, mots cliquables) quand elles changent.

corrections_v322.mjs vérifie l'ordre au départ, quand le récit grandit, pendant et après
une création, et que le marque-page du récit mène toujours au texte en cours.
Tests mis à jour pour v322 (le récit n'est plus page 7) : v300, v304, v306, v307, v308 lisent la
première page du récit dans le livre (GRIMOIRE.premiereDeLaSuite()) au lieu des pages 7, 9, 11.

## v323 — L'illustrateur : chaque héros relié à son image, et la mise en scène

- La panne : le héros « A- Fargus » est « Fargus » dans le récit et pour l'agent. Le nom se
  comparait par son premier mot (« a- » contre « fargus ») : le héros n'était pas reconnu,
  aucune image de référence ne partait, et l'IA d'image (images/generations, sans images)
  dessinait d'après la seule description, en inventant des figurants. Les noms se comparent
  maintenant par leurs mots (au moins 3 lettres, sans les mots banals « grand », « old »…).
- La mise en scène (l'idée de Nico) : l'agent reçoit les héros avec un identifiant (H1 = A-
  Fargus…) et rend "acteurs" — chaque figure, de gauche à droite : le héros par son
  identifiant, un PNJ par son nom, un être sans nom ; sa place, son geste, son visage — et
  "mise_en_scene" (le cadrage, comment ils se tiennent, l'objet clé).
- Le dessinateur reçoit les portraits de référence en binaire (/images/edits, image[]), et
  pour chacun : « image 1 is A- Fargus (a man, Requin, Protecteur) — in the scene: center;
  spinning around…; urgent… », puis « STAGING: … », puis le compte exact des figures.
- Un héros de la scène qu'on ne retrouve pas dans la partie : pas de croquis (plutôt rien
  qu'un inconnu à sa place). L'ancienne réponse de l'agent (sans "acteurs") marche encore.
- Pour vérifier après coup : l'illustration du message garde References (les portraits
  joints) et Consigne (le texte envoyé au dessinateur) ; la console l'écrit aussi.

corrections_v323.mjs vérifie tout cela (14 échecs sur la v322 : aucune image ne partait pour
Fargus). v314, v315, v318 repassent.

## v324 — Le papier de l'avatar sans taches de café

- Le papier de l'avatar, à gauche du livre (.papier-usure) : ses taches de café (l'anneau,
  l'auréole, la goutte) sont retirées ; ses bords roussis, son papier et ses bords déchirés
  restent. Le papier d'écriture des joueurs ne change pas.

corrections_v324.mjs le vérifie (3 échecs sur la v323). Test mis à jour : v314 (« le papier de
l'avatar aussi » attendait ses taches).

## v325 — Les croquis du carnet : noir sur blanc, le blanc retiré, des traits épais, une vraie mise en scène

- Le dessinateur dessine en noir sur un fond blanc pur (plus de magenta). Au dépôt,
  detourerFondBlanc (app.js, televerserImageDetouree(…, { fond: "blanc" })) retire le blanc :
  chaque pixel devient de l'encre brun-noir, sa noirceur fait son opacité (le blanc disparaît,
  même enfermé dans une figure ; un gris de hachure reste à demi). Sur la page, il ne reste
  que l'encre. Les portraits de référence partent sur du blanc.
- Le style (d'après les trois exemples de Nico, décrits en mots) : traits épais et sûrs, fortes
  variations d'épaisseur, hachures et contre-hachures, masses noires pleines, quelques traits
  libres et éclaboussures ; une composition de cinéma (point focal, silhouettes lisibles,
  angle, premier plan / fond, au besoin une forme graphique derrière le sujet — un disque noir).
  Le décor : seulement ce que le moment demande.
- L'agent : LE moment précis (un instant figé, pas un résumé), fidèle au texte (qui fait quoi
  à qui, qui est caché ou camouflé) ; il en recopie la phrase (« extrait »), qui part telle
  quelle au dessinateur ; sa mise en scène est celle d'un directeur artistique.

corrections_v325.mjs vérifie tout cela (9 échecs sur la v324). Tests mis à jour : v314 (fond
blanc au lieu du magenta), v315 (le décor « seulement ce que le moment demande »), v318
(l'encre noire sur blanc).

## v326 — Le gros plan forcé après 3 réponses du Narrateur sans croquis

- Nico : « j'ai l'impression que l'IA ne dessine plus rien ; s'il n'y a pas eu de dessin après
  3 réponses du MJ, force le dessin sur un gros plan d'un des aventuriers ».
- Le compte est tenu dans les messages de la partie (ia_master.js : les réponses du Narrateur
  depuis le dernier message qui porte une Illustration) et transmis à illustrerLeRecit
  (narrationsSansCroquis) : le même pour tous les postes. Avant, chaque poste comptait les
  réponses qu'il avait lui-même déclenchées : à plusieurs joueurs, le compte avançait mal.
  Sans ce compte (un banc), le compteur du poste ; sans compteur enregistré, rien n'est forcé
  au premier passage.
- À la 3e réponse sans croquis, si l'agent n'en propose pas (ou ne répond pas, ou que son
  croquis échoue) : grosPlanForce — un héros qui a son portrait (de préférence un que le
  Narrateur vient de citer), tête et épaules, une expression forte, disque noir derrière ; la
  phrase du récit qui parle de lui part avec. L'illustration porte Force: true.
- Un héros cité par l'agent mais introuvable dans la partie n'annule plus tout le croquis :
  il est laissé de côté (personne à sa place), les autres sont dessinés.
- La console dit pourquoi il n'y a pas de croquis (pas de moment vu, trop récent…).

corrections_v326.mjs vérifie tout cela (11 échecs sur la v325). Tests mis à jour : v318, v323,
v325 remettent à zéro le compteur de la partie ouverte.

## v327 — Les renforts sont des alliés des ennemis du récit

- Nico : « les personnages qui arrivent en renfort (le soutien) doivent être cohérents : des
  ennemis alliés à l'ennemi du récit ».
- MIA_ENNEMIS (combat_rp.js) : les idées de renforts sont TOUTES des alliés des ennemis du
  récit venus les aider (leur bande, leurs gardes, leurs bêtes, leurs mercenaires), jamais un
  passant, un neutre ou un hostile à eux ; au moins une idée de soutien de leur camp ; chacune
  avec "lien" (pourquoi elle est de leur côté).
- L'habillage : la même règle ; un SOUTIEN est le soutien DE CETTE BANDE (guérisseur, chaman,
  prêtre, porte-étendard, sonneur de cor ; pour une meute, une bête de la meute) ; chaque
  renfort garde son "lien" (creature.lien).
- Sans habillage (l'IA en panne), un renfort prend une des idées de renforts du récit (nom,
  apparence, lien) au lieu de « Soigneur 7 ».
- Plus de cinq visuels : le visuel en trop prend celui d'une créature du même rôle (un soutien
  ne prend plus le dessin d'un molosse), sinon le premier.
- MIA_BESTIAIRE (monstres.js, les renforts et pièges en combat) : la même règle, et le rôle
  SOUTIEN décrit comme le soutien de cette bande.

corrections_v327.mjs vérifie tout cela (10 échecs sur la v326). v268, v278, v279, v280, v287,
v309 repassent.

## v328 — L'image du récit en taille fixe : une demi-page

- Nico : « l'image créée pour le récit, en taille fixe : la moitié d'une page, centrée ; s'il
  n'y a pas la place, elle se dessine sur la page suivante ».
- Le croquis est un cadre d'une demi-page de haut (65 unités sur 130, toute la largeur du
  texte) ; l'image y est centrée dans les deux sens (object-fit: contain), qu'elle soit en
  paysage ou carrée. La « Taille » tirée au hasard ne compte plus.
- La mise en page : s'il ne tient pas sous le texte, il passe en haut de la page suivante, à
  sa taille (on ne le rétrécit plus).

corrections_v328.mjs le vérifie (deux croquis, puis quatorze longueurs de texte : toujours
une demi-page, poussé sur la page suivante quand la place manque, jamais coupé ; 2 échecs sur
la v327). Test mis à jour : v318 (les croquis s'étalent sur plusieurs doubles pages : on mesure
ceux qu'on voit).

## v329 — Les croquis sans bords nets

- Nico : « dis à l'IA d'éviter les bordures nettes : ça fait une image carrée pas belle ».
- La consigne du dessinateur : une vignette, pas un rectangle — un îlot d'encre irrégulier au
  milieu d'une grande marge blanche, qui s'efface vers ses bords en traits cassés ; rien ne
  touche les bords de l'image, pas de scène pleine page, pas de cadre ; au moins un sixième de
  blanc de chaque côté.
- Au dépôt (app.js, adoucirLesBords, après encreSansBlanc) : même si le dessin va jusqu'au
  bord, l'encre s'efface vers les quatre côtés sur une bande qui ondule (de 5 % à 16 % de la
  largeur, différente sur chaque côté) : plus de rectangle sur la page. Les croquis déjà posés
  avant ne changent pas.

corrections_v329.mjs le vérifie (5 échecs sur la v328).

## v330 — Les PNJ : un portrait seulement s'ils sont là, et jamais un double

- Nico : « il m'a dessiné le PNJ nommé car son nom était dans un parchemin : seulement si le
  PNJ est visible par les joueurs » ; « le fameux Valerius : l'IA m'a recréé un nouveau
  personnage, maître Valerius, avec une nouvelle image ; c'est le même personnage ».
- PRÉSENTS : MIA_ILLUSTRATEUR ne fait le portrait pleine page que des PNJ qu'il marque
  "present": true (physiquement là, vus des héros) — un nom lu sur un parchemin, un sceau, une
  lettre, une rumeur : "present": false, pas de portrait ni de fiche. La détection des
  nouveaux PNJ (MIA_PNJ, ia_master.js) suit la même règle.
- LE CŒUR DU NOM : memeNomPNJ (ia_master.js) compare les noms sans leurs titres (maître,
  seigneur, capitaine, dame, prêtre, grand…) : « Maître Valerius », « Valerius le Rouge » sont
  Valerius ; le premier mot ne compte que s'il n'est pas un titre (« Grand Prêtre Orsin » n'est
  pas « Grand Maître Varos »). L'illustrateur s'en sert aussi.
- PNJ EXISTANT, OÙ QU'IL SOIT (pnjExistant) : les PNJ de la partie (lus une fois ; les fiches
  portent maintenant ID_Partie), puis ceux du monde qui portent ce nom, son cœur ou un de ses
  mots. MIA_PNJ ne crée pas de double, MIA_CASTING reprend la fiche et le portrait connus,
  l'illustrateur ne refait pas de portrait.

corrections_v330.mjs vérifie tout cela (11 échecs sur la v329). Test mis à jour : v314 (ses
PNJ du croquis sont marqués présents).

## v331 — Les nouvelles cartes régionales, sans zoom ; supprimer les lieux en DEV ; le groupe en attente

- Nico : « on va changer les maps régionales et leur zoom : les nouvelles images en pleine page
  de droite, sans zoom ; dans le bouton DEV, supprimer village et lieux, avec tout ce qui est
  lié dans la base ; si plus rien sur la map, la position du groupe est en attente le temps
  que je le téléporte ».
- LES IMAGES (cartes_regionales.js, NOUVELLES_CARTES_REGIONALES) : la forêt des murmures (1),
  la vallée de souffre (2), le désert d'Etheria (5). Elles priment sur l'image de la fiche.
  Tant que la fiche parle de l'ancienne image, son usure, ses morceaux retirés, ses terrains
  praticables, son titre et ses proportions sont ignorés (le nom et le descriptif restent) ; un
  poste DEV la remet à neuf une fois (Image = la nouvelle ; Usure, Coupe, Terrains, Titre,
  Aspect effacés) : les frontières sont à refaire sur la nouvelle carte.
- EN PLEINE PAGE DE DROITE (grimoire_regions.js) : plus de double page, même pour une carte
  en paysage ; marge de 3,5 % ; le nom de la région sur la page de gauche.
- SANS ZOOM : dans le livre, la molette, le pincement et le glissé ne font plus rien ; tous les
  doigts sont pour le livre (tourner la page), sauf avec un outil DEV en main.
- SUPPRIMER EN DEV (villages_regionaux.js) : « Supprimer » (le lieu choisi, village ou POI) et
  « Supprimer tous les lieux de cette carte » ; chaque lieu emporte ses bâtiments
  (Monde_Batiment, ID_Lieu) et les PNJ qui y vivent (Monde_PNJ, au lieu ou dans un de ses
  bâtiments). Les images Cloudinary restent.
- LE GROUPE EN ATTENTE (voyage_groupe.js, mettreGroupeEnAttente) : si sa carte n'a plus aucun
  lieu, ou que son lieu a été supprimé, Position_Groupe = { Region, x: null, y: null,
  Attente: true }, Lieu_Actuel vidé, voyage annulé : plus de pion ni de voyage ; le MJ sait
  encore la région. Le téléport DEV réécrit la position (plus d'attente).

corrections_v331.mjs vérifie tout cela.

## v332 — Plus de brûlure ni de découpage du parchemin

- Nico : « sur les trois maps, tu m'as fait comme un cadre autour, je ne veux pas ; retire toute
  trace des brûlures de parchemin et du découpage de carte, sur les maps et dans les menus ».
- Le « cadre » : le bord de parchemin brûlé que bords_parchemin.js pose par défaut autour de
  chaque carte (les nouvelles cartes n'avaient pas d'usure peinte : bord brûlé partout).
- bords_parchemin.js et usure_monde.js ne sont plus chargés (index.html) : plus de bord brûlé,
  d'usure ni de morceaux retirés, ni sur les cartes régionales (pages du livre et carte
  vivante), ni sur la carte du monde. Le code qui les appelait se tait quand le module manque.
- Les menus DEV : plus de « 🔥 L'usure du parchemin » (carte du monde), ni de pinceau de
  brûlure, de ciseaux, de gomme, de « Valider l'usure » sur une carte régionale. Le titre, les
  villages et lieux, les terrains restent.

corrections_v332.mjs le vérifie (6 échecs sur la v331).
Tests devenus caducs avec v332 (ils vérifient la brûlure, l'usure ou les morceaux retirés, retirés
à la demande de Nico) : v282, v283, v284, v285, v290 en entier ; dans v272 (l'usure validée, les
boutons du pinceau), v286 (« le pinceau ne peint plus que l'usure »), v310 (section 2, les bords
brûlés des pages) et v311 (les ciseaux), les contrôles qui touchent à la brûlure. Le reste de ces
fichiers (cartes, villages, terrains, voyage) passe ; v275, v308, v331 et v332 passent en entier.

## v333 — Charger une partie : la page tourne vers le sommaire

- Nico : « quand on charge une partie, ça téléporte direct à la page du sommaire au lieu d'avoir
  l'animation de page tournée ».
- Deux causes :
  1. le chapitre « Charger » occupe déjà les pages 3-4, celles du sommaire : passerEnPartie y
     écrivait le sommaire sur place, sans tourner de page ;
  2. StPageFlip date le début d'un geste à la dernière image dessinée. Lancé juste après une
     tâche lourde (l'entrée en partie prépare une trentaine de pages), le geste semblait déjà
     fini et la page arrivait d'un coup. Ça touchait toutes les pages tournées juste après un
     gros calcul.
- grimoire.js, tournerVersLeSommaire : une copie des pages « Charger » se glisse un instant devant
  les pages 3-4, le sommaire s'écrit dans les vraies pages, et la copie tourne pour le
  découvrir. Le livre retrouve ensuite ses vraies pages (rien ne saute) et la copie disparaît.
  definirSuite attend la fin du geste avant de relire les pages.
- grimoire.js, demarrerPageFlip : le geste de StPageFlip part maintenant de sa première image
  (startedAt fixé à la première image dessinée, plus à la dernière d'avant).
- Remettre le livre à la taille de l'écran (poser → pageFlip.update) ne fait plus le bruit d'une
  page qui tourne : au chargement, on entendait quatre ou cinq pages pour une seule.

corrections_v333.mjs le vérifie (10 échecs sur la v332). Le banc dessine sans carte graphique,
environ une image par demi-seconde : on y suit donc les états de StPageFlip (« flipping » puis
« read », au moins 300 ms entre les deux), pas la fluidité du geste.
v315 attend désormais que le sommaire soit écrit (il l'est quand la page tourne, juste après
« Valider »). v301 et v303 échouent à l'identique sur la v332 (un contrôle chacun, antérieurs).

## v334 — La loupe des cartes du livre

- Nico : une loupe (son image, IMG_2235) qui sort discrètement du coin haut droit sur les pages des
  cartes ; touchée, elle glisse au centre, l'intérieur grossit, on plonge dans le verre et la carte
  de la double page s'ouvre en grand, sur une texture de page du livre floutée ; une croix noire à
  la main, en haut à droite, joue l'animation à l'envers. Sur la carte du monde et les cartes
  régionales ; zoom et dézoom, jamais plus petit que la taille de base ; tout y marche (Nico y fera
  les limites des cartes) ; un post-it à l'envers descend du haut de l'écran, les pas de la marche
  dessus, pour lancer un déplacement.
- loupe_cartes.js / loupe_cartes.css (nouveaux). L'image de la loupe : 2416 × 1135, fond
  transparent, le verre centré en (567,8 ; 563,5), rayon 433 (mesuré sur l'image de Nico).
  · Au repos : sous les petits boutons du livre, le manche hors de l'écran ; rangée hors des cartes.
  · La glisse : un cercle (clip-path) découpe une scène où la carte, posée en grand, est ramenée à
    sa place dans le livre puis grossie 1,7 fois autour du centre du verre ; la loupe va au centre.
  · La plongée : le verre grandit jusqu'à couvrir l'écran, la scène revient à sa taille réelle, le
    papier flou apparaît ; la croix et le post-it sortent.
  · La croix (ou Échap) : tout à l'envers, depuis la carte telle qu'on la regarde (zoomée ou non).
- En grand, une carte régionale : la vue vivante de cartes_regionales.js quitte sa page pour l'écran
  (agrandirCarteRegionale / rendreCarteRegionaleALaPage) ; pions, villages, POI, voyage, terrains
  DEV la suivent ; le zoom et le glissé (désactivés dans le livre depuis v331) y reviennent, bornés à
  la taille de base. pointImageCarteRegion reste juste.
- En grand, la carte du monde : ses deux images posées comme la double page (1514 × 984), et les
  calques vivants déplacés dans la planche : les boîtes de clic et leur édition DEV
  (grimoire_carte.js — pointZoneLivreDepuisEcran mesure alors sur le calque) et le groupe et ses
  routes (grimoire_regions.js). Molette, pincement et glissé ; un appui sans glisser reste un clic.
- Le livre change de page sous la loupe (une région touchée sur la carte du monde, le groupe qui
  arrive ailleurs) : elle se range d'elle-même, la vue et les calques rentrent dans le livre.
- Le post-it appelle basculerModeVoyage (comme le marque-page de la marche) ; il ne sort que quand
  on peut voyager, doré pendant le choix de la destination.

corrections_v334.mjs le vérifie (9 échecs sur la v333 ; le banc dessine une loupe aux mêmes mesures).
v313 attend lui aussi le sommaire (écrit quand la page tourne, depuis v333). v310 garde ses trois
contrôles de brûlure caducs (v332).

## v335 — Alléger le jeu (iPad : tout rame, l'ancienne interface apparaît, les cartes manquent)

- Nico (capture iPad) : après le chargement d'une partie, tout rame, on voit l'ancienne carte
  derrière le livre, des morceaux du livre et les cartes des pages ne s'affichent plus. « Je pense
  qu'on peut virer l'ancienne map du fond d'écran, les effets dessus ; inutile de charger la map
  combat à l'ouverture du livre, on le fera quand on ouvre le combat. »
- La cause : la mémoire graphique de l'iPad saturée ; Safari cesse alors de dessiner des tuiles
  (des morceaux du livre manquent, ce qui est dessous apparaît).
- L'ANCIENNE CARTE DU MONDE (index.html, style.css) : plus d'image (map_wx8s89, 2400 px étirée sur
  3840 × 2160), plus de sable (#table-monde, un calque de 19 200 × 10 800), plus d'ombre floue, le
  conteneur caché (display: none). Le conteneur vide reste pour le vieux code qui le cherche.
- LA CARTE DE COMBAT : app.js n'appelle plus ecouterTerrainVTT à l'entrée en partie (la toile du
  plateau, l'image de la carte, la grille restaient en mémoire sous le livre). combat.js :
  window.assurerPlateauCombat(), appelé par ouvrirCombat, par le combat du récit en préparation ou
  en cours (combat_rp.js : appliquerCombatRPDeLaPartie, remettreAZero, plateauPret) et par le
  cerveau qui lit le terrain (regime_cerveau.js).
- DES IMAGES DE CARTES PLUS LÉGÈRES : les cartes régionales sur les pages en 1400 de large
  (urlPageCarteRegionale), la carte vivante en 3072 (4096 avant : près de 90 Mo décodée pour une
  carte en portrait), la carte du monde des pages en 1600 ; la loupe charge une version fine de la
  carte du monde (3200) au moment où on l'ouvre. Toutes les positions (villages, terrains, groupe,
  titres) sont en fractions de l'image : rien ne bouge.

corrections_v335.mjs le vérifie (11 échecs sur la v334).

## v336 — La loupe deux fois plus grande, une vraie lentille

- Nico : « double sa taille au repos, et fais un effet grossissant lentille à l'intérieur, de base,
  histoire que ce soit plus réaliste ».
- Au repos, le verre fait 52 à 80 px de rayon (26 à 40 avant), toujours dans le coin haut droit.
- Dans le verre, au repos : ce qu'il y a dessous (la table, le livre, la carte de la double page —
  leurs images recopiées à leur place), grossi 1,6 fois autour du centre et bombé comme une
  lentille (un filtre SVG, une carte de déplacement : le centre grossit plus que le bord) ; un
  reflet, un éclat, l'ombre du bord. C'est le disque du verre qu'on touche (le manche et le cadre
  laissent passer le doigt : le marque-page de la marche, à côté, reste accessible).
- La glisse part de là : les mêmes images sous le verre (.loupe-dessous), qui grossissent en
  continuité, puis s'effacent dans la plongée sous le papier flou. Tout est préparé et décodé
  pendant que la loupe est au repos (sinon les premières images de la glisse avaient un verre vide).
- Pour les bancs : LOUPE_CARTES.figer(t) arrête l'animation à l'instant t (0 à 1) ; le test
  vérifie qu'à mi-glisse la carte grossie est bien dans le verre.

corrections_v334.mjs couvre la loupe (mis à jour : le cadre est .loupe-cadre, la mi-glisse figée).
Tests devenus caducs avec v335 : dans v272, tout ce qui passe par l'ancienne carte du monde du fond
d'écran (le clic sur ses régions, les nuages, la plongée, le cadrage hors du livre, le titre sur la
carte hors du livre) — elle n'est plus affichée, à la demande de Nico. Le contrôle de l'URL de
l'image y attend maintenant 3072. Les autres tests des cartes et des combats passent (v261 à v334).

## v337 — La loupe reste quand on passe d'une carte à l'autre

- Nico : « que la loupe ne disparaisse pas quand on change de page sur une autre page de map ; là
  elle s'en va pour revenir, et ça fait ramer l'animation de la page qui tourne ».
- loupe_cartes.js (veiller) : pendant qu'une page tourne ou que les pages défilent, la loupe ne
  bouge plus et son verre garde son image : plus rien n'est mesuré ni recopié pendant la tourne.
  Une fois la page posée : sur une double page de carte (le monde ou une région, même avant que la
  carte vivante soit montée), elle reste et son verre se met à jour ; ailleurs, elle se range.

corrections_v337.mjs le vérifie (3 échecs sur la v336 : la loupe se rangeait 38 fois sur 124
relevés pendant la tourne d'une région à l'autre).

## v338 — Le reste des cartes régionales, en pleine page de droite

- Nico : « implante-moi le reste des cartes régionales, toujours sur leur page de droite ».
- LES IMAGES (cartes_regionales.js, NOUVELLES_CARTES_REGIONALES et CARTES_REGIONALES_DEFAUT) :
  - le mont Pletia (3) : IMG_2239 ;
  - l'enclave d'argenté (6) : IMG_2238 ;
  - l'île aux marchés (7) : IMG_2240 ;
  - les doigts d'Atrium (8) : IMG_2242 ;
  - la pointe des sentinelles (10) : IMG_2248 ;
  - la province d'Aurelya (11) : IMG_2244 ;
  - la crique du Pendu (12) : IMG_2241 ;
  - les îlots maudits (13) : IMG_2243.
- Comme en v331 :
  - Ces images priment sur celle de la fiche.
  - Tant que la fiche nomme l'ancienne image, on ignore son usure, ses morceaux retirés, ses terrains praticables, son titre et ses proportions. Le nom et le descriptif restent.
  - Le premier poste en DEV remet chaque fiche à neuf une fois. Il faut donc refaire les frontières (terrains) sur les nouvelles cartes.
  - Les villages et les lieux posés sur les anciennes cartes se suppriment en DEV.
- Volcanisse (4) et Arcaï (9) n'ont toujours pas de carte.
- TESTS :
  - Les bancs servent maintenant aussi les nouvelles images (le motif IMG_(…) des tests v272 à v337).
  - corrections_v331.mjs :
    - La région « qui ne change pas d'image » est maintenant Volcanisse.
    - Le test était instable : sous charge, la tourne du chargement (v333) emmenait encore le livre ailleurs après sa demande d'aller sur le désert. Il refait maintenant sa demande tant que la carte n'est pas ouverte (cinq passages sur cinq).

corrections_v338.mjs vérifie :
- les huit nouvelles images, la fiche de l'ancienne image ignorée, la remise à neuf DEV des huit fiches ;
- les onze régions dans le livre : la carte sur la page de droite (allégée, 1400 de large), le nom seul à gauche, aucune ancienne image demandée ;
- la carte vivante du mont Pletia avec sa nouvelle image.
Sur la v337 : 8 échecs.

## v339 — Villages dans le paysage, dernière classe, PV lisibles, descriptifs des régions, plus d'Illusion, fonds des peuples

- LES VILLAGES (villages_regionaux.js). Nico : « les lieux sont nickel, mais les villages ne s'intègrent pas bien dans le paysage de la map ».
  - Les lieux (poi_creation.js) lisaient le terrain du point (MIA_TERRAIN) et le descriptif de la région avant d'être inventés ; les villages non.
  - Les villages lisent maintenant le même terrain (lireTerrainA, sous la pastille) et le même descriptif.
  - Leur « visuel » est bâti dans ce terrain, en hameau de quelques maisons.
  - Le dessin demande un petit village à l'échelle de la carte, posé dans le paysage (création et redessin).
  - Le terrain lu reste sur la fiche (Terrain_Village).
- LA DERNIÈRE CLASSE (grimoire.js, grimoire_creation.js, bloqueEnAvant). Sur la dernière double page des classes, le geste vers la droite ne tourne plus rien. La dernière, l'Élémentariste, arrive bientôt : on passait aux champs sans classe.
- LES PV SOUS LE PION (style.css). Au cadrage d'entrée du combat, un pion fait une vingtaine de pixels, et ses chiffres tombaient à 1 px. Les jauges ne descendent plus sous 56 × 14 px : les chiffres se lisent (≈ 11 px) et grandissent encore au zoom.
- LES DESCRIPTIFS DES RÉGIONS (grimoire_regions.js, descriptifs_regions.js). En DEV, la page de gauche de chaque région du livre a un bouton « ✎ Descriptif pour le MJ ». Il ouvre la fenêtre du descriptif, sans le mode de la carte du monde.
- PLUS D'ILLUSION (app.js effetRetire, moteur_effets.js, talents.js, lia_forge.js). Nico : « enlève l'effet de combat Illusion, pour les joueurs comme pour les monstres ».
  - L'effet n'est plus proposé par la Forge, le générateur de monstres ni LIA. Il est reconnu à son nom.
  - Une ancienne carte qui le porte se joue sans poser de leurre.
  - Le talent « Dégâts illusoires » est retiré, et son point est rendu.
- LES FONDS DES PEUPLES (grimoire_creation.js, FONDS_RACES). Chaque peuple a son image sur la double page, voilée à gauche du même dégradé que les classes.
- LE PROTECTEUR (classes.js). Il a un nouveau fond (IMG_2257). Une base qui garde l'ancien (Hoplite_fond) prend le nouveau.

corrections_v339.mjs vérifie tout cela, sur la vraie page.

Tests mis à jour par la v339 :
- aide_caracs.mjs : le Charisme ne liste plus l'Illusion.
- choix_classe.mjs : le fond du Protecteur est IMG_2257.
- talents.mjs : 26 talents, sans Dégâts illusoires.
- corrections_v270.mjs : tolérance sur la proportion du texte (la taille minimale des jauges).
- illusions_multiples.mjs est retiré : l'effet Illusion n'existe plus.
- illusion_cerveau.mjs reste : le noyau sait toujours lire un leurre.

## v340 — Shadows Into Light, l'écriture des titres par défaut

- Nico : « mets la police pour les titres : Shadows Into Light, par défaut » (police_titres.js).
- Un poste resté sur l'ancienne écriture par défaut (Homemade Apple) passe une fois à la nouvelle. Une écriture choisie ensuite dans Paramètres reste.
- corrections_v299 et corrections_v312 attendent maintenant Shadows Into Light.

## v341 — Les images des peuples et des classes arrivent avant la page

- Nico : « les images dans les races et classes mettent du temps à arriver ; la page est ouverte quand on voit l'image pop ».
- Elles n'étaient pas lourdes (≈ 200 Ko, en AVIF ou WebP). Le problème était loading="lazy" : le navigateur ne les demandait qu'une fois la page visible.
- grimoire_creation.js :
  - L'adresse attend dans data-src.
  - prechargerAutour() la pose, et décode l'image, pour la double page ouverte, la précédente et la suivante. Elle tourne avec la veille des marque-pages, toutes les 250 ms.
  - Un saut (marque-page, choix d'un peuple) charge d'abord la page d'arrivée.
  - Les pages plus loin attendent : rien de lourd d'un coup sur iPad.

corrections_v341.mjs le vérifie : à l'ouverture, en tournant, au saut par marque-page, sur les classes et sur les pages réécrites. corrections_v339.mjs lit maintenant data-src.

## v342 — Revenir en arrière par les pages de gauche des peuples et des classes

- Nico : « pour les races comme pour les classes, on ne peut pas tourner les pages de gauche pour revenir sur la page d'avant ». Il demande aussi le même préchargement des images pour les classes : c'était déjà le cas depuis v341, et c'est vérifié ici.
- La cause : le texte de ces pages défile (.defile-fiche) sur toute la page, et le livre ignorait tout geste parti de là.
- grimoire.js (brancherPrise) : sur les pages de la création, un geste surtout horizontal tourne la page. Un geste vertical laisse défiler le texte. Ailleurs (les fiches), rien ne change.
- grimoire_creation.css : touch-action: pan-y sur ces textes. Le navigateur garde le défilement vertical et laisse l'horizontal au livre (iPad).

corrections_v342.mjs le vérifie :
- revenir en arrière à la souris et au doigt, sur les peuples et sur les classes, jusqu'au dernier peuple depuis la première classe ;
- un geste vertical ne tourne rien ;
- les images des classes, la précédente, l'ouverte et la suivante, sont chargées à l'avance.

## v343 — Les classes mises à jour

- Nico : « vire les deux classes en attente du livre (Élémentariste, Mage du chaos) ; ajoute Inquisiteur / Inquisitrice, Chaman, Berzerker, Maudit, Prêtre / Prêtresse de la lumière ».
- classes.js :
  - Les deux classes quittent la liste du jeu.
  - Leurs documents de la base sont ignorés (CLASSES_RETIREES).
  - Les cinq nouvelles y entrent (ordres 14 à 18), avec l'image donnée par Nico : fond de double page, et carte de l'ancienne grille.
  - Sans règles encore, elles « arrivent bientôt » (CLASSES_BIENTOT) : visibles, pas encore choisissables. C'était le choix de Nico.
  - Une classe de la liste du jeu que la base n'a pas encore s'ajoute à celles de la base (chargerClasses).
- app.js : Inquisitrice, Prêtresse de la lumière. Chaman, Berzerker et Maudit restent les mêmes pour les deux sexes (choix de Nico).
- grimoire_creation.js : la couleur des marque-pages des nouvelles.
- La dernière classe du livre est maintenant la Prêtresse de la lumière. Elle reste bloquée vers la droite (v339).

corrections_v343.mjs le vérifie : avec une base qui garde les deux classes en attente et ignore les nouvelles, et dans le livre au féminin.

## v344 — Les lieux des cartes régionales tournent avec leur page ; la loupe les grossit dès le début

- Nico demande que les icônes et images des cartes régionales des pages d'avant et d'après soient préchargées, pour que rien ne « pop » d'un coup. Pareil à la loupe : « qu'on ait l'impression que ça ne charge pas, mais que ça fait partie intégrante de la carte ». Et : « dès qu'on clique pour tourner la page, les icônes et images disparaissent ».
- La cause : les lieux (dessins et noms), le pion du groupe et sa route vivaient seulement dans la carte vivante (cartes_regionales.js). Celle-ci est posée sur la page ouverte, se cache dès qu'une page tourne, et ne se monte qu'une fois la page posée. Les pages, elles, ne portaient que l'image nue.
- villages_regionaux.js : calqueVillagesFixe(numero, aspect) produit la même couche de lieux, en pourcentages de l'image et sans geste. Le dessin d'un lieu est mis en commun (elementVillage).
- cartes_regionales.js :
  - copieCarteRegionale() fait une copie figée de la carte vivante (lieux, pion, route, « ! »), sans l'image ni les outils DEV. Ses identifiants sont renommés, et les noms en arc suivent.
  - carteRegionalePrete() dit si ses images sont chargées.
- grimoire_regions.js :
  - Chaque page de région porte ses lieux (refaits quand ils changent).
  - Leurs dessins, et l'image fine de la carte vivante, se chargent pour la double page ouverte, la précédente et la suivante.
  - La page ouverte garde la copie figée de la carte vivante, qui reste pendant que la page tourne. Elle part quand une autre carte est ouverte.
  - L'image de la page ne s'efface sous la carte vivante qu'une fois celle-ci prête.
- loupe_cartes.js : la copie figée est posée sur l'image fixe pendant la glisse et la plongée, à l'ouverture comme à la fermeture. Au repos, le verre la grossit aussi.
- Limite connue : le pion du groupe n'est sur une page que si elle a été ouverte. Sur la page du groupe vue de loin, il paraît à l'arrivée.

corrections_v344.mjs le vérifie :
- les lieux sur chaque page, exactement sous ceux de la carte vivante ;
- le préchargement autour de la page ouverte ;
- la tourne : la page qui part garde son lieu et le pion, celle qui arrive a déjà le sien ;
- la loupe : au repos, pendant la glisse (à la place exacte), ouverte, et en refermant ;
- un lieu nouveau sur sa page ; aucun identifiant en double.
corrections_v339 accepte maintenant des versions plus récentes des fichiers.

Test v337 remis d’aplomb (v344) : au chargement, le livre s’ouvre de lui-même sur la région du groupe, et emmenait parfois ailleurs la demande d’aller sur la première carte (2 échecs déjà sur la v343). Il redemande maintenant tant que la carte n’est pas ouverte, comme corrections_v331.
Test v273 mis à jour (v344) : depuis v339, MIA_TERRAIN lit la carte avant chaque village (un appel Gemini sans instruction système, image jointe). Le faux Gemini lui répond un terrain, sans compter un village.

## v345 — L'ombre de la pliure reste quand on tourne une page de carte régionale

- Nico : « quand on clique pour tourner la page, l'ombre du milieu de page disparaît ; au moins en fondu, et dans l'idéal, la garder ».
- La cause : une fois la page posée, la carte vivante réapparaissait aussitôt.
  - C'était encore celle de la région d'avant (une image : la carte du désert sur la page du mont Pletia), ou la nouvelle avant son ombre.
  - L'ombre de la pliure, elle, n'était posée qu'une fois la nouvelle carte montée.
  - Le temps de quelques images, ni ombre ni bonne carte.
- grimoire_regions.js : la carte vivante reste cachée tant qu'elle n'est pas celle de la double page ouverte, sur la même condition que l'ombre de la pliure. Dessous, la page garde son image, ses lieux (v344) et sa propre ombre (grimoire.css). L'ombre est donc là à chaque image, sans fondu nécessaire.

corrections_v345.mjs le vérifie, image par image (requestAnimationFrame), sur trois tournes : une page en avant, une en arrière, des pages qui défilent. La carte vivante n'y est jamais celle d'une autre page, ni montrée sans l'ombre. Il mesure aussi, à l'écran, l'ombre sur la carte après la tourne. Sur la v344 : 2 échecs (4 puis 11 images sans ombre).

## v346 — Plus d'ombre en trop sur les cartes ; les images du récit en double page

- Nico : « sur les pages des maps, une ombre vient se mettre en plus au milieu, et elle disparaît dès que je sélectionne pour tourner une page ».
  - La cause : l'ombre de pliure de la carte vivante (v310) couvre 40 % du livre. Sur le papier entre le dos et le cadre de la carte, elle s'ajoutait à l'ombre de la page. Au premier geste de tourne, elle s'en allait.
  - grimoire_regions.js (poserPliure) : la pliure de la carte est découpée (clip-path) à l'image de la carte, dans la carte vivante. Hors de la carte, seule reste l'ombre de la page.
- Nico : « les images qui spawn vont se mettre en pleine double page avec la transition en dégradé, comme les fonds des classes et des races ».
  - grimoire_recit.js (paginer) : l'image prend la première page de droite vierge (aucun texte n'y va) ; sa page de gauche reçoit la moitié gauche, voilée comme les fonds des classes (.fond-classe), et le texte s'y écrit par-dessus.
    - On écrit à gauche : l'image se pose en face. Sur une page de droite encore blanche : elle la prend. Sinon : la double page suivante.
    - Le texte d'après reprend sur la page de gauche suivante, une fois la gauche pleine.
  - Le portrait d'un PNJ nouveau : seul, en pleine page de droite.
  - Les anciens croquis à l'encre (sans Format) gardent leur demi-page.
  - « Elles apparaissent en fondu si le joueur est sur la page, et se préchargent comme les classes et les races » : l'adresse attend dans data-src. La double page ouverte, la précédente et la suivante se chargent. Une image chargée apparaît en fondu (1,2 s), une seule fois.
- Nico : « il faut le personnage, et on fait le décors derrière, on garde le côté cinématographique », avec sa consigne (composition 16:9, personnages à droite, zone libre à gauche, contraintes) ; « reprends le style graphique de la base, celui des avatars » ; « un lieu seul sans personnage si besoin » ; le gros plan forcé « au hasard sur un des héros présents ».
  - illustrations_recit.js : sa consigne mot pour mot, le style lu dans Cerveau_IA/INST_76839 (le sien en secours). Le format est 1792 × 1024 en gpt-image-2. L'image est déposée telle quelle (app.js : fond « aucun ») et rangée en Format « double-page ».
  - L'agent peut choisir « lieu » : aucun personnage, l'élément principal à droite.
  - Le gros plan forcé devient un plan moyen, le héros à droite, le décor derrière.
- Nico : « pour les nouveaux PNJ, le même procédé que pour l'avatar des personnages joueurs, et affiche-les pleine page de droite ».
  - ia_master.js : window.portraitPnjFaconAvatar passe outre la pause des portraits (v300) pour les PNJ présents dans la scène. On garde le style de la base, le fond magenta détouré, le format 1024 × 1792 et le Format « avatar ».

corrections_v346.mjs le vérifie :
- l'ombre : la bande du milieu au repos contre doigt posé ; sur la v345, 52 et 30 colonnes plus sombres ;
- la mise en page : à gauche, à droite, le portrait, l'ancien croquis ;
- le fondu et le préchargement ;
- la consigne, le lieu seul, le gros plan au hasard, le portrait comme l'avatar.

Les contrôles des tests v314, v315, v318, v325, v326 et v329 qui visaient le croquis à l'encre sont mis à jour vers la v346. v330 passe par le vrai procédé avatar, avec un faux dépôt Cloudinary.

## v347 — La refonte des classes : le Protecteur, et la réserve maintenue

- Nico (sa fiche du Protecteur) :
  - niveau 1 : +8 % de parade et 10 % de chance de provoquer sur toutes ses attaques ;
  - niveau 3 : le Rempart ;
  - niveau 5 : +10 % de provocation, et les boucliers lourds ne donnent plus de malus ;
  - niveau 9 : la Résonance du bouclier.
- app.js (ATOUTS_CLASSES) : les paliers passent à 1, 3, 5 et 9.
  - Les deux provocations s'additionnent : 20 % au niveau 5.
  - objets.js (bonusEquipement) : au niveau 5, le Scutum ne coûte plus +1 par case, son seul malus. La parade reste.
- La Résonance du bouclier : initiative 50 ; 80 % de chance d'Étourdi pendant 2 manches, un dé par ennemi au contact chez le cerveau ; une résistance à l'Étourdi retire 25 points. Les dégâts physiques valent 15 % des PV max du PROTECTEUR, à coup sûr.
- Le Rempart : 4 manches, initiative 105.
  - « Chacun la reçoit comme une attaque indépendante » : le Protecteur a ses propres jets d'esquive et de parade (tirerDesCarte, des.rempart). Sa moitié part même si l'allié a esquivé la sienne.
  - Même chose pour l'attaque d'opportunité (resoudreOpportunite, infligerOpportunite).
- LA RÉSERVE MAINTENUE, une mécanique commune (Nico : « tant qu'elle est maintenue, la technique bloque et consomme tant de fatigue par tour »). Le Rempart : 15 par manche, sur 4 manches.
  - moteur_pur.js (RESERVES_TECHNIQUES) : la part de la manche du lancement est payée tout de suite. Un état « Rempart maintenu » se pose chez le Protecteur, lié au Rempart de l'allié.
  - Aux manches suivantes, la part est bloquée (reserveMaintenueDe) : ni carte, ni pas, ni la jauge de préparation ne la dépensent. Elle est consommée en fin de manche, avant le regain (reservesDeFinDeManche, cerveau_combat.js).
  - À court d'énergie, ou le Protecteur à terre : la technique tombe, et le Rempart de l'allié avec elle.
  - Séparés, il se paie quand même. Il dort et se réveille comme avant.
  - « Relâcher » : un bouton dans le volet, en préparation (combat.js). Il part avec la carte dans la file (`relacher`), et le cerveau l'applique à l'ouverture de la manche (ouvrirManche). La jauge cesse aussitôt de bloquer la part.

corrections_v347.mjs le vérifie : la réserve (lancement, blocage, quatre paiements, à court, à terre, refus à 14), « Relâcher » (moteur, volet, file), les jets indépendants (carte et opportunité, sur 300 graines), le bouclier lourd, les textes.

hoplite.mjs et bonus_race_classe.mjs sont mis à jour avec les nouvelles valeurs.

## v348 — La refonte des classes : l'Assassin

- Nico (sa fiche de l'Assassin) :
  - niveau 1 : +15 % de critique pendant 2 tours après un KO, sans cumul — déjà en place ;
  - niveau 3 : Maître des poisons ;
  - niveau 5 : Assaut mortel — déjà en place : init 100, deux cibles adjacentes au contact, +10 physiques, 100 % d'empoisonnement ;
  - niveau 9 : le bonus de critique passe à 25 % et devient cumulable.
- app.js (ATOUTS_CLASSES) : les paliers passent à 1, 3, 5 et 9. Le Maître des poisons descend du niveau 10 au niveau 3.
- moteur_pur.js (POISON_MAITRE) : 15 % de l'énergie max (au lieu de 18) et 9 % des PV max, à chaque fin de manche pendant 2 manches (réponse de Nico : « chaque tour, 2 tours »).
- combat_etat.js (recompenserLeTueur) : au niveau 9 (critiqueSurKOCumulable : 25), chaque KO pose SON Instinct (+25), avec ses propres 2 manches. Pas de plafond (réponses de Nico). Avant le niveau 9, rien ne change : +15, un nouveau KO relance la durée.

corrections_v348.mjs le vérifie : les paliers, le non-cumul jusqu'au niveau 8, le cumul au 9 (deux KO = +50, chacun tombe à la fin de ses manches, quatre KO = +100, le poison qui achève compte), le poison du maître dès le niveau 3, l'Assaut mortel qui pose ce poison, les textes.

assassin.mjs et poison_fatigue_max.mjs sont mis à jour avec les nouvelles valeurs. Le contrôle de version de corrections_v347.mjs accepte désormais les versions suivantes.

## v349 — La refonte des classes : le Vampire

- Nico (sa fiche du Vampire) :
  - niveau 1 : +15 % de résistance physique ; brûlé, −60 % de soins reçus et 10 % de ses PV max en dégâts physiques ; résistance au gel ;
  - niveau 3 : Baiser du vampire ;
  - niveau 5 : le malus de brûlure s'annule, et +3 dégâts contre les Vargens ;
  - niveau 9 : Nuée de chauves-souris (40, une fois par combat ; esquive à 40 %, 2 tours ; renvoie 33 % des dégâts subis ; 33 de réserve ; init 100) ;
  - les Vargens ne peuvent pas être Vampire (déjà en place).
- app.js : les paliers passent à 1, 3, 5 et 9. Le « +20 % de chance d'être Brûlé » (v237) n'est plus.
- La brûlure aggravée revient au niveau 1 (BRULURE_AGGRAVEE, moteur_pur.js) : −60 % de soins, 10 % des PV max en dégâts PHYSIQUES (l'armure réduit ; ticsDeFinDeManche). Au niveau 5, l'atout repasse à false : il brûle comme tout le monde (réponse de Nico).
- +3 contre les Vargens (bonusContreRace) : toutes ses attaques qui frappent (compétences, Baiser, attaques d'opportunité), avant les défenses. Les soins ne prennent pas ce bonus.
- La Nuée (niveau 9) : 40 d'énergie au lancement, plus la réserve maintenue de la v347, 33 par manche sur ses 2 manches. La première part est payée au lancement (73 en tout), la seconde est bloquée puis consommée. À court, la nuée se dissipe.
  - RESERVES_TECHNIQUES prend un `coutLancement`.
  - Elle renvoie 33 % des dégâts SUBIS (bouclier et PV réellement entamés) à l'attaquant, sans défense, comme la part d'un Contre. Seulement sur les cartes, comme le Contre.
- Le Baiser reste une fois par combat (réponse de Nico).

corrections_v349.mjs vérifie :
- la Nuée : refus à 72, 73 au lancement, la part bloquée et consommée, à court ;
- le renvoi : armure, bouclier, esquive, minimum 1, fin de la Nuée ;
- le +3 contre les Vargens : compétences, armure, soins, Baiser, opportunité, autres héros.

vampire.mjs est mis à jour (paliers et brûlure). Les contrôles de version de v348 et v349 acceptent désormais les versions suivantes.

## v350 — La refonte des classes : le Géomancien

- Nico (sa fiche du Géomancien) :
  - niveau 1 : la 5e case de zone payante gratuite, +10 d'initiative aux sorts de zone (déjà en place) ;
  - niveau 3 : le Mur de terre, inchangé ;
  - niveau 5 : ses zones ne le blessent pas, terrain difficile normal, il traverse ses murs (déjà en place) ;
  - niveau 9 : Coulée de lave ;
  - passif : les zones persistantes durent 1 tour de plus — au niveau 9, selon sa réponse.
- app.js : les paliers passent à 1, 3, 5 et 9. Le Mur de terre descend du niveau 5 au niveau 3. zonesProlongees passe du niveau 10 au niveau 9.
- LA COULÉE DE LAVE (CLASSE_COULEE_LAVE ; couleeDeLave, ligneCouleeLave, orientationLigne dans moteur_pur.js) :
  - init 10, aucune fatigue, une fois par combat ;
  - une ligne droite de 3 cases qui part de la case voisine du Géomancien, dans l'une de ses 6 directions ; il la tourne autour de lui au ciblage, comme les Pointes de glace ;
  - une zone de feu PERMANENTE : vieillirZones ne la retire jamais, et rouvre seulement la manche ;
  - 5 dégâts magiques et 50 % de chance d'être Brûlé, pour qui s'y tient au moment où elle coule, y entre ensuite, ou s'y tient en fin de manche ;
  - esquive possible, alliés compris ; le Géomancien est épargné grâce à ses zones inoffensives.

corrections_v350.mjs vérifie : les paliers ; les 6 lignes et les refus (ligne qui ne part pas de lui, brisée, de 2 ou 4 cases, niveau 8) ; la zone ; les dégâts immédiats sur un ennemi et un allié ; la seconde fois refusée ; le rejeu ; 20 manches sans s'effacer ; la fin de manche ; le Brûlé à environ 50 % sur 200 graines ; l'entrée dans la zone ; le Géomancien épargné ; la défense magique ; le ciblage et les textes.

geomancien.mjs est mis à jour (Mur au niveau 3, zones prolongées au niveau 9).

## v351 — La refonte des classes : le Médicus

- Nico (sa fiche du Médicus) :
  - niveau 1 : +5 % de régénération, +1 compétence, +1 aux sorts de soin (déjà en place) ;
  - niveau 3 : +1 aux sorts de soin, +5 % d'esquive ;
  - niveau 5 : Soin d'urgence, +1 aux soins ;
  - niveau 9 : Prise en charge par Médicus (40 % des PV, repousse les ennemis adjacents à l'allié, init 0, réserve 20 pendant 2 tours pour le Médicus et le réanimé).
- app.js : les paliers passent à 1, 3, 5 et 9.
  - bonusSoin vaut 1 au niveau 1, 2 au 3, 3 au 5 : « +1 aux soins » est le même bonus, selon sa réponse.
  - Le Soin d'urgence reste à 12 PV fixes (sa réponse).
- La Prise en charge :
  - PART_REANIMATION passe de 30 à 40 ;
  - la réserve maintenue de la v347 (RESERVES_TECHNIQUES) : 20 par manche sur 2 manches, chez le Médicus ET chez le réanimé. La première part est payée au lancement — le réanimé paie ce qu'il a —, la seconde est bloquée puis consommée ;
  - à court d'énergie, la réserve tombe, sans rien défaire : la réanimation est acquise ;
  - elle ne se relâche pas (sansRelache, sa réponse) : pas de bouton dans le volet, et un « relacher » dans la file est ignoré à l'ouverture de la manche.

corrections_v351.mjs le vérifie : les paliers, les deux réserves (lancement, blocage, consommation, réanimé presque vide, à court), le refus à 19, « Relâcher » ignoré, le Soin d'urgence à 12, le volet sans bouton.

medicus.mjs est mis à jour (paliers, 40 %, la réserve du réanimé).

## v352 — La refonte des classes : le Pisteur

- Nico (sa fiche du Pisteur) :
  - niveau 1 : un compagnon indépendant de 25 PV, 17 % d'esquive, qui fait 7 dégâts physiques ;
  - niveau 3 : Lancer de bolas, +1 dégât pour le compagnon ;
  - niveau 5 : +5 PV et +1 dégât pour le compagnon, +2 soins quand le joueur soigne son compagnon ;
  - niveau 9 : Lien de sang, +5 PV et +1 dégât pour le compagnon.
  - Lancer de bolas : un ennemi à portée 5 est immobilisé, init 100, sans arme à distance.
- Ses réponses : les bolas remplacent le Tir précis (même effet ; l'id CLASSE_TIR_PRECIS reste) ; les dégâts deviennent physiques ; le +1 aux compétences à distance disparaît ; les +2 ne valent que pour les soins du Pisteur sur SON compagnon.
- combat_etat.js : COMPAGNON passe à 25 PV, 17 % d'esquive et 7 dégâts.
- cerveau_combat.js (jouerCompagnon) :
  - l'attaque n'est plus brute ;
  - elle ajoute compagnonDegats, l'atout du maître : +1 aux niveaux 3, 5 et 9, soit 7, 8, 9, puis 10.
- monstres.js (donneesCompagnon) : les PV du compagnon suivent compagnonPv (+5 aux niveaux 5 et 9 : 25, 30, puis 35) ; esquive 17 %.
- moteur_pur.js (resoudreCarte) : un soin du Pisteur sur son compagnon prend soinCompagnon (+2 au niveau 5).

corrections_v352.mjs le vérifie : les dégâts par niveau, l'armure qui les réduit, les +2 soins (et pas ailleurs), le document du compagnon (PV et esquive par niveau), les textes.

pisteur.mjs est mis à jour.

## v353 — La refonte des classes : la Sentinelle

- Nico (sa fiche de la Sentinelle) :
  - niveau 1 : +6 aux attaques d'opportunité ;
  - niveau 3 : le passif Défenseur (30 %, 2 cases avec une lance lourde) ;
  - niveau 5 : Assaut de la sentinelle ;
  - niveau 9 : le Défenseur passe à 50 %.
- app.js : les paliers passent à 1, 3, 5 et 9.
  - Le +20 % de soins reçus disparaît (sa réponse).
  - defenseurRenforce : 50 au niveau 9 (mouvement_pur.js prend la plus forte des deux chances).
- L'ASSAUT DE LA SENTINELLE remplace la Fureur (l'id CLASSE_FUREUR_SENTINELLE reste ; init 0 ; une fois par combat ; mouvement_pur.js) :
  - d'abord, tous les combattants adjacents, alliés compris, reculent d'une case ;
  - puis chaque ENNEMI réellement repoussé a 70 % de chance de prendre une attaque d'opportunité ordinaire (esquive ou parade possible, +6 compris) ;
  - un ennemi qui n'a pas pu être repoussé (mur, pion) n'est pas frappé ;
  - il suffit d'un combattant au contact pour la lancer.

corrections_v353.mjs le vérifie : le Défenseur à 30 % puis 50 %, les alliés repoussés jamais frappés (50 graines), les textes.

sentinelle.mjs est mis à jour :
- paliers ;
- l'Assaut : poussées puis attaques, 70 % sur 300 graines, poussée bloquée jamais frappée, parade ;
- la fin des soins reçus.

## v354 — La refonte des classes : le Profanateur

- Nico (sa fiche du Profanateur) :
  - niveau 1 : Nécromancie (zombie de 15 PV, 7 dégâts physiques, 2 cases, ses résistances, ni parade ni esquive, 3 tours, rayon de 2 cases) — déjà en place ;
  - niveau 3 : la glace magique en dégâts physiques, +1 compétence ;
  - niveau 5 : Pointes de glace — déjà en place ;
  - niveau 9 : Dernier sursis (2 tours à 0 PV avant le KO ; réserve de 30 pendant toute la durée).
- app.js : les paliers passent à 1, 3, 5 et 9.
  - glacePhysique passe du niveau 1 au niveau 3, avec +1 compétence (nouveau).
  - sursis passe du niveau 10 au niveau 9.
- LA RÉSERVE DU SURSIS (ses réponses : 30 par manche, bloqués puis consommés ; sans eux, pas de sursis) :
  - combat_etat.js (tomber) : à 0 PV, le sursis ne part que s'il a 30 d'énergie. Sinon, KO.
  - Il paie 30 tout de suite. Un état « Dernier sursis (réserve) » se pose (maintien SURSIS, sans Relâcher).
  - cerveau_combat.js (reservesDeFinDeManche) : à chaque manche suivante du sursis, 30 sont bloqués puis consommés. À court d'énergie, le sursis s'arrête et il tombe KO. Le sursis fini, la réserve s'en va.

corrections_v354.mjs le vérifie : le départ (100 → 70, 30 pile, refus à 29 et KO), la réserve bloquée (cartes), la consommation, le KO à court d'énergie, le rejeu, la fin du sursis, les paliers, les textes.

profanateur.mjs est mis à jour.

## v355 — La refonte des classes : l'Oracle

- Nico (sa fiche de l'Oracle) :
  - niveau 1 : +8 d'initiative ; les attaques arcaniques retirent de l'initiative à l'ennemi selon la fatigue (30 : −5, 60 : −10, 90 : −15), au tour actuel et au suivant ;
  - niveau 3 : −40 % de coût en fatigue pour « Initiative + », +1 compétence ;
  - niveau 5 : Retour dans le passé (tous reprennent les positions d'il y a 3 tours) ;
  - niveau 9 : Retour arrière.
- Ses réponses : la fatigue qui compte est le coût de l'attaque ; le +8 vaut pour ses compétences forgées (comme le +10 d'avant) ; le Retour dans le passé remplace l'Arrêt du temps (une fois par combat, initiative 100, 0 fatigue ; moins de 3 manches jouées : le début du combat) ; seules les positions changent, les KO et les nouveaux venus restent, une case prise renvoie à la case libre la plus proche.
- app.js : paliers 1 (initiative 8, arcaneRalentit), 3 (reductionInitiativePlus 40, competences 1), 5 (CLASSE_RETOUR_PASSE), 9 (CLASSE_RETOUR_ARRIERE, venu du niveau 10). CLASSE_ARRET_TEMPS n'existe plus.
- L'ARCANE QUI RALENTIT (moteur_pur.js, ralentirParLArcane, appelé par resoudreCarte) :
  - chaque ennemi touché (pas esquivé) par une attaque d'élément Arcane perd malusArcanique(coût) ;
  - cette manche : son entrée encore à jouer recule dans la file (trierSuiteDeFile : à égalité l'ordre d'avant, le compagnon du Pisteur derrière son maître), dite par une étape « tour » ;
  - la manche suivante : l'état « Ralenti » (2 manches, malusInitiative), lu par ouvrirManche (cerveau_combat.js) qui retire l'initiative et retrie.
- LA FORGE (competences.js, coutDUneAction) : « Initiative + » coûte 40 % de moins (effet de base ou sous-effet) ; le remboursement d'initiative suit le prix payé, donc toujours +8 par cran.
- LE RETOUR DANS LE PASSÉ :
  - combat_etat.js : positionsDeManche / memoriserPositions (les 4 dernières manches dans etat.positionsPassees) ; ouvrirManche les note et les met dans son étape « tour », que l'applicateur note aussi (rejeu identique).
  - moteur_pur.js : positionsIlYA (la manche − 3, sinon la plus ancienne) et retourDansLePasse : tous les vivants qui ont un passé quittent leur case, puis chacun reprend la sienne (prise : casePlusProcheLibre), en étapes « bond ».
- Retirés (orphelins de l'Arrêt du temps) : la fenêtre ouvrirArretDuTemps (combat.js) et son CSS (style.css), sa validation (cerveau_combat.js), sa marque arretDuTemps dans la file (combat_etat.js, pont_combat.js).
- combat.js : icône ⏳ et couleur violette pour « Ralenti ».

corrections_v355.mjs le vérifie : les paliers, la disparition de l'Arrêt du temps, le tri de la file (compagnon, égalités), le choix du passé, les textes, la version.

oracle.mjs est réécrit : paliers ; l'arcane (seuils, recul dans la file, état Ralenti, rejeu, coût 29, feu, esquive, sans atout, manche suivante) ; le Retour arrière (niveau 9) ; le Retour dans le passé (passé noté et rejoué, 4 manches gardées, retour, une fois par combat, début du combat, case prise, échange, KO) ; la page (+8, lancement direct, Forge −40 %) ; la fiche (Niv. 1 / 3 / 5 / 9).

geomancien.mjs : l'Oracle a +8 (au lieu de +10). corrections_v344 et v346 : leurs contrôles de version passent en « ou plus ».

## v356 — La refonte des classes : le Chasseur de mages

- Nico (sa fiche du Chasseur de mages) :
  - niveau 1 : +10 % de résistance magique, +2 dégâts physiques contre les monstres Mage et Soutien ;
  - niveau 3 : +10 % de résistance magique, +1 compétence ;
  - niveau 5 : Bouclier anti-magie (renvoie à l'expéditeur tous les dégâts magiques, INIT 200, réserve 20 pour 2 tours) ;
  - niveau 9 : Briseur d'arcane (une fois par combat, 1,5× la résistance magique de la cible en dégâts bruts, INIT 100).
- Ses réponses : la Maîtrise de la lumière est retirée ; le +2 vaut sur toutes ses attaques ; le Bouclier tient 2 manches tant qu'il est maintenu, et lui ne prend rien ; le Briseur vise un ennemi à 5 cases, en vue (il remplace l'Appel de la lumière).
- app.js : paliers 1 (defMagique 10, degatsContreMages 2), 3 (defMagique 10, competences 1), 5 (CLASSE_BOUCLIER_ANTIMAGIE, avec sa réserve), 9 (CLASSE_BRISEUR_ARCANE, visé sur le plateau comme le Charme : TECHNIQUES_VISEES).
- LE +2 : combat_etat.js donne aux créatures leur archétype (fiche.Archetype) ; moteur_pur.js, bonusContreRace ajoute degatsContreMages contre ARCHETYPES_MAGES_SOUTIENS (DPS MAGE CAC, DPS MAGE DISTANCE, SOUTIEN). Il passe par le même chemin que le +3 du Vampire contre les Vargens : cartes et attaques d'opportunité, ajouté au brut de l'attaque (sur un sort, il subit donc la résistance magique).
- LE BOUCLIER ANTI-MAGIE : RESERVES_TECHNIQUES (20 par manche, 2 manches, « Anti-magie maintenu ») ; poserMaintien relie l'état du bouclier, qui tombe avec la réserve (à court d'énergie, ou relâché en préparation). Le renvoi lui-même ne change pas.
- LE BRISEUR D'ARCANE : actionBriseurArcane (moteur_pur.js) frappe comme le Baiser du vampire, à coup sûr, en brut : plancher(1,5 × defMagiqueDe(cible)). Validation (cerveau_combat.js) : un ennemi debout, à 5 cases, en vue.
- Retirés (orphelins) : la Maîtrise de la lumière (tirerDesCarte, chanceEtatDe, combat_etat.js, texteAtout) et l'Appel de la lumière (sa technique, sa branche du moteur, ses noirs tirés par le cerveau, son nom dans pont_combat.js). L'ancienne Lumière des cartes déjà forgées reste. L'animation « appel-lumiere » du catalogue d'animations (animations_catalogue.js) n'est pas touchée.
- combat.js : icône 💠 et bleu pâle pour « Anti-magie maintenu ».

corrections_v356.mjs le vérifie : la réserve, les archétypes, le Briseur (31 % → 46), la disparition de la Maîtrise et de l'Appel, la fiche de classe et l'onglet Statistiques dans la vraie page, la version.

chasseur_de_mages.mjs est mis à jour (parties sans navigateur) : paliers ; le +2 (archétype en combat, cartes physiques et sorts, opportunité, autres héros) ; le Bouclier (20 payés, 19 refusé, réserve bloquée, chute à court d'énergie) ; le Briseur (portée, allié, KO, mur, 75 bruts, une fois, rejeu, arrondi, esquive, +2 contre un Soutien). Sa partie navigateur demande toujours effets_reels.json, absent du conteneur.

## v357 — La refonte des classes : le Sorcier

- Nico (sa fiche du Sorcier) :
  - niveau 1 : Ténèbres, +1 portée de base sur tous les sorts ;
  - niveau 3 : Charme fratricide (30 de fatigue, une fois par combat, INIT 105, portée 5) ;
  - niveau 5 : Transfert (0, une fois par combat, INIT 100, portée infinie même derrière les murs) ;
  - niveau 9 : les sorts à distance ne subissent plus de réduction au corps-à-corps.
- app.js : paliers 1 (Ténèbres, porteeSorts 1), 3 (Charme), 5 (Transfert), 9 (sortsSansMalusContact, qui était au niveau 1). Charme : Fatigue 30, portée 5. Transfert : portée 99 (le ciblage du plateau accepte tout le monde, toujours sans ligne de vue).
- LE COÛT D'UNE TECHNIQUE (moteur_pur.js, COUTS_TECHNIQUES / coutDeTechnique) : jusqu'ici, seules les réserves faisaient payer une technique. Le Charme paie ses 30 au lancement (resoudreTechniqueClasse, étape « fatigue » avec sa dépense) ; le cerveau refuse s'il n'a pas 30 d'énergie libre (réserves maintenues déduites).
- cerveau_combat.js : le Charme vise à PORTEE_CHARME (5) ; le Transfert n'a plus de limite de distance.

corrections_v357.mjs le vérifie : les paliers, le coût et la portée dans le moteur, la fiche, la version, et le ciblage du plateau dans la vraie page (Charme : seul l'ennemi debout à 5 cases et en vue ; Transfert : tout le monde debout, à toute distance, derrière un mur compris).

sorcier.mjs est mis à jour : paliers ; le malus au contact gardé jusqu'au niveau 8 ; le Charme (niveau 3, 5 cases pile / 6 refusé, 29 d'énergie refusé, 30 → 0, 100 → 70, dépense dite, rejeu) ; le Transfert (niveau 5, 8 puis 40 cases). Sa partie navigateur demande toujours effets_reels.json.

bonus_race_classe.mjs et necromancien.mjs : les paliers du Sorcier passent à 1 / 3 / 5 / 9, le « sans malus au contact » au niveau 9.

## v358 — La refonte des classes : l'Inquisiteur (nouvelle classe jouable)

- Nico (sa fiche de l'Inquisiteur) :
  - niveau 1 : les attaques magiques de base de feu ont 10 % de chance de brûler (au lieu de 5 %) ; +1 dégât magique avec les techniques de feu ;
  - niveau 3 : +1 compétence ; résistance au feu ; un Ondari devient totalement immunisé au Brûlé ;
  - niveau 5 : Combustion instantanée (tous les ennemis de la carte : 75 % d'être Brûlé ; init 0, fatigue 0) ;
  - niveau 9 : tous les ennemis Brûlés subissent la Peur (fatigue 70, init 50).
- Ses réponses : le +1 sur ses attaques magiques de feu ; le niveau 9 s'appelle « Terreur ardente », Peur sûre (75 % sur qui y résiste) ; Combustion une fois par combat, Brûlé 2 manches, résistance comprise, alliés épargnés ; résistance habituelle au feu ; l'Ondari immunisé de toute source.
- classes.js : sorti de CLASSES_BIENTOT (il se choisit, dans la grille et dans le livre) ; sa fiche (Niv. 1 / 3 / 5 / 9).
- app.js : paliers (brulureOfferte 10, degatsFeu 1 ; competences 1, resistances Brûlé, immuniteBrulureOndari ; CLASSE_COMBUSTION ; CLASSE_TERREUR_ARDENTE) ; window.chanceElementOfferte(perso, état), lue par l'extraction des cartes (moteur_effets.js) et par la Forge (competences.js : chanceOfferteForge et la fenêtre du choix d'élément).
- moteur_pur.js :
  - bonusFeu, ajouté au brut comme bonusContreRace ;
  - immuniseA / atouts.immunisesA (posé par combat_etat.js pour un Ondari de niveau 3) : chanceFaceA rend 0, prisMalgreResistance rend faux (le dé est tiré quand même : la suite des dés ne change pas) ; un critique ne l'impose pas (la résistance passe par chanceFaceA) ;
  - COUTS_TECHNIQUES : la Terreur ardente coûte 70 ;
  - ennemisSurLaCarte, combustionInstantanee (pose Brûlé 2 manches, ou dit l'état raté).
- cerveau_combat.js : la Combustion tire un dé par ennemi (ordre des ids, chanceFaceA à 75) ; la Terreur ardente fait fuir chaque ennemi Brûlé (prisMalgreResistance « Peur », puis resoudrePeur). La Peur du jeu est une fuite immédiate, pas un état qui dure.
- pont_combat.js : « 🔥 Combustion instantanée », « 😱 Terreur ardente ».

inquisiteur.mjs le vérifie : paliers et textes, la brûlure offerte, le +1 au feu, la résistance et l'immunité (critique compris), la Combustion (moteur, une fois, rejeu, 75 % et 50 % sur 200 graines), la Terreur ardente (70, fuites, non-brûlés immobiles, rejeu, 75 % contre la résistance à la Peur), et la vraie page (grille, fiche, Forge à 10 %).
corrections_v358.mjs : choisissable, ses fichiers, la version.
classes_feminin.mjs et corrections_v343.mjs : il reste quatre classes « bientôt ».

## v359 — La refonte des classes : le Prêtre de la lumière (nouvelle classe jouable)

- Nico (sa fiche du Prêtre de la lumière) :
  - niveau 1 : Maîtrise de la lumière (33 % fixes d'aveugler avec un sort de foudre, sans cumul avec l'Aveuglement) ; Purification par la lumière (un allié purifié annule le prochain état néfaste qu'il devrait subir) ; +1 compétence ;
  - niveau 3 : Vision dans les ténèbres (insensible à l'Aveuglement) ;
  - niveau 5 : Appel de la lumière (aveugle tous les combattants de la carte) ;
  - niveau 9 : +3 PV par fin de tour aux alliés proches ; Désintégration par la foudre (portée 2, fatigue 75, réserve 60 au tour suivant, init 75 ; tue un ennemi à 50 % de ses PV ou moins ; XP, aucun butin).
- Ses réponses : la garde dure jusqu'à usage, sur un allié (pas lui) ; l'aura vaut pour les alliés au contact, pas lui ; la Désintégration est refusée au-dessus de 50 %, une fois par combat ; l'Appel aveugle tout le monde sauf le prêtre.
- classes.js : sorti de CLASSES_BIENTOT (il reste Chaman, Berzerker, Maudit) ; sa fiche (Niv. 1 / 3 / 5 / 9).
- app.js : paliers (maitriseLumiere 33, gardePurification, competences 1 ; insensibleA Aveuglé ; CLASSE_APPEL_LUMIERE ; auraSoin 3, CLASSE_DESINTEGRATION) ; CLASSE_DESINTEGRATION visée sur le plateau (TECHNIQUES_VISEES).
- REPRIS DE LA v355 (retirés en v356 avec le Chasseur de mages) : la Maîtrise de la lumière dans tirerDesCarte et chanceEtatDe, l'Appel de la lumière dans resoudreTechniqueClasse et ses noirs tirés par le cerveau — sauf le prêtre.
- combat_etat.js : immunisesA reçoit aussi insensibleA (le Prêtre, l'Aveuglement) ; maitriseLumiere, gardePurification, auraSoin ; une fiche « sansButin » le reste ; l'applicateur « chute » pose sansButin ; recompenserLeTueur est exporté.
- moteur_pur.js :
  - un critique n'impose plus un état à un immunisé (avant, seule la résistance l'arrêtait) ;
  - LA LUMIÈRE PROTECTRICE (gardeAnnule) : posée par sa Purification sur un allié (999 manches, bienfaisante) ; elle annule le premier état néfaste qui allait se poser — cartes, zones, Charme, Lancer de bolas, Combustion, Appel ;
  - LA DÉSINTÉGRATION : KO direct (ni sursis, ni zombie), message, dégâts, chute « sansButin », récompense du tueur ; sa réserve (RESERVES_TECHNIQUES : 15 + 60 au lancement, 60 la manche suivante, sans relâche).
- cerveau_combat.js : validation de la Désintégration (ennemi debout, 2 cases, en vue, PV ≤ 50 %) ; l'aura (auraDeSoinFinDeManche, après la régénération des PV, selon les règles de tout soin).
- pont_combat.js : la fiche projetée porte sansButin ; les titres « ☀️ Appel de la lumière », « ⚡ Désintégration par la foudre ». loot.js : creaturesDuButin écarte les désintégrés (leur XP reste due). combat.js : icônes de la garde et de la réserve.

pretre_lumiere.mjs le vérifie : paliers, Maîtrise (33 %, foudre seulement, plus forte des deux chances), la garde (posée, pas sur lui ni un ennemi, durable, consommée, état bienfaisant épargné, rejeu), l'insensibilité (critique compris), l'Appel (sauf lui, KO épargné, garde, une fois, rejeu, 75 % contre la résistance), l'aura (contact seulement, ni lui ni un ennemi, niveau 9, plafond), la Désintégration (seuil, portée, mur, 75, KO sans butin, rejeu, fiche, une fois, réserve), et la vraie page (grille, fiche, nom accentué, butin).
corrections_v359.mjs : choisissable, ce qui revient, le butin, la version.
classes_feminin, corrections_v343, corrections_v358 : il reste trois classes « bientôt ». corrections_v356, chasseur_de_mages : la Maîtrise et l'Appel ne sont plus au Chasseur (ils existent de nouveau, au Prêtre).

## v360 — La refonte des classes : le Berserker (nouvelle classe jouable, ex-« Berzerker »)

- Nico (sa fiche du Berserker) :
  - niveau 1 : −20 % de PV max ; +30 % de soins reçus ;
  - niveau 3 : la Rage (sous 25 % de ses PV, 2 tours : parade et esquive à 0, +15 % de résistances, +20 % de dégâts ; elle revient une fois finie, s'il est d'abord remonté à 25 % ou plus) ;
  - niveau 5 : Régénération insolente (80 % de provoquer tous les ennemis, où qu'ils soient ; +20 PV ; init 100) ;
  - niveau 9 : deux armes à deux mains (−10 % de résistances physique et magique) ; sans elles, +2 dégâts.
- Ses réponses : le nom « Berserker » ; Rage : +15 de résistance physique et magique, ×1,2 sur tous ses dégâts (opportunité comprise) ; Régénération : 0 fatigue, une fois par combat, Provoqué 2 manches, soin selon les règles de tout soin ; le +2 sur toutes ses attaques.
- LE NOM : classes.js (C(16, "Berserker"), CLASSES_DOC_RENOMMEES pour un document « Berzerker » en base) ; app.js (CLASSES_RENOMMEES : une fiche « Berzerker » se lit Berserker). Il sort de CLASSES_BIENTOT (il reste Chaman, Maudit).
- app.js : paliers (pvMaxPct −20, soinsRecus 30 ; rage ; CLASSE_REGENERATION_INSOLENTE ; deuxArmesDeuxMains) et leurs textes.
- LA RAGE (moteur_pur.js, surveillerRage) : appelée par fabriquerPas (cerveau_combat.js), par où passe chaque pas — coup, tic, zone, soin. Sous 25 % : l'état « Rage » (2 manches ; bonusEquip resPhys/resMag +15) et le drapeau rageUsee ; remonté à 25 % ou plus une fois la Rage finie : réarmée. Une étape « rage » (nouvel applicateur, combat_etat.js) porte le drapeau et la liste des états. esquiveDe et paradeDe rendent 0 en Rage ; ses coups ×1,2 (resoudreCarte, après les bonus plats) ; l'attaque d'opportunité aussi (degatsOpportuniteBruts, mouvement_pur.js).
- LA RÉGÉNÉRATION INSOLENTE (moteur_pur.js, regenerationInsolente ; les dés dans cerveau_combat.js) : un dé par ennemi debout (80 %, résistance déduite), Provocation 2 manches vers lui (la Lumière protectrice l'annule) ; +20 PV selon les règles de tout soin (26 avec ses +30 %).
- LE NIVEAU 9 (objets.js) : deuxArmesDeuxMains(perso) ; bonusEquipement : deux armes à deux mains → resPhys et resMag −10 (leurs bonus s'additionnent, objetsEquipes les compte toutes deux) ; sinon degats +2 et degatsOpportunite +2 (nouvelle clé, lue par combat_etat.js). grimoire_fiches.js : prendreArme met une seconde arme à deux mains dans la main gauche ; rangerArme en range une, l'autre reprend ses deux mains.
- combat_etat.js : LES PV NE DÉPASSENT JAMAIS LE MAXIMUM à l'entrée en combat (avant : PV_Actuels tel quel). Un Berserker créé à 100 PV entre à 80 ; une blessure qui rabote le maximum aussi.
- pont_combat.js : « 😤 Régénération insolente ». combat.js : l'icône 😡 de la Rage.

berserker.mjs le vérifie : paliers, nom et textes, PV max, la Rage (seuil, durée, esquive/parade 0, +15, ×1,2 sur cartes et opportunité, pas de double Rage, pas de retour sous le seuil, réarmement, retour, niveau 2, KO direct, rejeu), la Régénération (soin 26, provocations, une fois, rejeu, 80 % et 55 % sur 200 graines), la prise et le rangement des deux armes (le code du livre), et la vraie page (grille, document renommé, fiche, bonus d'équipement).
corrections_v360.mjs : le nom, le choix, les PV plafonnés, la Rage dans fabriquerPas, la version.
classes_feminin, corrections_v343, corrections_v358, corrections_v359 : Berserker, et deux classes « bientôt ».

pont_combat.js : la mise en scène de l'étape « rage » (l'état posé se montre comme tout état ; le réarmement ne se voit pas) — pont_combat et geomancien vérifient qu'aucun type d'étape n'en manque.

## v361 — Les réserves sont bloquées, jamais dépensées (toutes les classes)

- Nico : « les points en réserve ne sont pas vraiment dépensés, ils sont juste inutilisables tant que la technique est active. Du coup leur jauge de fatigue est moins haute, ils ne pourront pas faire de grosses techniques. » Pour toutes les classes qui en ont.
- moteur_pur.js (RESERVES_TECHNIQUES, poserMaintien, reserveMaintenueDe) :
  - au lancement, seul le prix (coutLancement) est payé ; la réserve est BLOQUÉE dès cet instant ;
  - l'énergie libre qu'il faut au lancement : le prix + la réserve (coutLancementReserve) — Rempart 15, Nuée 73 (40 + 33), Prise en charge 20, Bouclier anti-magie 20, Désintégration 75 ;
  - la Désintégration : 75 de prix, et sa réserve de 60 « au prochain tour » (differee : bloquée à partir de la manche suivante, même au-delà de son énergie — c'est le prix : cette manche-là, il n'a presque rien de libre) ;
  - le réanimé de la Prise en charge porte sa réserve sans payer de prix.
- cerveau_combat.js (reservesDeFinDeManche) : plus rien n'est consommé. Une réserve différée devient bloquée ; une réserve déjà bloquée que l'énergie ne couvre plus (bue par un ennemi) fait tomber la technique (le Dernier sursis : KO). La technique finie ou relâchée, la réserve revient.
- combat_etat.js : le Dernier sursis ne prend plus 30 ; il en bloque 30 tant qu'il dure (il en faut toujours 30 pour qu'il parte).
- Les textes (app.js, classes.js, la description de l'état, l'encart du volet dans combat.js) disent « bloqués (pas dépensés) ». Le Bouclier anti-magie annonce 20 (l'énergie libre qu'il faut), comme le Rempart annonce 15.

corrections_v361.mjs le vérifie : les prix et les réserves, la fin de manche qui ne prend rien, la réserve différée, la chute sous la réserve, les textes, la version.
Mis à jour pour la nouvelle règle : corrections_v347 (Rempart), v349 (Nuée), v351 (Prise en charge), v354 (Dernier sursis), chasseur_de_mages (Bouclier anti-magie), pretre_lumiere (Désintégration), vampire, hoplite.

## v362 — La refonte des classes : le Maudit, niveaux 1, 3 et 5 (la Possession, niveau 9 : v363)

- Nico (sa fiche du Maudit) : niveau 1, Malédiction avancée (des DOT offensifs sans surpuissance, cumulables sur une même cible ; un rond et un chiffre : le nombre de DOT actifs), +5 PV, +1 compétence, pas de surpuissance classique sur ses sorts offensifs ; niveau 3, la Magie du sang (×1,2 sur les sorts offensifs en l'intégrant au sort ; 10 % du coût en fatigue, en PV) ; niveau 5, le Vaudou (1×/combat, init 100, 0 fatigue, portée 5 : lié 2 tours à un ennemi, qui subit aussi ses dégâts et ses soins — exactement ce qu'il subit).
- Ses réponses : la Magie du sang est un sous-effet à 0 point de la Forge ; arrondi au-dessus, jamais sous 1 PV ; ses soins gardent la surpuissance ; Vaudou : ce que le Maudit perd vraiment, sans les défenses de l'ennemi, et les soins pareil ; la Possession dans une version à part.
- classes.js : sorti de CLASSES_BIENTOT (il ne reste que le Chaman) ; sa fiche (Niv. 9 : la Possession, annoncée).
- app.js : paliers (dotCumulables, sansSurpuissanceOffensive, pvMax 5, competences 1 ; magieDuSang + effets EFF_MAGIE_DU_SANG ; CLASSE_VAUDOU), textes, EFF_MAGIE_DU_SANG (MIGRATION_EFFETS, secours local : 0 point, menu Magique, Maudit niveau 3), carteAMagieDuSang, MULTIPLICATEUR_MAGIE_DU_SANG.
- competences.js : la Magie du sang une seule fois par action, seulement sur une action à dégâts magiques ; la carte en grand et l'indicateur de la Forge disent « Magie du sang ×1,2 » (ou « pas de surpuissance classique ») pour le Maudit.
- moteur_effets.js (extraction) : les attaques offensives du Maudit n'ont pas la surpuissance classique ; avec la Magie du sang, ×1,2, et l'attaque porte « magieDuSang ».
- moteur_pur.js :
  - DOT cumulables : la source d'étalement du Maudit porte le pas qui la lance (`#version`) — chaque lancer s'ajoute, rien ne se réinitialise ;
  - le prix du sang (resoudreCarte, avant la fatigue) : ceil(10 % du coût), jamais sous 1 PV, une étape « degats » marquée sang ;
  - le Vaudou : états « Vaudou » (sur lui, bienfaisant) et « Lié (Vaudou) » (sur l'ennemi), 2 manches ; refleterVaudou, appelée par fabriquerPas sur chaque pas : ce que le Maudit a perdu ou repris en PV pendant le pas (ses étapes, dans l'ordre), l'ennemi le perd (sans défenses, il peut en tomber) ou le reprend.
- combat_etat.js : dotCumulables, magieDuSang dans les atouts du combattant. cerveau_combat.js : validation du Vaudou (ennemi debout, 5 cases, en vue). combat.js : le rond des DOT cumulés (ronDeCumul) sur l'icône de l'état dès 2 sources ; icônes du Vaudou. pont_combat.js : « 🪆 Vaudou ».

maudit.mjs le vérifie : paliers, textes, PV ; les DOT cumulés (et la réinitialisation pour un autre) ; le prix du sang (8 PV pour 75, jamais sous 1, rien sans l'atout) ; le Vaudou (validation, liens, une fois, dégâts reflétés sans armure, soins reflétés, le prix du sang reflété, le KO par le lien, rejeu) ; la vraie page (grille, fiche, Magie du sang accessible au seul Maudit de niveau 3, cartes extraites : surpuissance classique pour un Sorcier, rien pour le Maudit, ×1,2 avec la Magie du sang, le rond).
corrections_v362.mjs : choisissable, la Forge, l'extraction, le Vaudou dans fabriquerPas, la version.
classes_feminin, corrections_v343, v358, v359, v360 : une seule classe « bientôt ».

## v363 — Correctif : les fiches bloquées (« Maximum call stack size exceeded »)

- Nico : « je ne peux même pas aller sur la liste des personnages dans le bouton sommaire ; mon frère Adrien ne peut même pas créer de personnage ». La console : une boucle sans fin talents.js → atoutRace → bonusEquipement (objets.js) → bonusEquip → talents.js…
- La cause : bonusEquipement lisait atoutRace (le Berserker, v360 ; le Protecteur, v347). atoutRace lit les talents ; un talent qui dépend d'une caractéristique (Maître des éléments…) la calcule avec l'équipement (caracPourTalents → bonusEquip → bonusEquipement) : la boucle.
- objets.js : bonusEquipement lit la classe seule (atoutClasse) — c'est elle qui porte ces deux règles. Les talents faisaient déjà de même (ils évitent atoutRace).

corrections_v363.mjs le vérifie : le code (plus d'appel à atoutRace), et dans la vraie page un héros avec « Maître des éléments » (Sorcier, Berserker à deux armes à deux mains, Protecteur, sans classe) : plus d'erreur, le talent et le −10 % du Berserker comptent. Sur l'objets.js d'avant, le test retrouve « Maximum call stack size exceeded ».

## v364 — La Possession du Maudit (niveau 9)

- Nico : « Possession — 1 fois par combat, initiative 100, coût 80, réserve 80 pendant toute la durée, portée 6. Prend le contrôle d'un monstre pendant 3 tours. Ni boss ni leader. Pendant la possession, le joueur devient inerte et ne peut plus se déplacer ; il contrôle directement le monstre. »
- Ses réponses : les 80 sont la réserve (bloqués, pas dépensés : 80 libres pour la lancer) ; le monstre change de camp et se joue comme un héros du joueur ; elle s'arrête si le Maudit ou le monstre tombe ; pas de « Relâcher ».
- app.js : palier 9 et CLASSE_POSSESSION (visée sur le plateau). classes.js : sa fiche.
- moteur_pur.js : RESERVES_TECHNIQUES (80, 3 manches, sans relâche) ; resoudreTechniqueClasse pose la possession (le monstre : possedePar, son camp et son poste d'avant, le camp et le poste du Maudit, l'état « Possédé » 3 manches ; le Maudit : possede, sa réserve) ; finirPossessions (appelée par fabriquerPas sur chaque pas) rend au monstre son camp et au Maudit sa liberté et sa réserve quand les 3 manches sont passées, ou que l'un des deux tombe. Une étape « possession » (nouvel applicateur, combat_etat.js) porte ces changements.
- cerveau_combat.js : la validation (monstre debout, ni boss ni leader ni zombie ni compagnon ni leurre, 6 cases, en vue) ; le monstre possédé reçoit les ordres du poste du Maudit, et le cerveau l'attend comme un héros (pas d'IA) ; le Maudit inerte voit ses intentions refusées et n'a plus de tour (ouvrirManche).
- pont_combat.js / combat_etat.js : la fiche porte possedePar, campAvant, joueurPossession (le monstre), possede (le Maudit), et se relit.
- L'écran : herosDuJoueur met le monstre possédé dans la liste du joueur, à la place du Maudit ; combattantsAttendus n'attend plus la carte du Maudit ; le volet du monstre montre ses propres compétences ; commandeParMoi autorise le tracé de son chemin ; l'IA des créatures (monstres_ia.js) ne lui choisit plus de carte et attend celle du joueur.

possession.mjs le vérifie : la technique et sa réserve, la validation (niveau, boss, leader, portée, allié, énergie), le changement de camp et de poste, le rejeu, l'attente du cerveau, les ordres de son poste (et pas d'un autre), un coup sur son ancien allié, le Maudit inerte et sans tour, la fiche, la fin après 3 manches, à la chute du Maudit ou du monstre (et par un vrai pas), et dans la vraie page : la liste du joueur, l'attente de la préparation, le deck du monstre, le commandement.
corrections_v364.mjs : les points d'accroche et la version. maudit.mjs : le niveau 9.

## v365 — Cinq retouches : bulle au survol, livre, noms de classes, nuit, genre

- **La bulle au survol (PC)** : sur la feuille perso, la souris posée 300 ms sur un élément (talent, blessure, objet, classe…) ouvre la même bulle de descriptif que l'appui long ; elle se ferme quand la souris sort. Seulement pour la souris (`pointerType === "mouse"`) : le tactile garde l'appui long.
- **Le livre de création** : tant qu'aucun peuple n'est choisi, la dernière double page des races bloque la page suivante (`bloqueEnAvant`), comme la dernière classe.
- **Les classes au masculin seulement** : plus de « Pisteuse », « Sorcière », « Prêtresse de la lumière »… (`nomClasseGenre` rend le nom tel quel).
- **La nuit** : le voile gris couvre toute la fenêtre (posé sur `document.body`, `position: fixed`), plus seulement la carte.
- **Le genre** : « Se cherche » disparaît ; il reste Mâle et Femelle.

corrections_v365.mjs le vérifie. Les anciens tests qui attendaient le féminin (choix_classe, classes_feminin, corrections_v313, v319, v343, pisteur, géomancien, profanateur) attendent désormais le masculin.

## v366 — La Forge qui ne s'ouvrait plus ; le studio d'animation à jour des classes

- **La Forge (bug)** : une Forge commencée dans le livre, laissée pour le sommaire, puis rouverte par « Forger » : `ouvrirForge` réécrivait ses deux pages alors que les champs de la Forge (nom, menu des effets…) y étaient encore rangés. Ils étaient détruits (« Erreur ouverture Forge : Cannot set properties of null », puis `rafraichirForge` et le codex). Désormais, une Forge encore ouverte est d'abord refermée (ses champs rentrent dans leur fenêtre), puis rouverte neuve.
- **Le studio d'animation** : chaque classe comparée à ses paliers (ATOUTS_CLASSES, niveaux 1, 3, 5, 9).
  - Niveaux corrigés : Charme Niv.3, Transfert Niv.5, Rempart Niv.3, Résonance Niv.9, Prise en charge Niv.9, Dernier sursis Niv.9, Relève à 2 cases Niv.1, Mur de terre Niv.3, Lien de sang Niv.9, Retour arrière Niv.9, Baiser Niv.3, Nuée Niv.9 ; Provocation du Protecteur 10 % (20 % au niveau 5).
  - Refaites : le Lancer de bolas (l'ancien Tir précis) et l'Assaut de la sentinelle (l'ancienne Fureur : elle repousse, puis frappe).
  - Le Chasseur de mages perd la Lumière (sort de classe). La Lumière aveuglante devient la Maîtrise de la lumière du Prêtre ; l'Appel de la lumière passe au Prêtre (Niv.5, alliés compris).
  - Nouvelles : Assassin (Maître des poisons, Instinct cumulable), Chasseur (fléau des mages, Briseur d'arcane), Profanateur (glace physique), Géomancien (Coulée de lave), Sentinelle (Défenseur), Oracle (l'arcane qui ralentit, Retour dans le passé), Inquisiteur (son feu, sa résistance, Combustion instantanée, Terreur ardente), Prêtre (Purification et Lumière protectrice, insensible à l'Aveuglement, aura de soin, Désintégration), Berserker (Rage, Régénération insolente, deux armes à deux mains), Maudit (DOT cumulés avec leur rond chiffré, Magie du sang, Vaudou, Possession).

corrections_v366.mjs le vérifie : la Forge commencée puis rouverte (sur l'ancien code, il retrouve les trois erreurs de la console) ; les animations de chaque classe, les niveaux, l'ordre. studio_catalogue_1 et studio_animation comptent 168 animations ; _studio_commun connaît les nouveaux déplacements (Assaut, Terreur ardente, Retour dans le passé). studio_catalogue_2 joue les 24 nouvelles jusqu'au bout.

## v367 — Héros actif, Forge, reset des caracs, combat, pions ennemis, images du récit

- **Le héros actif** : sur les pages des clans, une case à cocher devant chacun de SES héros. Un seul actif par joueur : cocher l'un met les autres au repos (`basculerActivationPersonnage`).
- **La Forge** :
  - « Forger une compétence » devient un vrai bouton, gros et tracé à l'encre.
  - Le codex ne propose que les types d'arme en main, plus Magie et Sans arme. Une fois l'arme choisie, elle reste seule (cerclée) ; la toucher rouvre le choix.
  - LIA ne peut plus prendre une autre arme que celle déjà choisie : la technique « Sans arme » forgée en arme légère.
- **Le reset des caractéristiques** (onglet DEV) : le bouton lisait le héros dans le champ caché de l'ancienne fiche, vide dans le livre (« Ouvrez d'abord la fiche d'un héros existant »). Il prend désormais le héros ouvert, et la fiche montre « Répartir ses caractéristiques » à la place des caracs.
- **Le combat** :
  - Un bouton « Rejoindre le combat » flotte pour chaque joueur, où qu'il soit, tant que le combat se prépare ou se joue.
  - Plus de barre RÉSOUDRE / ANNULER : on choisit la cible, son ✔ lance la compétence, la croix du lanceur annule.
  - Plus de chiffres sur les jauges d'un pion cliqué.
  - Après une défaite, un poste resté au combat revient au récit quand le combat passe en narration (les frères de Nico n'étaient pas renvoyés).
- **Les pions ennemis** : chaque visuel, renforts compris, porte son peuple (de la liste du Grimoire, ou bête / mythe). Le pion part de ce peuple et de son apparence, en tête de la description : plus d'« homme à cornes ».
- **Les images du récit** :
  - Les armes en main des héros partent en référence (image, sinon leur nom).
  - Les ennemis présents sont décrits comme leurs pions.
  - L'illustration en double page se fond dans le papier (haut, bas, bord extérieur) et en prend le grain.

corrections_v367.mjs le vérifie, dans la vraie page (clans, Forge, onglet DEV, bouton du combat, jauges, peuples des pions, ennemis de l'image) et dans le code (LIA, ✔ et lots de Traction, retour après la défaite, bords de l'image).

## v368 — Le Chaman, la dernière classe : les totems

- **Les paliers** (app.js, `"Chaman"`) :
  - Niveau 1 : 1 totem sur le terrain, +1 aux soins, +5 PV, la technique Totem.
  - Niveau 3 : 2 totems, +1 compétence.
  - Niveau 5 : 3 totems, qui ne coûtent plus que 60 de fatigue et 10 de réserve.
  - Niveau 9 : 20 PV par totem, et le Renforcement chamanique (init 100, 0 fatigue, une fois par combat : tous ses totems soignés et remis à 5 manches).
- **Le Totem** (`CLASSE_TOTEM`, réutilisable tant qu'il en a moins que son maximum ; les règles : `totems_pur.js`) :
  - Init 20, fatigue 65 au lancement, puis 15 bloqués par totem (la réserve de la v361, totem par totem).
  - Posé à 2 cases au plus, en vue, sur une case libre ; 15 PV, 5 manches.
  - C'est un combattant de son camp sans tour, comme un leurre (`estIllusion` + `totem`) : il ne prend ni ne donne d'attaque d'opportunité, ne compte pas pour la victoire ou la défaite, s'efface quand il tombe. On peut le frapper et lui poser un bouclier, pas le soigner.
- **Son effet**, choisi parmi 12 (4 par caractéristique : Charisme, Sagesse, Intelligence ; 14 au moins, vérifié dans la fenêtre) :
  - Zone de 1 case autour de lui, 2 pour l'Immobilisation et l'Attraction.
  - L'effet se tente à l'entrée et en fin de manche (une fois par manche et par zone).
  - Les effets néfastes touchent tout le monde ; le soin (+3 PV par manche) et la purification (60 %, retire un état), les alliés seuls. Le totem ne subit rien.
- **Les faisceaux** : deux totems du même Chaman, à 4 cases au plus, sans case bloquée ni mur de terre entre eux, se relient. Qui entre sur une case du faisceau subit les deux effets (pas en fin de manche). Avec trois totems, chaque paire reliée a son faisceau. Les zones des totems sont une famille à part : aucune autre zone ne les ampute.
- **À l'écran** (`totems.js`) :
  - La fenêtre des 12 effets (une caractéristique sous 14 est grisée), puis le bandeau de la case.
  - Le totem naît comme le leurre de l'Illusion : sa fiche (`Est_Totem`) et son pion (un mât sculpté aux couleurs de sa caractéristique), puis la demande au cerveau. Refusé par le cerveau, il est effacé.
  - Les zones sont teintées de leur caractéristique ; le faisceau est un trait vert qui pulse ; le pion reste opaque.
- **La classe se choisit** : plus aucune classe « bientôt ».
- **Le studio** : Totem, Faisceau entre deux totems, Renforcement chamanique (171 animations).

chaman.mjs vérifie les règles : les paliers, la pose et ses refus, le rejeu, les effets (tout le monde, les alliés pour le soin), les faisceaux, le soin refusé et le bouclier, la chute, la fin après 5 manches, le Renforcement. corrections_v368.mjs vérifie la page : la classe, la fenêtre, les cases, la naissance du totem, l'écran, le studio. Mis à jour : corrections_v343/v358/v359/v360/v362, classes_feminin (plus de « bientôt »), studio_catalogue_1, studio_animation (171).

## v369 — « Lecture terminée » après chaque réponse du Narrateur

- Chaque nouvelle réponse du Narrateur porte `Lecture_Attendue: true` (ia_master.js).
- Une fois le texte écrit dans le livre, un petit papier « Lecture terminée » sort à la place du papier d'écriture. Il dit qui on attend encore (le nom du joueur, sinon ses héros).
- Attendus : les joueurs qui ont un héros actif (la case de la v367), un clic par joueur. Le clic s'écrit sur le message du Narrateur (`Lectures.<idJoueur>`), que tous les postes écoutent déjà.
- Tous ont cliqué : le papier disparaît et le papier d'écriture sort pour tout le monde en même temps.
- Personne ne reste bloqué par un absent : 3 minutes après la réponse, le papier s'ouvre de lui-même. Les réponses d'avant (sans la marque) n'attendent personne.

corrections_v369.mjs le vérifie dans le livre : l'encart et les noms, le clic (écrit en base), le dernier clic qui ouvre l'écriture, un héros au repos, les 3 minutes, les anciennes réponses.

## v370 — Le Narrateur ne se relance pas pendant la lecture

Tant que tous les joueurs attendus n'ont pas cliqué « Lecture terminée » (ou que les 3 minutes ne sont pas passées), le marque-page du Narrateur reste éteint : personne ne peut le relancer avant que tout le monde ait lu. corrections_v369.mjs le vérifie (marque-page éteint pendant la lecture, rallumé ensuite).

## v371 — La création d'un héros : l'aquarelle sous les titres, la flèche « La suite »

- Les titres des parties du formulaire (Identité, Visage / Tête, Détails, Physique / Corps, Apparence, Équipement de départ, Autres) ont une aquarelle dessous, le même lavis que les encarts des fiches personnages, une teinte par partie. Elle remplace le trait d'encre et suit la longueur du titre. Rendus à l'ancienne fenêtre (en secours), les blocs la cachent.
- Sur la première double page du formulaire, une flèche « La suite » en bas à droite indique qu'il faut tourner la page. Un toucher la tourne.

corrections_v371.mjs le vérifie dans le livre : l'aquarelle sous les sept titres (visible, à la taille du titre, cinq teintes au moins, plus de trait), la flèche (en bas à droite, rien dessus, seulement sur la première double page), le toucher qui tourne la page, l'ancienne fenêtre sans aquarelle, les versions. corrections_v319 passe toujours.

## v372 — Le bouton « Forger une compétence », dessiné à la main et coloré à l'aquarelle

- Le procédé de « + Un nouvel aventurier » : un cadre tracé à la plume, une aquarelle couleur de braise dedans, l'écriture des titres du livre.
- Un marteau de forge à la plume, avec trois étincelles, remplace l'émoji ⚒.
- Plus rien à créer : le bouton pâlit et son aquarelle passe au gris.

corrections_v372.mjs le vérifie dans le livre (cadre, aquarelle, marteau, police, largeur, ouverture de la Forge, versions). corrections_v367 vérifie maintenant le cadre à la place de l'ancien bord.

## v373 — Les cartes du livre : plus d'ombre ; les fenêtres du voyage en fondu sur la page de gauche

- **Plus d'ombre sur les cartes** : l'ombre de pliure posée par-dessus la carte vivante (v310, coupée à la carte en v346 : le « carré ») est retirée. La page de droite des régions et la double page du monde n'ont plus l'ombre du dos. Les autres pages la gardent.
- **Les fenêtres du voyage dans le livre** (grimoire_regions.js, `rangerFenetresVoyage`) : le choix de la destination, le vote, la nuit, le détour, la halte, « En route vers… », l'attente du lieu, les petits messages, « JOUR 2 » et l'aperçu d'un lieu.
  - Sur une carte régionale, elles s'écrivent en fondu sur la page de gauche, à l'encre, sans boîte. Les boutons sont tracés à la main avec une aquarelle de braise. Le titre de la région remonte en haut de la page, plus petit, et redescend quand la page se vide.
  - Sur la carte du monde (sans page libre), elles s'écrivent dans un post-it qui sort par le haut du livre, comme le papier d'écriture du récit.
  - Sous la loupe (la carte en grand), elles restent des fenêtres flottantes, habillées en bouts de parchemin déchirés.
  - Ailleurs dans le livre (récit, fiches…), elles sont rendues à l'écran de jeu comme avant.
  - Ce sont les mêmes éléments et les mêmes boutons (voyage_groupe.js, villages_regionaux.js) : seulement rangés et réécrits par grimoire_regions.css.

corrections_v373.mjs le vérifie : les ombres, le choix (page de gauche, sans boîte, fondu, titre qui remonte puis redescend), le vote (bouton tracé, le toucher vote sans tourner la page), la nuit, la marche, « JOUR 2 », les messages, l'aperçu d'un lieu, la loupe (parchemin, retour sur la page), le post-it du monde (choix, vote d'une région à l'autre entier au-dessus du livre), le retour à l'écran de jeu dans le récit, les versions. Mis à jour : corrections_v310, v345, v346 (plus de pliure), v344 (contrôle de version). Échecs déjà présents avant, sans lien : v310 (le livre part vers le récit dans ce banc, usure des pages), v344 (« l'île attend », aléatoire), v275 (ancienne interface).

## v374 — Ménage du code mort (1/6) : le parchemin brûlé

- Nico : « analyse le code de mon jeu et dis-moi si on a du code mort […] fais tout ça, assure-toi de ne pas casser le jeu ». Premier bloc : ce qui restait du parchemin brûlé, retiré du jeu en v332.
- **bords_parchemin.js** et **usure_monde.js** sont supprimés : ils n'étaient plus chargés depuis la v332.
- **cartes_regionales.js** : plus de pinceau d'usure, de gomme, de ciseaux, de calques, de brouillon, de toile de peinture (`carte-region-peinture`), d'aperçu du bord. Leurs boutons avaient quitté la popup DEV en v332 : aucun outil ne pouvait plus être choisi. La fiche composée ne lit plus `Usure` ni `Coupe` (la remise à neuf DEV les efface toujours en base). L'édition du titre, les terrains et les villages ne changent pas.
- **grimoire_regions.js** : plus de brûlure des pages (`bruler`), qui attendait `window.BordsParchemin`.
- **terrains_regionaux.js** : n'enveloppe plus `choisirOutilRegion`, disparu ; l'édition des terrains lâche toujours le titre.
- **style.css** : les règles du pinceau, des calques, de la toile, de l'usure du monde et de `.parchemin-usure`.

corrections_v374.mjs le vérifie : fichiers et fonctions partis, et dans la vraie page la carte régionale qui s'ouvre, son titre édité en DEV, les terrains qui lâchent le titre (enregistré), la fermeture, sans erreur.

## v375 — Ménage du code mort (2/6) : l'Illusion, la boîte de la grille, les factions

- **L'Illusion** (moteur_effets.js). L'effet est retiré depuis la v339 et `isIllusion` ne passait plus jamais à vrai : `poserIllusions`, `resoudreIllusionInteractif` (le choix de la case), `creerIllusion` (le leurre en base) et leurs deux appels sont retirés. Une ancienne carte qui porte l'effet se joue toujours sans leurre. `detruireIllusion` reste : les totems du Chaman sont des leurres, et la remise à zéro du combat s'en sert. Le noyau (cerveau_combat.js, regime_cerveau.js) sait toujours lire un leurre (illusion_cerveau.mjs).
- **La boîte de la grille** (combat_rp.js, style.css). Masquée depuis la v313 (`false && …` : la grille est validée d'office) : la boîte, ses régleurs (`Regleurs`, `Apercu_Grille`), `teneurGrille`, `changerGrilleCombatRP` et son CSS sont retirés.
- **Les factions** (app.js). À chaque connexion, toute la collection `Monde_Factions` était lue pour remplir un menu `#champ-faction` disparu de la fiche : la lecture et le remplissage sont retirés. Le champ `ID_Faction` d'un personnage est toujours conservé.

corrections_v375.mjs le vérifie (le texte, les fonctions parties et leurs voisines dans la vraie page, sans erreur).

## v376 — Ménage du code mort (3/6) : l'ancien parchemin du récit

- **recit_dynamique.js** est supprimé. Le « visual novel » plein écran du MJ (le parchemin, le portrait, le texte qui s'écrit) était réduit au silence par le livre depuis la v300 : grimoire_recit.js enveloppait `lancerRecitDynamique` et `majRecitDynamique` pour qu'ils ne fassent rien, et en partie le livre est toujours là. app.js ne les appelle plus (ni `etatRecitDuMessage`) ; le livre reçoit les messages comme avant (`livreRecitMessages`).
- **combat_rp.js** : la fin du parchemin (« Le destin hésite… », puis le bouton COMBATTRE) n'était appelée que par ce parchemin : `finRecitCombat`, `dessinerFinRecit`, `actualiserRecit` et `attenteVerdictMs` sont retirés. Rejoindre le combat passe par le bouton pour tous (v367) et le livre.
- **style.css** : la fin du parchemin, les gouttes de sang, l'attente sous le texte (`.attente-recit`). L'animation `destin-hesite` reste : la fenêtre de préparation du combat s'en sert.
- corrections_v371, v372, v373 : leur contrôle de version passe en « ou plus ».

corrections_v376.mjs le vérifie (le texte, et dans la vraie page les fonctions parties, le livre et le combat du récit présents, sans erreur).

## v377 — Ménage du code mort (4/6) : l'ancien chat

- En partie, le livre cache l'ancien chat (`#fenetre-chatbox`, `display: none !important`, grimoire.css) et `ouvrirChatbox` était détourné vers le récit du livre. Pourtant, à chaque message reçu, app.js le dessinait dans ce chat invisible (`ajouterUnSeulMessageChat`) ; à chaque mise à jour des héros ou de la partie, il refaisait les bulles de noms et leurs portraits au survol (`afficherBullesPersonnages`, des `<img>` recréées) ; à chaque changement de lieu, il relisait Monde_Lieux ou Monde_Batiment pour une bulle cachée (`mettreAJourBulleLieu`).
- Tout cela est retiré, avec la fenêtre du chat (index.html : messages, bulles, saisie, micro, « Passer »), le bouton « Afficher l'interface », `envoyerMessageChat`, `passerTourChat`, la dictée (`toggleMicro`), `fermerChatbox`, `afficherMenusDansChat`, `tourDeParole`, le bandeau « Combat en cours » du chat (combat_rp.js), la croix du chat à la place du bouton voyage (voyage_groupe.js), et leur CSS (environ 370 lignes).
- **« Ouvrir le chat »** (`ouvrirChatbox`, app.js) va maintenant tout droit au récit du livre (`GRIMOIRE_RECIT.allerAuRecit`) : l'arrivée à un lieu, le feu de camp, le retour d'un combat y mènent comme avant. grimoire_recit.js n'a plus à l'envelopper.
- Ce qui reste : l'écoute des messages (le livre les reçoit par `livreRecitMessages`, les jets demandés par l'arbitre sont suivis), le mélange du tour de parole (`relancerInitiativeChat`, ia_master.js), le survol des noms des PNJ (`.pnj-chat-hover`, utilisé par le livre).
- Tests adaptés (ils vérifiaient l'ancien chat, le parchemin ou des fonctions retirées) : corrections_v259 (plus de lecture des factions, v375), v277 (le codage des grilles est parti en v374 ; l'arrivée au POI ouvre le récit), v278 (section du parchemin retirée en v376 ; plus de bandeau ; le retour au récit), v279, v281 (arrivée, feu de camp : le récit ; plus de bulles ni de `tourDeParole`), v287 (plus de croix ni de « Passer »), v296, jet_d20 (l'écoute de la partie part de l'entrée en partie). corrections_v256 (le menu qui se range) est traité avec le menu latéral, en v378.
- Adaptés aussi après la suite complète (ils lisaient l'usure, le parchemin ou des versions exactes) : corrections_v291 et v292 (sections du parchemin), v300 (l'ancien chat se tait, sans parchemin), v310 (section 2 : plus de bord brûlé ni de pinceau), v331 et v338 (plus d'usure du tout dans une fiche composée), v344 (versions en « ou plus »).
- Suite complète sur v376 : en dehors des échecs déjà là (données effets_reels/gabarits_reels absentes, et les échecs connus), rien de nouveau ; v304 et v369 ont échoué une fois sous la charge de la suite (minutages), et passent seuls.

corrections_v377.mjs le vérifie : le texte, et dans la vraie page « ouvrir le chat » qui ouvre le récit, les messages d'une partie qui arrivent au livre et aux jets demandés, rien de dessiné dans un chat caché, sans erreur.

## v378 — Ménage du code mort (5/6) : l'ancien menu latéral

- En partie, le livre cachait le menu de droite (`#menu-lateral`, `#btn-rouvrir-menu` : `display: none !important`, grimoire.css). Ses onze images (le parchemin de la date, les bannières, les icônes) et celle du petit bouton se téléchargeaient pourtant à chaque lancement, et un observateur suivait son style.
- **index.html** : le menu (la date, Narration, Héros, Rencontre, Journal, Paramètres, la flèche) et le petit bouton qui le rouvrait sont retirés. Le sommaire du livre mène aux mêmes fenêtres.
- **app.js** : le menu qui se range (v256) — `replierMenuLateral`, `deplierMenuLateral`, `menuLateralReplie`, `synchroniserBoutonRouvrirMenu`, `rangerMenuALArrivee`, l'observateur, le choix gardé en localStorage — et l'affichage de la date sur son parchemin (la date reste en mémoire : `DATE_EN_JEU_ACTUELLE`).
- **Les fenêtres qui le cachaient ou le remontraient** (`menuLat.style.display`) : app.js (fermer tout, paramètres, effets, races), combat.js, loot.js, monstres.js ; cartes_regionales.js ne le range plus ; voyage_groupe.js ne suit plus le petit bouton (le bouton du voyage ne se montre que sur les cartes du livre).
- **style.css, grimoire.css** : ses règles. `.icone-menu` reste (le bouton de sortie du combat).
- Tests adaptés : corrections_v252 (l'ordre du menu), v256 (section 1 : le menu qui se range), v267 (section 13), v299 (le menu sous le livre), et la mise en place de v276, v277, v281, v287, v327 (qui montraient le petit bouton pour faire apparaître celui du voyage).

corrections_v378.mjs le vérifie : le texte, et dans la vraie page les fonctions parties, les fenêtres qui le touchaient (tout fermer, tables des rencontres et du butin, entrée en partie) sans erreur, et ses images qui ne sont plus demandées.

## v379 — Ménage du code mort (6/6 des anciennes interfaces) : l'ancien menu d'accueil

- Le grimoire (v297) a remplacé le menu d'accueil et ses fenêtres ; ils restaient dans la page, « gardés pour les vieux bancs ». Visible derrière l'écran de connexion, le menu téléchargeait à chaque lancement son fond, ses deux brumes (animées sans fin), ses boutons et leurs reflets préchargés.
- **index.html** : `#ecran-menu` (le fond, les brumes, la croix, la barre du compte et son menu, les boutons Nouvelle partie / Charger), les fenêtres de la Clé de Rune, de la fondation du groupe, des archives, du sceau et de « Mon compte », les deux images préchargées des boutons, et l'entrée `#ecran-menu` du fond recopié derrière la page. La fenêtre des demandes d'inscription reste : le grimoire l'ouvre.
- **app.js** : `ouvrirModalNouvellePartie`, `fermerModales`, `validerCle`, `validerCreationGroupe`, `ouvrirModalChargerPartie`, `afficherListeParties`, `demanderMdpPartie`, `validerMdpPartie`, `ID_PARTIE_EN_ATTENTE` ; `lancerPartieChargee` et le retour au menu ne touchent plus l'ancien menu. Les portes du grimoire (`PORTES_GRIMOIRE` : la clé, la fondation, le sceau, l'entrée) gardent les mêmes vérifications.
- **comptes.js** : la barre du compte (`rendreBarre`, `basculerMenuCompte`, `fermerMenuCompte`, sa case de connexion automatique) et « Mon compte » (`ouvrirMonCompte`, son formulaire). Restent : `changerMotDePasseCompte`, la connexion automatique, les demandes d'inscription, la déconnexion — tout ce dont la page Compte du grimoire se sert.
- **grimoire.js** : ne cache plus un menu qui n'existe plus. **style.css** : le menu, ses brumes, ses boutons, la barre du compte, « Mon compte », la liste des sauvegardes.
- Tests adaptés : mot_de_passe_partie (le sceau passe par les portes du grimoire, même vérification), corrections_v259 (plus de barre du compte), v267 (section 12), v281 (section 9 : la connexion automatique), v297 (l'ancien menu absent).
- ⚠️ **_comptes_emulateur.mjs** (hors suite : il lui faut l'émulateur Firebase) pilote encore la barre du compte et « Mon compte » : à passer sur la page Compte du grimoire avant de le relancer.

corrections_v379.mjs le vérifie : le texte, et dans la vraie page les fonctions parties, la fondation et l'entrée par les portes du grimoire, le retour au menu, les demandes d'inscription, et les images de l'ancien menu qui ne sont plus demandées.

## v380 — Ménage du code mort (D) : les fonctions que personne n'appelait

- Une analyse de tout ce que charge index.html (chaque fonction nommée, suivie de proche en proche depuis le code qui s'exécute, le HTML et les chaînes de caractères), recoupée avec Graphify et relue à la main, a trouvé des fonctions qu'aucun code ni aucun banc n'appelle. Elles sont retirées :
  - app.js : `libererVerrousAnimation`, `programmerAnimationTour` (le filet), `resisteAEtat`, `recupererPartiesEnCours`, `estPanneauPersonnagesOuvert` ;
  - sequence_tour.js : `jeJoueCeTour`, `valeurAvantRejeu` (et `ETAT_AVANT_REJEU`, `dejaServiAvant` qui ne servaient qu'à elle), `programmerAnimationTour` ;
  - combat.js : `changerEspacementBannieres` (son réglage n'avait plus de bouton ; l'espacement gardé sur le poste est toujours lu par competences.js), `degradeBrosse`, `assombrirCouleur` ;
  - combat_etat.js : `estADroit`, `occupantDe` ; moteur_effets.js : `barreCiblageResolution` (plus de barre RÉSOUDRE / ANNULER depuis la v367) ; combat_rp.js : `etatCombatRP` ;
  - monstres_ia.js : `casesAccessiblesMonstre`, `dangerZone`, `allesAdjacents`, `marquerTourIATermine` ;
  - grimoire.js : `dessinTerre` ; grimoire_recit.js : `texteDictee`, `etatLectureRecit` ; villages_regionaux.js : `creationVillagesEnCours` ;
  - voyage_groupe.js : `sousLesNuagesVoyage`, `placeEnVoyageGroupe`, `reglagePionGroupeActif`, `voisinesDe` ;
  - animations_combat.js : `annulerAnimationsJeu` (et la liste des lectures qu'elle seule lisait) ; animations_jeu.js : `apparitionsEnCours` ; zones_procedurales.js : `creerCouchePoison`, `creerCoucheElectrique` (le poison et l'électrique passent par `creerCoucheProcedurale`).
- Gardés exprès : `voirEtat` et `etatDepuisLeJeu` (l'outil à taper dans la console pour débusquer une désynchronisation), et la trentaine de fonctions `window.*` que seuls les bancs appellent.
- ⚠️ À regarder : `marquerTourIATermine` était le seul à remplir `TOURS_IA_TERMINES` et le drapeau `fini` du verrou de l'IA (monstres_ia.js). Le cerveau jouant désormais les tours des créatures, plus rien ne l'appelait : ce garde-fou contre un tour joué deux fois n'est donc plus alimenté (c'était déjà le cas avant ce ménage).

corrections_v380.mjs le vérifie (chaque fichier, les voisines gardées, la page sans erreur).

## v381 — Ménage du code mort (E) : le JS qui cherchait des éléments disparus

- Des lignes allaient chercher dans la page des éléments que plus rien ne crée, et ne faisaient donc rien :
  - combat.js : le bouton « Choisir » (`#btn-choisir-action`), d'avant le deck ;
  - app.js : l'engrenage du combat (`#btn-engrenage-combat`) dans « tout fermer », et le sol de l'ancienne carte du monde (`#table-monde`) ;
  - moteur_effets.js : RÉSOUDRE et ANNULER (`#btn-resoudre-carte`, `#btn-annuler-ciblage`) et leur barre dans `nettoyerCiblage` (plus jamais posés depuis la v367 ; `poserBoutonsCibleUnique`, vérifié par ses bancs, ne change pas) ;
  - competences.js : le menu des éléments de la Forge (`#forge-element`) ;
  - grimoire.js : le nom du joueur (`#grimoire-nom-joueur`) ;
  - cartes_regionales.js : la plongée et le retour animent la carte du monde seule (le sol `#table-monde` n'existe plus).
- annuler_ciblage.mjs adapté : il posait de faux boutons RÉSOUDRE / ANNULER pour vérifier qu'on les retirait ; il vérifie maintenant qu'ils n'existent plus et que le moteur ne les cherche plus.

corrections_v381.mjs le vérifie (le texte, et dans la vraie page le grimoire, « tout fermer », la plongée vers une carte régionale et le retour, sans erreur).

## v382 — Ménage du code mort (F) : le CSS sans cible

- Des règles visaient des éléments ou des classes que plus rien ne crée :
  - style.css : le bouton « Choisir » sous la carte HD (`.btn-choisir-combat`), le halo du coût de fatigue (`.barre-fatigue-cout` et son animation), les menus coulissants du combat (`.menu-coulissant-droit`, `.bouton-tourne-hover`), la barre RÉSOUDRE / ANNULER (`#barre-ciblage-resolution`, `.bouton-barre-ciblage`, `.bouton-resoudre`, `.bouton-annuler`), le sol de l'ancienne carte du monde (`#table-monde`), la validation des visuels des ennemis (`.liste-visuels-valider`, `.qui-visuel`, `.description-visuel-valider`) ;
  - grimoire.css : le surligneur, le marque-page de la terre et son dessin (`.surligneur`, `.marque-terre`, `.dessin-terre`) ;
  - grimoire_recit.css : le post-it appuyé (`.recit-postit.appuye`).
- Avec les blocs précédents (v374 à v379), plus aucune règle des feuilles du jeu ne vise un élément ou une classe disparus.

corrections_v382.mjs le vérifie : les règles parties, puis CHAQUE règle restante de chaque feuille du jeu, confrontée aux classes et identifiants du HTML et du JS chargés (et aux préfixes que les scripts complètent), et les feuilles qui se lisent dans la vraie page, sans erreur.

### Après la suite complète (v379, puis v382)

- Adaptés : corrections_v300 (l'ancien menu de droite absent), v311 (n'y bouchonne plus `ouvrirChatbox`, qui mène lui-même au récit), fabrique_sons (plus de bouton du menu latéral à survoler), ecran_chargement (les fonds de l'ancien menu sont partis ; la mesure « mot de passe vérifié » vivait dans l'ancienne fenêtre du sceau, que le grimoire n'empruntait plus).
- Sous la charge de la suite (trois bancs à la fois), corrections_v302, v304, v318, v334 et v369 ont parfois échoué sur des minutages ; seuls, ils passent (v334 : 5 fois sur 6 — l'opacité de la croix mesurée à 0,98 au lieu de 0,99). Le contrôle « il s'en va EN FONDU » d'ecran_chargement échoue une fois sur deux, avant comme après ce ménage.
- Suite complète finale (v382) : 274 bancs passent sur 363 ; tous les échecs restants étaient déjà là avant le ménage (55 bancs sans leurs données effets_reels/gabarits_reels, et les échecs connus), à part ces minutages. Le préchargement ramasse 13 images au lieu de 28 (ecran_chargement).

## v383 — Les boucles (1 et 2) : les cartes du livre et la loupe

Nico : « que les images sur les cartes ne se chargent pas quand la page est ouverte, je le vois, ce n'est pas immersif » ; « la loupe clignote à chaque changement de page ; au repos, rends juste le milieu opaque, grisâtre, sans effet lourd ».

- Les cartes du livre (grimoire_regions.js) :
  - dès l'entrée en partie, chaque région prépare ses images (l'image de sa page, puis la grande carte vivante), la plus proche d'abord, en arrière-plan (`prechargerTout`) ; en tournant les pages, les trois pages de part et d'autre se préparent aussi ;
  - une image n'est prête que **décodée** (cartes_regionales.js : `chargerImage` attend `img.decode()`, `carteRegionalePrete` aussi) : la carte vivante ne remplace l'image de la page qu'une fois peinte, plus jamais à moitié chargée sous les yeux ;
  - la veille ne repasse plus tout 5 fois par seconde : elle se réveille aux événements (la carte qui change, les villages, les cartes, la fenêtre redimensionnée, le retour dans l'onglet), avec un filet de 250 ms qui dort quand l'onglet est caché ; les lieux ne se reposent que s'ils ont changé, la copie de la vue ne se refait que si la vue a bougé (`versionVue`, tenue par un MutationObserver), la taille se mesure au ResizeObserver ;
  - le pion du groupe suit la marche image par image sur la carte du monde du livre (`suivreGroupeSurLeLivre`, appelé par le tic de voyage_groupe.js).
- La loupe (loupe_cartes.js, loupe_cartes.css) :
  - au repos, son verre est un disque grisâtre, opaque, avec un léger reflet : plus de copie de la carte ni de filtre de déplacement à refaire à chaque page — plus de clignotement ;
  - le même voile gris couvre le verre au début de la glisse et s'efface (le premier tiers), puis la carte grossie apparaît comme avant ;
  - sa veille se réveille aux pages qui tournent (`changeState`, `flip`), à la carte qui change, à la fenêtre ; filet de 500 ms, endormi quand l'onglet est caché.

corrections_v383.mjs le vérifie : le texte, puis dans la vraie page, qu'une image chargée mais pas encore décodée n'est pas prête, qu'elle l'est une fois décodée, et qu'une image en erreur ne bloque pas la carte.

Adaptés : corrections_v334 (le verre au repos est gris), v337 (rien ne bouge dans le verre au repos), v344 (la copie vivante n'est plus dans le verre au repos, seulement sous la loupe ouverte ; la grande carte de l'île est préparée dès l'entrée).

## v384 — Les boucles (3) : le fond de la page

Le fond de la page (html) recopie le décor de la scène visible : c'est lui qu'on voit dans les bords de l'iPad et quand la page rebondit. Il se refaisait toutes les 400 ms, en mesurant au passage la carte du monde (qui n'a plus d'image depuis v335).

- index.html : il se refait maintenant quand une scène change (son style, sa classe, la classe du body — la création dans le livre en cache), à la fin de ses fondus (`transitionend`, `animationend`), au retour dans l'onglet, au redimensionnement comme avant ; un filet de 2 s rattrape le reste et dort quand l'onglet est caché. La recopie attend l'image suivante (une seule pour plusieurs changements).
- La carte du monde sans image n'est plus mesurée (plus de `getBoundingClientRect` forcé).
- Le combat coupe toujours la veille et la reprend en sortant (`suspendreSynchroCanvas`, `reprendreSynchroCanvas`).

corrections_v384.mjs le vérifie : le texte, puis dans la vraie page, qu'au calme il n'y a plus que le filet, que le fond suit la fenêtre de combat à l'image suivante, le choix de classe et la classe du body, que la veille coupée ne réagit plus et qu'en reprenant elle rattrape la scène, et que la carte sans image n'est pas mesurée.

## v385 — Les boucles (4, 5 et 6) : le bandeau du combat, le brouillard, la nuit, l'arrière-plan

- hud_disposition.js : hors combat, le veilleur du bandeau posait la plaque du tour puis la mesurait à vide toutes les 600 ms (un calcul forcé de la page, pour rien : la plaque et le bandeau vivent dans la fenêtre de combat, cachée). Il ne travaille plus qu'en combat.
- moteur_effets.js : le brouillard d'aveuglement ne se revoit plus qu'en combat ; hors combat, un passage efface ce qui en resterait.
- voyage_groupe.js : le voile de la nuit ne se revoit que la nuit, ou pour s'éteindre s'il est resté allumé.
- Ces veilles, le bouton « Rejoindre le combat » (combat_rp.js) et les marque-pages de la création (grimoire_creation.js) dorment quand l'onglet est caché (`document.hidden`). Les veilles du jeu à plusieurs (le battement du combat du récit, le guet du cerveau, les lieux du voyage) ne changent pas.

corrections_v385.mjs le vérifie : le texte, puis dans la vraie page, que la plaque et le bandeau sont bien dans la fenêtre de combat, que hors combat rien ne se pose ni ne se dessine, qu'un reste de brouillard s'efface, qu'en combat tout reprend, qu'onglet caché tout dort, et qu'un voile de nuit resté allumé s'éteint.

### Après la suite complète (v385)

- Suite complète : 279 bancs passent sur 366 (contre 274 sur 363 en v382) ; les trois nouveaux (v383 à v385) passent ; corrections_v304, v309 et v369 (des minutages) passent cette fois.
- Un seul banc a régressé : corrections_v371, qui exigeait exactement la version 9 de grimoire_creation.js ; il accepte maintenant cette version ou une plus récente, comme les autres bancs de versions, et repasse.
- Tous les autres échecs étaient déjà là en v382 (les bancs sans leurs données effets_reels/gabarits_reels, et les échecs connus).
- Mesure (10 s au repos sur une page de carte du livre, Chromium) : le temps de script baisse d'environ 20 %. Le reste du travail de la page vient du livre lui-même : StPageFlip (vendor/page-flip) redessine toutes ses pages à chaque image (60 fois par seconde), même immobile — non modifié ici.

## v386 — Le livre ne se redessine plus quand il ne bouge pas

Nico : « oui, optimise ce livre ». StPageFlip (vendor/page-flip, la bibliothèque qui fait tourner les pages du grimoire) redessinait toutes les pages à chaque image, 60 fois par seconde, même livre immobile : chaque page recevait de nouveau son style, et la page entière se recalculait.

- grimoire.js (à côté du correctif v333, sans toucher à la bibliothèque) : au repos — rien ne tourne, aucune page tenue, pas d'ombre — le livre ne redessine plus que si quelque chose a changé : la double page ouverte, la taille du livre, la liste des pages, ou le style d'une page touché par un autre code (un MutationObserver le remarque ; les styles que le livre pose lui-même ne comptent pas). Pendant qu'une page tourne ou qu'on la tient, il dessine toujours chaque image.
- Mesure (10 s au repos sur une page de carte du livre, Chromium) : 598 recalculs de style en v382, 0 en v386 ; temps de script ~115 ms → ~39 ms ; travail total de la page ~660 ms → ~130 ms.

corrections_v386.mjs le vérifie : le texte (la bibliothèque inchangée), puis dans la vraie page, qu'au repos plus aucun style n'est réécrit sur les pages (1 440 écritures en 2 s avant) et que la page ne se recalcule plus (120 fois en 2 s avant), que seule la double page ouverte est montrée, qu'une page tourne toujours image par image et se pose sur la suivante, que le livre se tait ensuite, qu'un style de page dérangé d'ailleurs est remis à l'image suivante, et que les pages suivent la fenêtre qui rétrécit.

## v387 — La création, la Forge, le récit, les marque-pages : une vingtaine de retouches

- **La création d'un héros** : plus de taille des cornes (Vargen), plus de couleur dominante ni de couleur du pion (le pion garde une couleur par défaut). Les champs sont des bulles tracées à la main (un contour tremblé en SVG qui s'étire avec le champ) au lieu d'un trait. « Qui es-tu ? » est centré, bien plus gros, sur une aquarelle dorée. « La suite » ne bouge plus. Plus de « Renoncer à ce héros » (les marque-pages suffisent). « Équipement de départ » prend la teinte bleue (une teinte par partie).
- **La flèche du bas de page** (grimoire_fiches.js, `majFlechesDefile`) : sur la page de gauche des classes et sur les deux pages de la Forge, une petite flèche immobile se montre tant que le texte défilant a encore de quoi lire plus bas.
- **Effacer une compétence** (competences.js) : la bannière du livre s'efface tout de suite. Dès le document effacé, la carte quitte les caches et le livre se redessine, sans attendre le deck ni la transaction de la file du combat.
- **La Forge** : à l'ouverture, le choix de l'arme seul, en gros, au milieu de la page ; choisi, le bouton glisse à sa place en haut et la liste des effets monte en fondu. Une grosse aquarelle par caractéristique sous tous ses effets (une couleur chacune). Une aquarelle discrète sous « + Spatial / + Physique / + Magique / + Durée » et sous les compteurs + et -. Le nom de la technique en bulle tracée. « Le codex » centré. Plus de bouton Refermer : un marque-page « Refermer » sort en biais du haut de la page de droite (`majMarqueRefermer`).
- **Le marque-page qui dépassait à droite** : c'était le papier « Lecture terminée », plus court que celui où l'on écrit. Rangé de la même distance, son haut restait au-dessus des pages : il descend maintenant plus bas.
- **La plume du récit** (grimoire_recit.js, `Plume_Recit` sur la partie) : la première lettre d'un joueur prend la plume (une transaction : un seul l'a), et le papier d'écriture des autres se grise avec « Lyra écrit… ». La plume est rendue à l'envoi ou si l'on efface tout, et rafraîchie pendant qu'on écrit. Personne ne reste bloqué : sans une lettre pendant 90 s, elle est libre.
- **Les visuels** : les trois marque-pages de gauche en ruban de gros-grain (trame, lustre, coutures de fil clair, bout effiloché, logo brodé au fil d'or), bordeaux, vert et bleu nuit. Les papiers des avatars en parchemin (bord déchiré plus fin, fibres, taches, coin relevé). Les images du récit, des peuples et des classes : une toute petite marge fondue (le voile vers la page de gauche reste). L'ombre des onglets des peuples et des classes s'éteint d'un seul tenant, sans marche au bord de la page. Sous la loupe, le marque-page de la marche est en haut à gauche ; au repos, le verre est noir.

corrections_v387.mjs vérifie tout ça dans le livre (les champs retirés, la flèche qui se montre puis s'efface, le titre, les bulles, l'effacement sans attente, la Forge du centre à la glisse, les aquarelles, le marque-page Refermer, le papier rangé, la plume prise / grisée / expirée / rendue / libérée à l'envoi, les tissus, le parchemin, les fondus, la loupe, les versions). Mis à jour : corrections_v313, v316, v318, v366, v367 (le marque-page Refermer), v319 et v371 (plus de cornes, d'Apparence, d'Autres ni de Renoncer), v344 (contrôle de version). La règle `.input-couleur` de style.css, orpheline sans la couleur du token, est retirée (corrections_v382). Les bancs v374 à v386 passent ; échec déjà présent avant, sans lien : v344 (« la copie s'est retirée »).

## v388 — La double page des combats ; le fondu des images réduit à un liseré ; la page principale épurée

- **Les combats dans le livre** (grimoire_combats.js, grimoire_combats.css) : le menu « Les combats » (et `ouvrirPopupRencontre`, en partie dans le livre) mène à une double page, insérée après les Aventuriers (`GRIMOIRE.definirCombats`).
  - À gauche, le contenu de l'ancienne popup, à l'encre et à l'aquarelle : le combat du récit (rien, il se prépare, il fait rage, il s'achève), l'arène d'entraînement (fermée tant que le combat du récit n'est pas fini) et, en mode DEV, lancer ou abandonner un combat du récit. Ce sont les mêmes fonctions que la popup.
  - À droite, le champ de bataille. Pendant la préparation : ses sept étapes, cochées une à une, et le lieu. Puis la liste des belligérants, que tout le monde voit, avec une case chacun ; décocher écarte, et un seul joueur suffit pour valider (`validerEnnemisCombatRP(choix)`). Une fois validés, la liste reste lisible par tous, avec qui l'a validée.
  - La carte prête (le combat commence), un bouton tracé à la main, à l'aquarelle : « Rejoindre le combat ».
  - Pendant la préparation, rejoindre (le bouton qui flotte, « Combattre » dans le récit) mène à la double page au lieu de la fenêtre de combat. Le bouton qui flotte ne se montre pas sur la double page.
  - La popup reste en secours, hors du livre.
- **Le fondu des images** (récit, peuples, classes) : une même largeur fixe, environ 1 % de la largeur de la page (`--fondu-bord`), sur le haut, le bas et le bord extérieur. Le voile vers la page de gauche reste.
- **La page principale** : plus de « Les Chroniques » ni d'« Imaginé par Benjamin et Nicolas Duval » ; « Ivalis », « le jeu de rôle » et le fleuron restent, centrés.

corrections_v388.mjs le vérifie dans le livre : la page principale (texte, centrage), le liseré (CSS et rendu), la double page (le sommaire, l'arène, la préparation, les étapes, la liste qui ne se réécrit pas sous les doigts, la validation des écartés, la liste validée pour tous, le bouton flottant, rejoindre pendant la préparation, le bouton « Rejoindre le combat » et la fenêtre qui s'ouvre), les versions. Mis à jour : corrections_v297 (la page principale), v308 (le récit vient après les 2 pages des combats), v387 (le liseré ; ses contrôles de version acceptent les versions plus récentes). Les autres bancs du livre donnent les mêmes résultats que sur la v387 (v300 et v304 ont leurs échecs d'avant ; v306 et v320 échouent parfois quand plusieurs bancs tournent en même temps, mais passent seuls).

## v389 — Plus de bruit au clic des boutons ; le nouveau son de la page qui tourne, partout

- **Les boutons se taisent** : `SON_CLIC_JEU` (fabrique_sons.js) est vide, donc `jouerSonClic` (tous les boutons) et `jouerSonSurvolParchemin` (survol des menus, chat, combat) ne jouent plus rien. La Goutte reste dans la Fabrique ; remettre `"goutte"` dans cette seule ligne rendrait le son.
- **La page qui tourne** : l'échantillon « page-tourne » est le son de Nico (« Pages qu'on tourne », La Sonothèque, 1,2 s, Cloudinary). Il joue quand une page se pose, et aussi quand plusieurs pages défilent (un lien, un marque-page). Le bruit de la feuille qu'on attrape (« page-prise ») ne change pas.

corrections_v389.mjs le vérifie dans le livre : le son des boutons vide (clic, survol, un bouton du livre), l'échantillon demandé et décodé, joué par une page qui tourne, par les pages qui défilent et par une vraie page tournée du livre, la prise inchangée, les versions. Le banc sert le son depuis tests_monstres/_son_page.wav (le banc n'a pas Internet). Mis à jour : fabrique_sons.mjs (les menus se taisent), corrections_v299 (le nouveau son ; et, oubliés en v387-v388 : le tissu des marque-pages, la double page des combats), v388 (version 388 ou plus).

## v390 — La surpuissance de la Forge, sans encadré

- Dans la bulle de la fatigue, le texte de la surpuissance active n'a plus de cadre arrondi ni de fond (style.css, `.forge-surpuissance.active`) : il ne déborde plus du médaillon. Il reste en gras.

corrections_v390.mjs le vérifie (ni bord, ni fond, ni marge intérieure ; le gras ; les versions). corrections_v389 accepte les versions plus récentes. (surpuissance.mjs et corrections_v241 ne tournent pas ici : il leur manque tests_monstres/effets_reels.json, absent du dépôt.)

## v391 — La création finit sur la fiche ; les bagues de départ ; un seul héros coché ; un seul soin

- **Les caracs validées** (grimoire_creation.js) : la création finie, le livre ouvre la première page de la fiche du nouveau héros, et plus son inventaire.
- **L'arme de départ** : « Magie : bague de soin » (`Magie Soins`, la bague de Sagesse) ou « Magie : bague de dégâts » (`Magie DPS`, la bague d'Intelligence) remplacent « Magie (bague) » (objets.js, `CHOIX_BAGUE`). « Magie » seul, d'une fiche d'avant, tire toujours l'une des deux.
- **Un seul héros coché** (app.js, `sauvegarderFichePersonnage`) : à la naissance d'un héros, les autres héros du même joueur dans la partie passent au repos (`basculerActivationPersonnage`). Le nouveau est le seul coché ; ceux des autres joueurs ne bougent pas.
- **Un seul soin par technique** (competences.js) : un soin posé grise les autres soins du codex et masque les sous-effets de soin. LIA suit la même règle (lia_forge.js).
- **L'Ondari** : la règle ne change pas (Nico) : +1 case seulement sur les sorts magiques à distance. La Forge l'affiche déjà.
- **Les papiers des avatars** perdent les deux petites taches ajoutées en v387 : Nico ne veut pas de taches sur ces papiers depuis la v324.

corrections_v391.mjs le vérifie dans le livre : la fiche après la création, les deux bagues (choix, tirages, la bague portée à la naissance), les autres héros au repos (en mémoire et dans la base, pas ceux des autres joueurs), le soin unique (codex, sous-effet, LIA), le +1 de l'Ondari sur un soin à distance, les versions. Mis à jour : corrections_v319 (la première page de la fiche), equipement_depart (les deux bagues). Échecs déjà présents, sans lien : v339, v341, v342 ; v240, v260, deux_attaques_magiques, forge_bulles, forge_bulle_ipad, forge_design et persistance_soin ne tournent pas, faute de tests_monstres/effets_reels.json (absent du dépôt).

## v392 — La zone d'un soin comprend le lanceur ; l'encart de la Forge centré ; le mode de chaque apparition

- **La zone d'un soin** (competences.js, éditeur de zone) : pour un soin au contact, la case du lanceur (le centre) se coche comme les autres et compte dans la zone. Elle reste cochée quand on retire une case voisine. Une attaque au contact garde sa case grise et figée. Le moteur de combat posait déjà la case (0,0) sur le lanceur.
- **L'encart de la Forge** (grimoire_fiches.css, `.apercu-forge`) : les montants (le symbole et son chiffre) et leurs sous-effets se centrent dans la carte. Le chiffre se cale au milieu de son symbole quelle que soit la police (`line-height: 1`), comme ceux du cercle d'initiative, de la fatigue et de la distance.
- **Le mode de chaque apparition** (monstres.js, apparitions.js) : dans « Invoquer une rencontre » (l'arène), sous chaque apparition, « Au hasard » puis ses modes, lus dans la table (celle de l'éditeur comprise). Toucher un mode choisit l'apparition et ce mode ; toucher l'apparition, son mode au hasard. `tirerApparition(choix, casChoisi)` et `genererRencontreMonstres(choix, { cas })`. Le combat du récit tire toujours au hasard.
- **L'arène qui mettait tous les héros en jeu** : c'était le double coché de la création (réglé en v391, Nico). Vérifié : un héros au repos n'entre ni dans la liste, ni sur le plateau.

corrections_v392.mjs le vérifie dans le livre : la case du lanceur d'un soin (cochable, gardée, enregistrée) et celle d'une attaque (figée), les montants centrés et calés, les modes sous chaque apparition, le choix, le tirage qui le suit, l'apparition seule au hasard, « Valider » avec le mode, les versions. Les bancs des apparitions, des zones et du plateau passent ; verif_reelle ne tourne pas, faute de tests_monstres/effets_reels.json (absent du dépôt).

## v393 — Le bouton du tour s'éteint après la compétence ; les jauges du pion moins épaisses ; la triche des créatures vérifiée

- **Le bouton du tour** (combat.js, `actualiserBoutonFinTour`) : la carte partie (ou la fin du tour), tant que la demande est en vol (`competenceDejaJouee`, jusqu'à ce que l'écran ait rejoué la fin du tour), le bouton reste grisé, sans action. Il ne revient plus sur « Valider compétence » pendant l'animation. Il se rafraîchit dès que la demande part (regime_cerveau.js, `marquerDemande`).
- **Les jauges du pion sélectionné** (style.css) : deux fois moins épaisses, 15 % du pion au lieu de 30 %, avec les planchers divisés par deux (16 px, 7 px par jauge). La largeur ne change pas.
- **Les dégâts des créatures** : vérifié, seule la triche du niveau du groupe s'applique (`bonusMonstreDe` → `tricheDuNiveau(NIVEAU_GROUPE)`, la même pour toutes les statures : +8 % au niveau 1, +17 % au niveau 6). L'ancienne table fixe par stature (+10 %, v255) ne se lit plus. Le chef garde son propre bonus (+15 %), et les sorts gardent leurs +20 % sur les seules chances d'état. Rien n'a changé dans le code.

corrections_v393.mjs le vérifie : le bouton (Valider, Fin de tour en visant, grisé pendant l'animation, éteint au tour suivant ; le rafraîchissement), les jauges (sur un pion de 200 px et au plus petit cadrage), la triche (niveaux 1 et 6, toutes statures, un coup de Boss, le héros, le chef), les versions. Les bancs du combat donnent les mêmes résultats qu'avant (bouton_fintour, combat_complet, v233, v255, v339, deplacement_repris, pas_de_visionneuse, stats_fiche, volet_competences : mêmes échecs déjà présents).

## v394 — La zone se valide par la coche verte sous le lanceur ; plus de boîte « Valider la zone »

- **La coche verte** (moteur_effets.js, `majCocheZone`) : pendant le ciblage d'une zone, une coche ✔ verte (celle d'un sort sur une cible) se pose sous le pion du lanceur, à gauche, en miroir de sa croix rouge d'annulation. Elle n'est là que si la zone peut se poser (hors de portée ou sans ligne de vue, elle s'en va). La toucher valide la zone (`validerZoneAoE`), sans la déplacer : le guetteur de clic l'ignore, comme la croix. Elle suit les redessins du plateau (`actualiserVisuelCiblage`) et part avec le ciblage (annulé ou résolu).
- **Plus de boîte « Valider la Zone »** en haut de l'écran (iPad) : elle n'est plus créée. Sur ordinateur, un clic valide toujours la zone.

corrections_v394.mjs le vérifie dans la page : la coche (sous le lanceur, à gauche, verte), son toucher, hors de portée et de retour, plus de boîte, le clic ignoré par la visée, la coche retirée à la fermeture, les versions. Les bancs du ciblage donnent les mêmes résultats qu'avant (armes_et_zones, assassin, aveuglement, v233, v235 : mêmes échecs déjà présents).

## v395 — Les Paramètres dans le livre ; le son sur la première page ; le papier « Quitter » ; Charger et Nouvelle partie sans popup ; le sommaire à l'aquarelle ; le bouclier magique brisé ; renforts plus rapides ; plus de bulle d'initiative

- **Les Paramètres, un chapitre du livre** (grimoire_parametres.js, .css) : le bouton du journal ouvre la double page des chapitres. Fermée, le mot de passe (`verifierMdpParametres`, app.js) ; ouverte, trois catégories en encarts aquarellés : *le Maître du Jeu* (Instructions de l'IA, Réglages du narrateur, Dépenses du MJ, Clés API), *le monde et ses règles* (Effets de combat, Races, Monstres, Apparitions, Butin), *l'atelier* (Studio d'animation, la case du mode DEV).
- **Une page dédiée par sous-menu** : la fenêtre d'index.html est posée sur la page de droite (le titre et une ligne d'explication à gauche) ; les grands tableaux (Effets, Races, Monstres, Apparitions, Butin, Dépenses) prennent toute la double page. `naviguerFenetre` (app.js) passe par le livre : leurs « Retour » ramènent aux catégories. Ces pages ne sont jamais dans le fil du livre : quitter la double page range la fenêtre et remet le cadenas (en partie, le sommaire revient).
- **Retirés des Paramètres** : l'écriture (choix de la police), la Fabrique, régénérer les images du lieu, régénérer le pion tactique, clôturer et vider le chat, afficher les tokens, les images des cartes de compétence.
- **Le son sous le titre de la première page** : les trois curseurs (les mêmes, déplacés), à l'encre, sans boîte.
- **Le papier « Quitter »** (grimoire.js, `papierQuitter`) : plus de popup ; un papier sort de sous la page de droite (« Quitter la partie ? » en partie, « Quitter le jeu ? » sinon), Oui / Non. Il rentre si l'on tourne la page.
- **Charger / Nouvelle partie en partie** : plus de question ; la partie est quittée d'elle-même et le chapitre s'ouvre.
- **Le sommaire à l'aquarelle** : un lavis sous chaque entrée (une couleur par chapitre) et l'or sous « Sommaire ».
- **Le bouclier magique brisé** (combat_etat.js, `encaisserBouclier`) : ce qui le dépasse passe sur la vie, divisé par deux (arrondi en dessous) — coups, zones, tics, opportunités, renvois, contre, dégâts illusoires. Les bancs moteur_pur, mouvement_pur et vampire suivent la règle.
- **Les renforts** : 1,2 s sur chaque créature (2 s avant), la caméra y glisse en 0,4 s.
- **La piste d'initiative** : plus de bulle avec le chiffre d'initiative (ni sa couleur de palier) ; les coches vertes et le sablier restent. piste_initiative.mjs suit.

corrections_v395.mjs le vérifie dans la page (captures : V395_CAPTURES=dossier).

## v396 — Le chat vocal de la table

- **Le papier du vocal** (vocal.js, vocal.css) : en partie, un papier glisse de sous la page de gauche, en bas (sous celui de l'avatar). Les joueurs de la table (ceux qui ont un héros actif, et ceux qui sont dans le vocal), leur nom en noir s'ils ont la partie ouverte (`Vocal/{partie}/EnJeu/{joueur}`, un battement toutes les 15 s), grisé sinon, chacun avec un point magique : rouge (pas de micro, micro coupé ou refusé, pas dans le vocal), vert (micro ouvert), plus vert et plus vif quand il parle, violet pendant la dictée du RP. « Rejoindre » ; une fois dedans : couper son micro, couper le son des autres, Quitter. Un toucher sur le nom d'un joueur coupe (ou rend) sa voix seule.
- **WebRTC de poste à poste** (gratuit, sans serveur de son) : la présence et les offres passent par Firestore, `Vocal/{partie}/Presents/{joueur}` (un battement toutes les 15 s ; sans nouvelles depuis 50 s, parti) et `Vocal/{partie}/Signaux` (lus puis effacés). Le plus petit identifiant appelle. 4 voix au plus. STUN de Google ; un relais TURN peut s'ajouter dans `Vocal_Config/ice` ({ Serveurs: [...] }). Les règles Firestore actuelles couvrent déjà ces collections (comptes validés).
- **La lecture** (grimoire_recit.js, événement `ivalis-lecture`) : le Narrateur écrit, ou sa page attend encore ma « Lecture terminée » : les voix des autres baissent à 35 %, en douceur ; elles reviennent dès que j'ai cliqué.
- **La dictée** (événement `ivalis-dictee`) : le micro du vocal se ferme (la dictée a le micro pour elle, les autres n'entendent pas ce qu'on écrit), le point devient violet chez tous ; il se rouvre après.
- Le micro demande le site en **https** (GitHub Pages l'est).

corrections_v396.mjs le vérifie avec deux vraies pages reliées en WebRTC (faux micro de Chromium, base partagée par Node) ; captures : V396_CAPTURES=dossier.

## v397 — Le ménage de Cloudinary ; le nouveau fond du sommaire ; les fonds de l'Inquisiteur et du Berserker

- **Un héros effacé** (app.js, `supprimerPersonnageBDD`) : l'objet rangé dans le stockage du livre (`Equip_Stock`, souvent une arme) part de Cloudinary avec l'armure et les deux mains — il y restait. Et `imagesEncoreUtilisees` (loot.js) protège l'objet du stockage des héros vivants. suppression_perso.mjs : sept images.
- **Un combat du récit clos** (combat_rp.js, `surveillerImagesDuCombat`) : gagné ou perdu, la fin se joue sur le poste du MJ (toutes les clés) et rendreLArene efface la carte et les pions ; mais un combat abandonné ou disparu du plateau peut se clore sur un poste sans les clés Cloudinary, et ses pions restaient. Désormais chaque poste qui a les clés retient le dernier combat vu et fait le ménage quand il disparaît (ou qu'un autre le remplace) ; une autre partie ouverte entre-temps ne compte pas ; une seule fois par combat.
- **Le sommaire** : la nouvelle image de Nico en fond (l'espace glissé dans le lien retiré), opacité 0,2 → 0,3. corrections_v312 et ecran_chargement suivent.
- **L'Inquisiteur et le Berserker** (classes.js) : leurs nouveaux fonds de double page ; l'ancien fond gardé en base est remplacé (`ANCIENS_FONDS_CLASSES`, comme le Protecteur en v339) ; leur carte de tarot ne change pas. corrections_v343 suit.

corrections_v397.mjs le vérifie (captures : V397_CAPTURES=dossier).

## v398 — Le village : sa double page

- **« III- Le village » du sommaire** ouvre sa double page (grimoire.js, `pagesVillage`, `allerAuVillage`) : plus de note « ce chapitre s'écrira bientôt ». Le dessin de Nico (fond transparent, 1672 × 941) est posé en grand à même le papier, sur les deux pages : contenu dans la double page avec une petite marge, centré, la moitié gauche sur la page de gauche et l'autre sur celle de droite (`boiteVillage`).
- **Sa place** : en partie, après les combats, juste avant le récit (`premiereDeLaSuite` en tient compte : le récit, ses marque-pages et ses liens suivent d'eux-mêmes).
- corrections_v299 suit (le village ouvre sa double page) ; corrections_v397 accepte les versions suivantes.

corrections_v398.mjs le vérifie (captures : V398_CAPTURES=dossier).

## v399 — La nouvelle image du village

- La double page du village (v398) montre la nouvelle image de Nico (IMG_2272, même taille, même fond transparent) ; plus l'ancienne. corrections_v398 la vérifie (et accepte les versions suivantes).

## v400 — Le village sans l'ombre de la reliure

- Sur la double page du village, et seulement elle, l'ombre de la pliure (le `::after` des pages, v298) est retirée : le dessin traverse la reliure à plat. Les autres pages la gardent. corrections_v398 (section 2 bis) le vérifie.

## v401 — Les sons du chat vocal

- **Une voix arrive dans le vocal** (la sienne aussi) : un cor de guerre appelle (fabrique_sons.js, `cor-arrivee`) — une brève sur le ré, puis la longue une quinte au-dessus (la), une note de cuivre TENUE qui enfle (deux scies désaccordées et leur octave du dessous dans un filtre qui s'ouvre, la lèvre qui cherche la note, un vibrato tardif, le souffle de l'attaque), et l'écho du champ de bataille (`echo`).
- **Une voix s'en va** (ou n'a plus donné de nouvelles) : le même cor, plus loin et plus sourd, sonne la retraite (`cor-depart`) — sol puis ré, qui descend et s'éteint.
- vocal.js (`annoncerMouvements`) : à chaque nouvelle de la présence et au contrôle des absents ; les voix déjà là quand on entre dans la partie ne sonnent pas ; plusieurs à la fois, un seul son. Tous les postes de la partie l'entendent (même ceux qui n'ont pas rejoint) ; il suit le volume « Interface » × « Général ».
- corrections_v401.mjs rend les deux sons hors ligne et les écoute par le calcul (hauteurs, tenue, niveau, timbre ; V401_SONS=dossier : les .wav) ; corrections_v396 les entend entre deux vrais postes.

## v402 — La triche des monstres, saisie à la main par niveau

- **Paramètres > Monstres** (monstres.js, `dessinerReglagesMonstres`) : plus de formules (« base + pente × niveau ») pour la triche selon le niveau du groupe ; une case par niveau, du 1 au 10, saisie à la main (la dernière vaut pour 10 et plus). Le niveau du groupe y est surligné ; une case changée vaut tout de suite, sur tous les postes.
- **Les valeurs** : au départ, ce que donnaient les formules (8, 9, 10, 11, 15, 17, 19, 21, 23, 25). En base : `Triche_Par_Niveau` ({ "1": …, "10": … }, dans Monstres_Modeles/_REGLAGES) ; tant qu'il n'existe pas, les anciennes formules encore en base (`Triche_Niveau`) donnent leurs résultats aux cases. Bornes : −50 à 300.
- corrections_v252, v255 et v263 suivent (une case par niveau au lieu des quatre chiffres) ; corrections_v402.mjs le vérifie dans le livre (captures : V402_CAPTURES=dossier).

## v403 — La lueur de la piste qui respire ; la séparation sous « Charger partie » ; l'aura du leader en orange

- **La piste d'initiative** (combat.js, style.css) : la lueur dorée de celui qui joue ne clignote plus. La piste se redessine à chaque nouvelle et réécrivait la tuile, ce qui recréait la lueur et relançait son animation depuis le début : c'était le clignotement. La tuile ne se réécrit plus que si elle change, et une lueur recréée (un état qui arrive) reprend où en est la respiration (`RESPIRATION_PISTE_MS`, sa phase suit l'horloge). L'animation est une respiration de 3,2 s : elle naît presque de rien (0,08), s'épanouit (0,9) et s'efface en fondu, sans aller-retour sec.
- **Le journal** (grimoire.js) : sous « Charger partie », le fleuron à la plume de la page de titre (celui sous « le jeu de rôle »).
- **L'aura du leader** (combat.js) : les mêmes teintes, passées du rouge à l'orange (même clarté, même transparence, toujours à 60 %). corrections_v271 suit.

corrections_v403.mjs le vérifie (la vraie piste, l'aura, le journal).

## v404 — Le bouclier magique brisé, montré juste ; le volume de chaque joueur

- **Le bouclier magique** : la règle (le bouclier prend les dégâts ; le surplus passe sur la vie, divisé par deux) était bien calculée (`encaisserBouclier`), mais l'écran affichait le coup ENTIER sur la barre de vie (« −30 » pour une vie qui ne perd que 10) — on croyait le coup réduit. pont_combat.js (`degats`) : quand le coup traverse un bouclier qui se brise, la barre de vie dit ce qu'elle perd (« −10 », « −10 ! » en critique), et le dôme qui vole en éclats ce qu'il a encaissé (« Bouclier brisé ! −10 🛡️ », animations_catalogue.js, `jeu-bouclier-brise`). Un coup tout entier sur le bouclier, ou sans bouclier : inchangé.
- **Le volume de chaque joueur** (vocal.js, vocal.css) : un petit haut-parleur à l'encre au bout de la ligne de chaque autre joueur ; touché, une tirette glisse dessous (hauteur et fondu ; une seule à la fois), de 0 à 150 %, appliquée tout de suite et en douceur, multipliée par la lecture (35 %), coupée par la sourdine ou un nom barré. Retenue par ce poste (localStorage `ivalis_vocal_volumes`). Tenue au doigt, la liste ne se redessine pas sous elle. Le papier est désormais calé par le bas : une tirette qui sort le fait grandir vers le haut, jamais sous le livre.

corrections_v404.mjs le vérifie (le moteur et l'écran du bouclier ; la tirette entre deux vrais postes en WebRTC ; captures : V404_CAPTURES=dossier).

## v405 — La mise à terre des créatures ; le bouclier magique avant l'armure ; l'arcane contre la résistance magique

- **La mise à terre d'une créature** (pont_combat.js, `CHAMPS_COMBAT_PROTEGES`) : le cerveau marque la créature tombée « Mort » dans son document dès qu'il publie (`marquerMonstreMort`, regime_cerveau.js) ; chaque écran recevait ce statut AVANT d'avoir rejoué le coup, retirait le pion (`estCombattantMort`) et la mise à terre n'avait plus rien à faire tomber — un héros n'est jamais marqué « Mort » en base, d'où la différence. Le statut fait désormais partie des champs que le cerveau tient : il suit l'état rejoué, comme la vie.
- **Le bouclier magique avant l'armure** (nouvelle règle de Nico) : le bouclier prend le coup ENTIER, sans la résistance physique ni magique de son porteur ; brisé, le surplus passe sur la vie, réduit par la résistance, puis divisé par deux (`encaisserBouclier(bouclier, coup, reduction)`, combat_etat.js — sans `reduction`, la règle d'avant). Pour les attaques (chaineDeDegats), les zones, l'impact cinétique et les attaques d'opportunité (qui disent maintenant ce que le bouclier encaisse, pour l'écran de la v404). Gardent leur règle : l'étalement (ses parts, en fin de manche) et Ténèbres (l'énergie boit d'abord), le renvoi du Contre (déjà sans résistance). Les bancs moteur_pur, mouvement_pur, vampire, bouclier_* passent tels quels.
- **L'arcane** : vérifié — une attaque magique d'Arcane est Magique (pas brute) et fait face à la résistance magique de la cible ; aucune résistance d'élément ne la réduit davantage. Seul le Briseur d'arcane (Chasseur de mages, v356) frappe brut, voulu.

corrections_v405.mjs le vérifie (le moteur, l'écran, et la mise à terre rejouée sur le vrai plateau).

## v406 (A) — La fin d'un combat, écrite comme le reste du récit

- **Le texte en italique gris après un combat** : à la fin d'un combat du récit, combat_rp.js pose un message du Destin (« Le fracas des armes retombe… ») ; la plume du Narrateur le récrit en une ou deux phrases (`recrireAnnonce`, champ `Texte_Livre`) et le livre l'écrit en entrée « temps » (`construireEntrees`, grimoire_recit.js). grimoire_recit.css donnait à `.para-recit.type-temps` un style à part : centré, en italique, brun clair (#5c3a21), un peu plus petit. Cette règle ne vaut plus que pour `.type-note` : les lignes du Destin et du temps (la fin d'un combat, mais aussi la route et les heures qui passent, récrites de la même façon) s'écrivent désormais exactement comme un paragraphe du Narrateur (même police, couleur, taille, alinéa et marges). Les notes d'autres auteurs, les messages des héros et les dés de la marge ne changent pas.

corrections_v406_recit.mjs le vérifie dans la vraie page (les styles calculés de la fin d'un combat comparés à ceux d'un paragraphe du Narrateur ; captures : V406_CAPTURES=dossier).

## v406 (B) — La triche des monstres en trois lignes indépendantes : dégâts (%), PV, soins

Nico : « Dans Paramètres > Monstres, je veux que Dégâts en pourcentage, Points de vie en valeur fixe et Soins en valeur fixe soient indépendants les uns des autres et modifiables par mes soins. »

- **Le tableau** (monstres.js, `LIGNES_TRICHE`, `dessinerReglagesMonstres`) : trois lignes par niveau du groupe (1 à 10, « 10+ » pour la dernière) — « Dégâts en plus (%) », « Points de vie en plus », « Soins en plus » ; le niveau du groupe surligné sur toute la colonne. Chaque case s'enregistre seule (`modifierReglageMonstre('triche', 'ligne:niveau', …)`, setDoc fusionné sur Monstres_Modeles/_REGLAGES) dans son champ : `Triche_Degats_Par_Niveau`, `Triche_PV_Par_Niveau`, `Triche_Soins_Par_Niveau` ({ "1": …, "10": … }), et vaut tout de suite sur tous les postes (même écoute). Bornes : dégâts −50 à 300 %, PV et soins 0 à 500 ; une case vidée garde sa valeur. Le texte du niveau du groupe : « créatures +X % de dégâts, +Y PV, +Z aux soins ».
- **La reprise** : chaque ligne lit son champ ; sinon, pour les dégâts et les PV, la valeur unique de la v402 (`Triche_Par_Niveau`), sinon les anciennes formules (`Triche_Niveau`), sinon 8, 9, 10, 11, 15 … 25. Les soins partent de **0 partout** (l'ancien % n'a pas d'équivalent fixe : à saisir).
- **Le moteur** (moteur_pur.js) : le % (`bonusMonstreDe`, inchangé : niveau du groupe + leader) ne s'applique plus qu'aux DÉGÂTS, au brut avant la chaîne. Un SOIN de créature passe par `appliquerSoinMonstre` : le % du leader seul (`bonusSoinMonstreDe`, comme avant pour lui), puis la valeur fixe du niveau (`soinFixeMonstreDe`, réglée par `reglerSoinsMonstres`) — sur un vrai soin (un brut nul reste nul), avant ce qu'en fait la cible et avant le critique, au centième. Les PV en plus : `tricheActuelle().pv`, à la création (`creerMonstreDepuisGabarit`) et pour le leader (`champsLeader`).
- **Les noms gardés** : `tricheDuNiveau(n, t)` et `tricheMonstresActuelle()` rendent le % de DÉGÂTS ; `tricheDeNiveau(n)` et `tricheActuelle()` les trois ({ degats, pv, soins }). `REGLAGES_MONSTRES.tricheNiveau` devient `tricheDegats`, `trichePV`, `tricheSoins` (et `soinsFixes`, la valeur du niveau d'aujourd'hui).
- **L'aperçu des cartes** (combat.js, `montantReel`) : % sur les dégâts, valeur fixe (et % du leader) sur les soins.
- moteur_pur, corrections_v252, v255, v262, v263, v264, v268, v270, v393 et v402 suivent. corrections_v406_triche.mjs le vérifie dans le livre (captures : V406_CAPTURES=dossier).

## v406 — La livraison

- Trois chantiers menés en parallèle (chacun dans son worktree), puis fusionnés dans dev un par un avec les bancs relancés après chaque fusion : (A) la fin d'un combat écrite comme le reste du récit ; (B) la triche des monstres en trois lignes indépendantes par niveau ; (C) CLAUDE.md (Livraison, Pièges connus — calculs de combat, Tests — vérification). Le seul conflit (les deux notes ci-dessus, ajoutées au même endroit de ce fichier) est résolu en gardant les deux. corrections_v405 accepte les versions suivantes.

## v407 — CLAUDE.md : la section Git alignée sur la Livraison

- L'étape 4 de la section « Git : toujours livrer sur la branche `dev` » dit maintenant comme la section « Livraison » : on pousse sur `dev` PUIS sur `main` (`git push origin HEAD:main`), en avance rapide, jamais de `--force` sur l'une ni sur l'autre ; si l'une a bougé entre-temps, on rejoue, on reteste, on repousse. Aucun code du jeu ne change.

## v408 — Les portraits des PNJ nommés, remis en marche

Nico : « avant toute chose, remets en marche les portraits des PNJ nommés ».

- **La pause est levée** (ia_master.js) : `PORTRAITS_PNJ_EN_PAUSE` (v300) vaut `false`. Un visage préparé que le MJ fait entrer (MIA_CASTING) et les noms rattrapés après son texte (MIA_PNJ, trois au plus) sont peints par le procédé de l'avatar (style de la base, fond magenta détouré, 1024 × 1792), et l'URL va dans leur fiche (Monde_PNJ). La garde reste : `true` remet la pause. Rien ne change pour un PNJ que le MJ ne cite pas (ni fiche ni portrait, v292) ni pour un PNJ déjà connu (pas repeint).
- **En pleine page de droite** : les portraits peints pendant le tour se posent sur le message du Narrateur (`Portraits_PNJ`, format « avatar »), avec `PNJ_Prets` ; le livre en fait des pages « portrait » comme pour ceux de MIA_ILLUSTRATEUR (v346). Jamais une image brute en `data:`.
- **MIA_ILLUSTRATEUR** (illustrations_recit.js) reçoit ces portraits (`portraitsPoses`) et ajoute les siens après eux, sans les effacer. Il ne repeint pas un PNJ que le tour vient de peindre (sa fiche a déjà son URL).
- corrections_v300 et v346 suivent (la pause levée par défaut ; le procédé de l'avatar passe toujours outre quand on la remet). corrections_v408.mjs le vérifie sur la vraie page avec le harnais du banc v292, sans lever la pause à la main : un tour complet du Narrateur, le livre, MIA_ILLUSTRATEUR, puis le tour suivant. Sur le code de la v407, il échoue (13 contrôles).

## v409 — La refonte des PNJ, lot 0 : le ménage

Le plan « Les fils invisibles » (la refonte de la pensée des PNJ) commence par remettre les PNJ à leur place.

- **Les PNJ d'une partie restent dans leur partie** (ia_master.js, `estDeLaPartiePNJ`) : la scène (`preparerEnvironnement`), la recherche d'un PNJ connu (`pnjExistant`), le déplacement (MIA_DEPLACEMENT), la mort (MIA_MORT) et les fiches de MIA_ILLUSTRATEUR (`fichesPnj`) ignorent les PNJ d'une autre partie, même homonymes. Avant, un « Hermia » d'une autre partie pouvait mourir ou suivre les héros à la place de la nôtre. Une fiche sans `ID_Partie` (d'avant la v330) passe encore, jusqu'à la purge.
- **Les morts restent** : `incinererPnjMorts` n'efface plus rien (fiche, liens et portrait gardés) ; ses appels (archivage, voyages) restent.
- **La purge des anciens PNJ, une seule fois** : Paramètres › L'atelier › « Effacer les anciens PNJ » (`purgerAnciensPnj`) efface les PNJ nés avant la refonte (sans `Version_Creation` ≥ 409 ; les fiches créées par le jeu la portent désormais), toutes parties confondues, avec leur portrait Cloudinary. Faite, elle est notée dans `Reglages/Refonte_PNJ` et le bouton disparaît (sur un autre poste, un clic dit « déjà fait » et le bouton s'en va).
- corrections_v330 suit (le commentaire de `ID_Partie`). corrections_v409.mjs le vérifie sur la vraie page (deux parties dans le même port, un tour du MJ, un déplacement, une mort, le cimetière, la purge et son bouton) ; sur la v408, il échoue (11 contrôles). corrections_v275 plante déjà sur la v408 (sans lien) ; corrections_v300 peut échouer sur « l'index » quand trois bancs tournent en même temps (il passe seul).

## v410 — La refonte des PNJ, lot 1 : le moteur social pur

- **social_pur.js** (nouveau, module pur comme moteur_pur.js : ni base, ni IA, ni variable globale) calcule ce que les âmes (PNJ et héros) pensent les unes des autres. `appliquerEvenements(etat, evenements, { presents, tour, historique })` rend l'état d'après, les changements (avant/après, par axe et par lien orienté), les humeurs, les dérives de personnalité des héros et les rejets.
- **Les chiffres** : six axes par lien orienté (confiance, respect, attachement, dette de −100 à +100 ; crainte, familiarité de 0 à 100) ; affinité = 0,40 confiance + 0,25 respect + 0,35 attachement ; les décimales sont gardées, l'arrondi ne se fait qu'à l'affichage (`arrondi`).
- **Le calcul d'un écart** : base de l'action (catalogue fermé de 22 actions, `ACTIONS`) × gravité (1, 2 ou 4 ; plafonnée par action : un compliment n'est jamais fondateur) × sensibilité de la personnalité (traits et valeurs de celui dont le lien change) × rôle (cible 1, témoin ½, jamais de dette pour un témoin ; un témoin qui déteste la cible approuve plutôt une action hostile) × lassitude (½ puis ¼ pour la même action répétée) × saturation (on monte moins vite près de 100, on chute sans frein), plafonné par événement à ±6, ±12 ou ±30. Ce que l'acte révèle de l'acteur envers sa cible : entier pour un héros (ses sentiments se déduisent de ses actes), ×0,3 pour un PNJ.
- **Les règles tenues** : seuls les présents changent (une cible ou un acteur absent, une action hors catalogue, un mort qui agirait : rejetés) ; l'IA ne donne jamais de chiffre (seuls le type, les acteurs et la gravité sont lus) ; la personnalité d'un PNJ ne bouge pas, celle d'un héros glisse lentement avec ses actes (`DERIVE_TRAITS`).
- **Le reste** : l'humeur de la cible (3 réponses du MJ, `humeurActive`), la première impression d'un PNJ sur un héros (réputation du lieu et personnalité, `premiereImpression`), les liens d'avant la rencontre (famille, ami, amour, patron/employé, mentor/élève, rival, ennemi, créancier/débiteur, voisin, nuancés de façon déterministe, `liensPreexistants`), les envies proposées au MJ (dette, querelle, crainte, méfiance, confidence, objectif ; deux au plus, jamais un héros ni le PNJ du tour d'avant, `initiatives`), les mots d'un lien (`resumeLien` : « le respecte mais ne lui fait pas confiance »).
- Pas encore branché au jeu (lots suivants). social_pur.mjs le vérifie dans Node (asymétrie, même scène et réactions différentes, absents, lassitude, saturation, plafonds, morts, héros, première rencontre, liens d'avant, envies).

## v411 — La refonte des PNJ, lot 2 : les âmes en base

- **social.js** (nouveau module, chargé avant ia_master.js ; `window.SOCIAL`) lit et écrit, pour la partie, sous `Systeme_Parties/{partie}/` : `Ames/{id}` (une âme par PNJ — id de sa fiche Monde_PNJ — ou par héros — son idPersonnage : type, nom, psyché, humeur, statut) et `Liens/{de~vers}` (un lien orienté : axes, origine « preexistant » ou « rencontre », étiquette, histoire). Les règles d'accès actuelles les couvrent.
- **La naissance d'un PNJ** : MIA_CASTING et MIA_PNJ demandent aussi sa personnalité (six traits, 1 à 3 valeurs, objectifs, faille, masque) et 0 à 3 liens d'avant la rencontre, SEULEMENT avec des PNJ déjà présents dans le lieu (Nico : « oui si les PNJ de ce lieu sont déjà créés ») ; `enregistrerFichePNJ` appelle `SOCIAL.naissancePnj` : l'âme et les liens (un nom hors du lieu, d'une autre partie, ou un héros : ignoré). L'étiquette d'un lien « de → vers » dit ce que `vers` est pour `de` (« Myrto → Koré : patron »). social_pur.mjs suit.
- **MIA_AME** (après chaque tour, en arrière-plan, un seul appel pour tous) : chaque héros et chaque fiche sans âme (née ailleurs, d'avant la refonte) présents dans la scène reçoivent la leur ; un échec donne des valeurs moyennes (`Psyche_Par_Defaut`). Les présents : ceux du début de la scène, ceux de la fin (après MIA_DEPLACEMENT) ; les héros : la liste des joueurs, sinon celle de la partie (la première peut être vide).
- **La première rencontre** : un PNJ et un héros présents ensemble sans lien : le PNJ s'en fait une première impression (réputation du lieu et personnalité), le héros l'a vu (familiarité 5). Aucun lien n'est inventé entre deux PNJ qui se croisent.
- **La mort** (MIA_MORT) marque l'âme « mort » (elle garde ses liens). **L'oubli** (`SOCIAL.oublierAme`) efface une âme, ses liens dans les deux sens et ses souvenirs : la purge des anciens PNJ l'appelle.
- Le cache : social.js importe `social_pur.js?v=N` ; toute modification de social_pur.js fait monter ce N.
- corrections_v411.mjs le vérifie sur la vraie page (la naissance de Myrto et son lien à Koré, MIA_AME pour les héros et les fiches sans âme, la première impression, la mort, l'oubli, la purge). corrections_v318 est instable (« chaque croquis est au milieu de la page » : passe puis échoue sur le même code, v408 comprise).

## v412 — La refonte des PNJ, lot 3 : le RP fait bouger les liens (MIA_SOCIAL) ; le cerveau à engrenage dans la marge

- **MIA_SOCIAL** (social.js, `tourSocial`, après chaque réponse du MJ, en arrière-plan, un seul appel flash-lite) lit les dernières actions des joueurs et la réponse du MJ, avec la liste des présents (PNJ et héros) et le catalogue des 22 actions. Il rend des événements (type du catalogue, acteur, cible, gravité, une phrase, l'extrait du texte, discret ou non ; six au plus) et des souvenirs à la première personne. Il ne donne jamais de chiffre : un chiffre glissé est ignoré.
- **Le moteur** (social_pur.js) écarte un nom absent ou inconnu, une action hors catalogue, un événement entre deux héros (et un héros témoin d'un autre héros ne prend pas de lien chiffré envers lui : `sansLienEntreHeros`), puis calcule. Un seul lot d'écriture : les liens touchés (avec leurs cinq derniers changements : n° d'événement, tour, phrase, écarts), l'humeur des cibles et la personnalité des héros qui glisse, `Evenements_Sociaux/{n}` (témoins, gravité, écarts, message), `Souvenirs/{id}` (ceux de l'IA ; sinon, pour la cible, la phrase de l'événement), `Social/etat` (le tour, la mémoire courte de la lassitude, les messages déjà lus).
- **Jamais deux fois** : un message du MJ déjà lu ne l'est plus (`Social/etat.messages`). Sans PNJ dans la scène, rien n'est demandé.
- **Le cerveau à engrenage** (Nico : « un petit icône d'un cerveau avec dedans un engrenage, en petit, dans la marge ») : le message du MJ reçoit `Social` (un cerveau par paragraphe touché, retrouvé par l'extrait) ; le livre le pose dans la marge du premier mot de ce paragraphe, comme les dés (`cerveauDeMarge`, grimoire_recit.js et .css) ; un toucher ouvre la bulle « Les fils invisibles » : « Doros → Thorin : crainte +11 · confiance −5 · … ». Les chapitres archivés les gardent.
- social_pur.mjs suit. corrections_v412.mjs le vérifie sur la vraie page (deux tours : la menace et les soins, les témoins, les rejets, l'humeur, les souvenirs, les cerveaux et leur bulle, le message relu, la lassitude au tour suivant) ; sur la v411, il échoue (23 contrôles).

## v413 — La refonte des PNJ, lot 4 : le MJ joue les âmes

- **« LES ÂMES PRÉSENTES »** (social.js, `contexteDuMJ`, lu par le Narrateur une fois Mia revenue) : pour chaque PNJ présent qui a une âme (huit au plus), son métier et son humeur (et sa cause, tant qu'elle dure) ; pour un PNJ sollicité (ou quand ils sont trois au plus), son caractère en mots (`caractere` : « impulsif, très orgueilleux, pas du tout prudent »), ses valeurs, son objectif, sa faille et son masque public ; ce qu'il pense des présents, en mots et en chiffres (« Thorin — hostile (−57) : ne lui fait pas confiance, le méprise, ne le supporte pas » ; l'étiquette d'un lien d'avant : « Dame Koré (patron) ») ; ses souvenirs les plus parlants (importance, présents concernés, fraîcheur ; huit au plus en tout, datés). Jamais le souvenir d'un absent.
- **« TENSIONS ET ENVIES »** : au plus deux envies (`initiatives`, une par PNJ), dont le MJ ne joue qu'une, s'il le veut ; le PNJ proposé est noté (`Social/etat.dernieresInitiatives`) et laisse la place au tour suivant.
- **Les fiches préparées** (MIA_CASTING) montrent aussi le caractère et l'objectif du nouveau venu.
- **La clôture de session** n'écrit plus de paragraphe de souvenirs par PNJ (MIA_SOUVENIR, `Memoires_Groupes`) : les souvenirs datés se gardent à chaque réponse du MJ (v412). La chronique et l'archivage du chapitre ne changent pas.
- corrections_v413.mjs le vérifie sur la vraie page (deux tours : les âmes, les avis, les souvenirs, l'absente, les envies et leur relève, l'humeur qui passe, la fiche préparée, la clôture) ; sur la v412, il échoue (13 contrôles).

## v414 — La refonte des PNJ, lot 5 : les fils invisibles dans le livre

- **La double page** (grimoire_liens.js et .css, nouveaux ; juste après les Aventuriers ; au sommaire : « V- Les fils invisibles », le récit passe en VI). Tout est visible pour l'instant (Nico : une version pour les joueurs viendra plus tard).
  - **À gauche, la fiche** de l'âme au centre : son portrait (ses initiales si l'image manque), qui elle est, son humeur et sa cause, son caractère en mots, ses six traits chiffrés, ses valeurs, objectifs, faille, masque, parole, son secret (un PNJ), ses souvenirs datés ; en bas, toutes les âmes de la partie (les héros d'abord ; un mort barré), un toucher la met au centre.
  - **À droite, le radar** : plus l'affinité est haute, plus le portrait est près (`disposerRadar`, pure : rayon de 16 à 46 % ; l'ordre autour du centre vient de l'identifiant, les places sont réparties tout autour, les portraits trop proches s'écartent) ; le fil vert, rouge ou neutre, plein et sombre quand ils se connaissent bien, pâle et en pointillés sinon ; douze portraits au plus (les liens les plus forts), les autres en liste ; « Ce qu'il ressent » / « Ce qu'on ressent pour lui » (ou un toucher sur le centre) ; un filtre (alliés, rivaux, héros, PNJ) ; une recherche. Aucun chiffre sous les portraits.
  - **L'encart** (Nico : « un petit encart que quand on clique sur le portrait ») : « Doros → Thorin », l'affinité et son mot, ce qu'il en dit, l'étiquette et l'histoire d'un lien d'avant, les six axes chiffrés, les derniers changements et leur cause ; « Placer au centre » (ou deux touchers).
  - **Nico et Ben** (`COMPTE_JOUEUR.admin`) : « Ajuster » (les six axes à la main) et « annuler » un changement (social.js : `ajusterLien`, un événement « ajustement » au journal, qui, avant, après ; `annulerEvenement`, ses écarts retirés des liens, ce qui est venu après reste, marqué annulé et par qui). Un joueur ne peut ni l'un ni l'autre.
- **Du récit à la fiche** (Nico : « le clic sur le nom fait afficher son image côté gauche du livre, et un clic sur cette image fait apparaître sa fiche ») : le papier du portrait d'un PNJ (grimoire_recit.js) ouvre sa fiche, avec « ← Revenir au récit ».
- social.js : `lireReseau` (âmes, liens, fiches et Social/etat de la partie), `lireSouvenirsDe`. Ouverte, la double page se relit toutes les 20 secondes.
- corrections_v300, v312 et v395 suivent (six entrées au sommaire). corrections_v414.mjs le vérifie dans le vrai livre (captures : V414_CAPTURES=dossier). corrections_v388 échouait déjà (il attend `grimoire.js?v=28` exactement).

## v415 — La refonte des PNJ, lot 6 : le calibrage ; les âmes dans une liste déroulante

- **L'histoire de test** (histoire_sociale.mjs, Node) : six PNJ (Lysandra, Maël, Elwen, Garrik, Valen, Tessa) et deux héros (Kaya, Brann), onze scènes écrites d'avance (promesse tenue, humiliation, rivalité entre PNJ, trahison, soins, secret confié, vie sauvée, excuses, compliments en série), puis deux cents scènes au hasard. Elle juge les histoires : relations nuancées (« se sent redevable mais ne lui fait pas confiance »), réconciliation lente, conflit entre PNJ sans héros, grandeurs (un compliment < 5, une promesse tenue 5 à 12, une vie sauvée 15 à 30, un témoin à moitié), l'absente intacte, les bornes, aucun lien entre héros, la personnalité des PNJ fixe.
- **Ce que le calibrage a changé** (social_pur.js) : **la rancune** — la confiance perdue par une action hostile laisse sur le lien une rancune (×1,5 de la perte, jusqu'à 100) ; tant qu'elle dure, la confiance se regagne plus lentement (×(1 − rancune/60), au moins ×0,2) et chaque point regagné l'use (avant, une vie sauvée effaçait une trahison) ; sauver rapporte 3 de confiance par point de gravité au lieu de 5 ; la familiarité monte de 2 par événement (au lieu de 1) ; les mots d'un lien marquent un axe dès 12 (au lieu de 25 ; la dette dès 20), « le connaît à peine » sous 10 de familiarité. social.js importe `social_pur.js?v=4`.
- **L'élagage des souvenirs** (social.js, `elaguerSouvenirs`, appelé à la clôture de session) : une âme garde au plus trente souvenirs, les plus importants puis les plus récents.
- **Les âmes de la partie** (grimoire_liens.js et .css) : Nico, « mets-les dans une liste déroulante, sinon il y en aura trop, et classe-les par ordre alphabétique » — une liste déroulante, par ordre alphabétique (les héros marqués « (héros) », les morts « † ») ; un choix met l'âme au centre. corrections_v414 suit.
- corrections_v415.mjs le vérifie sur la vraie page (la rancune après une menace, l'élagage). Les bancs du plan : social_pur.mjs et histoire_sociale.mjs (Node), corrections_v409 à v415 (la vraie page).

## v416 — La livraison : le Pugiliste Vargen fait saigner ; l'aléatoire des créatures réglable ; le menu principal dans son cadre ; plus de purge des anciens PNJ ; les fils invisibles dans les Paramètres

Cinq chantiers menés en parallèle (chacun dans son worktree), puis fusionnés dans dev un par un, avec les bancs relancés après chaque fusion. Le seul point de contact (grimoire_parametres.js : l'atelier perd la purge, le Maître du Jeu gagne les fils invisibles) s'est fusionné sans conflit.

- **Le Pugiliste Vargen fait saigner** (Nico : « pour la race Vargen, le boost qui leur boost l'empoisonnement, mettre plutôt le même boost pour le saignement ») : l'atout du talent Pugiliste `chancePoisonPhysique` devient `chanceSaignementPhysique` (talents.js ; `appliquerEquipementALaCarte`, moteur_effets.js ; `texteAtout`, app.js). Un Vargen sans arme (ou avec des bagues seulement) ajoute 15 % au Saignement de sa carte physique, ou pose un Saignement à lui à 15 % (gabarit d'équipement : 2 manches, auteur retenu) ; le +6 % de critique reste. talents.mjs suit ; corrections_v416_vargen.mjs le vérifie (la vraie page, puis `resoudreCarte` dans Node).
- **L'aléatoire des créatures** (Nico : « retire la valeur aléatoire qui s'applique aux monstres ; remplace-la par une plage de tant à tant ») : les ±5 % de la v270 (`varierStatsMonstre`, `Variation_Stats`) disparaissent. Paramètres › Monstres a l'encart « L'aléatoire des créatures » : Dégâts %, Résistance magique %, Résistance physique %, chacun Mini / Maxi (entiers, −100 à +300, négatif permis, mini > maxi échangés, case vidée gardée ; `Monstres_Modeles/_REGLAGES` : `Alea_Degats_Min/_Max`, `Alea_Res_Magique_Min/_Max`, `Alea_Res_Physique_Min/_Max` ; **0 / 0 par défaut : aucun aléa tant que rien n'est réglé**). À la création (leader compris), un entier uniforme par variable, gardé sur la fiche (`Alea_Degats_Pct`, `Alea_Res_Magique_Pct`, `Alea_Res_Physique_Pct`) : les dégâts s'ajoutent au % du niveau du groupe et du leader (`aleaDegats` → `bonusMonstreDe`, moteur_pur.js ; l'aperçu des cartes aussi) ; les résistances s'ajoutent en points (10 % + 10 = 20 %), bornées 0 à 100 %. corrections_v270 suit ; corrections_v416_alea_monstres.mjs le vérifie (vrai moteur, encart, tirages).
- **Le menu principal** (Nico : « "Quitter le jeu" chevauche la bordure de page ; remonte tout dans la page ») : la page du journal (grimoire.css, `.page-journal`, `.journal-entrees`) monte et se resserre un peu ; « Quitter le jeu » dépassait de 17 à 30 px sous le cadre à la plume, il garde désormais 24 à 40 px de marge. corrections_v416_menu.mjs le mesure sur 1194 × 834, 1366 × 1024 et 2048 × 1536, et avec les 25 écritures des titres.
- **Plus de purge des anciens PNJ** (Nico : « tu peux supprimer du code le bouton, c'est bon ») : le bouton de l'atelier et `purgerAnciensPnj` (ia_master.js) sont retirés, ainsi que le filtre d'entrées qui ne servait qu'à lui ; `Version_Creation` reste comme marque de naissance, `SOCIAL.oublierAme` aussi. corrections_v409 (section 5) et v411 (section 4) vérifient qu'ils n'existent plus.
- **Les fils invisibles dans les Paramètres** (Nico : « vire-les du sommaire et mets-les dans les paramètres ») : le sommaire revient à cinq entrées (I- Aventuriers … V- Le récit) ; Paramètres › Le Maître du Jeu › « Les fils invisibles » ouvre la double page, avec « ← Revenir aux paramètres ». La double page n'est plus dans le fil du livre : elle y entre quand on l'ouvre (juste après les Aventuriers) et en ressort quand on la quitte. Le portrait d'un PNJ dans le récit ouvre toujours sa fiche. corrections_v300, v312, v395 reviennent à cinq entrées ; corrections_v414 (section 1) ouvre par les Paramètres ; corrections_v416_fils.mjs le vérifie.
- corrections_v405 accepte les versions suivantes de combat_etat.js. Échouaient déjà avant cette livraison : corrections_v275 (plante), v315 (« the adventurers »), v262 (pastilles de couleur), v299/v301/v303/v308/v311 (bancs du grimoire anciens), v255 et talents.mjs/saignement.mjs sans `effets_reels.json` (fichier tiré de la vraie base, absent du conteneur : talents.mjs passe avec un `[]` temporaire). Instables : v300 (« l'index »), v318 (« croquis ») — ils passent seuls.

## v417 — Le MJ une seule fois ; le dé une seule fois ; un lieu n'est pas un PNJ ; l'arrivée d'un voyage ; les fils invisibles retouchés ; les compagnons ; le Secret ; la tenue de l'illustrateur

- **Le MJ ne joue plus deux fois** (Nico : « le MJ a joué deux fois de suite, et ce à chaque fois que je le lance ») : le verrou du tour (`IA_En_Cours`) se prend d'un seul geste (transaction ; avant : lire puis écrire, deux déclenchements rapprochés passaient tous les deux), et un second appel du même poste pendant la prise est ignoré (`__tourIAEnVol`). Un relais automatique (`declencherTourIA({ auto: true })` : le dernier dé lancé, l'arrivée d'un voyage) ne relance pas le Narrateur si sa réponse est déjà le dernier message qui compte ; un toucher sur « Narrateur » le fait toujours continuer (v295).
- **Le dé une seule fois** (« le bruit du lancement de dés se poursuit une fois terminé, comme s'il se faisait deux fois ») : jet_d20.js ne rejoue jamais un même lancer (`idLancer`), et la scène qui se ferme, ou qu'un autre jet chasse, tait ses sons (`taireLesSons`). jet_d20.mjs suit.
- **Un nom de lieu n'est pas un PNJ** (« je me suis rendu dans le village de Sylvarion et l'IA m'a créé un PNJ avec ce nom ») : les noms des lieux et des bâtiments (`nomsDeLieux`, `estNomDeLieu` : tous les mots du nom sont dans celui d'un lieu) sont donnés à MIA_CASTING et au rattrapage, et écartés de toute création (MIA_CASTING, MIA_PNJ, MIA_ILLUSTRATEUR).
- **L'arrivée d'un voyage** (« quand le groupe arrive à destination, mets tous les joueurs sur la page du RP et lance le narrateur avec tout ce qu'il faut sur le lieu ») : à toute fin de voyage récente, chaque poste passe sur la page du récit (une fois par voyage) ; le poste qui clôt un voyage arrivé à destination pose l'arrivée (le Destin : « Le groupe arrive à destination : … », le nom du lieu, ou en pleine nature) puis réveille le Narrateur, une fois le terrain analysé (environnement_mj.js). L'arrivée à un POI garde son message et réveille aussi le Narrateur.
- **Les fils invisibles** : la liste déroulante des âmes passe en haut de la page de droite ; les souvenirs, trente au plus, le plus récent en haut ; l'encart d'un lien ne montre que les changements ENTRE les deux (l'un a agi envers l'autre : social.js note désormais l'acteur et la cible de chaque changement ; un ajustement à la main et un changement d'avant restent) ; le cerveau à engrenage de la marge ne se pose qu'en mode DEV. corrections_v414 suit.
- **Les compagnons** (« les héros ne connaissent pas les autres membres du groupe : mets-leur des relations neutres ») : deux héros de la partie sans lien reçoivent un lien neutre « compagnon » (aucun axe, familiarité 40), que le moteur ne chiffre pas. corrections_v412 suit.
- **Le Secret à la création** (« dans toutes les fiches de création de personnages, un encart Secret ») : un champ facultatif (index.html, repris par le livre), gardé avec le héros (`Secret`), montré sur sa fiche des fils invisibles et donné à MIA_AME.
- **L'illustrateur prend la tenue actuelle** (« l'IA d'image n'a pas pris en référence la nouvelle tenue de mon personnage ») : l'avatar du moment (`urlCloudinary` : la tenue, les blessures) d'abord, le portrait de référence seulement à défaut (`apparenceActuelle`). corrections_v323 suit.
- corrections_v417.mjs le vérifie sur la vraie page. Échouaient déjà avant : v275, v315, v282 à v290 (les anciens bancs de voyage plantent sur la v416 aussi). Instables : v300, v318.

## v418 — Le Groupe : la compagnie, ceux qui nous suivent, le compagnon du Pisteur

- **Le Groupe au sommaire** (Nico : « à la place du bouton Aventuriers, un bouton Groupe ») : une double page (grimoire_groupe.js, juste avant les Aventuriers) ; à gauche la compagnie — le nom du groupe, où il est, la date du jeu, la réputation locale, les héros et leurs portraits (un toucher : la fiche du héros), « Les aventuriers › » ; à droite ceux qui nous suivent — chaque PNJ suiveur (portrait, rôle, depuis quand, humeur, jauge de loyauté ; un toucher : ses fils invisibles, avec « ← Revenir au groupe » ; « Se séparer de lui »), le compagnon du Pisteur (son caractère, blessé, mort), et ceux qui nous ont quittés (laissé en arrière, parti, renvoyé, mort). Les Aventuriers (création, fiches, forge) en sont les sous-pages : leur première page a « ‹ Le groupe ».
- **La compagnie** (groupe.js, les règles dans groupe_pur.js) : `Systeme_Parties.Suiveurs` ; trois suiveurs au plus. Avant le MJ (après l'Arbitre des dés), une action de héros qui parle de rejoindre, suivre, attendre, renvoyer… (le filtre des mots) part à MIA_GROUPE, qui relève les demandes (recruter, renvoyer, laisser). Le recrutement se tranche : affinité envers celui qui demande + 30 % de sa dette + sa loyauté − sa prudence − 15 s'il a des attaches ici ; ≥ 40 oui, < 10 non, entre les deux un jet de Charisme (l'Arbitre le demande ; difficulté 17 à 11) ; non si une affinité ≤ −30 envers un membre. Le Narrateur reçoit la décision à jouer.
- **Ils suivent le groupe partout** : où qu'il soit (même en pleine nature), ses suiveurs sont parmi les PNJ présents (`Suiveur: true`) et leur place en base suit la sienne ; « attends-nous ici » : il reste dans ce lieu et sort du groupe. Le tour social tourne aussi en pleine nature quand la compagnie y est.
- **Ils partent d'eux-mêmes** : loyauté (la moyenne des affinités envers les héros) ≤ −5, il prévient (une fois, joué dans le récit) ; ≤ −20 après avoir prévenu, il s'en va, et le Narrateur raconte son départ.
- **Le Narrateur joue LA COMPAGNIE** : les suiveurs et le compagnon du Pisteur (son allure, son caractère, ses blessures) ; ils ne combattent que dans le récit (les suiveurs ne sont jamais des ennemis du combat tactique).
- **Un groupe vaincu** : chaque suiveur et chaque compagnon du Pisteur tire sa blessure (`Fin_Combat.blessuresCompagnie`, sans retranchement) ; le PNJ les garde sur sa fiche (Statut « Mort » s'il meurt, et la compagnie le sait), le compagnon sur celle de son maître (`Compagnon_Blessures`, `Compagnon_Mort` ; un compagnon mort ne se pose plus sur le terrain). Le Narrateur l'apprend avec le bilan.
- **Le caractère du compagnon** : un encart « Son caractère » (agressif, joueur…) à sa création (le livre et l'ancienne fenêtre), gardé avec le héros (`Compagnon_Caractere`).
- **Le nom de notre héros, dans le récit** (« au niveau du nom du personnage actif, ouvrir la liste de tous nos persos ») : un toucher sur son nom (le papier de l'avatar) mène aux Aventuriers, où l'on coche celui qu'on joue ; le portrait ouvre toujours sa fiche.
- corrections_v418_moteur.mjs (les règles, le tour du MJ, les blessures) et corrections_v418_livre.mjs (la double page) le vérifient sur la vraie page. v299, v312, v313, v365 et v416_fils suivent le nouveau sommaire.

## v419 — Changer de héros depuis la page du Groupe

- **La double flèche** (Nico : « le menu pour changer de héros, c'est dans la page du groupe : un petit symbole de double flèche à côté du nom de notre personnage ouvre la page Aventuriers avec la liste de ses personnages ») : sur la double page du Groupe, un ⇄ à côté du nom de NOS héros (pas ceux des autres joueurs) mène à notre clan dans les Aventuriers, où l'on coche celui qu'on joue. Le nom et le portrait ouvrent toujours la fiche.
- Le toucher sur le nom du papier de l'avatar, dans le récit (v418, un malentendu), est retiré : le papier ouvre la fiche, comme en v417.
- corrections_v418_livre.mjs (section 5) le vérifie.

## v420 — La compagnie entend toutes les façons de le dire

- **Le filtre des mots** (Nico : « mets plein de mots différents, pas que suivre : suis, viens, rejoins… pour ne pas passer à côté de la façon dont on l'a écrit ») : groupe_pur.js lit l'action sans accents, traits d'union ni apostrophes, et reconnaît des dizaines de tournures — venir, suivre (suis, suit, suivez…), rejoindre (et ses fautes : « rejoind », « rejouins »), joindre, accompagner, emmener, faire route, faire partie, compagnon, engager ; attendre, rester là, ne bouge pas, on revient, je te laisse ; partir, va-t'en, nos chemins se séparent, plus besoin de toi, tu es libre, rentre chez toi, renvoyer. Il ratisse large : MIA_GROUPE tranche ensuite, et sa consigne donne maintenant ces exemples (« lis l'intention, pas le mot exact »).
- corrections_v418_moteur.mjs (section 1) le vérifie : 36 tournures attrapées, aucune action ordinaire.

## v421 — Les rencontres récentes : le Narrateur varie

- **À la clôture d'un chapitre** (Nico : « une IA cherche le type de rencontre dans ce chapitre et le range en secret dans la base du groupe ; pas gros, très bref ; on envoie cette liste au narrateur afin de ne pas tomber toujours sur le même type de rencontre ») : MIA_RENCONTRES (rencontres_recit.js, Flash-Lite, un appel, en même temps que le titre) lit le chapitre et choisit 1 à 4 types dans un catalogue fixe de 16 (combats contre des bêtes, des humains, du surnaturel, embuscade, poursuite, négociation, intrigue, taverne, rencontre amicale, sauvetage, enquête, énigme, ruines, danger naturel, rite, larcin), chacun avec un résumé de quelques mots. Ce qu'elle rend est relu (types connus, une fois chacun, quatre au plus).
- **En secret** : `Systeme_Parties.Rencontres_Recentes`, les dix derniers chapitres ({ numero, titre, rencontres, ts }) ; rien dans le chat ni dans le récit.
- **Le Narrateur** lit à chaque tour « RENCONTRES RÉCENTES (varie) » : ce qui revient dans les 5 derniers chapitres (×2, ×3…), « évite de reproposer ces types, sauf si les joueurs les cherchent », et trois pistes peu exploitées (les jamais vus d'abord ; à égalité, elles tournent d'un chapitre à l'autre).
- **MIA_ENNEMIS** lit les combats des derniers chapitres : si le récit n'impose pas qui attaque, elle varie le genre d'adversaires.
- **Les Paramètres** (le Maître du Jeu) : « Rencontres récentes » montre les chapitres relevés et ce que lit le Narrateur.
- corrections_v421.mjs (les règles, la clôture, le Narrateur) et corrections_v421_livre.mjs (la page des Paramètres) le vérifient sur la vraie page.

## v422 — La discussion privée avec un suiveur

- **La tête qui parle** (Nico : « sur la page du groupe, une petite tête qui parle dans l'encart des PNJ qui nous suivent, pas le familier du Pisteur ; une interface privée entre le joueur et le PNJ ») : dans le coin de la carte de chaque suiveur « avec nous » (grimoire_groupe.js) ; ni le compagnon du Pisteur, ni ceux qui nous ont quittés.
- **La fenêtre** (discussion_privee.js / .css) : un fond noir à 70 %, en grand le héros actif du joueur à gauche et le PNJ à droite. L'encart de celui qui parle (noir à 80 %, coins arrondis, son nom en tête) part de son avatar et s'arrête avant celui de l'autre. On commence par « Oui ? » (écrit d'avance). Au joueur de répondre : la phrase du PNJ passe en petit en bas de l'écran (au bout du temps de lecture, ou d'un toucher sur l'encart), et son encart à lui est la zone pour écrire (Entrée). Un bouton « Quitter la discussion ».
- **Le PNJ** : MIA_PAROLE (le modèle du Narrateur, réflexion basse ; Flash-Lite s'il est refusé) lit son âme (caractère, valeurs, faille, masque, façon de parler, secret, humeur), ce qu'il pense du héros (son lien), ses souvenirs, la fin du récit et toute la discussion ; elle rend `{ replique, partir }`. Il parle seulement, à la première personne, avec des gestes visibles entre astérisques (en italique à l'écran). La phrase du joueur part telle quelle (aucune retouche). Il peut partir de lui-même : sa dernière phrase, puis la fenêtre se ferme ; au-delà de 12 échanges il peut se lasser, à 20 il s'en va.
- **La relation** : à la fin (bouton, départ du PNJ, ou à la prochaine ouverture si la page a été fermée en pleine discussion), toute la discussion passe une fois dans MIA_SOCIAL (social.js, tourSocial) : en privé, sans témoin, avec le héros et le PNJ seulement — les liens changent des deux côtés (celui du PNJ et celui du héros), l'humeur, et les choses importantes entrent dans ses souvenirs (que le Narrateur lit déjà). Rien dans le récit.
- **En base** : `Systeme_Parties/{p}/Discussions/{id}` ({ idPnj, idHeros, joueur, lignes, analysee, fin }), tenue à jour à chaque échange. Pas de discussion en plein combat ; chaque discussion repart de « Oui ? ».
- corrections_v422.mjs le vérifie sur la vraie page (l'icône, la fenêtre et ses encarts, le ping-pong et ce que lit l'IA, le départ du PNJ, les liens et les souvenirs, Quitter, le combat, la réponse qui ne vient pas, la discussion interrompue, un téléphone en hauteur).

## v423 — Le pilote des combats de test (mode DEV)

- **Pourquoi** (Nico : « en mode dev, dans les combats, deux flèches au niveau de l'avatar de notre perso, pour contrôler tous les tours des personnages joueurs : une seule personne peut lancer des combats de test ») : avec le mode développeur ET la nouvelle case « Piloter tous les héros en combat » (Paramètres > L'atelier, visible seulement en mode DEV), ce poste commande tous les héros joueurs de la partie. Éteint, rien ne change pour personne.
- **Les trois questions « ce héros est-il à moi ? »** répondent oui pour chaque héros joueur (jamais une créature, ni un leurre, ni un héros au repos) : `herosDuJoueur` (la liste du poste, les siens d'abord), `commandeParMoi` (déplacer, jouer ses cartes), `estMonHerosCombat` (sequence_tour.js : le bouton de fin de tour, la fenêtre de tour, l'animation qui se joue sans attendre le OK).
- **Le cerveau** n'accepte d'un poste que les héros qu'il commande : en pilote, une demande part au nom du joueur du héros (`posteDeLIntention`, regime_cerveau.js). Les animations n'attendent jamais un autre poste (la barrière de sequence_tour.js est locale) ; une créature attend toujours le OK, comme avant (la lecture automatique DEV s'y combine).
- **Les flèches ◄ ►**, de part et d'autre du nom du héros posé sur son avatar, avec « Pilote 1/2 » au-dessus : elles font défiler les héros (deck, jauges, nom, avatar). **En préparation**, une compétence (ou un repos long) retenue passe d'elle-même au héros suivant qui n'a pas encore choisi (un héros à terre est sauté). **En résolution**, l'avatar suit le héros dont c'est le tour, une fois par tour, et sélectionne son pion ; les flèches restent libres ensuite.
- **Après le combat** : le pilote voit les blessures de tous les héros, mène le butin de chacun (l'un après l'autre, puis le partage), et son retour au récit compte pour tous les joueurs du combat — le récit ne reste pas en pause à attendre les absents.
- corrections_v423.mjs (la vraie page : flèches, préparation, résolution, animation, après-combat, la case) et corrections_v423_cerveau.mjs (le vrai cerveau : une manche entière jouée depuis un seul poste, deux héros de deux joueurs, aucune demande refusée ; sans le pilote, la demande est refusée comme avant).

## v424 — Les sous-pages des Paramètres sans l'ombre de la pliure

- Nico : « dans les paramètres, dans les sous-pages, partout où il y a des tableaux et autres trucs en double page, retire l'ombre du milieu du livre comme on l'a fait pour le village ». Toute sous-page des Paramètres (Dépenses du MJ, Effets, Races, Monstres, Apparitions, Butin, Clés API, Instructions, Rencontres récentes…) pose la classe `sans-pliure` sur ses deux pages : le `::after` de la pliure (v298) disparaît, comme sur le village (v400). Le cadenas et le menu des catégories la gardent, et elle revient dès qu'on y retourne ; le reste du livre ne change pas. corrections_v424.mjs le vérifie sur la vraie page.

## v425 — La roue crantée rouge des fils invisibles (mode DEV)

- Nico : « quand le mode dev est activé (et uniquement là), à côté de chaque barre dans les fils invisibles (relations entre PNJ / PJ), une toute petite roue crantée rouge qui ouvre une réglette pour changer manuellement les jauges ; pour les tests ». Dans l'encart d'un lien (grimoire_liens.js), chacune des six barres (Confiance, Respect, Attachement, Dette, Crainte, Familiarité) a sa roue ; un toucher ouvre sa réglette (bornes de l'axe), le chiffre suit le doigt, et relâchée elle enregistre par `SOCIAL.ajusterLien(…, { dev: true })` — un « ajustement » du journal, « Réglé en mode DEV par … », annulable comme les autres. Une seule réglette ouverte à la fois ; elle règle le lien affiché (« Ce qu'il ressent » ou « Ce qu'on ressent pour lui »). Hors mode DEV : ni roue, ni réglage possible (social.js le refuse). corrections_v425.mjs le vérifie sur la vraie page.

## v426 — Plus que les roues crantées

- Nico : « enlève l'ancien truc pour ne garder que les roues crantées rouges ». Le bouton « Ajuster » des admins (v414 : des cases chiffrées puis « Enregistrer ») est retiré de l'encart des fils invisibles ; seul le mode développeur règle un lien à la main, par la roue crantée de chaque barre (`SOCIAL.ajusterLien` le refuse hors mode DEV, admin compris). Le bouton « annuler » d'un changement reste aux admins. corrections_v414 (section 4) et corrections_v425 le vérifient.

## v427 — Persistance, Zone, Surpuissance, Pugiliste (quatre lots fusionnés)

### La Persistance terrain se règle : coût, dégâts au lancement, dégâts dans la zone

- Nico : « Possibilité d'établir et changer le coût en fatigue de l'effet Persistance : une valeur ou un %, fixe ou % au choix, modifiable. Ensuite, les dégâts lorsque le sort est lancé sur la cible, et lorsque la cible se déplace sur une case de la zone du sort ou termine son tour sur la zone, en % des dégâts fixés sur le sort (exemple : 40 %). Affiche ces différents dégâts dans la Forge, entre parenthèses, avec 2 couleurs différentes. »
- **L'éditeur des effets** (Paramètres > Le monde et ses règles > Effets de combat) ajoute sous la Persistance terrain une ligne de réglages : coût « Fixe » (la colonne PT, comme avant) ou « % du coût de la carte », % des dégâts au lancement, % des dégâts dans la zone. Écrits dans Combat_Effets : Persistance_Cout_Mode, Persistance_Cout_Pourcent, Persistance_Degats_Lancement, Persistance_Degats_Zone. Un effet enregistré avant la v427 n'a aucun de ces champs : rien ne change.
- **La Forge** : en %, la Persistance coûte cette part de tout le reste de la carte (4 PC + 50 % = 6 PC, 30 de fatigue) ; les menus et la bulle disent « ⚡ +50 % ». À côté des dégâts de l'attaque : « (8 au lancement) » en orange, « (12 dans la zone) » en vert-bleu (la zone ne reprend que la première attaque de la carte).
- **Le combat** : l'extraction (moteur_effets.js) pose partLancement et partZone sur les attaques de la carte, créatures comprises ; chaineDeDegats applique la première, creerZonePure la seconde (case franchie et fin de manche). Décimales gardées, arrondi après les résistances ; à 0 % sans état, pas de nappe.
- corrections_v427_persistance.mjs : le noyau, le cerveau de bout en bout (héros et créature), l'extraction dans la vraie page, la Forge et l'éditeur.

### Le coût de la Zone, palier par palier

- Nico : « Zone (avec un % pour la première zone, puis des fixes. 1 / 2 / 3 / 4 / 5 et +) ». Les paliers sont les cases PAYANTES de la zone (la première case reste offerte, la 5e payante du Géomancien aussi) : la 1re payante coûte un % du coût de la technique (le reste de l'action, avant la ristourne de l'étalement), la 2e, la 3e et la 4e un coût fixe chacune, chaque case à partir de la 5e le coût « 5 et + » (`coutCasesZone`, app.js). Réglé dans l'éditeur des effets de combat, sous la ligne de la Zone (`Zone_Pct_1`, `Zone_Fixe_2`, `Zone_Fixe_3`, `Zone_Fixe_4`, `Zone_Fixe_5plus`) ; un réglage vide garde le PT de la Zone par case, comme avant.
- corrections_v427_zone.mjs : le calcul, la Forge (coût PC, fatigue, éditeur de zone), le Géomancien, les sorts des monstres (même compte que la Forge) et l'éditeur des effets.

### La surpuissance relève le max des effets du sort

- Nico : « Surpuissance > première surpuissance +5 % max pour les effets associés au sort. Deuxième surpuissance > +8 % max pour les effets (+8 qui se rajoute sans prendre en compte max autorisé). » Les deux paliers sont ceux de la surpuissance (70 et 100 de fatigue, `PALIERS_SURPUISSANCE`, app.js) ; le ×1,25 / ×1,35 des dégâts et soins ne bouge pas. Effets concernés : ceux qui ont une chance et un « Pourcentage max » au grimoire (états, Poussée, Traction, Lumière, Repli) ; ni les créatures, ni le Maudit (`surpuissanceDesEffets`).
- **1re surpuissance (70+)** : le max autorisé monte de 5 points. La Forge laisse acheter un cran de plus, plafonné au max relevé (Brûlé 10 %/cran, max 60 : un 7e cran donne 65, pas 70) et le rend si la carte retombe sous 70 ; le combat plafonne à 65. Rien d'office sous le max.
- **2e surpuissance (100+)** : le max relevé reste, et +8 points s'ajoutent sur la chance une fois plafonnée, sans regarder le max, 100 au plus (60 → 68, 65 → 73, 30 → 38).
- À l'écran : la Forge annonce « max des effets +5 % » (« , +8 % par-dessus » à 100), l'effet dit « max 65% » et, à 100, « → 68 % avec la surpuissance ». corrections_v427_surpuissance.mjs ; provocation.mjs suit (son bac à sable connaît `surpEffets`).

### Le Pugiliste Vargen fait saigner sur tous ses sorts

- Nico : « Wargen, talent pugilat > +15 % de saignement (pas max) sur tous les sorts, à la place d'empoisonnement. » Le Pugiliste Vargen (sans arme, ou seulement des bagues) donne +15 % de faire saigner sur toutes ses cartes qui frappent, sorts magiques compris. La chance de la carte n'est plus plafonnée à 100 (95 + 15 = 110), mais le jet (`chanceFaceA`) ne tire jamais au-delà de 100. Un Vargen armé, ou un non-Vargen, ne reçoit rien. corrections_v427_pugiliste.mjs ; corrections_v416_vargen.mjs mis à jour.

## v428 — Les retouches de Nico (fils invisibles, Groupe, discussion, mémoire, feu de camp, sommaire, illustrations, dés)

- **Les fils invisibles des Paramètres** : le livre attendait d'avoir tout lu dans la base avant de tourner (rien ne bougeait sous le doigt) et, au-delà de 8 secondes, la double page ressortait du livre pendant l'attente. `GRIMOIRE_LIENS.ouvrir` tourne tout de suite (« Le livre cherche les âmes… »), lit pendant ce temps et repose sa double page si elle était ressortie.
- **Le papier d'un PNJ sorti à gauche du récit** : touché, il rentrait sous le doigt et le « click » tardif de Safari tombait sur le papier du héros, dessous (sa fiche s'ouvrait). Tant qu'un papier de nom est sorti, et 1,2 s après qu'il est rentré, le papier du héros n'ouvre rien ; un toucher dessus fait seulement rentrer l'autre. Les papiers ne changent plus le héros pour qui l'on écrit.
- **La page du Groupe** : à gauche, les avatars des héros en pied, côte à côte, leur nom dessous, un dégradé noir léger sur le bas ; leur taille suit leur nombre (36 % de page au plus). À droite, l'avatar de chaque suiveur collé en bas de son encart, à gauche, qui dépasse un peu en haut ; la tête qui parle, plus petite, sous son image.
- **La discussion privée** : les encarts en bas de l'écran, le fond à 82 % ; les deux encarts se chevauchent, l'actif devant, l'autre à 10 %. La phrase du PNJ reste jusqu'au toucher du joueur (n'importe où) ; parti, un toucher referme. Le PNJ sait qu'il est de la compagnie et depuis quand, et reçoit sa mémoire à long terme.
- **Un PNJ qui rejoint la compagnie** : un souvenir daté, important (« J'ai rejoint la compagnie de … »).
- **La mémoire à long terme** (social.js) : à 30 souvenirs, MIA_MEMOIRE lit la mémoire existante et les 10 plus anciens souvenirs, garde l'important, récrit tout (Ames/{id}.memoire) ; les 10 quittent le journal. Le MJ, la discussion privée et les fils invisibles la lisent.
- **Le feu de camp (et toute la boîte du voyage) ailleurs que sur les cartes** : plus de vieille popup ; le post-it de la carte du monde sort en haut à gauche du livre, à l'encre.
- **Le sommaire du récit en mode DEV** : une roue crantée rouge à côté de « Le récit » ; un toucher montre un « − » rouge à côté de chaque chapitre fini ; un « − » supprime le chapitre (Recits_Chapitres, Recits_Textes) et ses croquis sur Cloudinary (pas les portraits des PNJ, pas l'image d'un lieu) ; les suivants reprennent les numéros. Les chapitres rangés gardent désormais leurs images.
- **L'illustrateur** : deux figures au plus, des plans rapprochés et dynamiques (une prise de vue au hasard pour le gros plan forcé), tout l'équipement porté ; l'agent reçoit les PNJ de la scène qui ont un portrait, et un PNJ du croquis se cherche aussi hors des « nommés » (PNJ connus, portraits du tour, base). À l'arrivée dans un lieu, son image part avec l'annonce et se pose en double page.
- **Le portrait d'un PNJ nommé** : son nom en grand au-dessus, l'image posée tout en bas ; sur la première page libre, de quelque côté qu'elle soit.
- **Les dés** : vérifiés, le tirage est uniforme (2 000 lancers du vrai `lancerJetPourHeros`, khi² sous le seuil de 0,1 %) ; six lancers de suite à 5 ou moins arrivent une fois sur 4 096.
- corrections_v428.mjs ; v373 (section 6), v422, v418_moteur, v318, v323, v326 suivent.

## v429 — Les précisions de Nico sur la v427

- **Surpuissance** (Nico : « +5 % et augmente le max de 5 %, ou 8 % si surpuissance 100 ») : dès 70 de fatigue, +5 points d'office sur chaque effet à chance du sort, par-dessus son max (60 → 65, 30 → 35) ; dès 100, +8 (60 → 68). Plus de cran supplémentaire à acheter : la Forge reste bornée au max du grimoire, et annonce « effets +5 % (max +5 %) » et « → 65 % avec la surpuissance ». Le relèvement de max à part (v427) est retiré (moteur_effets.js, competences.js, app.js). corrections_v427_surpuissance.mjs suit la règle précisée.
- **Zone** (« la 1re zone toujours gratuite, c'est à partir de la 2e > %, 3 etc. > fixe ») : la 1re case est offerte, la 2e coûte un % du coût de la technique (Zone_Pct_2), la 3e et la 4e un fixe chacune (Zone_Fixe_3, Zone_Fixe_4), chaque case dès la 5e le fixe « 5 et + » (Zone_Fixe_5plus). Quatre réglages dans l'éditeur des effets. corrections_v427_zone.mjs suit.
- **Pugiliste Vargen** (« retire la condition pour les sorts : c'est juste quand il y a un dégât physique, avec mains nues ») : un sort qui ne frappe que par la magie a son +15 % de saignement même armé (chanceSaignementSort) ; une carte qui frappe physiquement le demande à mains nues (chanceSaignementPhysique). Le +15 passe au-delà du max ; le jet reste à 100 au plus. corrections_v427_pugiliste.mjs et corrections_v416_vargen.mjs suivent.
- **Les bonus d'état multiples s'additionnent** (« c'est valable pour tout sur ce jeu ») : un état que la carte pose déjà, plus celui de l'arme ou d'un autre objet, plus le talent : les chances s'ajoutent (plus de « meilleur des deux ») ; la provocation du Protecteur aussi. corrections_v429.mjs le vérifie.

## v430 — Le Groupe habillé d'or, le Narrateur qui reprend, l'illustrateur plus rare

- **La page du Groupe** (grimoire_groupe.js / .css) : sous chaque héros, plus d'ombre noire ; une séparation dorée en SVG (un trait d'or qui s'effile en pointe fine à chaque bout, un losange au milieu) habille le bas de l'image, le nom dessous, plus gros et en doré. « La compagnie » est centrée au-dessus des avatars ; la réputation prend le style du livre (une règle à l'encre de « honnis » à « adulés », un losange doré à sa place, le mot dessous, sur un lavis). Le bouton pour parler à un suiveur passe, discret, dans le coin bas droit de son encart.
- **La discussion privée** : les encarts apparaissent et disparaissent en fondu rapide (0,18 s) ; celui qui ne parle pas s'efface tout à fait ; une nouvelle phrase du PNJ arrive en fondu.
- **iPad** (« quand je swap sur une autre app et que je reviens, tout s'affiche en tout petit ») : au retour au premier plan (visibilitychange, pageshow depuis le cache), la hauteur utile se remesure et un « resize » est relancé trois fois (60 ms, 400 ms, 1,2 s) — le livre, la carte et le combat se reposent à la vraie taille.
- **Le récit** : le nom des PNJ n'est plus souligné en pointillé. Le titre « Sommaire » est plus gros.
- **Le Narrateur coupé** (« ça s'est arrêté en pleine phrase, puis le cerveau est apparu, mais le narrateur n'a pas continué ») : une réponse coupée — le flux qui casse en route, la limite de longueur (finishReason ≠ STOP), un texte sans ponctuation finale — n'est plus gardée telle quelle : le Narrateur la reprend là où elle s'arrête (son texte en tour « model », la consigne de continuer sans répéter), deux fois au plus ; la suite se raccorde (un mot coupé se recolle) et s'écrit dans le livre.
- **Mode DEV** : sous « Lecture terminée », en tout petit et en rouge, « forcer la lecture finie pour tous » marque chaque joueur attendu comme ayant lu.
- **L'illustrateur** (« moments forts seulement ») : plus de croquis forcé après 3 réponses (forcerApres 0) ; l'agent ne dessine qu'un tournant de l'histoire et note sa force de 1 à 10 — 8 au moins pour dessiner.
- **Le petit cerveau du récit** : seulement ce que ressent un PNJ (PNJ → héros, PNJ → PNJ), plus ce que ressent un héros.
- **Un PNJ qui quitte le groupe** (renvoyé, laissé à attendre, parti de lui-même) : un souvenir important et bref — pourquoi, où, depuis quand il voyageait avec eux, et ses un ou deux souvenirs les plus forts de ce temps-là (souvenirDuDepart, groupe.js).
- corrections_v430.mjs : la reprise d'un vrai tour coupé, le raccord, le cerveau, le souvenir du départ, l'illustrateur, le retour sur l'app ; corrections_v418_livre.mjs suit la nouvelle réputation.

## v431 — Les augmentations max, Contre et Absorption, l'Inquisiteur, la portée d'une arme

- **La règle générale** (Nico : « l'augmentation : une simple augmentation de pourcentage dans la limite établie ; l'augmentation max : elle s'additionne à la toute fin, sans prendre en compte la limite ; toutes s'additionnent ; les max ne s'appliquent que sur les effets du même nom associés à un sort ») : chance finale = min(limite, crans + chance offerte) + somme des augmentations max. Augmentations max : la surpuissance (+5 / +8), le Maître des éléments, le Maître illusionniste, le Pugiliste Vargen, le Protecteur — et les états des armes et objets, qui s'ajoutent sur toutes les attaques faites avec eux (en combat seulement). `augmentationsMax` (app.js) les compte pour un effet.
- **La Forge** (« tu ajoutes chaque max à la limite, sauf arme, et tu mets sur l'effet l'augmentation : Peur avec 5 % d'augmentation max, au premier niveau 15 % au lieu de 10, avec à côté (max 65 %) ») : la chance d'un effet comprend les augmentations max du personnage, et « (max …) » dit la limite relevée (le texte du grimoire, ou ajouté s'il n'en parle pas). Plus de « → 65 % avec la surpuissance ». Les armes ne s'affichent pas.
- **Le Pugiliste Vargen** : +10 % max de Saignement (au lieu de +15 %), seulement sur un sort qui fait déjà saigner ; les conditions ne changent pas (mains nues pour une attaque physique, même armé pour un sort magique).
- **Le Protecteur** : niveaux 1 et 5, +5 % max de Provocation chacun (+10 % au niveau 5), seulement sur un sort qui provoque déjà ; une attaque sans Provocation ne provoque plus. La parade (+8 %) reste.
- **Contre et Absorption** : 25 %, puis 40 % au 2e cran (2 crans au plus dans la Forge, chez les monstres aussi) ; plus rien d'annulé — le Contre renvoie sa part des dégâts physiques subis après l'armure, l'Absorption soigne sa part des dégâts magiques subis après la résistance magique. En combat, un second Contre sur la même cible ne se cumule pas (sa part remplace l'autre).
- **L'Inquisiteur** : niveau 1, +1 compétence, la résistance au feu (un Ondari immunisé au Brûlé) et +1 dégât à ses attaques de feu (plus de 10 % de Brûlé offerts : 5 %, comme tous) ; niveau 3, la Combustion instantanée ; niveau 5, l'Aura brûlante — un ennemi Brûlé qui commence son tour à son contact prend 3 dégâts de feu, sans résistance magique, rien s'il résiste au feu (auraBrulanteDebutDeTour, cerveau_combat.js, au début de chaque tour) ; niveau 9, la Terreur ardente (une fois par combat).
- **La portée d'une arme** (« s'applique bien à tous les sorts créés avec pour base l'arme en question ? ») : la portée et l'allonge d'une arme ne servent que les cartes forgées pour son type (une fronde tenue avec une dague n'allonge plus les coups de dague) ; une carte d'avant la Forge garde l'ancienne règle.
- corrections_v431.mjs (la règle, la Forge, Contre et Absorption, la portée) ; inquisiteur.mjs (l'Aura brûlante par le vrai cerveau), hoplite, corrections_v429, v416_vargen, v427_pugiliste, v427_surpuissance, bouclier_absorption_contre, tableaux_nico, moteur_pur, corrections_v267, talents suivent.

## v432 — « S'enfoncer dans la forêt » n'est pas un jet de Force ; le nouveau village ; l'aquarelle du Groupe

- **Le filet des mots** (Nico : « mon personnage parlait de s'enfoncer dans la forêt, qu'il était trop tard ; le jeu m'a fait faire un jet de Force pour “s'enfoncer” ») : « enfoncer / défoncer » ne demande un jet de Force qu'avec ce qu'on enfonce (une porte, un mur, une grille, une barricade…), jamais « s'enfoncer » ni « on s'enfonce dans la forêt » (un déplacement). L'Arbitre IA lit aussi « enfoncer une porte (pas s'enfoncer dans la forêt) ».
- **Le village** : la nouvelle image de Nico (IMG_2275, 1672 × 941 comme l'ancienne : le découpage sur les deux pages ne change pas). Les bancs qui la simulent suivent.
- **La page du Groupe** : une tache d'aquarelle dorée sous « La compagnie » et sous « Réputation ici ».
- corrections_v432.mjs le vérifie.

## v433 — Eraldur, le village des aventuriers ; le Hall de guilde ; le Livre des clans

- **Eraldur** (Nico : « dans le bouton DEV des maps, un bouton pour créer spécialement le village d'Eraldur ; une box pour choisir son emplacement ; un petit village antique sans murs, avec son nom, créé dans la base ; le hub des joueurs ») : dans la popup DEV des cartes régionales, « Placer Eraldur » pose une pastille dorée (6 %, au centre ; on la glisse), « Créer Eraldur » lit le terrain, fait écrire MIA_VILLAGE (un village tranquille où il fait bon vivre, dirigé par la guilde d'Ivalis, toutes les races, sans murs, les aventuriers toujours bien accueillis), dessine le calque (WITHOUT ANY WALLS) et écrit la fiche dans Monde_Lieux (Hub_Aventuriers, Dirige_Par « La guilde d'Ivalis », Peuple_Dominant « Toutes les races », sécurité élevée). Un seul Eraldur : le bouton devient « Déplacer Eraldur » / « Redessiner Eraldur ici » (même identifiant, écrit en fusion, sa description gardée). Son nom reste sur la carte ; en jeu, le toucher ouvre la double page « Le village ».
- **Toujours bien vus à Eraldur** : `Reputation_Min` (5) sur sa fiche, un plancher que lisent la page du Groupe (groupe.js), le MJ et MIA_REPUTATION (ia_master.js).
- **Le Hall de guilde** : sur la double page du village, le bâtiment central se touche ; son nom dessous, sur un petit parchemin déroulé (le style des futurs lieux du village, LIEUX_VILLAGE dans grimoire.js). Il ouvre une double page (grimoire_guilde.js) : « Hall de guilde » en gros titre à droite, à gauche le menu écrit comme le sommaire — Panneau des missions, Salle du conseil, Bureau du patriarche (« En développement », avec leur retour au Hall), Livre des clans. Quittée, la double page sort du livre.
- **Le Livre des clans** remplace les pages Aventuriers : une double page par clan, le sien d'abord ; à gauche ses aventuriers (la case du héros actif, « + Un nouvel aventurier », un toucher ouvre la fiche), à droite la place de la bannière (vide, en pointillé, en attendant l'IA qui la dessinera) et « Clan de X » en gros titre dessous.
- **La page du Groupe** : plus de bouton ⇄ sous l'avatar ; « Les aventuriers › » devient « Les clans › » et ouvre le Livre des clans.
- corrections_v433_eraldur.mjs et corrections_v433_livre.mjs le vérifient.

## v434 — Les clans (la popup, le fanion, la réinitialisation) ; le Hall en vraies doubles pages ; le tableau des missions et ses encarts ; le défilement plus rapide

- **La popup du clan** (grimoire_clans.js, Nico : « chaque joueur qui n'a pas de clan dans la base : à sa prochaine connexion, une popup de création de son clan ») : à la connexion d'un vrai compte (pas le MJ) sans clan, une popup « Fonde ton clan » : le nom du clan, et dessous la description de sa bannière. On peut la fermer : elle revient à la connexion suivante. La base : `Clans/{ID_Joueur}` (Nom_Clan, Description_Banniere, URL_Banniere) — pas dans Joueurs, où les règles Firestore ne laissent écrire que les admins.
- **Le fanion** : validé, l'IA (gpt-image-2) peint un fanion réaliste avec l'emblème décrit, sur fond blanc uni, sans ombre ni texte ; un algorithme retire le fond blanc (seulement le blanc relié aux bords : le blanc brodé de l'emblème reste ; les couleurs sont gardées) et recadre l'image sur le fanion ; elle part sur Cloudinary (dossier Clans). Les clés OpenAI / Cloudinary sont gardées dans chaque navigateur : sans elles, le clan est enregistré et le premier poste qui les a dessine les fanions en attente (un fanion « en cours » depuis moins de 5 minutes n'est pas repris).
- **La page du clan** : le fanion en grand, collé en haut de la page de droite ; dessous « Clan » + le nom donné (sans nom donné : le nom du joueur). À gauche, le titre devient « Membres du clan ».
- **Paramètres → L'atelier → Les clans** : la liste des clans, un bouton « Réinitialiser » chacun (après confirmation : nom, description et fanion effacés de la base, fanion détruit sur Cloudinary ; le joueur refonde son clan à sa prochaine connexion).
- **Le Hall de guilde** : plus de numéros ni de soulignage ; plus aucun bouton retour. Chaque pièce est une nouvelle double page, juste après le Hall : la page tourne pour y aller, et on revient en la tournant en arrière (le Hall, puis le village). Les pages restent 8 s après qu'on les a quittées, puis sortent du livre.
- **Le Panneau des missions** : l'image de Nico étirée sur toute la double page (sans rien couper), sans l'ombre de la pliure.
- **Les encarts du tableau (DEV)** : dans l'onglet « Nouveau » du bouton rouge, « Afficher les encarts », « + Nouvel encart », l'inclinaison au degré près, « Supprimer cet encart » ; sur la double page, un encart se glisse, s'étire par son coin et penche par le rond du haut. Les mêmes pour toutes les parties : `Carte_Livre/Tableau_Missions`. Leur texte viendra plus tard (cachés, ils sont là, invisibles).
- **Le défilement rapide** : 0,07 s la page (0,12 s avant), presque sans pause entre deux.
- corrections_v434.mjs le vérifie ; les bancs v313, v418_livre et v433_livre suivent.

## v435 — « Clan » devant le nom ; le fanion plus long ; le tableau des missions ne déborde plus

- **La popup du clan** (Nico : « quand on tape le clan, mettre Clan … pour faire comprendre qu'il sera affiché comme ça ») : « Clan » est écrit juste devant le champ du nom (exemple : « Clan des Loups d'Argent ») ; tapé quand même, il ne compte pas deux fois.
- **Le fanion** (« fais-le descendre encore un peu plus sur sa page ») : toujours collé en haut de la page, il en prend environ 74 % de la hauteur (67 % avant) ; le nom du clan dessous.
- **Le Panneau des missions** (« il déborde de la page ») : l'image tient dans la double page avec une marge de papier autour (4,5 % de large, 5,5 % de haut), toujours étirée pour la remplir sans rien couper. Les encarts se mesurent désormais en parts de l'image (et non plus de la double page).
- corrections_v434.mjs le vérifie (ses contrôles « v435 »).

## v436 — Le fond du Hall de guilde

- Nico : « cette image en fond dans la page Hall de guilde, de la même manière que les images en fond de race ». La salle du Hall (IMAGE_HALL, grimoire_guilde.js) couvre toute la double page, comme les peuples de la création : à gauche, voilée en dégradé sous le menu (presque effacée au bord, entière vers la pliure) ; à droite, entière, sous le titre.
- corrections_v434.mjs le vérifie (ses contrôles « v436 »).

## v437 — Le tableau des missions sur les deux pages entières

- Nico : « l'image du tableau des missions, ça va toujours pas : mets-la partout dans les deux pages du livre, qu'elle prenne toute la place, quitte à déformer / étirer l'image ; sur le bord, un léger fondu d'opacité, vraiment léger, que sur la bordure de l'image ». Plus de marge (v435) : l'image couvre les deux pages entières, étirée ; sur son seul bord, un fondu d'opacité très léger (de 55 % à plein, sur 1,2 % de la largeur et 2 % de la hauteur).
- Les encarts suivent l'image (en parts de l'image) : ceux posés en v435-v436 se retrouvent un peu plus grands et décalés vers les bords, à replacer.
- corrections_v434.mjs le vérifie (ses contrôles « v437 ») ; V437_TABLEAU=chemin y sert la vraie image pour une capture.

## v438 — La page du Groupe : le nom du groupe en haut ; la réputation en mots clés

- Nico : « enlève le titre Le groupe ; mets le nom du groupe en plus gros et remonte-le en haut » : le titre « Le groupe » est parti ; le nom du groupe prend sa place, tout en haut de la page de gauche, plus gros (7 % de la page), sur le lavis rouge du titre.
- « Sous la barre qui jauge la réputation, simplifier le texte : juste les mots clés, avec une aquarelle grise légère en dessous de chacun, comme des bulles » : plus de « +3 — bien vus (généreux) » ; le mot de la jauge (Honnis, Mal vus, Inconnus ou neutres, Bien vus, Adulés) puis les étiquettes du lieu (trois au plus), chacun sur sa bulle d'aquarelle grise.
- corrections_v418_livre.mjs le vérifie (ses contrôles « v438 »).

## v439 — Le Groupe sans « Quand » ; Adrien admin ; le héros actif dans tous les clans

- **La page du Groupe** (Nico : « enlève la ligne Quand, on s'en fout ») : il ne reste que « Où ».
- **Adrien a les mêmes droits que Nico et Ben** : repris en admin (comptes.js, ANCIENS_JOUEURS ; firestore.rules, ancienValide, la même table). Il valide les demandes d'inscription, corrige les fils invisibles, etc. Les messages disent « Nico, Ben ou Adrien ». ⚠ Son compte existe déjà avec le rôle « joueur » : dans la console Firebase, mettre `Role` à `admin` sur son document `Comptes/{uid}` (les règles interdisent qu'un poste le fasse), puis republier firestore.rules.
- **Le héros actif dans tous les clans** (« pour ces trois-là, qu'ils puissent changer le personnage actif dans les différents clans, même si ce n'est pas le leur ») : dans le Livre des clans, les admins — et les trois anciens joueurs P_01 à P_03, même avant que la base ait donné le rôle à Adrien — ont les cases du héros actif dans chaque clan ; cocher un héros met au repos les autres de son joueur. « + Un nouvel aventurier » reste sur son propre clan.
- corrections_v439.mjs le vérifie ; v259, v418_livre et _comptes_emulateur suivent.

## v440 — Le Hall prêt dès le village ; son titre plus lisible

- Nico : « quand on est sur le village et qu'on clique sur le Hall de guilde, il y a un petit délai avant qu'il affiche l'image du Hall ; quand on est sur le village, charge-la ». Sur la double page du village, la double page du Hall s'écrit d'avance (hors du livre) et sa grande image se charge et se décode (preparerHall, grimoire_guilde.js) : au toucher, elle entre dans le livre déjà affichée. Le Hall n'est plus réécrit à chaque ouverture.
- « Sous le titre Hall de guilde, l'aquarelle un peu plus opaque » : 0,72 (0,46 avant).
- corrections_v434.mjs le vérifie (ses contrôles « v440 »).

## v441 — Le voyage vers Eraldur : le Narrateur et le récit

- Nico : « quand le groupe se déplace à Eraldur (le village), ça ne fait pas fonctionner le narrateur, et plutôt que d'aller sur le récit ça ouvre la page du village ». Un toucher sur Eraldur, sur la carte régionale, menait toujours à la double page « Le village » (v433) — même en route, même quand le groupe n'y était pas : le livre quittait la carte ou le récit. Désormais, il n'ouvre « Le village » que si le groupe est déjà à Eraldur (Lieu_Actuel) et pas en voyage (villages_regionaux.js, dansEraldur ; voyage_groupe.js, voyageGroupeEnCours) ; sinon Eraldur fait comme les autres lieux. En mode voyage, il reste une destination comme une autre : à l'arrivée, le Destin l'annonce, le Narrateur part et chacun passe sur le récit.
- corrections_v441.mjs le vérifie sur un voyage complet (le choix, le vote, la marche, l'arrivée) ; corrections_v433_eraldur.mjs suit.

## v442 — Les missions de guilde (1/3) : le tableau

- **La génération** (missions_guilde.js, MIA_MISSIONS) : la partie chargée, si le tableau de la partie est vide ou a 30 jours en jeu (an × 365 + jour), un poste qui a la clé Gemini écrit les six missions (un verrou de 3 minutes : un seul poste). Les rangs : une A (deux de temps en temps), un peu plus de C que de B, au moins une B (tirerRangs). L'IA reçoit les trois rangs (C : nouveaux aventuriers ; B : aventuriers accomplis ; A : les plus dures), les régions et leur lore, les lieux existants (elle peut y placer une mission ; Eraldur, jamais), le niveau du groupe. Base : Systeme_Parties/{partie}/Guilde/Tableau (Missions ×6, Jour_Absolu) ; renouvelé, le tableau est remplacé.
- **Les encarts** : le rang, un petit séparateur à la plume, le titre, le résumé ; six écritures à la main (Caveat, Dancing Script, Kalam, Homemade Apple, Indie Flower, Satisfy — Google Fonts) ; le texte penche avec l'encart.
- **La feuille** : un toucher sur un encart fait glisser du bas de l'écran une page de parchemin (la texture des pages du livre), son bas caché sous le bord : la région, le lieu, le commanditaire, la mission, l'objectif, le mot du commanditaire (à la première personne, dans l'écriture de l'encart) ; en bas, le sceau rouge « Accepter la mission » (le vote arrive en v443). Un toucher dehors la referme ; le bruit d'une page qu'on attrape.
- corrections_v442.mjs le vérifie.

## v443 — Les missions de guilde (2/3) : le vote, la mission en cours, son plan, son lieu, le Narrateur, les créatures

- **Le vote** (missions_guilde.js) : le sceau « Accepter la mission » ouvre un vote (Systeme_Parties/{partie}.Vote_Mission, les votants du voyage) ; chez les autres, un post-it sur le livre (« X propose une mission », « Voir la mission » — la feuille glisse du bas —, « Refuser ») ; un refus et le vote disparaît ; tous d'accord, la mission est acceptée. Une seule à la fois : le sceau s'éteint (« Une mission est déjà en cours », « un vote est en cours », « en attente des autres joueurs (k/n) »).
- **La mission acceptée** : Mission_En_Cours dans la partie ; sa fiche dans Systeme_Parties/{partie}/Guilde/Mission (la mission, ses votants, ses héros, son lieu et sa place, son plan, son avancement) ; son encart vidé sur le tableau.
- **Le plan** (MIA_PLAN_MISSION, le modèle du Narrateur) : ce que savent les joueurs, la vérité cachée, les étapes (et ce qui les valide), les personnages et leurs secrets, les lieux, les indices, les rencontres, les rebondissements, ce qu'il ne faut jamais révéler, les issues. Préparé par un poste qui a les clés (un verrou de 5 minutes).
- **Le lieu** : un lieu existant est repris ; sinon il naît comme un POI (creerLieuPoi, poi_creation.js : MIA_POI reçoit le nom, le type et la description de la mission, et garde le nom), dans sa région, sur le terrain, loin des autres lieux. Sur sa carte régionale (et ses pages du livre), un « ? » doré (villages_regionaux.js).
- **Le Narrateur** (ia_master.js) : partout, un rappel de la mission (objectif, lieu, étape en cours) ; au lieu de la mission, le plan, pour lui seul. Après chaque tour, MIA_SUIVI_MISSION note les étapes accomplies, les indices et un journal ; quand le récit dit l'objectif accompli (ou la mission perdue), la mission est rangée dans Missions_Terminees (réussie ou échouée, avec ses héros) et n'est plus en cours.
- **Les créatures** (monstres.js, niveauDesCreatures ; app.js, leurs résistances) : au lieu de la mission, le niveau du groupe −2 (Rang C), +0 (B), +2 (A), jamais sous 1 ; ailleurs, le niveau du groupe.
- corrections_v443.mjs le vérifie.

## v444 — Les missions de guilde (3/3) : le marque-page, la double page « Mission en cours », les notes, l'abandon, les missions réussies

- **Le marque-page** (grimoire.js) : un ruban de tissu ambre, brodé d'un parchemin roulé, à droite de celui du récit ; actif en partie, il ouvre la double page « Mission en cours » (grimoire_mission.js), même sans mission (« Aucune mission en cours »).
- **La page de gauche** : ce que le groupe sait de la mission — le rang, le titre, le commanditaire, la région, le lieu, l'objectif, ce qu'on en sait, les indices trouvés et ce qui s'est passé (MIA_SUIVI_MISSION) ; jamais le plan du MJ.
- **La page de droite** : « Nos notes », écrites à même le papier (ni lignes ni cadre), partagées par le groupe (Guilde/Mission.Notes, enregistrées en s'arrêtant d'écrire) ; celles des autres arrivent sans écraser ce qu'on écrit.
- **L'abandon** : « Voter pour abandonner la mission » (Guilde/Mission.Vote_Abandon) ; un « non » efface le vote ; tous d'accord, la mission est rangée « abandonnee » et n'est plus en cours.
- **La fiche** (grimoire_fiches.js) : sur la page de l'avatar, en bas à gauche, en petit, à l'écriture des titres : « Missions réussies : – 1 Rang A… » (les missions terminées réussies où le héros était), ou « aucune pour l'instant ».
- Le « ? » de la carte prend la classe marque-mission-carte (la classe marque-mission est celle du ruban). Le post-it du vote ne ressort plus après un vote fini.
- corrections_v444.mjs le vérifie ; corrections_v443.mjs suit.

## v445 — Le texte des encarts tient en entier ; un vrai sceau de cire

- **Les encarts** (Nico : « l'encart en bas à droite, le texte est tronqué un peu ») : les écritures n'ont pas la même largeur (Homemade Apple, Satisfy… bien plus larges que Caveat) et le résumé était coupé à 5 lignes. Désormais chaque encart rapetisse son texte pas à pas (`--ajuste`, missions_guilde.js, ajusterEncarts) jusqu'à ce que le rang, le titre et tout le résumé y tiennent, en hauteur comme en largeur ; remesuré quand une écriture finit de se charger ; le texte, centré par ses marges, ne déborde plus par le haut.
- **Le sceau** (« refais le dessin du sceau : un sceau de cire réaliste ») : un cachet de cire dessiné en SVG — la cire coulée au bord irrégulier (deux petites coulures), bombée par un éclairage spéculaire, grenue ; le creux du cachet et son biseau ; « ACCEPTER · LA MISSION » en arc et deux épées croisées en relief (ombre et reflet) ; son ombre portée sur la feuille.
- corrections_v442.mjs le vérifie (ses contrôles « v445 »).

## v446 — Le fond des pages des clans ; le nom du clan en or

- Nico : « cette image en fond des pages clans, exactement comme pour les races, en baissant de 10 % l'opacité générale de l'image ; le nom du clan en doré ». L'image (une voûte de pierre ouverte sur la nuit, IMAGE_CLANS, grimoire_fiches.js) couvre la double page de chaque clan, comme les peuples de la création : à gauche voilée en dégradé sous la liste des membres (presque effacée au bord, entière vers la pliure), à droite entière sous le fanion ; toute l'image à 90 % d'opacité (.fond-clan).
- Le nom du clan en or (le dégradé doré et l'ombre du nom du héros sur sa fiche) ; sur ce fond sombre, le fleuron sous le nom et la place vide du fanion passent aussi à l'or.
- corrections_v434.mjs le vérifie (ses contrôles « v446 ») ; V446_IMAGE=chemin y sert la vraie image pour une capture.

## v447 — Le Groupe sans « La compagnie » ; le fanion sur fond magenta

- **La page du Groupe** (Nico : « vire le titre La compagnie ») : les héros suivent directement la réputation.
- **Le fanion des clans** (« que l'image se fasse sur fond magenta fluo et que l'algo vire toute cette couleur, comme pour les personnages ») : MIA peint le fanion sur un fond magenta fluo uni (#FF00FF), sans reflet magenta sur le tissu ; le détourage est celui des personnages (app.js, detourerFondMagenta), puis le fanion est recadré (grimoire_clans.js, detourerFanion). Le blanc du tissu et des emblèmes ne risque plus d'être pris pour le fond.
- corrections_v434.mjs (ses contrôles « v447 »), v418_livre et v432 le vérifient.

## v448 — Les missions réussies sous les blessures ; forcer le vote d'une mission (DEV)

- **La fiche** (Nico : « mettre les missions réussies en dessous de l'encart Blessures, à droite, centrées, en noir ») : « Missions réussies : – 1 Rang A… » quitte la page de l'avatar pour la page de droite, sous l'encart Blessures, centré, à l'encre noire (l'écriture des titres).
- **Forcer le vote** (« en mode DEV, un bouton pour forcer le vote de mission sur le parchemin ») : en DEV, la feuille d'une mission porte « Forcer le vote (DEV) » ; un toucher et tous les votants disent oui, la mission est acceptée (voterMission, options.forcer — refusé hors DEV).
- corrections_v444.mjs le vérifie (ses contrôles « v448 »).

## v449 — Une ombre sous le fanion des clans ; le logo du marque-page mission plus petit

- **Le fanion** (Nico : « sous l'image des bannières de clans, un effet d'ombrage sympa ») : le fanion décolle de la page. Son ombre portée tombe en bas à droite, une flaque d'ombre ovale s'étale sous sa pointe et une lueur dorée le détache du fond sombre (grimoire_fiches.css, .cadre-banniere-clan).
- **Le marque-page mission** (« réduis un peu la taille du logo ») : le parchemin brodé occupe 72 % de la largeur du ruban (88 % avant), toujours centré (grimoire.css).
- corrections_v434.mjs et corrections_v444.mjs le vérifient (leurs contrôles « v449 »).

## v450 — Les post-its tiennent à l'écran sur PC ; le fanion sans halo ; l'abandon, la marque de mission, l'image d'un POI

- **Les post-its sur PC** (Nico : « sur PC le post-it qui demande d'accepter la mission sort complètement du livre, hors écran en haut, pareil pour celui des voyages — quitte à réduire un peu la taille du livre ») : le livre garde 260 unités de place au-dessus de lui (175 avant). Sur un écran large, il perd donc un peu de taille ; sur iPad, rien ne change. Les post-its (vote de mission, voyage) ne montent jamais plus haut que la place qui reste (--place-haut, grimoire.js) : ils descendent un peu sur les pages plutôt que de sortir de l'écran.
- **Le fanion des clans** (« enlève le halo doré, garde juste l'ombre portée ») : ni liseré doré, ni lueur derrière ; restent l'ombre portée et la flaque d'ombre sous la pointe.
- **L'abandon d'une mission** (« dans le même design que le reste du livre ») : « Voter pour abandonner la mission », « J'accepte » et « Non, on continue » deviennent des boutons du livre, avec un cadre à la plume et un lavis d'aquarelle (grimoire_mission.js, boutonLivre).
- **Le « ? » du lieu de mission** (« dans le même style que le point d'exclamation des POI, et ne le fais pas bouger ») : le signe seul, en Cinzel, l'or en dégradé, cerné de brun, avec l'ombre et la lueur du « ! » ; plus de rond derrière, plus de battement (villages_regionaux.js).
- **L'image d'un POI dans le récit** (« je suis allé voir un POI et ça ne m'a pas mis l'image du lieu dans le RP ») : le lieu naît à peine quand le groupe y arrive, et son image se fait encore. Dès qu'elle est prête, elle rejoint le message d'arrivée du Destin, et le livre la pose en double page, comme à l'arrivée dans un lieu (voyage_groupe.js, illustrerArriveePoi).
- corrections_v281, v434, v443 et v444 le vérifient (leurs contrôles « v450 »).

## v451 — Une mission qui prend son temps ; un personnage seul dessiné seul ; le récit remplit la page avant un portrait

- **Le rythme des missions** (Nico : « le narrateur fait avancer trop vite le déroulé de la mission ; en secret il y a un traître et en deux tours on sait qui c'est, pas de suspens ») : le Narrateur ne reçoit plus tout le plan d'un coup (missions_guilde.js, contexteMissionMJ).
  - Il voit seulement l'étape en cours ; les suivantes lui restent cachées.
  - Les personnages lui arrivent sans leurs secrets. La vérité cachée, les secrets et les issues lui viennent seulement à la dernière étape ; avant, la consigne est de ne désigner aucun coupable et de semer seulement des détails ambigus.
  - Un rythme est imposé : au moins 2, 3 ou 4 passages par étape (rang C, B, A), un indice au plus par passage et seulement si les héros cherchent, une révélation à la fois.
  - MIA_SUIVI_MISSION tient le même rythme : une étape au plus par tour, jamais avant le minimum, et « réussie » seulement quand toutes les étapes sont faites (Avancement.Tours_Etape).
  - Le rythme est dans le contexte de la mission plutôt que dans le cerveau du Narrateur : celui de la base (INST_10895) remplace le cerveau par défaut, et le contexte, lui, part à chaque tour quel que soit le cerveau.
- **Un personnage seul** (« un homme parti seul faire des signaux avec une lampe à huile ; l'IA a mis mon personnage à côté ») : l'agent apprend que deux figures sont un maximum, pas un objectif. Un « personnage » se dessine seul : sa figure, et un héros seulement si la phrase du moment le nomme (illustrations_recit.js, acteursDuCroquis).
- **La page avant un portrait** (« un peu d'écriture en haut de page, beaucoup d'espace libre ; de l'autre côté l'avatar d'un PNJ ; le récit a continué après la photo ») : un portrait qui ne peut pas aller en face attend la prochaine page libre, et le texte finit de remplir sa page (grimoire_recit.js, paginer).
- corrections_v443 et v428 le vérifient (leurs contrôles « v451 »).

## v452 — Des missions normales ou difficiles (plus de rangs) ; plus d'indices sur la page de mission

- **La difficulté** (Nico : « on enlève les Rang A, B et C. Sur le panneau, des missions normales ou difficiles (deux au plus). Les niveaux des monstres par rapport au groupe : normale −1 / 0 / +1, difficile +2 / +3 / +4, tirés au hasard pour chaque mission ; les joueurs ne sauront pas le degré de difficulté. Pour les difficiles, le sceau en petit sous le texte, sur le panneau et sur la feuille ») : missions_guilde.js (DIFFICULTES, DECALAGES, tirerDifficultes, tirerDecalage).
  - Chaque mission porte une Difficulte et un Decalage caché ; le panneau compte de 0 à 2 difficiles, au hasard.
  - Une mission difficile montre le sceau au dragon (IMAGE_SCEAU_DIFFICILE) sous son texte : dans son encart, sur sa feuille et sur la page « Mission en cours ».
  - La fiche affiche « Missions réussies : – 3 normales – 1 difficile ».
  - Le rythme du Narrateur : 3 passages par étape pour une normale, 4 pour une difficile.
  - L'existant : un panneau aux rangs d'avant se refait tout seul (aRenouveler). Une mission d'avant (en cours ou terminée) se lit ainsi : C normale, B et A difficiles, avec un décalage tiré de son identifiant (decalageDe), toujours le même.
- **Les indices** (« vire les indices et leurs créations dans la page de mission en cours ») : plus de liste sur la page, et MIA_SUIVI_MISSION ne les relève plus. Le Narrateur garde ceux de son plan, pour lui seul.
- corrections_v442, v443 et v444 le vérifient (leurs contrôles « v452 »).

## v453 — La mise à terre d'un ennemi se joue même quand sa chute vient tard

- **La chute KO** (Nico : « l'animation à terre KO ne s'est pas faite sur un token ennemi ; le texte « À terre ! », lui, est apparu ») : le pion abattu n'était gardé que 6 s après le coup qui l'abat. Si sa chute venait plus tard (une longue attaque, d'autres effets entre les deux), il était déjà effacé : la mise à terre, sans pion, laissait la place au seul mot.
  - Le pion est maintenant gardé jusqu'à sa chute, 20 s au plus (DUREE_PION_RETENU).
  - Déjà effacé, il revient le temps de tomber (animations_jeu.js, animerReactionCombat).
- animations_en_jeu_4.mjs le vérifie (ses contrôles « v453 »).

## v454 — Après un voyage, le Narrateur reprend le fil du récit d'avant

- **La continuité** (Nico : « quand on fait un déplacement de groupe et que l'IA marque le RP, qu'elle prenne en compte les derniers messages du RP d'avant pour faire la continuité ») : au départ d'un voyage, le chat était archivé puis vidé. À l'arrivée, le Narrateur repartait sans rien, car le résumé de MIA_CHRONIQUE n'était relu par personne.
  - La fin du récit (ses 10 dernières lignes, telles que le livre les raconte, et ce résumé) se garde maintenant dans la partie (Systeme_Parties/{id}.Recit_Precedent, ia_master.js, recitPrecedentDepuis).
  - Le Narrateur la relit, avec une consigne de continuité, tant que le nouveau récit a moins de 4 passages (contexteRecitPrecedent).
  - Les jours de marche sans un mot des joueurs ne l'effacent pas : seul un vrai archivage la remplace.
- corrections_v276.mjs le vérifie (ses contrôles « v454 »).

## v455 — La création des PNJ : leur race bien dessinée, leur tenue tirée comme celles des héros

- **Les races** (Nico : « pour la création des PNJ, s'assurer qu'il gère bien les races dans le design envoyé à l'IA ») :
  - L'IA qui crée un PNJ (MIA_CASTING, MIA_PNJ) lit les races du Grimoire avec leur allure (Descriptif_Physique), pour que le physique qu'elle écrit la respecte.
  - Le dessinateur reçoit toujours l'espèce, Humain compris, et son anatomie.
  - La race se retrouve sans accents ni casse, au singulier comme au pluriel (raceDuGrimoire ; avant, un nom « contenu » dans un autre suffisait). Celle d'un PNJ peint par l'illustrateur du récit est ramenée à celle du Grimoire.
- **Les tenues** (« le même algo pour le skin des fringues que les personnages, pour la variété : que l'IA choisisse dans la liste des choses faisables ») : variations_tenues.js (tenuesProposeesPNJ, choisirTenuePNJ).
  - L'IA reçoit six tenues tirées dans les listes des héros (deux par type d'armure, pas les plus récentes) et recopie celle qui va au métier du PNJ.
  - La palette se tire comme pour les héros. La tenue se garde sur la fiche (Tenue) et part au dessinateur, imposée.
  - Sans choix de l'IA (l'illustrateur du récit), une des tenues proposées est tirée au hasard.
- corrections_v408.mjs le vérifie (ses contrôles « v455 »).

## v456 — Le récit : le Narrateur appelé par tous, des PNJ qui répondent, des tentatives ; fils invisibles, pions, croquis

- **Le Narrateur appelé par tous** (Nico : « il faut que les joueurs aient tous cliqué sur le Narrateur pour l'envoyer ; dès qu'un premier joueur a cliqué, le marque-page tremble de temps en temps pour rappeler aux autres de cliquer ») : les appels se rangent sur la partie (Appel_Narrateur). Seuls comptent ceux d'après la dernière page du Narrateur. Le poste du dernier appelant le lance. Chez les autres, le post-it tremble (rappel-narrateur) avec le compte (1/2…) ; en mode DEV, un second toucher l'envoie.
- **La plume du RP joueur** (« envoyer les caractères des PNJ ; il les fait répondre du tac au tac, sans faire un roman ; ça ne fait pas avancer l'histoire ; une action à jet devient « je vois X tenter de… » ») :
  - elle reçoit les PNJ du lieu (caractère, humeur, façon de parler) et les six dernières lignes du livre ;
  - un PNJ interpellé répond en une ou deux répliques ;
  - une action incertaine reste une tentative, et l'histoire n'avance pas (grimoire_recit.js, PROMPT_NARRATEUR_LITE, pnjsDeLaScene).
- **Les fils invisibles** (« l'évolution des affinités aussi sur les récits des joueurs ») : MIA_SOCIAL reçoit tout le RP des joueurs depuis la dernière page du Narrateur, pas les quatre dernières lignes. Les paroles comptent, une tentative non résolue non (ia_master.js, social.js).
- **L'encart d'écriture** (« disponible qu'une fois le texte du joueur précédent totalement écrit ») : tant que la plume écrit le texte d'un joueur, le papier reste gris et fermé (texteDeJoueurEnEcriture).
- **Les pions ennemis** (« un ennemi a pris le même token qu'un PNJ qui a un avatar ») : le visuel d'un PNJ nommé n'est jamais prêté ; un PNJ nommé a toujours le sien (combat_rp.js, habiller). Vérifié par ailleurs : la description des pions suit l'Antiquité et l'apparence des peuples (consignes, descriptionDuPion, prompt du pion).
- **Les croquis** (« un nouveau PNJ avec son image : pas d'image de scène ») : un portrait posé ou peint à ce tour empêche le croquis, même forcé (illustrations_recit.js).
- **Les dés** (« quand c'est facile je fais de gros scores, quand c'est difficile de faibles ») : vérifié, sans changement. Le d20 est tiré au hasard (Math.random) avant tout et sans connaître la difficulté, que seul le Narrateur compare au total.
- corrections_v276, v300, v307, v314, v327, v346 et v387 le vérifient (leurs contrôles « v456 »).

## v457 — Du RP partout : la quête accomplie scellée, les ennemis qui parlent, les suiveurs qui interpellent

- **La quête accomplie** (Nico : « quand une mission est validée, dessine à la suite du texte un sceau rouge marqué Quête accomplie ; si les joueurs cliquent dessus, ça ouvre la page mission avec la mission et les notes, sans pouvoir écrire ; dessus, en travers, un parchemin par-dessus le livre sur les deux pages avec les récompenses (pour l'instant vide) ; tout disparaît quand ils choisissent une autre mission ») :
  - réussie, la partie garde Mission_Accomplie { Id, Titre, Le, Message } (missions_guilde.js, terminerMission ; la narration qui l'a dite vient de ia_master.js) ;
  - le récit pose un cachet de cire rouge « QUÊTE · ACCOMPLIE » juste après cette narration (grimoire_recit.js, htmlSceauQuete ; le dessin du sceau d'acceptation, sceauCire) ;
  - un toucher ouvre la double page de la mission en lecture : son sceau en haut à droite, plus de vote d'abandon, les notes en lecture seule (grimoire_mission.js) ;
  - le parchemin « Récompenses » se pose en travers du livre tant que cette double page est ouverte ;
  - une nouvelle mission acceptée efface Mission_Accomplie : le sceau et la page en lecture s'en vont.
- **Les ennemis qui parlent** (« en combat RP, que les PNJ ennemis lancent de temps en temps une phrase : au début de leur tour, une chance sur quatre, selon leur caractère et la situation ; l'écran noir comme le dialogue privé, l'avatar et la phrase ; un clic n'importe où ferme et le combat continue ; pareil quand un joueur tombe KO ») :
  - pendant la préparation, une IA écrit les répliques de chaque PNJ nommé affronté, selon son caractère, son humeur et sa façon de parler : début de tour, blessé, dernier debout, héros à terre (combat_rp.js, Combat_RP.Repliques) ;
  - le pont du combat les joue après le début d'un tour et après une chute (pont_combat.js, `replique` ; regime_cerveau.js) ;
  - le tirage est le même sur chaque poste (le combat, la manche, le combattant) : une fois sur quatre au tour d'un PNJ nommé, toujours à la chute d'un héros (un PNJ nommé encore debout, son nom dans la phrase) ;
  - la fenêtre reprend le noir et l'encart du dialogue privé ; le combat attend le clic (25 s au plus).
- **Les suiveurs qui interpellent** (« en voyage, 30 % de chance qu'au lieu d'un POI, un des PNJ qui nous suivent ouvre pour tous la fenêtre de dialogue et parle à l'un des joueurs : NOM DU HÉROS, … ; ce joueur répond, les autres lisent ; au tour du PNJ, le RP du joueur est placé en bas ») :
  - avec au moins un suiveur, 30 % des POI deviennent une halte sur la route (voyage_groupe.js, Poi_Prevu.Dialogue, Etat « dialogue ») ;
  - un suiveur tiré au hasard engage la conversation avec un héros d'un joueur présent, par son prénom (discussion_privee.js, ouvrirSurLaRoute ; MIA_PAROLE sait qu'il parle devant la compagnie) ;
  - la discussion vit sur la partie (Discussion_Route) : tout le monde voit la fenêtre ; seul ce joueur a l'encart pour écrire ; au tour du PNJ, la phrase du héros est en bas, chez tous ;
  - finie (le joueur quitte, le PNJ part, ou les autres après trois minutes de silence), elle est rangée et lue par MIA_SOCIAL (devant témoins), et la marche reprend d'où elle s'était arrêtée ;
  - une halte restée sans discussion fait reprendre la route au bout d'une minute.
- corrections_v457.mjs (nouveau) le vérifie, avec corrections_v444 et v314 (leurs contrôles « v457 ») et v443 (le suivi reçoit la narration).

## v458 — Après une mission accomplie, le Narrateur laisse respirer

- Nico : « quand une mission vient d'être accomplie, dis au Narrateur en off de ne pas enchaîner de suite sur un truc intéressant, un combat ou une action nouvelle : laisser les joueurs respirer un peu ».
- Les trois passages du Narrateur qui suivent la réussite reçoivent une consigne en off (missions_guilde.js, contexteRepit, lu par contexteMissionMJ) :
  - pas de nouvel événement marquant, de combat, de menace, de révélation ni d'action nouvelle ;
  - raconter le calme qui suit (fatigue, soulagement, remerciements, blessures pansées) ;
  - un nouvel enjeu seulement si les joueurs le provoquent.
- Le compte se garde sur la mission accomplie (Mission_Accomplie.Repit) : suivreApresMJ l'avance à chaque passage, sauf celui qui a dit la réussite.
- corrections_v444.mjs le vérifie (ses contrôles « v458 »).

## v459 — Le répit s'achève aussi en route ; les ennemis ne nomment plus les héros

- **Le répit après une mission** (Nico : « trois passages de Narrateur c'est bien, ou quand le groupe se déplace ») : la consigne en off s'arrête dès que le groupe se met en route (un voyage en marche, ou un voyage fini depuis la réussite). Un simple vote de voyage ne compte pas (missions_guilde.js, contexteRepit).
- **Les répliques de combat** (« quand un ennemi lance une phrase quand un joueur est tombé KO, ne lui fais pas dire son nom : ce n'est pas dit que le personnage connaisse le nom du héros ») :
  - les répliques « héros à terre » ne le nomment plus ;
  - plus généralement, l'IA n'emploie jamais le nom d'un héros dans les répliques : elle les interpelle autrement (« toi », « le nain »…) (combat_rp.js, PROMPT_REPLIQUES) ;
  - une réplique écrite avant, avec la marque {heros}, la perd.
- corrections_v457 et v444 le vérifient (leurs contrôles « v459 »).

## v460 — L'a priori des PNJ envers les héros

- Nico : « à la création des PNJ, selon leur background, la situation ou au hasard, certains ont plus d'affinité pour les héros de base ; d'autres sont juste sympathiques ». Les quatre points proposés, validés :
  1. **L'IA donne l'a priori** : MIA_CASTING et MIA_PNJ (ia_master.js), et MIA_AME pour un PNJ né sans âme (social.js), donnent sa disposition envers les héros (mefiant, reserve, neutre, bienveillant, chaleureux) d'après son background, son métier et la scène, avec sa raison en une phrase.
  2. **Une part de hasard** à la naissance (social_pur.js, tirerDisposition) :
     - 18 % sympathiques de nature : au moins bienveillants, un cran de plus s'ils l'étaient déjà ;
     - 7 % avec un mauvais a priori sans raison : un cran de moins.
     - Gardé sur son âme : disposition { niveau, base, nature, raison }.
  3. **De vrais points de départ** dans sa première impression (premiereImpression, BONUS_DISPOSITION), en plus de la réputation et de la sociabilité :
     - chaleureux : +25 confiance, +20 attachement, +10 respect ;
     - bienveillant : +12 / +8 / +5 ;
     - réservé : −10 confiance, −5 attachement ;
     - méfiant : −25 confiance, −10 attachement, −5 respect, +5 crainte.
  4. **Son empathie compte aussi** : ±5 de confiance, ±2,5 d'attachement.
- Les PNJ nés avant gardent une disposition neutre.
- social_pur.mjs et corrections_v457.mjs le vérifient (leurs contrôles « v460 »). corrections_v415 compte la rancune depuis la première impression, qui n'est plus forcément nulle.

## v461 — Les pions ennemis : un PNJ nommé n'est qu'une créature ; pas de race d'un autre univers

- **Le pion copié** (Nico : « un PNJ nommé, qui a un avatar, s'est fait copier l'image de son token pour un ennemi random ») :
  - La cause : l'IA d'habillage rattachait parfois une seconde créature au même PNJ (« Garde de Doros », pnj : « Doros »). Elle prenait sa clé de visuel, donc son pion, et passait même pour lui. La v456 empêchait seulement le prêt du visuel d'un PNJ quand la place manquait.
  - Maintenant, un PNJ nommé n'est qu'UNE créature : la première qui le nomme. La clé de visuel que l'IA lui avait donnée, et sa description, ne servent à personne d'autre (combat_rp.js, habiller).
  - La consigne de l'IA le dit aussi : ses gardes et ses bêtes ont « pnj » vide et un autre visuel.
- **L'orc** (« un token a l'image d'un orc alors que cette race n'existe pas dans mon JdR ») :
  - La cause : une description qui nommait « un orque » gardait ce mot jusqu'au dessinateur, le peuple restant vide ; l'interdiction en anglais ne suffisait pas.
  - Maintenant, toute race d'un autre univers absente du Grimoire des Races (orque, gobelin, troll, ogre, kobold, gnome, halfelin, drow, elfe, nain…) est remplacée par le peuple du visuel, ou à défaut l'Humain du monde. Ses traits typiques (peau verte, défenses, crocs, oreilles pointues) s'effacent (sansRacesEtrangeres).
  - Une race qui est au Grimoire garde son nom.
  - La consigne de l'IA le dit aussi.
- corrections_v327.mjs le vérifie (ses contrôles « v461 »).

## v462 — Les PNJ connus ne sont plus recréés (Maël et Thalia après la mission)

- Nico : « j'ai fini une mission avec Maël et Thalia, leurs avatars créés ; le récit continue avec eux, et l'IA me crée deux nouveaux PNJ avec les mêmes noms. Il n'est pas censé lire dans la BDD si leurs noms existent ? »
- **Les causes :**
  - La liste des PNJ de la partie (ia_master.js, pnjExistant) n'était lue qu'une fois par poste. Ceux nés après (sur un autre poste, ou par l'illustrateur du récit) n'y étaient pas.
  - La recherche de secours voulait le nom exact : « Mael » ne trouve pas « Maël », ni « Thalia » « Thalia la Tisseuse ».
  - Leurs fiches restaient au lieu de la mission : le Narrateur ne les avait pas parmi les présents, et les croyait nouveaux.
- **Les corrections :**
  - Un nom introuvable relit la liste de la partie (au plus toutes les 5 s) et la compare avec la tolérance des noms : accents, prénom, cœur du nom.
  - Un PNJ connu que le récit fait revenir rejoint la scène : sa fiche prend le lieu du groupe (ramenerDansLaScene, pour MIA_PNJ et MIA_CASTING). MIA_DEPLACEMENT le cherche avec la même tolérance.
  - L'illustrateur pose la fiche qu'il crée dans le lieu du groupe, et elle est aussitôt connue (illustrations_recit.js).
- corrections_v330.mjs le vérifie (ses contrôles « v462 »).

## v463 — Copier le texte d'un chapitre (sommaire, mode DEV)

- Nico : « dans le sommaire des chapitres, quand on appuie sur la roue crantée rouge, fais aussi apparaître un petit bouton pour copier dans le presse-papier tout le texte du chapitre, lancers de dés et fils invisibles compris, au bon endroit dans le récit ».
- La roue ouverte, chaque chapitre a son petit bouton « copier », le chapitre en cours compris (grimoire_recit.js, copierLeChapitre, texteDuChapitre). Le bouton devient vert un instant.
- Ce qui est copié :
  - le titre, puis les paragraphes dans l'ordre du livre, sans balises ;
  - les jets de dés au début de l'action du joueur (« [🎲 Jet de Charisme : 17 +2 = 19] … ») ;
  - les fils invisibles après le paragraphe qu'ils ont fait bouger (« [🧠 Fils invisibles : Varos → Kaya : confiance −7] ») ;
  - le sceau d'une quête accomplie.
- corrections_v428.mjs le vérifie (ses contrôles « v463 »).

## v464 — Supprimer un PNJ totalement (fils invisibles, mode DEV)

- Nico : « dans la page des fils invisibles d'un PNJ, la possibilité de le supprimer totalement : ses images, et son existence de la base de données ».
- En mode DEV, au bas de la fiche d'un PNJ (jamais d'un héros), un bouton « Supprimer ce PNJ ». Après confirmation, c'est sans retour (grimoire_liens.js ; social.js, supprimerPnj).
- Ce qui est effacé :
  - sa fiche (Monde_PNJ) ;
  - son âme, ses liens dans les deux sens, ses souvenirs ;
  - sa place dans la compagnie (Suiveurs) ;
  - toutes ses images sur Cloudinary (son portrait, son pion…).
- Il sort aussi de la liste des PNJ que garde le Narrateur, et la page se redessine sans lui.
- Un PNJ d'une autre partie n'est jamais touché.
- corrections_v425.mjs le vérifie (ses contrôles « v464 »).

## v465 — Les ennemis posent plus souvent leur persistance de terrain

- Nico : « fais en sorte que les ennemis utilisent un peu plus les persistances de terrain : je n'ai pas vu une seule fois un ennemi l'utiliser. J'ai changé l'équilibrage dans Effets de combat, base-toi dessus. »
- **Son prix, celui des Effets de combat** : la forge des ennemis ne comptait que le coût fixe de la Persistance terrain (Cout_PT). Désormais, comme la Forge des héros, un coût réglé « en % » s'applique à toute la carte (monstres_competences.js, coutPCChantier, pourcentPersistance).
- **Plus de créatures en ont une** : le combattant (DPS CAC) et le tireur (DPS DISTANCE) ont une carte de terrain à la place de leur seconde frappe ; avant, seuls les mages en avaient.
- **Elle tient dans sa carte** :
  - elle va dans une des trois tranches les plus chères (50 % de la fatigue et plus) ;
  - elle est posée avant la zone, qui se taille dans ce qui reste ; avant, la zone prenait toute la place et la persistance sautait ;
  - sans zone possible, elle s'en va (pas de terrain sans emprise).
- **Elle est jouée** (monstres_ia.js, choisirCarteMonstre) : une carte de terrain gagne un coup de pouce (+9, +4 si au moins deux héros sont à deux cases l'un de l'autre), tant que la créature n'a pas déjà son terrain au sol.
- corrections_v457.mjs le vérifie (ses contrôles « v465 »).

## v466 — Forge : 2e surpuissance à 95, zone sans % sur la persistance, dégâts de la persistance arrondis et surpuissants

- **La 2e surpuissance dès 95 de fatigue** (Nico : « mets le cap à 95 à la place de 100 pour avoir le bonus ×1,35 ») :
  - un seul palier change (app.js, PALIERS_SURPUISSANCE) : ×1,35 et +8 aux effets dès 95 ;
  - la Forge, la carte et le combat le lisent tous.
- **La 2e case de zone** (« le pourcentage qui s'applique au coût du sort : ne l'applique pas sur la persistance ») : le % se compte sur le reste de l'action, sans le coût de la Persistance terrain. C'est le cas dans la Forge des héros (competences.js, coutDUneAction) comme dans celle des ennemis (monstres_competences.js).
- **Les dégâts de la persistance** :
  - « afficher les dégâts réels arrondis à l'entier le plus proche » : (7 au lancement), plus 6,6 ;
  - « avec une surpuissance, l'appliquer aux 2 valeurs et l'afficher en dessous de la surpuissance » : sous « → 108 de dégâts avec la surpuissance », la ligne « → avec la surpuissance : 43 au lancement · 65 dans la zone », dans les deux couleurs (partsPersistance).
  - Le calcul suit le combat : la valeur surpuissante arrondie, puis les parts.
- corrections_v427_persistance (son « 4 bis ») et v427_surpuissance le vérifient.

## v467 — Contre et Absorption durent 2 tours

- Nico : « pour Absorption et Contre, modifier le descriptif de l'effet et préciser qu'il dure 2 tours. Vérifie également que ce soit bien le cas en vrai. »
- **En vrai, ce n'était pas le cas** : posés avec une durée de 1, ils tombaient à la fin de la manche où on les lançait.
- Ils sont maintenant posés pour 2 manches (moteur_effets.js, DUREE_CONTRE_ABSORPTION ; réglage dans app.js). Ils restent après la 1re fin de manche, jouent encore pendant la 2e (le Contre renvoie sa part), et tombent à la fin de la 2e.
- **Le descriptif** finit par « Dure 2 tours. » dans la Forge (competences.js, formatterTexteEffet) et sur l'état posé en combat.
- bouclier_absorption_contre.mjs le vérifie (son « 5 bis »), avec le vrai décompte des états du cerveau (vieillirLesEtats).

## v468 — Contre et Absorption ne se mettent plus en zone

- Nico : « sur Contre et Absorption, retirer le fait de pouvoir les mettre sur une zone ».
- Dans la Forge (competences.js, etatSousEffet), dans les deux sens :
  - une action qui porte Contre ou Absorption (socle ou sous-effet) a la Zone grisée ;
  - une action déjà en Zone n'accepte ni l'un ni l'autre.
- Le reste ne change pas : un soin en Zone, un soin avec Absorption.
- LIA (lia_forge.js) passe par la même règle, et sa consigne le dit. La forge des ennemis aussi (monstres_competences.js, effetAutorise).
- corrections_v431.mjs le vérifie (son « 3 bis »).

## v469 — Forge : surpuissance et persistance, un affichage plus court

- Nico : « s'il y a une surpuissance avec persistance, n'affiche pas les valeurs avant surpuissance de lancement et de zone, ni le total de dégâts autre que persistance. Mets juste une ligne avec les dégâts de création de la technique et la surpuissance avec le multiplicateur, puis sur une même ligne les dégâts au lancement et dans la zone (calculés avec la surpuissance). »
- Sous l'attaque (competences.js, texteValeurSurpuissante, texteDegatsPersistance) :
  - « 80 de dégâts à la création · surpuissance ×1,35 » ;
  - puis « 43 au lancement · 65 dans la zone », dans les deux couleurs.
- Plus de « (32 au lancement) (48 dans la zone) », ni de « → 108 de dégâts avec la surpuissance » sur une carte à persistance. Sans persistance, ou sans surpuissance, rien ne change.
- corrections_v427_persistance.mjs le vérifie (ses contrôles « v469 »).

## v470 — Le Géomancien : +5 de fatigue maximum au niveau 1

- Nico : « pour le Géomancien, rajoute au niveau 1 : +5 de fatigue, en plus des autres effets de classe ».
- Son palier du niveau 1 porte fatigueMax: 5 (app.js, ATOUTS_CLASSES), à côté de la 5e case de zone offerte et des +10 d'initiative sur ses zones.
- Le bonus s'additionne à celui de la race (un Humain Géomancien : +15). Il est lu par fatigueMaxCombattant : la jauge, le cap de la Forge et le combat (105 au lieu de 100).
- Sa fiche de classe le dit (classes.js : « +5 de fatigue maximum »).
- geomancien.mjs le vérifie (son « 1 ter »).

## v471 — Forge : plus de ligne « dégâts à la création » avec surpuissance et persistance

- Nico : « retire la ligne "tant de dégâts à la création" quand il y a surpuissance et persistance ».
- Sous l'attaque, il ne reste que « 43 au lancement · 65 dans la zone » (competences.js, texteValeurSurpuissante). La surpuissance de la carte se lit toujours dans son bandeau (« 💥 Surpuissance ×1,35 … »).
- corrections_v427_persistance.mjs le vérifie (ses contrôles « v471 »).

## v472 — L'encart de la carte : les dégâts au lancement et dans la zone

- Nico : « dans l'encart, l'affichage : mets les dégâts au lancement et dans la zone, pas la surpuissance classique ».
- Sur une carte à Persistance terrain, l'attaque de l'encart (combat.js, ligneEffetsCarte : combat, carte du livre, aperçus) n'affiche plus « 108 Surpuissance ». Elle dit « 43 au lancement · 65 dans la zone » : surpuissance (ou triche des créatures) déjà comptée, arrondi, en deux couleurs.
- La zone ne reprend que la première attaque de la carte, comme au combat.
- Sans persistance, rien ne change.
- corrections_v427_persistance.mjs le vérifie (son « 4 ter »).

## v473 — Sous la Peur, une zone persistante ne frappe qu'une fois

- Nico : « fais une exception lorsqu'un ennemi a peur et traverse une zone persistante : il ne prend les dégâts de la zone qu'une seule fois ». (Et : « laisse la surpuissance à ×1,35 » : inchangée.)
- Avant, la fuite (jusqu'à 4 pas) subissait la même nappe à chaque case franchie.
- Maintenant, pendant une fuite (mouvement_pur.js, resoudrePeur), une zone déjà subie ne refrappe plus. Deux nappes différentes comptent chacune une fois.
- La même fuite sert à la Confusion : elle suit la même règle.
- Une marche ordinaire, elle, subit toujours la zone à chaque case (« s'il continue, ça continue »).
- zones_cerveau.mjs le vérifie (son contrôle « v473 »).

## v474 — L'encart d'une technique à persistance ; les 5 % de l'élément, une augmentation max

- **L'encart avec le résumé de la technique** (Nico : « pour une technique avec persistance, affiche juste les dégâts finaux au lancement et dans la zone ») : sur une carte à persistance, l'encart (combat.js, ligneEffetsCarte ; la carte du livre, grimoire_fiches.js) n'écrit que « 43 au lancement · 65 dans la zone ». Disparaissent :
  - la ligne de l'effet Persistance ;
  - le détail en % sous l'attaque ;
  - la note « Surpuissance » sous la carte.
- **Les 5 % de l'élément** (« les 5 % d'effet d'un élément, quand on sélectionne un élément avec une attaque magique, c'est une augmentation max ») :
  - ils s'ajoutent après le plafond du grimoire, et le max monte d'autant ;
  - exemples : Brûlé au max (60 %) sur une Attaque de Feu → 65 % (70 % à la 1re surpuissance) ; Électrifié au plafond (75 %) avec la Foudre → 80 % ;
  - en combat (moteur_effets.js : Brûlé, Glacé, Électrifié) comme dans la Forge (competences.js : « 65 % … (max 65 %) »).
- corrections_v427_persistance, v427_surpuissance, v431 et v267 le vérifient.

## v475 — Images légères, Forge, drachmes, mains, voyage sans nuit, narrateur, fils invisibles, multiplicateur de persistance

- **Les images** (« vérifie que chaque lien a bien /q_auto,f_auto/ ») : les 17 liens Cloudinary qui ne l'avaient pas l'ont (combat.js, grimoire.js, cartes_regionales.js, loupe_cartes.js), et les images hébergées en jeu repartent avec, même quand le détourage échoue (app.js, ia_master.js).
- **La Forge** :
  - à côté de chaque effet de la carte, ▲ et ▼ pour le monter ou le descendre (competences.js, deplacerActionForge) : la carte s'enregistre dans cet ordre, le combat la joue dans cet ordre ;
  - une persistance surpuissante : « avec la surpuissance » en dessous de ses dégâts au lancement et dans la zone.
- **Une seule monnaie, la drachme** : la fiche porte `Drachmes` (laiton, bronze et « Or » ne servent plus qu'à remplir une ancienne fiche : laitons + bronzes ÷ 30) ; l'inventaire du livre montre une seule pièce, le bandeau dit « Drachmes » ; les IA savent que la drachme est la seule monnaie (lore_ivalis.js).
- **Les mains** : comme le bouclier, jamais deux lances ni deux frondes (loot.js, familleUniqueEnMain ; grimoire_fiches.js, prendre en main depuis le stockage) ; une lance à deux mains compte (le Berserker n'en tient pas deux).
- **Le voyage** (voyage_groupe.js) :
  - plus d'arrêt le soir : au bout d'une journée, la marche file sur la suivante et la date avance d'un jour ;
  - deux fois plus de jours pour la même route (10 % de carte par jour), une journée deux fois plus courte à l'écran ;
  - plus de « JOUR 2 » : la date (« Jour 100 de l'an 3 ») arrive en fondu en haut du livre, centrée ; ses chiffres qui changent montent, les nouveaux arrivent par le bas, puis elle repart en fondu ;
  - les arrêts aux POI et aux discussions de la route restent ; on n'est ramené sur la carte qu'au départ.
- **Le narrateur** (ia_master.js, combat_rp.js) : des règles qui partent toujours, même avec le cerveau de la base — ne pas répéter les mêmes réactions corporelles ; ne pas imaginer un combat vécu en jeu, juste une reprise à partir de son résultat réel ; relire les faits établis (lieu, présents, événements) avant d'écrire.
- **Les fils invisibles** (social_pur.js, social.js, grimoire_liens.js) :
  - seuls ceux qui ont vu ou entendu un événement (ses témoins, nommés par MIA_SOCIAL) en sont touchés ;
  - « raconter » : celui qui écoute apprend l'acte d'un autre, et son regard sur son auteur change à ×0,3 (jamais de dette) ;
  - « s_opposer » : celui qu'on contredit le vit mal (confiance et attachement en baisse, crainte, colère) ; l'adversaire d'un acteur n'approuve pas ses bontés dans la même scène ; un geste bienveillant envers quelqu'un qu'on déteste est désapprouvé ;
  - plus de « attachement −0 ».
- **Le multiplicateur de persistance des états** : dans l'éditeur des effets, sous un effet à chance, × au lancement et × dans la zone ; en combat, la part du grimoire est multipliée, puis l'élément, la surpuissance, la classe et les talents s'ajoutent (moteur_effets.js, moteur_pur.js) ; dans la Forge, en gras à la fin de l'effet : « 80 % avec persistance au lancement » · « 40 % dans la zone ».
- corrections_v475 le vérifie ; corrections_v313 (la richesse en drachmes), social_pur (24 actions), corrections_v277 (plus de nuit ; la maquette ne relaie plus un sous-document comme la partie) et corrections_v427_persistance (la mention) suivent.

## v476 — Les armes du nouveau tableau, les armes à distance, la lance en main droite, l'arme de départ au choix

- **Le catalogue** (objets.js) suit le nouveau tableau cellule par cellule (tableau_objets.json régénéré ; armures inchangées) :
  - deux nouvelles armes à distance, le **Gantelet lance-fléchette** (+1 portée, 3 / 9 / 12 / 15 % de critique) et la **Sarbacane** (portée 1 à 2, empoisonnement max 5 à 20 %) ;
  - le **Bouclier léger** donne de l'**esquive** (3 à 5 %, 6 à 8 %, 8 %), nouvelle clé `esquive` lue par esquiveCombattant (app.js) ; les boucliers intermédiaire et lourd ont des fourchettes de parade ;
  - la **Lance courte** (Doratium, Gladius) : +3 / +6 % de parade **ou** d'esquive — à la parade si la Force du porteur vaut au moins sa Dextérité, sinon à l'esquive ; elle se porte avec l'une ou l'autre ;
  - les chiffres revus : dague 9 %, couteau +3 d'initiative, masses 10 à 35 % / 20 à 70 %, javelots +1 à +3 dégâts, hache et gourdin à saignement / étourdissement « max », lance lourde poussée max, etc.
- **Les états d'arme sont des augmentations max** (« +5 % de chance de saignement max ») : ils montent la chance de l'état que la technique porte déjà, par-dessus son plafond, et n'en créent plus aucun (moteur_effets.js, appliquerEquipementALaCarte). Les objets l'écrivent : « +10% de chance d'étourdissement max ».
- **Les effets de rareté, palier par palier** (`effets: [nombre, fois]`) : « 1 Effet » = [1, 1], « 2X Effet » = [1, 2], « 2 Effet B » = [2, 1], « 2X (2 Effet B) » = [2, 2], « 3X Effet C » = [1, 3]. **2X = le même effet deux fois** : sa chance ou sa valeur double, jamais sa durée (+5 % saignement max → +10 % ; +8 % de résistance magique pendant 1 tour → +16 % pendant 1 tour). Réservoirs : A à 16 effets (Saignement et Électrifié en plus, états à 5 %, provocation 8 %), B à 18 (Confusion 3 %, Peur 3 %, Traction 5 %, Saignement, Électrifié). Un état tiré qui est déjà celui de l'arme s'additionne sur une seule ligne.
- **Les armes à distance** :
  - toutes à deux mains, même une fronde trouvée avant (objetAuxReglesDuJour, à la lecture de la fiche) ;
  - une technique d'arme à distance a toujours au moins 1 de portée d'arme — celle de l'arme tenue, ou 1 sans elle — en plus de la Distance de la Forge : elle tire toujours de loin, et ses zones se posent à distance (moteur_effets.js, porteeAvecArme) ;
  - la Forge écrit « Portée de l'arme + N » sur la Distance, « 🏹 Portée de l'arme » sous une action sans Distance ; ses zones ne sont plus collées au lanceur ; le menu dit « 🏹 Arme à distance ».
- **Lances et javelots** (loot.js, grimoire_fiches.js) : main droite seulement ; à côté d'eux, la main gauche ne prend qu'un bouclier ou une bague. Une dague ne peut que remplacer la lance ; une lance qui arrive chasse l'arme de la main gauche (annoncée avant de valider).
- **La création** : le joueur choisit son arme parmi les 15 armes grises permises (pas de bouclier, pas d'arme de corps à corps à deux mains) ; les anciens choix par famille restent compris (objets.js, armesDeDepartAuChoix, equipementDeDepart).
- corrections_v476 le vérifie ; objets_tableau, tableaux_nico, equipement_depart, carte_sans_trou, corrections_v391, v429, v475, blessures et butin_loot suivent les nouvelles règles ; menage_images retrouve les règles de main dont il a besoin.

## v477 — Le clan nomade, étapes 0 et 1 : l'inventaire, le nettoyage de l'ancien système

Le document « Ivalis — Le clan nomade » fait foi ; son suivi est dans `CLAN_NOMADE.md` (à la racine).

- **Étape 0, l'inventaire** (`CLAN_NOMADE.md`) : ce qui est retiré, réutilisé ou modifié, fichier par fichier, et les points ambigus.
- **Étape 1, le nettoyage** :
  - **Le village et Eraldur** : plus de page « Le village » (ni son image, ni ses lieux cliquables), plus d'Eraldur (pastille dorée, création par IA, boutons DEV, toucher qui ouvrait la page du village). Les villages régionaux restent des lieux qu'on visite. Dans le sommaire, « Le camp » prend la place du village ; il dit « bientôt » jusqu'à l'étape 3.
  - **Le Hall de guilde et le tableau des missions** : `grimoire_guilde.js` et sa feuille de style supprimés ; dans `missions_guilde.js`, plus de six missions renouvelées tous les 30 jours, plus de feuilles, plus de vote d'acceptation ni de post-it, plus de décalage du niveau des créatures (elles sont toujours au niveau du groupe, `monstres.js`). Restent le créateur d'une mission (`genererMission`, `genererMissions(difficultes)`), son lancement sans vote (`lancerMission` : une seule à la fois), son lieu et son plan caché, son suivi par le narrateur, sa fin, sa double page « Mission en cours » — ils serviront aux tâches (étape 10).
  - **Les clans** : `grimoire_clans.js` et sa feuille de style supprimés (popup de fondation, fanion par IA) ; plus de vue « Les clans » ni de réinitialisation dans les Paramètres ; plus de nom de clan ni de fanion. La double page de chaque joueur devient « Les personnages de … », et le bouton du Groupe « Les personnages › » (au lieu de « Les clans › ») : c'est encore là qu'on choisit son héros et qu'on en crée un, jusqu'à la page Expédition (étape 6) — voir les points ambigus de `CLAN_NOMADE.md`.
- **Les bancs** : corrections_v477 vérifie l'étape 1. Supprimés, car ils ne testaient que ce qui a disparu : corrections_v398 (la page du village), v433_eraldur, v433_livre (le Hall, le Livre des clans), v434 (les clans, le Hall, les encarts du tableau ; son contrôle du défilement rapide passe dans corrections_v477), v442 (le tableau). Adaptés : corrections_v299 (« III- Le camp », la note « bientôt »), v313 (« Les personnages de … »), v441 (plus de page du village à Eraldur), v443 (le créateur d'une mission, `lancerMission`, une seule à la fois, le niveau du groupe partout), v444 (la mission lancée sans vote).

## v478 — Le clan nomade, étape 2 : le camp, Thémès et les données

- **Les règles du camp** (`camp_pur.js`, sans page ni base, vérifiées telles quelles) : 100 drachmes et 28 provisions au départ ; le moral de départ (PNJ de départ, invité, héros principal 60 ; mercenaire 40 ; acheté 100) ; Thémès (vieil homme humain, sage et bienveillant, narrateur, ne combat jamais, immortel, reste à vie, jamais intendant, part en expédition) et son affection au maximum (confiance, respect, attachement à 100 : affinité 100) ; le tableau des terrains de la jauge (forêt ou rivière 80-100, plaine 60-80, colline ou montagne 40-60, marais 30-50, désert ou neige 10-30 : la valeur de l'IA ramenée dans sa fourchette).
- **Le camp sur la partie** (`Systeme_Parties/{partie}.Camp`) : sa place, la caisse du groupe, les provisions, la jauge des ressources (et son terrain), les membres (Thémès d'abord, puis les héros vivants des joueurs, sans tâche, moral 60), l'intendant, le numéro de la prochaine expédition, la réputation par région ; la tâche en cours reste `Mission_En_Cours`. La bourse de chaque joueur : `Bourses_Joueurs`, vide.
- **Le bouton DEV provisoire** (`camp.js`), rond et rouge, à côté de celui des régions : il crée Thémès (sa fiche `Monde_PNJ`, son âme, ses liens avec les héros) et pose le camp à une place praticable de la Forêt des Murmures (cherchée par son nom ; sans elle, rien n'est créé).
- **La jauge des ressources** : MIA_RESSOURCES (`environnement_mj.js`, `estimerRessourcesA`) lit la capture de la carte autour du camp, avec le tableau des terrains.
- **Le logo du camp** : le logo de la carte du monde (le pion du groupe), sur la carte régionale à la place du camp, et sur la carte du monde au centre de sa région.
- corrections_v478 le vérifie.

## v479 — Plus de Livre des clans : le menu « Mon héros principal »

- Nico : « les clans et ce système de clan n'existent plus ; pour la liste des persos, quelque chose de plus simple, comme une liste déroulante pour sélectionner son héros principal ». La fenêtre « créer son clan » n'existe plus depuis la v477 (`grimoire_clans.js` supprimé).
- **Plus de pages de clans** (`grimoire_fiches.js`) : ni la liste par joueur, ni sa page de droite, ni leurs styles.
- **« Mon héros principal »** (page du Groupe) : un menu déroulant de ses propres personnages, dans l'ordre de leur création (« Nom — Classe ») ; « Sa fiche » ; « + Nouvel aventurier ». Le choix va sur la partie (`Heros_Principaux`) ; le héros principal est aussi le héros joué (les autres au repos). La règle (`camp_pur.js`, `herosPrincipal`) : le premier personnage d'un joueur, sauf s'il en a choisi un autre parmi les siens (jamais celui d'un autre joueur, jamais un mort).
- « Aventuriers » (le sommaire) mène à la page du Groupe.
- corrections_v479 le vérifie ; corrections_v313, v319, v322, v365, v367, v418_livre, v439 et v477 passent par le menu (plus par les pages de clans) ; les bancs de la création cliquent « + Nouvel aventurier » du menu.

## v480 — Le clan nomade, étape 3 : la page du camp

- **« Le camp »** (le sommaire) ouvre sa page (`camp_scene.js`, `camp_scene.css`) : la table s'éteint (fondu au noir) pendant que le livre entier glisse vers le bas, puis l'image du camp apparaît ; « ‹ Le livre » fait l'inverse. Sans camp, un mot le dit.
- **L'image en 9 couches** (IMG_2313 au premier plan … IMG_2321 au fond), bord à bord, le bas collé au bas de l'écran (le haut tronqué s'il dépasse).
- **Les encarts** : des carrés glissés entre les couches (un encart de la couche k passe devant la couche k, derrière la couche k − 1). En mode DEV, « Encarts (DEV) » : créer, glisser, étirer (toujours carré), ▲/▼ couche, type (personnage, compagnon au sol gros ou petit, dans les airs), une couleur semi-transparente chacun, l'image de référence dedans ; sauvés dans `Carte_Livre/Camp_Encarts` ; « Copier le code » donne `ENCARTS_DEFAUT`.
- **Les personnages** (`camp_pur.js`, `presentsAuCamp`, `placerAuCamp`) : les membres et les héros principaux, sauf ceux partis en expédition, placés au hasard à chaque ouverture (tirés au sort s'ils sont trop nombreux), une de leurs deux images en scène, jamais plus haute que l'encart ; le compagnon du pisteur dans l'encart de son gabarit.
- **Le clic** (`peutDiscuterAuCamp`) : la discussion privée, sauf avec ses propres personnages et le héros principal d'un joueur connecté (signe de vie de moins de 2 min 30, `Systeme_Parties/{p}/Presence`).
- **Les cinq boutons sur aquarelle** (Former le conseil, Gestion du camp, Flâner dans le camp, Expédition, Déplacer le camp) et le menu « Mon héros principal ».
- **Au camp, jamais de combat** (`groupeAuCamp`) : le pion sur l'icône du camp et pas d'expédition en cours ; la détection du combat ne s'annonce pas (`combat_rp.js`), le narrateur le sait (`ia_master.js`).
- **Les deux images en scène** (`camp_avatars.js`) : le personnage en entier, des pieds à la tête, deux poses différentes tirées dans la liste, l'image actuelle et l'armure en référence, fond magenta puis détourage ; refaites (et les anciennes effacées) si l'armure change ; le gabarit du compagnon par MIA_GABARIT.
- corrections_v480 le vérifie.

## v481 — Le clan nomade, étape 4 : la gestion du camp

- **Les règles des tâches** (`camp_pur.js`) : m = (carac − 10) ÷ 2 arrondi vers le bas, la meilleure de deux caracs ; le moral sur le m (80+ : +1, 10-29 : −1, sous 10 : ne travaille plus) ; le rendement de la jauge (60+ 100 %, 30-59 50 %, 1-29 25 %, 0 rien) ; le bilan du jour (l'exemple du document : +6 en forêt, +1 sous 60, déficit sous 30 ; la consommation jamais sous 1 ; l'expédition à part) ; les limites (2 cuisiniers, 1 soigneur, 1 forgeron, 1 éclaireur, 2 entraîneurs) ; la recrue de niveau inférieur ; le commerce (3 drachmes l'achat, 1 la vente, ±10 % par point de m sur le total, 5 + 2 × m au plus) ; l'intendant (jamais Thémès, obligatoire dès qu'un membre reste au camp) ; le moral borné et son humeur.
- **La double page « Gestion du camp »** (`grimoire_gestion.js`, `grimoire_gestion.css`, depuis le bouton du camp) : à gauche la caisse, les provisions, la jauge et son rendement, le bilan du jour (et combien de jours tiendront les provisions), l'intendant ; à droite les membres (Thémès, les héros, les PNJ), leur moral, leur tâche (un menu ; « complet » quand la limite est atteinte ; la recrue pour entraîner ; acheter ou vendre et combien pour commercer). Tout est figé pendant une expédition hors du camp (et la base refuse).
- **Le moral dans les fils invisibles** (`grimoire_liens.js`) : la jauge et les dernières variations ; une variation de 5 ou plus y laisse un souvenir et une humeur (`camp.js`, `changerMoral`). « ← Revenir à la gestion du camp ».
- corrections_v481 le vérifie.

## v482 — Le clan nomade, étape 5 : le temps et la journée du camp

- **La journée du camp** (`camp_pur.js`, `journeeDuCamp`), dans l'ordre du document : la production des tâches (chasse et cueillette selon la jauge, le commerce payé au premier jour, la cuisine) ; la consommation (le camp, et l'expédition sur ses propres provisions ; en cas de manque, Thémès > PNJ > mercenaires > achetés > héros principaux, au hasard dans un rang) ; l'usure de la jauge ; la solde des mercenaires (3 drachmes, départ après 5 jours sans solde) ; le moral (repos +3, repas +2 ou +1, faim −10, sans solde −5 ; départ d'un PNJ après 8 jours à 0) ; les jets (blessure de chasse d20 + m ≤ 2 puis d10, peau 1 chance sur 4 à 3 drachmes, lieu repéré par l'éclaireur, XP de l'entraînement) ; la guérison (le temps, le repos, le soigneur) ; le camp à zéro (conseil extraordinaire, arrêt s'il se déplace) ; le journal.
- **À chaque jour de voyage** (`voyage_groupe.js`), le poste qui a fait passer le jour lance la journée (`camp.js`) : une transaction (une seule fois par jour), l'XP des recrues, les blessures des héros décomptées, la faim et les autres variations de moral dans les fils invisibles.
- **La gestion du camp** montre les derniers jours (le journal) et le conseil extraordinaire qui attend ; en mode DEV, « Faire passer un jour au camp ».
- corrections_v482 le vérifie.

## v483 — Le clan nomade, étape 6 : les expéditions

- **Les règles** (`camp_pur.js`) : le bonus d'un suiveur (sa meilleure caractéristique), celui du groupe, ceux qui partent (les places, Thémès, les suiveurs), ce que l'expédition mange, une place par joueur et un personnage à soi, deux suiveurs au plus, le refus de partir du camp (pas d'expédition, personne, pas d'intendant), le départ (provisions prises au camp, tâches quittées), le retour (provisions rendues, achats livrés, numéro suivant, historique), le compteur de jours.
- **La page Expédition** (`grimoire_groupe.js`, avec un camp) : « Monter l'expédition », trois places (le nom du joueur sous chaque personnage ; ses personnages, puis ceux du camp), les suiveurs et leur bonus, les provisions à emporter et combien de jours elles tiendront ; « Expédition » au sommaire.
- **Le départ et le retour** (`expedition.js`) : quand un voyage part du camp, quand le pion revient sur le camp ; une seule fois (une transaction) ; le voyage refusé sans expédition ; au retour, le récit rangé en « Expédition N » (`grimoire_recit.js`, `ia_master.js`), plus à chaque voyage.
- **Les suiveurs** : −1 provision par jour (Dextérité), +1 aux tests d'une caractéristique (`atoutExpedition`, fusionné dans `atoutRace`).
- **Le mode arène (test)** : la case et le choix de son combattant (`grimoire_combats.js`) ; `recomposerCombattants` (`monstres.js`) le suit hors combat du récit.
- corrections_v483 le vérifie ; corrections_v299, v312, v416_fils, v418_livre lisent « I- Expédition » ; v300 lit l'archive avec le numéro de l'expédition ; v481 place le groupe loin du camp pendant l'expédition ; cap_fatigue découpe `atoutRace` sur 1 400 caractères (il a grandi).

## v484 — Le clan nomade, étapes 7 et 8 : Thémès dans le récit, le retour au camp

- **Thémès, le narrateur** (`camp_pur.js`, `CONSIGNES_THEMES` ; `camp.js`, `consignesThemes` ; `ia_master.js`) : avec un camp, le narrateur est Thémès, qui parle et agit dans la scène, ne combat jamais, ne peut être ni blessé ni tué, et raconte depuis sa cachette après une défaite.
- **Le retour au camp** (`retour_camp.js`, après le rangement du récit de l'expédition) : les événements de l'absence (tempête, fièvre, bête qui rôde, voyageur pour le conseil), les affinités entre ceux qui sont restés (`evolutionAffinites`, `compatibilite` ; `social.js`, `ajusterLiensDuCamp`), le rapport de l'intendant avec ses petites scènes (`promptRapportIntendant`) en page de Thémès dans le récit ; rien si personne n'est resté.
- **La gestion du camp** montre les sujets qui attendent le prochain conseil.
- corrections_v484 le vérifie.

## v485 — Le clan nomade, étape 9 : le conseil autour du feu

- **Les règles** (`camp_pur.js`) : un sujet par joueur, pas deux PNJ de suite, trois sujets au plus ; le vote final quand tous les joueurs connectés ont voté ; l'égalité départagée par les avis des PNJ, puis au sort ; +5 / −3 de moral aux PNJ suivis / ignorés ; la consigne de Thémès (uniquement des paroles, le JSON) ; la réponse de l'IA relue (seulement les PNJ présents, les avis sur des post-its qui existent).
- **Le conseil** (`conseil.js`, `conseil.css`) : « Former le conseil » (jamais pendant une expédition), le récit à part (`Conseil_Messages`), Thémès qui ouvre, l'éclaireur qui annonce le lieu repéré, les répliques des joueurs et de l'IA (le réglage du narrateur, la mémoire des 5 dernières expéditions), les post-its et les bulles, le vote, le résultat (la tâche votée, les conséquences sur le moral), le conseil extraordinaire qui s'ouvre tout seul.
- corrections_v485 le vérifie.

## v486 — Le clan nomade, étape 10 : la tâche en cours

- **Les règles** (`camp_pur.js`) : les récompenses (normale 40–80 drachmes et 10–20 provisions, difficile 100–200 et 20–40, une fête de l'XP et +10 de moral), la tâche tirée d'un sujet du conseil, les tâches à bouton (déplacer, recruter), MIA_TACHE (sa consigne, sa réponse relue), la place du lieu repéré près du camp.
- **La tâche** (`tache_en_cours.js`) : créée par le créateur de missions d'après son sujet (`missions_guilde.js`, `genererMission(difficulte, { sujet })`, `Position_Voulue`), après le conseil ou acceptée dans le RP (`ia_master.js`) ; elle remplace la tâche en cours ; ses récompenses versées à la caisse au succès (l'événement `ivalis-tache-terminee`) ; l'annulation proposée au retour d'une expédition.
- **Le livre** : « Tâche en cours » (`grimoire_mission.js`, `grimoire.js`), le parchemin des récompenses rempli, la tâche en cours dans la gestion du camp.
- corrections_v486 le vérifie ; corrections_v444 lit « Aucune tâche en cours ».

## v487 — Le clan nomade, étape 11 : le déplacement du camp

- **Les règles** (`camp_pur.js`) : la réduction du forgeron et de l'éclaireur, le coût (2 provisions par membre et par jour) et le risque (20 % par jour) du déplacement, le bouton (après le vote, pas pendant une expédition), la journée de route (`journeeDuDeplacement` : provisions, faim, événement, arrêt à zéro, le camp qui suit le clan), l'arrivée (`finDuDeplacement`) ; en route, ni « au camp » ni expédition à monter.
- **Le déplacement** (`deplacement_camp.js`) : le bouton « Déplacer le camp », la veille du voyage (il part, il s'achève), l'arrivée avec la nouvelle jauge, l'arrêt à zéro ; `camp.js` prend la journée de route et écrit l'événement dans le récit (le Destin) ; la gestion du camp montre la route.
- corrections_v487 le vérifie.

## v488 — Le clan nomade, étape 12 : le recrutement

- **Les règles** (`camp_pur.js`) : les prix (mercenaire 30, personnage 300), le moral d'arrivée (invité 60, mercenaire 40, acheté 100), les caracs d'une recrue (l'achat de points du jeu, rangées d'après le personnage), payer, acheter, recruter pour le groupe, l'arrivée d'un héros créé (acheté, recrue du clan ou héros).
- **Le recrutement** (`recrutement.js`) : rejoindre le camp (fiche niveau 1 et caracs, souvenir), engager un mercenaire (la caisse paie), acheter un personnage (la bourse), la recrue votée au conseil (la caisse), la classe d'une recrue, la bourse DEV ; `groupe.js` envoie au camp ceux qui acceptent et ceux qu'on engage ; `camp.js` accueille les héros achetés ou recrutés ; le bouton DEV des fils invisibles ; la gestion du camp (classe, achat, recrue votée).
- corrections_v488 le vérifie ; corrections_v480 lit l'arrivée des héros dans `arriveeDuHeros` ; corrections_v481 laisse libre le choix de la classe pendant une expédition.

## v489 — Le clan nomade, étape 13 : la réputation par région et les finitions

- **La réputation par région** (`camp_pur.js` : `reputationRegion`, `echoReputation`, `motReputationRegion`, `contexteReputationRegion` ; `camp.js` : `echoReputation`, `contexteReputationMJ`, `majReputationRegions`) : un score de −100 à +100 par région, l'écho des lieux (MIA_REPUTATION, `ia_master.js`), la jauge sur la page de gauche de chaque région (`grimoire_regions.js`, `grimoire_regions.css`), le narrateur qui la reçoit.
- **Les finitions** : le narrateur ne parle plus de « mission de guilde » (`missions_guilde.js`).
- corrections_v489 le vérifie ; corrections_v443 lit « LA TÂCHE EN COURS DU CLAN ».


## v490 — Le clan nomade, le reste : jouer un personnage du camp, ses compétences, le camp à la création de la partie

- **Jouer un personnage du camp** (`camp_pur.js` : `libreAuCamp`, `personnagesLibres`, `jouablesExpedition`, `peutIncarner`, `ficheIncarnee`, `pvDeConstitution` ; `expedition.js` : `jouablesExpedition`, `incarner`, `prendrePlace`) : la liste d'une place de l'expédition montre les siens, puis les personnages du camp libres pour tous (`grimoire_groupe.js`) ; en prendre un lui donne sa fiche d'aventurier (`Personnages`, même identifiant, `Libre_Pour_Tous`, `PNJ_Source`), à ce joueur ; personne ne prend celui qui part déjà ; il faut sa classe. Il est joué (`GRIMOIRE_FICHES.jouer`) sans devenir le héros principal ; au camp il reste un PNJ (`camp.js`, `infosMembres` : `incarne` ; `camp_scene.js`), et ses blessures guérissent (`soigneCommeHeros`).
- **Ses compétences** : la fiche (caracs, talents, compétences, Forge, inventaire) s'ouvre à tous les joueurs pour un personnage libre (`grimoire_fiches.js`) ; aucune n'est générée.
- **Le héros principal mort** : sans personnage à soi, « Mon héros principal » propose les personnages du camp (`herosPrincipal`, `htmlChoixHeros`, `definirHerosPrincipal`).
- **Le camp à la création de la partie** (`app.js` : `Camp_A_Creer` ; `camp.js` : `creerCampAuto`, `regionAuHasard`) : une transaction, une région au hasard, le groupe qui en part ; les héros arrivés après reçoivent le lien de Thémès, la recrue du clan est libre pour tous (`rattraperMembres`).
- corrections_v490 le vérifie.

## v491 — Le camp, ses images et ses finitions ; les images allégées ; le conseil ; l'arène

- **Les images allégées** : une largeur maximale au lien (pions du groupe 500, arène 1280, voile de tour 1000, couverture 1300, fond du sommaire 1100, page de carte régionale 900) ; `reduireCloudinary` (`cartes_regionales.js`) et `reduite` (`grimoire.js`) donnent enfin leur largeur aux liens déjà « q_auto,f_auto ». Le village et le Hall n'étaient déjà plus chargés (v477).
- **La page du camp** (`camp_scene.js`, `camp_scene.css`) : les encarts de Nico (`ENCARTS_DEFAUT`) ; la transition « le noir, puis le camp, PUIS le livre se baisse » et l'inverse (`vers-le-camp`, `camp-dessous`, `camp-ouvert`) ; les avatars préparés et décodés pendant le noir (`precharger`), en q_auto,f_auto (`urlCamp`) ; ni halo ni zoom ; une ombre en dégradé au pied (`.silhouette-camp::after`) ; le clic au pixel (`toucherPerso`) ; les boutons étalés (`space-evenly`) ; les encarts du compagnon dans l'outil DEV.
- **Les images en scène** (`camp_avatars.js`) : les deux pieds à la même hauteur (prompt) ; rognées en haut et en bas (`rognerHautBas`, `camp_pur.js` : `bornesVisibles`, `urlRognee`) ; le bouton DEV (`refaireTout`) : l'avatar de Thémès par le générateur des héros (`app.js`, `genererPortraitHeros` ; `donneesPortraitThemes`), puis toutes les images du camp effacées et refaites.
- **La gestion** (`grimoire_gestion.js`) : l'image ouvre les fils invisibles (l'âme exacte : `grimoire_liens.js`, `exact`, `ref`), le nom la fiche.
- **Le conseil** (`camp_pur.js` : `pnjsDuConseil`) : les héros secondaires et ceux des joueurs absents y parlent comme des PNJ.
- **L'arène (test)** (`camp_pur.js` : `persosArene`, `choisirCombattantArene`, `combattantsArene` ; `expedition.js`, `monstres.js`, `grimoire_combats.js`) : un joueur coche les trois combattants parmi tous les personnages.
- corrections_v491 le vérifie.

## v492 — Le tableau des armes revérifié (Vierge_1.xlsx)

- Les 22 modèles d'armes, leurs types, caracs, noms et les 4 paliers, et les effets A (16) et B (18) : identiques au tableau (comparés case par case).
- **Les effets C** (`objets.js`, `EFFETS_C`) suivaient l'ancien classeur : désormais « pour le personnage soigné pendant 2 tours » — résistance magique +8 %, physique +8 %, dégâts +5 % (8 avant), et +10 d'initiative sur le SOIGNÉ (avant : sur le lanceur, 3 tours ; `beniSoin.initiative`, l'état « Hâte » : `moteur_pur.js`, `moteur_effets.js`).
- **La bague de soin épique** : « +1 soin + 1 (Effet C ou Effet B) + 2X Effet C » (avant : 3X Effet C) — `effetsEnPlus: [1, 1, "BC"]`, lu par `tirerEffetsObjet`.
- `tableau_objets.json` reprend ces cellules du tableau ; objets_tableau, corrections_v476 et corrections_v492 le vérifient.

## v493 — Les chances de butin par famille

- `objets.js` (`FAMILLES_BUTIN`, `tirerFamilleButin`, `tirerObjetDeRarete`) : 15 % une armure, 10 % un bouclier, 40 % une arme lourde ou légère, 20 % une arme à distance ou polyvalente (fronde, arc, gantelet, sarbacane, javelots), 15 % une bague ; puis un modèle au hasard dans la famille (avant : 75 % arme, 25 % bouclier ou armure).
- corrections_v493 le vérifie (la table, une seule famille par modèle, un tirage de 20 000 objets, les bornes du dé) ; butin_loot garde ses 25 % de boucliers et d'armures.

## v494 — Le camp : la transition en partie, l'iPad, la gestion, les poses, l'apparition à 50 %

- **La transition** (`camp_scene.js`) : en partie, le livre vit dans l'écran de jeu (`#ecran-jeu`, z 20) ; le camp, posé dans `body`, le couvrait d'emblée (le livre ne pouvait pas passer devant), d'où « l'animation ne se fait pas ». Le camp est désormais dans le même conteneur que le livre (`conteneurDuLivre`).
- **L'iPad** (`camp_scene.css`, `discussion_privee.css`) : sur un écran tactile, les boutons du haut et « Quitter la discussion » descendent de 40 px ; le PC ne change pas.
- **Plus de boutons provisoires** : le bouton DEV du camp (`index.html`) et la boîte « Mon héros principal » du camp.
- **La gestion** (`grimoire_gestion.js`, `.css`) : à qui appartient un héros ; la case « Personnage principal » (ses héros) ; la carac déterminante du rôle (`camp_pur.js`, `caracsDeTache`) ; le cadre doré des personnages principaux ; en dernier (DEV, en rouge) un PNJ de la partie recruté gratuitement (`recrutement.js`, `pnjsHorsDuCamp`).
- **Les images en scène** (`camp_pur.js`, `POSES_CAMP`) : plus de bûche fendue ni d'animal (la chèvre) ; deux poses neutres.
- **L'apparition** (`placerAuCamp`, `CHANCE_APPARAITRE_CAMP`) : 50 % de chance, compagnons compris ; les encarts de Nico (14).
- corrections_v494 le vérifie (dans une vraie partie : le livre dans l'écran de jeu) ; corrections_v478, v480, v491 adaptés.

## v495 — Le conseil qu'on clôt, la bande du haut sur iPad, le retour à la gestion, Thémès jamais joué

- **Mettre fin au conseil** (`conseil.js`, `terminer` ; `conseil.css`) : un bouton dans l'en-tête ; les messages du conseil effacés, le conseil (et le conseil extraordinaire) retiré de la partie ; le suivant repart de zéro.
- **La bande du haut sur iPad** (`index.html`, `style.css`, `.bande-haut-ipad`) : iPadOS 26 floute le contenu sous la barre d'état, sauf s'il trouve tout en haut un élément fixe (90 % de la largeur au moins, plus de 10 px) dont il reprend la couleur ; une bande invisible de 12 px, sur les écrans tactiles WebKit (correctif vérifié sur iPad : coder/coder#31027).
- **Le retour à la gestion** (`grimoire_gestion.js`, `marquerRetour`) : une fiche ou des fils invisibles ouverts depuis la gestion, la page tournée en arrière ramène à la gestion (les fils, rangés après les fiches, retombaient sur les fiches).
- **Thémès jamais joué** (`camp_pur.js`, `estThemesPerso`) : ni sa fiche de PNJ, ni une fiche d'aventurier créée à son nom — hors des personnages jouables, des places de l'expédition et de l'arène.
- corrections_v495 le vérifie.

## v496 — La table des blessures de Nico, accordée au soin du camp ; les plaies ouvertes

- **La table** (`blessures.js`) : presque toutes les blessures temporaires se comptent en « jours de repos au camp » (`campSeulement`), d'après le tableau de Nico (Courbatures 3, Entaille 9, Commotion légère 10, Cheville 15, Main endolorie 3, Côtes 20, Plaie infectée 10, Épaule démise 6, Genou 15, Saignement persistant 20, Tendon 10, Déchirure 20, Poignet 26, Choc crânien 25, Traumatisme oculaire 24, Brûlure 40, Bras 30, Jambe 36, Hémorragie 50, Traumatisme crânien 90, Estropié 150) ; la Coupure fine guérit en 2 jours ; l'amputation d'une main ou du bras interdit aussi la main gauche.
- **Les plaies ouvertes** : Petite (jets 2 à 5) 25 %, 9 jours ; Blessure ouverte (faces 17 à 19 partagées) 50 %, 18 jours ; Grande (faces 26 et 27 partagées) 75 %, 27 jours — à chaque fin de manche, un jet de saignement (`cerveau_combat.js`, `plaiesOuvertesDeFinDeManche` ; `combat_etat.js`, `atouts.plaieOuverte`). La mort reste à 46-50.
- **La guérison au camp seulement** (`camp_pur.js` : `soinsHorsCamp` ; `camp.js` ; `blessures_ui.js`, `decompterJoursBlessures` ; `blessuresApresJours(…, { horsCamp })`) : loin du camp, seules la lèvre fendue, le coup au visage et la coupure fine guérissent.
- corrections_v496 le vérifie ; corrections_v256 adapté (la coupure fine ne marque plus le corps).

## v497 — L'affection et les liens forts (amitié profonde, amour)

- **Le septième fil : l'attirance** (`social_pur.js`, `AXES`) : elle se découvre en jouant (gestes tendres, cour, rebuffade : `geste_tendre`, `courtiser`, `repousser`) et, au camp, entre deux personnages qui partagent souvent les mêmes tâches s'il y a de l'alchimie entre eux (`alchimie`, `camp_pur.js`, `evolutionAffinites`). Thémès n'en éprouve ni n'en inspire.
- **L'affection et ses paliers** (`affection`, `palierAffection`, `formeDuLien`) : sympathie, affection, proche ; un lien proche et assez familier devient une amitié profonde, ou un amour s'il y a de l'attirance (`evolutionLienFort` : sceller, proposer, rompre, éteindre). Un lien déclaré ne bouge plus tout seul.
- **Les écritures** (`social.js`, `verifierLiensForts`) : le lien d'un PNJ se scelle seul (un souvenir) ; celui d'un héros devient un post-it pour son joueur (`Liens_Proposes`) : amitié, amour ou rien. Entre deux héros de joueurs, la déclaration depuis la fiche de l'autre (`declarerLien`, `Declarations_Liens`), acceptée ou refusée par son joueur. Plusieurs liens forts possibles ; aucun effet en combat.
- **L'affichage** (`liens_forts.js`, `.css` : post-its et cache) : les liens chers sur la fiche (`grimoire_fiches.js`), ❤/✦ dans la gestion du camp, les fils rouge (amour) et or (amitié) du réseau, en tirets s'ils ne sont pas réciproques (`grimoire_liens.js`) ; le MJ et la discussion privée en tiennent compte (`coeursDuMJ`, `discussion_privee.js`).
- corrections_v497 le vérifie ; corrections_v425 et social_pur adaptés (sept fils, vingt-sept actions).

## v498 — L'attirance qui grandit avec le temps

- **Le temps rapproche** (`camp_pur.js`, `attiranceDuTemps`, `ATTIRANCE_DU_TEMPS`) : au retour d'une expédition, chaque jour passé ensemble au camp fait grandir l'attirance d'autant plus vite que le lien est proche (l'affection de `social_pur.js`, au-dessus de la sympathie, 20) : jusqu'à +0,8 par jour pour deux êtres très proches qui ont leur alchimie et partagent une tâche (+12 sur 15 jours) ; trois fois moins vite sans alchimie, deux fois moins chacun à son poste. Chaque sens à part (l'un peut s'éprendre sans l'autre) ; jamais avec Thémès. Elle s'ajoute à la découverte de v497.
- **Les fils d'avant** (`retour_camp.js`) : le retour lit les liens des présents (`SOCIAL.lireLiens`) et les passe à `evolutionAffinites` (`liens`).
- corrections_v498 le vérifie.

## v499 — L'amitié profonde qui devient amour ; le flirt en RP

- **L'amitié devient amour** (`social_pur.js`, `evolutionLienFort` : `approfondir`, `proposerAmour`) : une amitié profonde dont l'attirance atteint 40 devient un amour, d'elle-même pour un PNJ (un souvenir, un moment pour le narrateur) ; pour un héros, un post-it à son joueur (« Est-ce devenu de l'amour ? » : de l'amour / rester amis, `liens_forts.js`) ; « rester amis » ne se redemande plus (`amourRefuse`, aussi quand le joueur choisit l'amitié alors que l'attirance offrait l'amour). Un PNJ qui se met à aimer son ami héros : le joueur dit si c'est réciproque. Deux héros de joueurs déjà amis profonds : « Déclarer un amour » reste sur la fiche (`grimoire_fiches.js`). Jamais pour Thémès.
- **Le flirt en RP** (`social.js`, consigne de MIA_SOCIAL ; `social_pur.js`, `receptiviteAttirance`) : le flirt d'un joueur avec un PNJ, même seulement dit, est relevé (« courtiser ») ; l'attirance du héros monte, et celle du PNJ d'autant plus qu'il est déjà proche du héros (×0,5 indifférent, jusqu'à ×1,5 avec de l'affection), pas du tout s'il lui en veut.
- corrections_v499 le vérifie ; corrections_v498 adapté (version 498 ou plus).

## v500 — Le camp et sa gestion

- **Le retour au livre** (`camp_scene.js`, `.css`, `camp-noir`) : le livre remonté restait derrière le camp le temps du fondu (z 20 contre 32 : « il disparaît, réapparaît ») ; le noir revient désormais sur le camp le livre devant lui. Les encarts de Nico (`ENCARTS_DEFAUT` : le 6, le 13 et le 14).
- **La gestion du camp** (`grimoire_gestion.js`, `.css`) : les outils DEV groupés en bas de la page de gauche sous une séparation rouge (passer un jour, +20 provisions, +100 drachmes dans la caisse, la bourse, la recrue gratuite ; `camp.js`, `ajouterAuCampDev`) ; les ressources alentour et le bilan du jour dans deux encarts dessinés ; les rôles et l'intendant dans une liste de choix au fond beige, avec des + verts et des − rouges selon la carac du rôle ; les avatars plus gros et centrés ; 💬 pour parler en privé à un PNJ du camp ; DEV : un petit − rouge pour renvoyer un membre (`renvoyerDuCampDev`).
- **En expédition** (`camp_pur.js` : `sansRolePourExpedition`, `enExpedition` ; `expedition.js`) : choisi pour l'expédition (sa place, ou emmené comme suiveur), un membre perd son rôle au camp ; son encart est noirci, « En Expédition », en fin de liste ; ni repos ni travail (`journeeDuCamp`, `choisis`).
- corrections_v500 le vérifie ; corrections_v481, v482, v491, v494 et v498 adaptés.

## v501 — Le conseil

- **Plus rapide** (`conseil.js`, `appelIA`) : l'IA des discussions privées (gemini-3.8-flash, peu de réflexion ; Flash-Lite si elle est refusée) au lieu du réglage du narrateur.
- **Une réplique après l'autre** (`pauseEntreRepliques`) : 1,4 à 4,2 s selon la longueur de la précédente (plus trois bulles d'un coup).
- **Le silence** (`repondre({ relance })`, `relancesDepuisJoueur`, `SILENCE_MS`) : 45 s sans parole, un PNJ relance la discussion (une réplique), deux fois au plus d'affilée ; seulement depuis une page ouverte et visible (en pause sinon).
- **Les avis bougent** (`camp_pur.js`, `promptConseil`) : l'avis actuel de chaque PNJ, et la consigne qu'un argument peut le faire changer.
- **La page** (`conseil.css`) : les avatars deux fois plus grands (80 px), centrés sur leur bulle ; l'avatar de Thémès (sa fiche de PNJ) ; la dictée (le chat, le titre et le résumé d'une proposition) ; le formulaire n'est plus effacé à chaque message ; « Mettre fin au conseil » ouvre une fenêtre au style du jeu, avec un mot de Thémès.
- **Le vote fini** (`FERMETURE_APRES_VOTE_MS`) : « Le conseil se lève dans … secondes », puis la page se ferme (retour au camp) ; le poste qui a clos le vote efface le conseil (la tâche votée reste).
- corrections_v501 le vérifie ; corrections_v485, v491 et v495 adaptés.

## v502 — L'expédition et son retour

- **Le récit ne compte que l'expédition** (`expedition.js` : `herosEnJeu`, `contexteExpeditionMJ` ; `groupe.js` ; `ia_master.js`, `enJeu`) : pendant une expédition, seuls ses membres sont les héros du récit, des fils invisibles et du tour ; le narrateur sait qui est resté au camp (« ils ne sont pas là »).
- **Les bulles** (`grimoire_groupe.js`, `.css`, `ouvrirBulles`) : prendre une place ou emmener un suiveur ouvre, sur un léger voile noir, les bulles des avatars disponibles (nom, profession ou bonus), qui apparaissent en cascade.
- **Revenir au camp** : un bouton à l'aquarelle sur la page de l'expédition.
- **Le retour, chez chaque joueur** (`expedition.js`, `suivreRetour`, `delaiLecture` ; `conseil.js`, `veiller` ; `camp_scene.js`) : le récit rangé, le rapport de l'intendant ouvre le chapitre ; le temps de le lire (9 à 28 s), puis le camp s'ouvre tout seul ; le conseil extraordinaire ne se réunit qu'une fois le joueur dans le camp.
- **Le rapport sans chiffres** (`camp_pur.js` : `motMoral`, `motProvisions`, `motCaisse`, `motAlentours` ; `retour_camp.js`).
- **Le clan du côté des héros** (`camp_pur.js`, `REGLE_CLAN_LOYAL` ; `camp.js`, `regleClanLoyal`, `nomConnu` ; `missions_guilde.js`) : pour le narrateur, les missions et leur plan, aucun membre du clan (ni le conseil) n'est traître, complice ou menteur.
- **Annuler une tâche (DEV)** (`grimoire_mission.js`, `missions_guilde.js`, `forcerAbandon`) : pendant un vote d'abandon, « Annuler (DEV : forcer le vote) » en rouge.
- corrections_v502 le vérifie ; corrections_v484, v485 et v490 adaptés.

## v503 — Les PNJ du camp, la carte régionale, le moment à part

- **La classe d'un PNJ du camp** (`grimoire_gestion.js`, « Choisir sa classe » ; `grimoire_creation.js`, `commencer({ pourPnj })`) : la première page des classes de la création s'ouvre (son peuple est le sien) ; la classe choisie, retour direct à la gestion du camp (`recrutement.js`, `choisirClasse`, sa fiche d'aventurier suit). Plus de liste déroulante (elle dépendait d'une donnée parfois absente : « le bouton a disparu »).
- **Sa fiche d'aventurier** (`recrutement.js`, `assurerFiche`) : un PNJ qui rejoint le camp (le bouton DEV aussi) la reçoit, libre pour tous, sans joueur (comme quand on l'incarne) ; un PNJ recruté avant : son nom la crée et l'ouvre. Ses images du camp restent celles de sa fiche de PNJ (`camp_avatars.js`, comme `camp_scene.js`).
- **La carte régionale** (`grimoire_regions.js`, `.css`) : le titre ne remonte plus ; la fenêtre du déplacement s'écrit sous la jauge de réputation ; le descriptif pour le MJ (DEV) en haut de la page.
- **« L'inviter en privé »** (`discussion_privee.js`, au camp ; `rp_prive.js`, `.css` ; `grimoire.js`, `definirPrive`) : une double page du livre, chez ce joueur seulement (le PNJ à gauche, le récit à droite) ; le MJ (l'IA des discussions privées) raconte et joue le PNJ, jamais à la place du héros, sans combat ; la scène gardée dans `Systeme_Parties/{p}/RP_Prives` ; « Revenir au camp » : MIA_SOCIAL la lit (les fils invisibles), le camp revient.
- corrections_v503 le vérifie ; corrections_v373, v488 et v491 adaptés.

## v504 — Les fiches : les bannières à l'aquarelle ; le rétablissement ; plus de déclaration

- **Plus de déclaration depuis la fiche** (`grimoire_fiches.js`, `htmlLiensChers`) : l'encart « Déclarer une amitié profonde / un amour » sur la fiche du héros d'un autre joueur est retiré ; « Liens chers » ne montre plus que les liens (et « défaire »).
- **Le rétablissement** (`blessures.js`, `window.retablissement` ; `grimoire_gestion.js`, `.css`) : un personnage blessé (une blessure qui guérit en jours) a, sous sa jauge de moral, sa jauge de rétablissement (la part guérie de sa blessure la plus longue) et les jours qui restent.
- **Les bannières des compétences** (`grimoire_fiches.js` : `dessinBanniere`, `typesDeCompetence`, `TEINTES_TYPES` ; `.css`) : tracées chacune à sa façon (hauteur, bords qui ondulent, pointe fendue, en flèche, biseautée ou roulée, médaillon cabossé) ; en leur centre, une aquarelle rouge (dégâts physiques), bleue (magiques), verte (soin), les couleurs mêlées quand il y en a plusieurs (combat.js, `natureEffetEncart`).
- corrections_v504 le vérifie ; corrections_v497 et v499 adaptés.

## v505 — Bannières, gestion, conseil, narrateur, expédition en solo

- **Les bannières** (`grimoire_fiches.js`, `typesDeCompetence` ; `.css`) : l'aquarelle tout le long de la bannière (sauf le médaillon de l'initiative) ; une attaque restée au premier cran de la Forge (`Composants.actions[].count` = 1, les dégâts pas montés) ne fait pas de tache rouge.
- **La gestion du camp** (`grimoire_gestion.js`, `.css`) : le tampon « En Expédition » sur un fond légèrement assombri ; une page redessinée (un menu ouvert) garde son défilement ; les ressources alentour et le bilan du jour centrés ; les avatars un peu plus bas dans leurs ronds (aussi au conseil, dans les bulles de l'expédition et le moment à part).
- **Le conseil** (`camp_pur.js` : `SUJETS_PNJ_MAX`, `SUJETS_JOUEURS_MAX`, `peutProposer` ; `conseil.js`) : 3 places pour les PNJ (un sujet par PNJ, un à la fois, selon le RP) et 2 pour les joueurs.
- **Le genre dans la plume** (`grimoire_recit.js`, `reformuler` ; `app.js`, `estGenreFeminin`) : le genre de chaque héros du groupe, et la consigne d'accorder celui qui écrit ; « Féminine », « Femme », « female » reconnus.
- **Lancer le narrateur** (`grimoire_recit.js`, `attendusConnectes`) : seuls les joueurs connectés sont attendus ; seul, il part tout de suite.
- **Les habitants du camp** (`camp.js`, `habitantsDuCamp`) : le narrateur reçoit la liste des membres présents au camp (les seuls habitants : pas d'artisans inventés).
- **L'expédition en solo** (`expedition.js` : `herosDesAbsents`, `prendrePlaceAbsent` ; `grimoire_groupe.js`) : un joueur présent peut emmener le héros d'un compagnon absent (la place reste à son joueur, `Par` dit qui l'a emmené) ; le narrateur reçoit tout le groupe de l'expédition (héros, Thémès, suiveurs), à faire vivre comme un groupe.
- corrections_v505 le vérifie ; corrections_v307, v483, v485 et v502 adaptés.

## v506 — Les Gobs verdâtres, les cerveaux du clan, le post-it, la magie, l'attaque délibérée

- **La peau des Gobs** (`lore_ivalis.js`, `traitsImposesRace` ; `ia_master.js` : portrait d'un PNJ, descriptions des PNJ ; `camp_avatars.js` : images du camp, héros compris) : toujours dans des teintes verdâtres, jamais une peau claire d'humain, prioritaire sur la description et l'image de référence.
- **Les cerveaux des fils invisibles** (`camp.js`, `pnjsDuRecit` ; `ia_master.js`) : au camp, ses membres présents ; en expédition, ses suiveurs, sont des âmes de la scène — l'analyse part même sans PNJ de lieu.
- **Le post-it qui gardait le texte envoyé** (`grimoire_recit.js` ; `conseil.js`) : la dictée, arrêtée par l'envoi, livrait encore sa dernière phrase qui réécrivait le papier vidé ; une dictée arrêtée n'écrit plus rien.
- **La magie est courante** (`lore_ivalis.js`, `REGLE_MAGIE_IVALIS`) : pour le narrateur (quel que soit son cerveau), sa plume, les PNJ en privé, le moment à part, le conseil, le rapport de l'intendant ; plus de « la sorcière » comme insulte (combat_rp.js).
- **L'attaque délibérée** (`combat_rp.js` ; `camp.js`, `contexteMJ`) : « tenter de frapper » (le livre raconte toujours une tentative) est une attaque portée, donc un combat ; au camp, la détection s'annonce aussi (aucun danger extérieur, mais une attaque délibérée d'un héros se joue).
- corrections_v506 le vérifie ; corrections_v480 adapté.

## v507 — Jamais de bagarre entre membres du clan ; tout autre combat, même au camp

- **La règle** (`camp.js` : `contexteMJ`, `nomsDuClan` ; `combat_rp.js`, `reglesDuClan`) : Nico, « pas de bagarre entre les membres du camp, mais bagarre possible pour le RP, une attaque ou autre, même dans le camp ». MIA_COMBAT reçoit les noms du clan (ses membres et les héros des joueurs) : un affrontement entre eux n'est jamais un combat ; tout autre (un étranger, une bête, une attaque) en est un, au camp comme ailleurs. Le narrateur au camp reçoit la même règle.
- corrections_v507 le vérifie ; corrections_v480 et v506 adaptés.

## v508 — Le volet des compétences : une page de parchemin, les bannières de la fiche, le post-it

- **La page** (`index.html`, `#volet-laniere.page-volet` ; `style.css` : `.page-volet`, `voletGlisse`, `voletRentre` ; `combat.js`, `calerVoletReplie`) : à la place de la lanière de cuir, une page du livre (`images/grimoire/page.webp`) dont seul le bord droit dépasse à gauche de l'écran (34 px) ; un clic la fait glisser vers la droite, juste de quoi montrer les bannières ; un autre la range.
- **Les bannières** (`combat.js`, `chargerCompetencesCombat`, `banniereEncre` ; `grimoire_fiches.js` exporte `aquarelleBanniere` et `corpsDeCarte`) : le visuel de la fiche personnage (plaque et médaillon à l'encre, chacune la sienne, l'aquarelle de son type). Les identifiants, `data-actif`, `banniere-epuisee` et le cadre `cadre-combat-…` (caché) restent : la sélection, le grisé et la file marchent comme avant.
- **Le post-it** (`combat.js` : `montrerPostitCompetence`, `survolBanniereCombat`, `clicBanniereCombat`, `rentrerPostitsCompetence`) : au survol (souris) ou au premier toucher (iPad), un post-it un peu penché sort de sous la page, à la hauteur de la bannière, avec la carte de la compétence dessinée comme dans la fiche ; un autre pointé sort aussitôt et le précédent rentre vers la gauche. À la souris le clic choisit ; au doigt, le second toucher choisit.
- corrections_v508 le vérifie. volet_competences (qui mesurait la lanière, et ne tourne plus sans `effets_reels.json`) n'est pas adapté.

## v509 — La feuille des compétences : un coin qui dépasse, elle glisse en biais, elle s'arrête sous la dernière bannière

- **Repliée** (`combat.js`, `calerVoletReplie` : `ANGLE_VOLET_REPLIE`, `HAUTEUR_COIN_VOLET`, `POINTE_LANIERE_VISIBLE` ; `style.css`, `#volet-contenu`) : la feuille est penchée (16°) et seul son coin haut droit dépasse (44 px), aux deux tiers de la hauteur du bord gauche de l'écran.
- **Ouverte** (`voletGlisse` / `voletRentre`) : elle glisse en biais (vers la droite et vers le haut, en se redressant) et s'arrête quand la dernière bannière est visible : peu de bannières, elle reste basse ; trop pour l'écran, elle monte en haut et la liste défile. Dépliée, un rien penchée (−1,2°). Recalée à chaque nouvelle liste et au redimensionnement.
- **Les post-its** (`montrerPostitCompetence`) : posés dans la feuille, à la hauteur de leur bannière, ils la suivent (et penchent avec elle) et remontent pour rester entiers à l'écran.
- corrections_v509 le vérifie ; corrections_v508 adapté.

## v510 — La psychologie des héros, dès la création

- **Le formulaire** (`index.html`, bloc « Psychologie » ; `grimoire_creation.js`, `BLOCS` : sur la double page de l'équipement, avant lui ; `grimoire_creation.css`, `.jauge-psy`) : un champ « Psychologie du personnage » et six jauges de 0 à 100 (Prudence, Loyauté, Orgueil, Impulsivité, Empathie, Sociabilité — les traits des PNJ, `social_pur.js` : `TRAITS`), à 50 au départ.
- **La fiche** (`creation_personnage.js` : `lireJaugesPsy`, `remettreJaugesPsy` ; `app.js` : `Psychologie`, `Traits_Psy` ↔ `psychologie`, `traits`) : gardées avec le héros.
- **Son âme** (`social.js`, `assurerAmes`, `traitsDuJoueur`) : ses six traits sont ceux de son joueur (l'IA ne complète que les valeurs, objectifs, faille et masque, d'après sa psychologie) ; un héros d'avant garde l'estimation de l'IA.
- **Quand l'IA le joue** (`social.js`, `psychologieDuHeros` ; `conseil.js`, `caractereAuConseil` ; `expedition.js`, `contexteExpeditionMJ`) : au conseil, le héros d'un absent parle avec son caractère et sa psychologie ; en expédition, le narrateur les connaît.
- corrections_v510 le vérifie ; corrections_v319 et v371 adaptés.

## v511 — Le totem du Chaman, la suppression d'un personnage, le marque-page violet, le vocal à trois

- **Le totem du Chaman** (`combat.js` : `techniqueClasseUtilisee`, `totemsDuChamanAuMax` ; `competences.js`) : une technique réutilisable (`reutilisable`, app.js) ne se grise plus après un premier usage ; seulement quand tous les totems qu'il peut tenir sont sur le terrain. Son totem détruit, la bannière se rallume (le cerveau le permettait déjà : totems_pur.js, `raisonRefusTotem`). Les autres techniques de classe restent une fois par combat.
- **Supprimer un personnage (DEV)** (`app.js` : `supprimerPersonnageBDD`, `validerSuppressionPerso`) : il quitte les membres du clan (`Camp.Membres`, l'intendance, la recrue qu'il amenait) et l'expédition en cours ; puis le livre ouvre la Gestion du camp (`GESTION_CAMP.ouvrir`).
- **Le marque-page violet** (`grimoire.js` : `#grimoire-marque-heros`, `dessinSilhouette` ; `grimoire.css` ; `mes_personnages.js`, nouveau) : tout au bout droit du livre, en tissu violet, penché à droite, une silhouette brodée. Au toucher, les bulles de mes personnages glissent depuis la droite de l'écran, une sur deux décalée, puis une bulle au + doré (la création) ; une bulle ouvre la fiche du personnage ; un toucher ailleurs les range.
- **Le vocal à trois** (`vocal.js` : `verifierPairs`, `refaire`, `relancerSon`, le numéro d'appel `Appel`, le signal `relance`) : une liaison tombée, déconnectée plus de 8 s, jamais établie, ou muette alors que le micro de l'autre est ouvert (20 s) se refait toute seule ; le son de la page suspendu par le navigateur est relancé (au besoin au prochain toucher) ; les morceaux de route d'un nouvel appel ne se perdent plus dans l'ancienne liaison.
- corrections_v511 le vérifie (trois postes en WebRTC) ; corrections_v401 adapté.

## v512 — Quinze retours de partie

- **La fiche** (`grimoire_fiches.js` / `.css`) : les bannières qui partent au combat sont entourées du trait rouge de la bannière choisie ; plus de point rouge (`sceau-memoire`). **La nouvelle compétence** (`competences.js`, `memoriserSiPlace`) part au combat s'il reste une place (et si l'arme la permet).
- **Le camp : Gestion et Expédition sur deux feuilles** (`camp_feuilles.js`, nouveau ; `camp_scene.js` ; `grimoire_gestion.js` / `grimoire_groupe.js` : `surFeuilles`, `auLivre` ; `camp_scene.css`) : deux feuilles de parchemin, un peu penchées, montent du bas de l'écran avec les pages actuelles, et redescendent pour se fermer. Un geste qui mène au livre (une fiche, une discussion, les fils invisibles, le choix d'une classe) range les feuilles et ferme le camp ; « Revenir au camp » range seulement les feuilles. Flâner ouvre toujours le livre.
- **Un personnage créé deux fois** (`creation_personnage.js`) : une seule création à la fois.
- **Un déplacement qui ramenait au camp** (`expedition.js`, `veiller`) : l'expédition ne rentre que sur une vraie place du camp (pas une position sans coordonnées), ni pendant ni juste après un combat.
- **Le combat** (`combat.js`) : le coin du parchemin au milieu du bord gauche (`HAUTEUR_COIN_VOLET` 0,5) ; « Fin de tour » reste éteint 1,5 s après le lancement d'une compétence (`DELAI_FIN_DE_TOUR_MS`) ; la défaite ne demande plus de zone d'apparition (`verifierPointsApparition` : ni combat du récit, ni combat fini).
- **Les totems du Chaman** (`totems.js` : `totemsConnusDe`, `apprendreTotem` ; `grimoire_creation.js` : la double page « Votre premier totem » ; `creation_personnage.js`, `app.js` : `Totems_Connus` ; `classes.js`) : il plante les totems qu'il connaît, sans dépendre des caractéristiques (souvent absentes du combat, elles grisaient tout) ; le premier se choisit à la création ; un nouvel esprit s'apprend à la pose tant qu'il en connaît moins que son maximum (14 dans la caractéristique, si elle est connue).
- **Les morts** (`camp.js`, `mortsDuClan`) : un mort quitte le clan (son poste, l'intendance, l'expédition, qui continue). **L'intendant** (`camp_pur.js` : `lignesDesPresents`, `promptRapportIntendant` ; `retour_camp.js`) : les lignes du journal qui parlent d'un absent ne vont plus au rapport, qui sait qui était au camp et qui était parti.
- **Les petits réglages** : le marque-page violet un peu à gauche (`grimoire.css`) ; le point du vocal orange en lecture, pour soi et pour les autres (`vocal.js` : `Lecture` ; `vocal.css`) ; le post-it « Aux armes ! » sans la description, « Rejoindre » pour tous (`grimoire_recit.js`) ; le narrateur forcé à quatre touchers, en DEV (`grimoire_recit.js`).
- corrections_v512 le vérifie ; corrections_v300, v304, v481, v500, v503 et v509 adaptés.

## v513 — Lot 1 : règles, création, page du camp

- **Pas de zone sur un bouclier** (`competences.js`, la Forge ; `monstres_competences.js`, `effetAutorise`) : le bouclier rejoint le Contre et l'Absorption — une action qui en porte un ne prend pas de Zone, une action en Zone n'en prend pas.
- **« Tour en plus » (Durée +) à 1,5 pt** (`app.js` : `REGLES_EFFETS_PAR_NOM`, appliquée par `completerEffetsDeSecours` au chargement des effets, par le nom de l'effet).
- **Une tâche toujours hors du camp** (`camp_pur.js` : `TACHES_AU_CAMP`, `horsDuCamp`, `placePresDuCamp`, `tacheDuSujet` ; `tache_en_cours.js` ; `missions_guilde.js` : la consigne du créateur, `au_camp`, `placeDuLieu` / `loinDuCamp`) : sauf la fête et le partage des vivres (ou une tâche que le créateur dit au camp même), le lieu est à 0,08 au moins du camp, même dans ses environs : il faut s'y rendre sur la carte.
- **La création : bouclier lourd ou léger** (`objets.js` : `CHOIX_BOUCLIER_DEPART`, `fabriquerObjet` options `auPlusHaut` et `sansBonus` ; `index.html`) : bouclier lourd gris (Force, parade au max) + arme lourde en Force sans bonus ; bouclier léger gris (Dextérité, esquive au max) + arme légère en Dextérité sans bonus.
- **La page du camp** (`camp_scene.js` / `.css`) : cinq plans et le fond (moins de couches qu'avant, voulu ; un encart sur une couche disparue passe au fond) ; les boutons sont les images de Nico (réduites, compressées) ; « Flâner dans le camp » retiré ; « ‹ Le livre » devient « RP » (le récit en cours) ; un nouveau bouton **Entraînement** sort les pages des combats du livre sur les deux feuilles (`grimoire_combats.js` : `surFeuilles`, `auLivre`).
- **Les feuilles** (`camp_feuilles.js`) : le bug des feuilles invisibles (le voile et la croix, sans pages) — les pages déjà posées dans le livre portaient les classes du tourne-page (`stf__item` : `display: none`), recopiées sur les feuilles ; elles ne le sont plus. Un clic hors des feuilles, même sur un bouton du camp, les baisse (le voile passe devant les boutons) ; « ‹ Le camp » n'est plus sur les feuilles.
- corrections_v513 le vérifie ; corrections_v476, v480, v512 et equipement_depart adaptés.

## v514 — Lot 2 : la gestion du camp

- **La box des drachmes** (`grimoire_gestion.js` / `.css`) : le camp au-dessus (la caisse), le joueur en dessous (sa bourse, `Bourses_Joueurs[joueur]` : une somme par joueur, pas par personnage). Plus de titres « Recruter » ni « Ta bourse » ; « Acheter un personnage » devient « Recruter un mercenaire ».
- **L'expédition ne prend ni ne mange plus de provisions** (`camp_pur.js` : `expeditionVide`, `departExpedition`, `journeeDuCamp`, `bonusSuiveur` ; `expedition.js` ; `grimoire_groupe.js`) : seul le camp en consomme ; plus de provisions à emporter ; le suiveur de Dextérité donne +1 aux tests de Dextérité (il faisait économiser une provision par jour).
- **Les rôles** (`camp_pur.js` : `TACHES[t].resume`, `detailDeTache`) : dans la liste, après la carac courte, ce que fait le rôle.
- **Les membres du camp** : classés par tâche (l'ordre de la liste), alphabétiques ; le repos en bas, puis ceux de l'expédition, le narrateur tout en bas ; un membre qui change de tâche glisse à sa nouvelle place (`glisserMembres`). L'intendant en rouge, en gras ; mes personnages en rouge ; l'avatar de ceux qui sont en expédition caché ; les cases à choisir d'un crème plus foncé.
- **L'intendant** se choisit dans la page de l'expédition (`grimoire_groupe.js`, `htmlIntendant`), l'ancien par défaut ; plus dans la gestion.
- (Le bouton DEV qui refait les avatars du camp dans le nouveau style viendra avec ce style, au lot 5.)
- **Rapport du camp** (`camp_pur.js` : `rapportDuCamp`, `retourExpedition` : `Avant`, `Apres`, `Faits` ; `departExpedition` : `Camp_Au_Depart`) : au lieu des « derniers jours », un résumé factuel de la dernière expédition (provisions et drachmes du camp avant → après, les faits du camp pendant l'absence), la date en haut.
- corrections_v514 le vérifie ; corrections_v481, v482, v483, v494, v500 et v513 adaptés.

## v515 — Lot 3 : le livre

- **Plus de sommaire** (`grimoire.js` : `indexHtml`, `passerEnPartie`, `allerIndex`) : en partie, la double page des chapitres reste vide (la note du livre y garde sa place) ; le livre chargé s'ouvre sur la carte du monde ; le marque-page de l'étoile devient un **globe** (`dessinMarque`) qui y mène. (Retirés avec lui : les entrées numérotées, leur soulignage, la page qui tournait vers le sommaire.)
- **La première page** (`pageTitre`, `pageJournal`, `majAccueil` ; `grimoire.css`) : le fond de l'ancien sommaire sur la double page ; plus de cadre dessiné, de séparations, de bloc du son ni de « Journal d'un aventurier » ; « Ivalis le jeu de rôle » centré, plus gros ; les boutons (`entree-accueil`) dans la police de l'ancien sommaire, sur une aquarelle, sans soulignage, numéro ni cadre. En partie : plus de Nouvelle partie ni de Charger ; Paramètres, Compte, Quitter sous le nom de la partie.
- **Le son** (`son_postit.js` / `.css`, nouveaux) : un petit post-it au haut-parleur dépasse du haut de l'écran, à côté de celui du vocal ; touché, le post-it des réglages du son (`#reglages-son`) descend ; un toucher ailleurs le remonte.
- **Quitter** (`papierQuitter`) : un grand texte blanc, en gras, au milieu du livre (« Quitter la partie » / « Quitter le jeu ») ; touché, on quitte ; un toucher ailleurs l'efface en fondu.
- **Le vocal** (`vocal.js` / `.css`) : son papier descend du haut de l'écran, au milieu du tiers gauche.
- **Les marque-pages** : le déplacement plus à gauche sur la page de droite ; le violet ouvre **« Les membres du clan »** (`grimoire_membres.js`, nouveau ; `definirMembres`) : les personnages des joueurs puis les PNJ jouables (alphabétiques), un avatar rond, « nom — classe — niv. », un clic ouvre la fiche, le narrateur à sa place ; plus de bulles (`mes_personnages.js` retiré).
- **Le bouton du camp** en haut à droite (`#grimoire-bouton-camp`) : transparent, contour et tente dorés qui luisent, l'intérieur noir très peu opaque ; il ouvre la page du camp.
- **Les fils invisibles** (`grimoire_liens.js`, `sansLesMorts`) : les PNJ et personnages morts n'y sont plus, ni leurs fils.
- corrections_v515 le vérifie ; corrections_v396, v480, v483, v511 et v514 adaptés. Les anciens bancs du sommaire, du journal et du papier « Quitter » (corrections_v297, v299, v304, v306, v395, v403, v416_menu, v418_livre) vérifient ce qui a été retiré à la demande de Nico : leurs contrôles du sommaire, de l'étoile, du cadre du journal, du son sur la première page et du papier « Quitter » ne valent plus.

## v516 — Lot 4 : les cartes

- **Plus de pages de cartes régionales dans le livre** (`grimoire_regions.js` : `construire`, `regionOuverte`, `aLaLoupe`, `quitterLaLoupe` ; `regions()` n'a plus de page) : les régions restent connues, leur carte vivante se pose, cachée, sur la carte du monde (`grimoire_regions.css` : `#vue-carte-region.dans-le-livre:not(.en-grand)`).
- **Un clic sur une région de la carte du monde** (`ACTIONS_ZONES_LIVRE` → `GRIMOIRE_REGIONS.ouvrir`) : la loupe (`loupe_cartes.js` : `ouvrirRegion`, `repos`) sort du coin bas droit, glisse au centre, zoome et ouvre la région en grand ; la croix la referme et le livre reste sur la carte du monde. Au repos, la loupe est cachée.
- **Sous la loupe**, les encarts du voyage (la boîte, le bandeau, les annonces) en bas à gauche de l'écran.
- **Partir du camp sans expédition lancée** (`voyage_groupe.js`, `proposerVoyageGroupe`) : plus d'alerte, la page Expédition s'ouvre (celle du livre, la même que les feuilles du camp).
- corrections_v516 le vérifie ; corrections_v483 et v515 adaptés. corrections_v337 (la loupe posée sur les pages des régions) et corrections_v373 (les fenêtres du voyage sur la page de gauche d'une région) vérifient des pages qui n'existent plus : ces contrôles ne valent plus.

## v517 — Lot 5 : les images et les monstres

- **Le style gravure** (`style_gravure.js`, nouveau : `STYLE_GRAVURE`, `styleGravure`) : le style donné par Nico (encre noire monochrome #1B1712, #342A20, #65513A sur parchemin chaud #E8C994, #F2D9AE, #F5E2BF, #C79B65 ; hachures, réserves de papier, eau-forte ; ni couleur vive, ni 3D, ni cartoon, ni texte). Son début était coupé : la lumière en est reprise d'après la suite.
- **Les avatars du camp** (`camp_avatars.js` : `promptImageCamp`, `dessinerImagesCamp`) : toujours la référence du personnage (redessinée à l'identique), dans ce style, sur le fond magenta du détourage ; chacune des deux images a son orientation, jamais la même (`camp_pur.js` : `ORIENTATIONS_CAMP`, `deuxOrientations` : de face, vers la gauche, vers la droite) ; la pose « huiler ou réparer une pièce d'armure » devient « nettoyer une dague avec un chiffon ».
- **Les images des lieux et des bâtiments** (`ia_master.js`) : le même style gravure.
- **Le bouton DEV du camp** (`camp_scene.js`, encart DEV : « Refaire les avatars » ; `camp_avatars.js` : `refaireAvatarsCamp`, `fileAvatars`) : il efface les images des avatars du camp et en refait deux pour chacun, dans le nouveau style, l'un après l'autre (une file d'attente ; la note du camp dit où elle en est).
- **En combat, les fiches des monstres** (`fiches_monstres.js` / `.css`, nouveaux ; le bouton « Fiches monstres » dans le menu de l'engrenage) : une popup, un onglet par monstre : PV, fatigue, régénération, défenses, esquive, parade, critique, actions par tour, dégâts aléatoires ; ses résistances (−25 % de chance d'attraper l'état) ; ses attaques, avec leur initiative, leur fatigue, leur portée, leurs encarts du combat et le détail de chaque effet (chiffres et pourcentages).
- corrections_v517 le vérifie ; corrections_v491, v514 et v516 adaptés.

## v518 — Les techniques des monstres suivent les règles de la Forge actuelle

- Nico : « mets à jour les règles des attaques de monstres pour qu'elles soient les mêmes que celles de la Forge actuelle ». `monstres_competences.js` (`effetAutorise`, `poserAction`, `maxEmpilements`, `incompatibleAvecArme`) reprend ce que la Forge (`competences.js` : `attaqueEncorePermise`, `etatSousEffet`, `getMaxStacks`, `estIncompatibleAvecArme`, `distancePermiseSurAction`) imposait déjà et que les monstres n'avaient pas :
  - une deuxième **Attaque Magique**, dans un autre élément (deux au plus ; rien d'autre avec elles) ;
  - **un seul soin** par technique (socle ou sous-effet) ;
  - la **Distance** seulement avec une arme polyvalente, à distance ou la magie — ou sur un soin ;
  - **Lumière** et **Magie du sang** seulement sur une action à dégâts magiques ; Magie du sang à un cran ;
  - **Poussée** (pas de Zone, de Persistance ni d'étalement) et **Illusion** (pas de Zone) jugées sur leur action, plus sur toute la carte ;
  - **Ténèbres** ne se lance pas « sans arme ».
- Restent propres aux monstres (des règles de Nico) : pas d'étalement des dégâts, pas de Provocation, pas de Traction sur une carte qui frappe au contact, et les garde-fous de cohérence (un seul état qui ronge, deux altérations au plus, un nombre de sous-effets selon la tranche).
- corrections_v518 le vérifie ; corrections_v517 adapté (version au moins).

## v519 — iPad : le bandeau flou du haut

- Nico (capture d'iPad) : « le bandeau en haut flou gâche tout le truc et gâche les éléments posés en dessous ». La barre d'état était transparente (`black-translucent`) : la page passait dessous, et iPadOS floute alors le haut de l'écran sur près de deux fois la hauteur de la barre (59 points sur la capture, pour une barre de 32), quoi que fasse la page ; le post-it du son et le bouton rouge du livre étaient pris dedans. La bande invisible de v495 n'y changeait rien.
- **La barre d'état devient `black`** (`index.html`) : noire, opaque, la page commence en dessous, plus de flou. iPadOS ne lit ce réglage qu'à l'ajout sur l'écran d'accueil : il faut supprimer l'icône d'Ivalis et la remettre.
- **D'ici là, une bande noire opaque** (`style.css`, `.bande-haut-ipad`, sur iPad et iPhone seulement) couvre la zone floutée : `--marge-haute` = max(12 px, 2 × la barre d'état). L'icône remise, la barre d'état ne mord plus sur la page et la bande ne fait plus que 12 px (un élément fixe, opaque, de toute la largeur : il dissuade iPadOS de flouter le haut de la page). PC : ni bande ni marge.
- **Les éléments du haut de l'écran se posent sous la bande** (`calc(… + var(--marge-haute))`) : le bouton rouge et le bouton du camp du livre, le post-it du son, le papier du vocal, le marque-page de la loupe, les post-its du voyage au-dessus du livre, les boutons et la croix des feuilles du camp, « Quitter la discussion » et « L'inviter en privé », le cadre du conseil, les bulles de l'expédition, les boutons, le bandeau et la boîte du voyage, la fenêtre des descriptifs, « Rejoindre le combat », et en combat le menu, la piste d'initiative, la bannière du poste perdu, le bandeau des points d'apparition, le menu DEV (`combat.js`), le bandeau du quota, les jetons et la croix de la fenêtre sombre ; les anciens écrans des races et des classes aussi. Les rustines v494 (+40 px sur écran tactile) sont retirées : la bande les remplace.
- corrections_v519 le vérifie (l'iPad simulé : barre de 32 px, puis icône remise, puis PC). corrections_v494 (les +40 px) et corrections_v495 (la bande invisible) adaptés à la bande noire ; corrections_v387, v515 et v518 adaptés (le marque-page de la loupe, les numéros de version).

## v520 — L'interface : bouton DEV, première page, son, vocal, fiche, feuilles du camp

- **Le bouton DEV rouge** (les régions) passe en bas à droite de l'écran (`grimoire.css`, `#menu-navigation-bas.nav-livre`) ; sa fenêtre s'ouvre vers le haut (`grimoire_carte.css`).
- **La première page d'une partie** (`grimoire.js`, `pageJournal`) : le nom du groupe en haut de la page, détaché des boutons, souligné, un fleuron dessous (`.entete-partie-accueil`).
- **Le post-it du son** plus petit (`son_postit.css`, 44 × 48 px).
- **Le papier du vocal** (`vocal.css`) : il dépasse du haut de l'écran (son bord haut caché), moins haut ; Rejoindre (puis le micro, le casque et Quitter) à la verticale, à gauche des noms.
- **La fiche** : plus de « Missions réussies » (`grimoire_fiches.js`, `grimoire_mission.css`).
- **Les feuilles du camp** (Gestion, Entraînement, Expédition ; `camp_feuilles.js`, `largeurFeuille`) : sur un écran de plus de 1280 px de haut, jusqu'à la moitié de sa hauteur (1080 px sur un 4K à 100 %) au lieu de 640 px ; iPad et PC 1080p inchangés.
- corrections_v520 le vérifie ; corrections_v519 et v302 adaptés (le bouton rouge et sa fenêtre), corrections_v444 adapté (les missions réussies se comptent toujours, la fiche ne les montre plus).
