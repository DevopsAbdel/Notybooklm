import { afterEach, describe, expect, it, vi } from 'vitest';

import { extraireLiensFlux } from '~/lib/feeds';

interface OptionsReponse {
  accorde?: boolean;
  statut?: number;
  contentLength?: string | null;
}

function reponse(xml: string, statut: number, contentLength: string | null) {
  return {
    ok: statut >= 200 && statut < 300,
    status: statut,
    headers: {
      get: (nom: string) => (nom.toLowerCase() === 'content-length' ? contentLength : null),
    },
    text: async () => xml,
  };
}

function installerEnvironnement(
  reponses: Record<string, string>,
  options: OptionsReponse = {},
) {
  const contains = vi.fn(async () => options.accorde ?? true);
  const fetchMock = vi.fn(async (url: unknown) => {
    const cle = String(url);
    const xml = reponses[cle];
    if (xml === undefined) throw new Error(`URL inattendue : ${cle}`);
    return reponse(xml, options.statut ?? 200, options.contentLength ?? null);
  });

  vi.stubGlobal('chrome', { permissions: { contains } });
  vi.stubGlobal('fetch', fetchMock);
  return { contains, fetchMock };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('lib/feeds — sitemaps', () => {
  it('extrait les URL d’un sitemap, déduplique les slashs finaux et résout les URL relatives', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <url><loc>https://articles.test/a</loc></url>
        <url><loc>https://articles.test/a/</loc></url>
        <url><loc>/b</loc></url>
      </urlset>`;
    installerEnvironnement({ 'https://feeds.test/sitemap.xml': xml });

    const resultat = await extraireLiensFlux('https://feeds.test/sitemap.xml');

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data.map((lien) => lien.url)).toEqual([
      'https://articles.test/a',
      'https://feeds.test/b',
    ]);
    expect(resultat.data.map((lien) => lien.origin)).toEqual(['sitemap', 'sitemap']);
    expect(resultat.data[1]?.domain).toBe('feeds.test');
  });

  it('suit un index de sitemaps sans boucler sur l’index déjà visité', async () => {
    const index = `<?xml version="1.0"?>
      <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <sitemap><loc>https://feeds.test/enfant.xml</loc></sitemap>
        <sitemap><loc>https://feeds.test/enfant.xml</loc></sitemap>
      </sitemapindex>`;
    const enfant = `<?xml version="1.0"?>
      <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <url><loc>https://articles.test/1</loc></url>
        <url><loc>https://articles.test/2</loc></url>
      </urlset>`;
    const env = installerEnvironnement({
      'https://feeds.test/index.xml': index,
      'https://feeds.test/enfant.xml': enfant,
    });

    const resultat = await extraireLiensFlux('https://feeds.test/index.xml');

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data).toHaveLength(2);
    expect(env.fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('lib/feeds — flux RSS et Atom', () => {
  it('décodent les entités et préservent le texte CDATA', async () => {
    const xml = `<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <item><title>A &amp; B</title><link>https://articles.test/a</link></item>
        <item><title><![CDATA[<b>C</b>]]></title><link>https://articles.test/c</link></item>
      </channel></rss>`;
    installerEnvironnement({ 'https://feeds.test/rss.xml': xml });

    const resultat = await extraireLiensFlux('https://feeds.test/rss.xml');

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data.map((lien) => lien.title)).toEqual(['A & B', '<b>C</b>']);
    expect(resultat.data.map((lien) => lien.origin)).toEqual(['feed', 'feed']);
  });

  it('ignore le lien self d’une entrée Atom', async () => {
    const xml = `<?xml version="1.0"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <title>Entrée Atom</title>
          <link rel="self" href="https://feeds.test/self"/>
          <link rel="alternate" href="https://articles.test/atom"/>
        </entry>
      </feed>`;
    installerEnvironnement({ 'https://feeds.test/atom.xml': xml });

    const resultat = await extraireLiensFlux('https://feeds.test/atom.xml');

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data).toHaveLength(1);
    expect(resultat.data[0]?.url).toBe('https://articles.test/atom');
    expect(resultat.data[0]?.title).toBe('Entrée Atom');
  });

  it('ne lève pas de RangeError sur une entité numérique hors domaine Unicode', async () => {
    const xml = `<rss><item><title>&#x110000;</title><link>https://articles.test/unicode</link></item></rss>`;
    installerEnvironnement({ 'https://feeds.test/unicode.xml': xml });

    const resultat = await extraireLiensFlux('https://feeds.test/unicode.xml');

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data[0]?.title).toBe('&#x110000;');
  });
});

describe('lib/feeds — garde-fous et cas limites', () => {
  it('refuse une URL non http(s) avant tout appel réseau', async () => {
    const env = installerEnvironnement({});

    const resultat = await extraireLiensFlux('javascript:alert(1)');

    expect(resultat).toMatchObject({ ok: false, error: { code: 'INVALID_FEED_URL' } });
    expect(env.fetchMock).not.toHaveBeenCalled();
  });

  it('exige l’autorisation d’hôte optionnelle', async () => {
    installerEnvironnement(
      { 'https://feeds.test/rss.xml': '<rss><channel/></rss>' },
      { accorde: false },
    );

    const resultat = await extraireLiensFlux('https://feeds.test/rss.xml');

    expect(resultat).toMatchObject({ ok: false, error: { code: 'HOST_PERMISSION_REQUIRED' } });
  });

  it('retourne une erreur typée sur du XML invalide', async () => {
    installerEnvironnement({
      'https://feeds.test/casse.xml': '<rss><item><link>https://articles.test/a</item></rss>',
    });

    const resultat = await extraireLiensFlux('https://feeds.test/casse.xml');

    expect(resultat).toMatchObject({ ok: false, error: { code: 'FEED_INVALID_XML' } });
  });

  it('signale une erreur HTTP et une réponse trop volumineuse', async () => {
    installerEnvironnement({ 'https://feeds.test/erreur.xml': '<rss><channel/></rss>' }, {
      statut: 500,
    });
    const http = await extraireLiensFlux('https://feeds.test/erreur.xml');
    expect(http).toMatchObject({ ok: false, error: { code: 'FEED_UNAVAILABLE' } });

    vi.unstubAllGlobals();
    installerEnvironnement({ 'https://feeds.test/gros.xml': '<rss><channel/></rss>' }, {
      contentLength: String(6 * 1024 * 1024),
    });
    const gros = await extraireLiensFlux('https://feeds.test/gros.xml');
    expect(gros).toMatchObject({ ok: false, error: { code: 'FEED_TOO_LARGE' } });
  });

  it('plafonne le nombre de liens retournés à 2 000', async () => {
    const urls = Array.from(
      { length: 2_001 },
      (_, index) => `<url><loc>https://articles.test/${index}</loc></url>`,
    ).join('');
    installerEnvironnement({
      'https://feeds.test/sitemap.xml': `<urlset>${urls}</urlset>`,
    });

    const resultat = await extraireLiensFlux('https://feeds.test/sitemap.xml');

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data).toHaveLength(2_000);
  });
});
