import Card from '~/components/ui/Card';
import FolderManager from '~/components/library/FolderManager';
import NotebookManager from '~/components/library/NotebookManager';
import TagManager from '~/components/library/TagManager';
import { t } from '~/lib/i18n';

export default function LibraryTab() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4">
        <Card title={t.library.folders}>
          <FolderManager />
        </Card>
        <Card title={t.library.tags}>
          <TagManager />
        </Card>
      </div>
      <Card title={t.library.notebooks}>
        <NotebookManager />
      </Card>
    </div>
  );
}
