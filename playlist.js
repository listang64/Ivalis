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

export const THEME_PRINCIPAL = "https://res.cloudinary.com/dbcducaxm/video/upload/q_auto,f_auto/v1796233136/main_theme_zdyq3j.mp4";

export const MUSIQUES_COMBAT = [
  "https://res.cloudinary.com/dbcducaxm/video/upload/q_auto,f_auto/v1796233137/combat_1_kln215.mp4",
  "https://res.cloudinary.com/dbcducaxm/video/upload/q_auto,f_auto/v1796233136/combat_2_tgmkyq.mp4"
];

export const MUSIQUES_AMBIANCE = [
  "https://res.cloudinary.com/dbcducaxm/video/upload/q_auto,f_auto/v1796233136/ambiant_1_d362an.mp4",
  "https://res.cloudinary.com/dbcducaxm/video/upload/q_auto,f_auto/v1796233135/ambiant_2_ya0ryy.mp4"
];
