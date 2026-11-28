/** Télécharge un texte généré localement, sans aucun appel réseau. */
export function telechargerTexte(nom: string, contenu: string, typeMime = 'application/json'): void {
  const blob = new Blob([contenu], { type: `${typeMime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
