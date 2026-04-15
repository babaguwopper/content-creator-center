import React, { useEffect, useMemo, useState } from 'react';
import EmptyState from './EmptyState';
import ConfirmActionModal from './ConfirmActionModal';
import { useApi } from '../hooks/useApi';
import { useToast } from './Toast';

const ENTITY_LABELS = {
  projects: 'Projects',
  mediaAssets: 'Media Library',
  brandAssets: 'Brand Assets',
  contentCalendarEvents: 'Calendar',
  connections: 'Connections',
  businessPlans: 'Business Plans',
  aiDocuments: 'References'
};

function formatItemTitle(item) {
  return item.title || item.name || item.fileName || item.pathOrUrl || 'Untitled item';
}

export default function ArchiveManager({ onChanged }) {
  const { get, post, del } = useApi();
  const toast = useToast();
  const [archive, setArchive] = useState({});
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState(null);
  const [working, setWorking] = useState(false);

  const loadArchive = async () => {
    setLoading(true);
    try {
      const response = await get('/api/archive');
      setArchive(response.archive || {});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadArchive();
  }, []);

  const groups = useMemo(() => Object.entries(archive).filter(([, items]) => Array.isArray(items) && items.length > 0), [archive]);

  const restoreItem = async (entity, item) => {
    try {
      await post(`/api/archive/${entity}/${item.id}/restore`, {});
      toast(`${formatItemTitle(item)} restored`, 'success');
      await loadArchive();
      onChanged?.();
    } catch {
      toast('Failed to restore item', 'error');
    }
  };

  const hardDeleteItem = async () => {
    if (!confirmState) return;
    setWorking(true);
    try {
      await del(`/api/archive/${confirmState.entity}/${confirmState.item.id}`);
      toast(`${formatItemTitle(confirmState.item)} deleted permanently`, 'info');
      setConfirmState(null);
      await loadArchive();
      onChanged?.();
    } catch {
      toast('Failed to delete item permanently', 'error');
    } finally {
      setWorking(false);
    }
  };

  if (!loading && groups.length === 0) {
    return (
      <EmptyState
        icon={'🗃'}
        title="Archive is empty"
        description="Archived items land here. You can restore them or delete them permanently from this section."
      />
    );
  }

  return (
    <div className="archive-manager">
      {loading ? (
        <div className="card__body">Loading archive…</div>
      ) : groups.map(([entity, items]) => (
        <div key={entity} className="archive-manager__group">
          <div className="section-label">{ENTITY_LABELS[entity] || entity} · {items.length}</div>
          <div className="archive-manager__list" role="list">
            {items.map((item) => (
              <div key={item.id} className="archive-item" role="listitem">
                <div>
                  <div className="archive-item__title">{formatItemTitle(item)}</div>
                  <div className="archive-item__meta">
                    Archived {item.archivedAt ? new Date(item.archivedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'recently'}
                  </div>
                </div>
                <div className="btn-group archive-item__actions">
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => restoreItem(entity, item)}>
                    Restore
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    onClick={() => setConfirmState({ entity, item })}
                  >
                    Delete Forever
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title="Delete permanently"
        message={confirmState ? `Delete ${formatItemTitle(confirmState.item)} permanently? This cannot be undone.` : ''}
        confirmLabel="Delete Forever"
        tone="danger"
        isWorking={working}
        onConfirm={hardDeleteItem}
        onClose={() => !working && setConfirmState(null)}
      />
    </div>
  );
}
