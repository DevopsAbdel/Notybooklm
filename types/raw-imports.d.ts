/** Permet d'importer les fixtures HTML comme texte dans les tests Vitest. */
declare module '*?raw' {
  const contenu: string;
  export default contenu;
}
