/** Après une connexion, un nouveau mot de passe ou une déconnexion, l'espace famille s'ouvre par un vrai chargement de page
 *  (19 déc. 2026, papa de Nour). `router.push` suivi de `router.refresh`, pendant que la mise en page renvoie au sondage du
 *  bulletin, laissait un écran blanc ou « Application error » alors que le mot de passe était bon. */
export function openFamilyPage(path: string): void {
  window.location.assign(path);
}
