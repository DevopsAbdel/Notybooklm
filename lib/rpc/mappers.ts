/** Mappers Zod 4 : aucune donnée RPC brute ne remonte dans l'interface. */
import { z } from 'zod';

import { DOMAINES_NOTEBOOKLM } from '~/lib/constants';
import { COMPTE_LOCAL } from '~/lib/defaults';
import { identifiantVideoYouTube, normaliserUrl } from '~/lib/urls';

import type { RealNotebook, SourceRef } from '~/types/models';

const pairesSchema = z.array(z.tuple([z.string().min(1), z.string().min(1)]));

function domaineNotebook(): string {
  return DOMAINES_NOTEBOOKLM[0] ?? 'notebooklm.google.com';
}

/** Mappe une liste `[id, titre]` de carnets ; `null` si la forme est inattendue. */
export function mapperCarnetsRpc(
  valeur: unknown,
  accountKey: string = COMPTE_LOCAL,
): RealNotebook[] | null {
  const analyse = pairesSchema.safeParse(valeur);
  if (!analyse.success) return null;
  return analyse.data.map(([id, title]) => ({
    id,
    title,
    url: `https://${domaineNotebook()}/notebook/${id}`,
    role: 'unknown',
    accountKey,
  }));
}

/** Mappe une liste `[url, titre]` de sources ; `null` si la forme est inattendue. */
export function mapperSourcesRpc(valeur: unknown): SourceRef[] | null {
  const analyse = pairesSchema.safeParse(valeur);
  if (!analyse.success) return null;
  return analyse.data.flatMap(([urlBrut, title]) => {
    const url = normaliserUrl(urlBrut);
    if (!url) return [];
    const chemin = new URL(url).pathname.toLocaleLowerCase('fr');
    const kind: SourceRef['kind'] = identifiantVideoYouTube(url)
      ? 'video'
      : chemin.endsWith('.pdf')
        ? 'pdf'
        : /\.(docx?|pptx?|xlsx?|txt|csv|md)$/.test(chemin)
          ? 'file'
          : 'url';
    return [{ url, title, kind }];
  });
}
