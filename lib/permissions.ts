/** Autorisation d'hôte optionnelle : demandée par origine, uniquement pour un sitemap ou un flux. */

function motifOrigine(url: string): string | null {
  try {
    const objet = new URL(url);
    if (objet.protocol !== 'http:' && objet.protocol !== 'https:') return null;
    return `${objet.origin}/*`;
  } catch {
    return null;
  }
}

export async function possedeAccesHote(url: string): Promise<boolean> {
  const origine = motifOrigine(url);
  if (!origine) return false;
  return chrome.permissions.contains({ origins: [origine] });
}

/** À appeler depuis un geste utilisateur (clic sur « Extraire les liens »). */
export async function demanderAccesHote(url: string): Promise<boolean> {
  const origine = motifOrigine(url);
  if (!origine) return false;
  if (await chrome.permissions.contains({ origins: [origine] })) return true;
  return chrome.permissions.request({ origins: [origine] });
}
