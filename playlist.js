// =========================================================================
//  IVALIS - Les musiques du jeu
// =========================================================================
//  (v526) Nico : « on change toutes les musiques du jeu ; les autres, on ne les
//  garde pas ».
//    · le thème principal, au lancement du jeu ;
//    · pendant un combat du récit : les musiques de combat, au hasard, en boucle ;
//    · le reste du temps : les musiques d'ambiance, au hasard, en boucle.
//  La lecture : app.js (jouerProchaineMusique, veillerMusique).
// =========================================================================

export const THEME_PRINCIPAL = globalThis.IMAGES.url("musique:main_theme_zdyq3j.mp4");

export const MUSIQUES_COMBAT = [
  globalThis.IMAGES.url("musique:combat_1_kln215.mp4"),
  globalThis.IMAGES.url("musique:combat_2_tgmkyq.mp4")
];

export const MUSIQUES_AMBIANCE = [
  globalThis.IMAGES.url("musique:ambiant_1_d362an.mp4"),
  globalThis.IMAGES.url("musique:ambiant_2_ya0ryy.mp4")
];
