/** Télécharge un fichier généré localement, sans aucun appel réseau. */

function declencher(blob: Blob, nom: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function telechargerTexte(nom: string, contenu: string, typeMime = 'application/json'): void {
  declencher(new Blob([contenu], { type: `${typeMime};charset=utf-8` }), nom);
}

/** Télécharge des octets (ZIP) en copiant le tampon pour éviter toute mutation ensuite. */
export function telechargerOctets(
  nom: string,
  octets: Uint8Array,
  typeMime = 'application/octet-stream',
): void {
  const copie = new Uint8Array(octets.length);
  copie.set(octets);
  declencher(new Blob([copie], { type: typeMime }), nom);
}
