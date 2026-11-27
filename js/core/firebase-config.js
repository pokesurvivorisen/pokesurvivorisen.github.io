/* ============ firebase-config.js — conexión con tu proyecto de Firebase ============
 * FORK : la config de l'auteur d'origine (projet pokesurvivor-free) a été retirée.
 * Le fork ne doit JAMAIS contacter son backend. La config se règle maintenant dans
 * js/data/fork-config.js (G.FORK.firebase) ; null = mode local (navigateur seul).
 * Étapes pour créer ton propre projet gratuit : docs/HEBERGEMENT.md.
 */
G.FIREBASE_CONFIG = (G.FORK && G.FORK.firebase) || null;
