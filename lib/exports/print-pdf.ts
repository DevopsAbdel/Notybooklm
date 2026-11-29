/**
 * Impression / PDF locale : le Dashboard reste la seule source du contenu.
 * Aucune fenêtre ni document HTML externe n'est généré, la CSP MV3 reste intacte.
 */
export function imprimerChat(titre?: string): void {
  const titreInitial = document.title;
  if (titre) document.title = titre;
  try {
    window.print();
  } finally {
    document.title = titreInitial;
  }
}
