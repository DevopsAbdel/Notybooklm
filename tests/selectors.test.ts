import { describe, expect, it } from 'vitest';

import { SELECTEURS } from '~/config/selectors';

describe('config/selectors — calibration NotebookLM live', () => {
  it('ouvre Sources avant d’ajouter une source en vue à onglets', () => {
    expect(SELECTEURS.notebookSourcesTab.selectors).toContain(
      '[role="tab"][aria-controls*="source" i]',
    );
  });

  it('reconnaît les libellés FR/EN du dialogue et le bouton de confirmation', () => {
    expect(SELECTEURS.webSourceOption.selectors).toContain('text=Sites Web');
    expect(SELECTEURS.webSourceOption.selectors).toContain('text=Websites');
    expect(SELECTEURS.youtubeSourceOption.selectors).toContain('text=YouTube');
    expect(SELECTEURS.urlInput.selectors).toContain('textarea[aria-label^="Saisissez des URL"]');
    expect(SELECTEURS.urlInput.selectors).toContain('textarea[aria-label^="Enter URLs"]');
    expect(SELECTEURS.confirmAddSource.selectors).toContain('text=Insérer');
    expect(SELECTEURS.confirmAddSource.selectors).toContain('text=Insert');
    expect(SELECTEURS.sourceDialog.selectors[0]).toBe('add-sources-dialog');
  });

  it('ne retombe pas sur un titre fait d’identifiant dans le repli DOM', () => {
    expect(SELECTEURS.notebookHomeList.selectors).toContain('.my-projects-container');
    expect(SELECTEURS.notebookHomeList.selectors).not.toContain('main');
    expect(SELECTEURS.notebookCardTitle.selectors).toContain('[id$="-title"]');
  });
});
