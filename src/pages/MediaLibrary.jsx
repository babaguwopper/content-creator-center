import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ConfirmActionModal from '../components/ConfirmActionModal';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { useToast } from '../components/Toast';
import { useApi } from '../hooks/useApi';
import { buildApiUrl } from '../lib/config';

const DEFAULT_FILTERS = {
  query: '',
  projectId: '',
  assetType: '',
  status: ''
};

const DEFAULT_FORM = {
  assetId: '',
  title: '',
  projectId: '',
  assetType: 'general',
  status: 'draft',
  versionNumber: 1,
  tags: '',
  notes: '',
  file: null
};

const ASSET_TYPE_LABELS = {
  general: 'General',
  demo: 'Demo',
  master: 'Master',
  stems: 'Stems',
  'cover-art': 'Cover Art',
  visualizer: 'Visualizer',
  'promo-video': 'Promo Video',
  lyrics: 'Lyrics',
  contract: 'Contract',
  thumbnail: 'Thumbnail',
  'caption-pack': 'Caption Pack',
  'metadata-sheet': 'Metadata Sheet',
  'release-bundle': 'Release Bundle'
};

const STATUS_LABELS = {
  draft: 'Draft',
  review: 'In Review',
  approved: 'Approved',
  final: 'Final'
};

function formatBytes(value) {
  const bytes = Number(value || 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const amount = bytes / (1024 ** exponent);
  return `${amount >= 10 || exponent === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[exponent]}`;
}

function formatDate(value) {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function getAssetIcon(asset) {
  const mimeType = String(asset.mimeType || asset.latestVersion?.mimeType || '').toLowerCase();
  const assetType = String(asset.assetType || '').toLowerCase();

  if (mimeType.startsWith('audio/')) return '♫';
  if (mimeType.startsWith('video/')) return '▶';
  if (mimeType.startsWith('image/')) return '▣';
  if (mimeType.includes('pdf') || assetType === 'contract' || assetType === 'lyrics') return '✎';
  return '◈';
}

function toTagString(tags = []) {
  return Array.isArray(tags) ? tags.join(', ') : '';
}

export default function MediaLibrary({ onRefreshCounts }) {
  const { get, post } = useApi();
  const toast = useToast();
  const [assets, setAssets] = useState([]);
  const [projects, setProjects] = useState([]);
  const [options, setOptions] = useState({ assetTypes: [], statuses: [] });
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [view, setView] = useState('grid');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showVersionsModal, setShowVersionsModal] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [confirmArchive, setConfirmArchive] = useState(null);
  const [archiveWorking, setArchiveWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      const [assetResponse, projectResponse] = await Promise.all([
        get('/api/media-assets'),
        get('/api/projects')
      ]);
      setAssets(assetResponse.assets || []);
      setOptions(assetResponse.options || { assetTypes: [], statuses: [] });
      setProjects(projectResponse.projects || []);
    } catch {
      toast('Failed to load media library', 'error');
    }
  }, [get, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const projectMap = useMemo(
    () => Object.fromEntries(projects.map(project => [project.id, project])),
    [projects]
  );

  const filteredAssets = useMemo(() => {
    const query = filters.query.trim().toLowerCase();
    return assets.filter((asset) => {
      if (filters.projectId && asset.projectId !== filters.projectId) return false;
      if (filters.assetType && asset.assetType !== filters.assetType) return false;
      if (filters.status && asset.status !== filters.status) return false;
      if (!query) return true;

      return [
        asset.title,
        asset.originalName,
        asset.notes,
        ...(Array.isArray(asset.tags) ? asset.tags : []),
        ...(Array.isArray(asset.versions) ? asset.versions.flatMap(version => [version.originalName, version.notes, ...(version.tags || [])]) : [])
      ].some(value => String(value || '').toLowerCase().includes(query));
    });
  }, [assets, filters]);

  const setFilter = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));
  const setField = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

  const closeUploadModal = () => {
    setForm(DEFAULT_FORM);
    setSelectedAsset(null);
    setShowUploadModal(false);
  };

  const openNewAssetModal = () => {
    setSelectedAsset(null);
    setForm(DEFAULT_FORM);
    setShowUploadModal(true);
  };

  const openNewVersionModal = (asset) => {
    setSelectedAsset(asset);
    setShowVersionsModal(false);
    setForm({
      assetId: asset.id,
      title: asset.title,
      projectId: asset.projectId || '',
      assetType: asset.assetType,
      status: asset.status,
      versionNumber: Number(asset.versionNumber || 1) + 1,
      tags: toTagString(asset.tags),
      notes: asset.notes || '',
      file: null
    });
    setShowUploadModal(true);
  };

  const openVersionsModal = (asset) => {
    setSelectedAsset(asset);
    setShowVersionsModal(true);
  };

  const uploadAsset = async () => {
    if (!form.file) {
      toast('Choose a file to upload', 'error');
      return;
    }

    setUploading(true);
    const payload = new FormData();
    if (form.assetId) payload.append('assetId', form.assetId);
    payload.append('title', form.title);
    payload.append('projectId', form.projectId);
    payload.append('assetType', form.assetType);
    payload.append('status', form.status);
    payload.append('versionNumber', String(form.versionNumber || 1));
    payload.append('tags', form.tags);
    payload.append('notes', form.notes);
    payload.append('file', form.file);

    try {
      await post('/api/media-assets/upload', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      await load();
      onRefreshCounts?.();
      toast(form.assetId ? 'New version uploaded' : 'Media asset uploaded', 'success');
      closeUploadModal();
    } catch {
      toast(form.assetId ? 'Failed to upload new version' : 'Failed to upload media asset', 'error');
    } finally {
      setUploading(false);
    }
  };

  const archiveAsset = async () => {
    if (!confirmArchive) return;
    setArchiveWorking(true);
    try {
      await post(`/api/archive/mediaAssets/${confirmArchive.id}`, {});
      await load();
      onRefreshCounts?.();
      toast('Media asset archived', 'info');
      setConfirmArchive(null);
      if (selectedAsset?.id === confirmArchive.id) {
        setSelectedAsset(null);
        setShowVersionsModal(false);
      }
    } catch {
      toast('Failed to archive media asset', 'error');
    } finally {
      setArchiveWorking(false);
    }
  };

  const renderActions = (asset) => (
    <div className="btn-group media-asset-row__actions">
      <a className="btn btn--secondary btn--sm" href={buildApiUrl(asset.path)} target="_blank" rel="noreferrer">Open Latest</a>
      <button className="btn btn--secondary btn--sm" onClick={() => openVersionsModal(asset)}>
        Versions ({asset.versionCount || asset.versions?.length || 1})
      </button>
      <button className="btn btn--secondary btn--sm" onClick={() => openNewVersionModal(asset)}>New Version</button>
      <button className="btn btn--danger btn--sm" onClick={() => setConfirmArchive(asset)}>Archive</button>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">Media Library</h1>
            <p className="page-header__subtitle">Keep masters, artwork, stems, and release files in one place with real version history instead of filename folklore.</p>
          </div>
          <div className="btn-group">
            <div className="view-toggle" role="radiogroup" aria-label="Library view style">
              <button
                className={`view-toggle__btn ${view === 'grid' ? 'view-toggle__btn--active' : ''}`}
                onClick={() => setView('grid')}
                role="radio"
                aria-checked={view === 'grid'}
              >Grid</button>
              <button
                className={`view-toggle__btn ${view === 'list' ? 'view-toggle__btn--active' : ''}`}
                onClick={() => setView('list')}
                role="radio"
                aria-checked={view === 'list'}
              >List</button>
            </div>
            <button className="btn btn--primary" onClick={openNewAssetModal}>
              + Upload Asset
            </button>
          </div>
        </div>
      </div>

      <div className="card media-library-toolbar">
        <div className="form-grid media-library-toolbar__grid">
          <div className="form-group">
            <label className="form-label" htmlFor="asset-search">Search</label>
            <input
              id="asset-search"
              className="form-input"
              value={filters.query}
              onChange={(event) => setFilter('query', event.target.value)}
              placeholder="Search titles, notes, tags, or version filenames"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="asset-project">Project</label>
            <select id="asset-project" className="form-select" value={filters.projectId} onChange={(event) => setFilter('projectId', event.target.value)}>
              <option value="">All projects</option>
              {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="asset-type">Type</label>
            <select id="asset-type" className="form-select" value={filters.assetType} onChange={(event) => setFilter('assetType', event.target.value)}>
              <option value="">All asset types</option>
              {(options.assetTypes || []).map(type => <option key={type} value={type}>{ASSET_TYPE_LABELS[type] || type}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="asset-status">Status</label>
            <select id="asset-status" className="form-select" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
              <option value="">All statuses</option>
              {(options.statuses || []).map(status => <option key={status} value={status}>{STATUS_LABELS[status] || status}</option>)}
            </select>
          </div>
        </div>
      </div>

      <Modal
        title={form.assetId ? `Upload New Version · ${selectedAsset?.title || 'Media Asset'}` : 'Upload Media Asset'}
        isOpen={showUploadModal}
        onClose={() => !uploading && closeUploadModal()}
        footer={
          <>
            <button className="btn btn--secondary" onClick={() => closeUploadModal()} disabled={uploading}>Cancel</button>
            <button className="btn btn--primary" onClick={uploadAsset} disabled={uploading || !form.file}>
              {uploading ? 'Uploading...' : form.assetId ? 'Upload Version' : 'Upload Asset'}
            </button>
          </>
        }
      >
        {form.assetId && selectedAsset && (
          <div className="media-version-banner">
            <strong>{selectedAsset.title}</strong>
            <span>Current latest: v{selectedAsset.versionNumber || 1}</span>
            <span>History: {selectedAsset.versionCount || selectedAsset.versions?.length || 1} versions</span>
          </div>
        )}

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="media-title">Title</label>
            <input id="media-title" className="form-input" value={form.title} onChange={(event) => setField('title', event.target.value)} placeholder="Leave blank to use filename" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="media-project">Project</label>
            <select id="media-project" className="form-select" value={form.projectId} onChange={(event) => setField('projectId', event.target.value)}>
              <option value="">No linked project</option>
              {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
            </select>
          </div>
        </div>
        <div className="form-grid form-grid--3">
          <div className="form-group">
            <label className="form-label" htmlFor="media-asset-type">Asset type</label>
            <select id="media-asset-type" className="form-select" value={form.assetType} onChange={(event) => setField('assetType', event.target.value)}>
              {(options.assetTypes || []).map(type => <option key={type} value={type}>{ASSET_TYPE_LABELS[type] || type}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="media-status">Status</label>
            <select id="media-status" className="form-select" value={form.status} onChange={(event) => setField('status', event.target.value)}>
              {(options.statuses || []).map(status => <option key={status} value={status}>{STATUS_LABELS[status] || status}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="media-version">Version</label>
            <input id="media-version" className="form-input" type="number" min="1" value={form.versionNumber} onChange={(event) => setField('versionNumber', event.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="media-tags">Tags</label>
          <input id="media-tags" className="form-input" value={form.tags} onChange={(event) => setField('tags', event.target.value)} placeholder="master, rollout, release-ready" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="media-notes">Notes</label>
          <textarea id="media-notes" className="form-textarea" value={form.notes} onChange={(event) => setField('notes', event.target.value)} placeholder="Approval notes, usage guidance, or where this asset fits in the rollout" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="media-file">
            File <span className="form-label__required">*</span>
          </label>
          <input id="media-file" className="form-input" type="file" onChange={(event) => setField('file', event.target.files?.[0] || null)} />
          <div className="form-hint">Every upload becomes a real version entry, so you can stop encoding project history in filenames like a cryptic oracle.</div>
        </div>
      </Modal>

      <Modal
        title={selectedAsset ? `${selectedAsset.title} · Version History` : 'Version History'}
        isOpen={showVersionsModal}
        onClose={() => setShowVersionsModal(false)}
        footer={
          <>
            {selectedAsset && <button className="btn btn--secondary" onClick={() => openNewVersionModal(selectedAsset)}>Upload New Version</button>}
            <button className="btn btn--primary" onClick={() => setShowVersionsModal(false)}>Close</button>
          </>
        }
      >
        {selectedAsset?.versions?.length ? (
          <div className="media-version-list" role="list" aria-label="Asset version history">
            {selectedAsset.versions.map((version, index) => (
              <div key={version.id || `${selectedAsset.id}-${version.versionNumber}`} className="media-version-item" role="listitem">
                <div className="media-version-item__top">
                  <div>
                    <div className="media-version-item__title">Version {version.versionNumber}</div>
                    <div className="media-version-item__meta">
                      <span>{version.originalName}</span>
                      <span>{formatBytes(version.fileSize)}</span>
                      <span>{formatDate(version.uploadedAt)}</span>
                    </div>
                  </div>
                  <div className="btn-group">
                    {index === 0 && <span className="tag">Latest</span>}
                    <span className={`media-asset-status media-asset-status--${version.status}`}>{STATUS_LABELS[version.status] || version.status}</span>
                  </div>
                </div>
                {Array.isArray(version.tags) && version.tags.length > 0 && (
                  <div className="media-asset-card__tags">
                    {version.tags.map(tag => <span key={`${version.id}-${tag}`} className="tag">{tag}</span>)}
                  </div>
                )}
                {version.notes && <div className="media-asset-card__notes">{version.notes}</div>}
                <div className="card__footer media-version-item__footer">
                  <a className="btn btn--secondary btn--sm" href={buildApiUrl(version.path)} target="_blank" rel="noreferrer">Open Version</a>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={'◈'}
            title="No versions yet"
            description="Once an asset has version history, each upload will appear here in descending order."
          />
        )}
      </Modal>

      <ConfirmActionModal
        isOpen={Boolean(confirmArchive)}
        title="Archive media asset"
        message={confirmArchive ? `Archive ${confirmArchive.title}? This archives the asset and its full version history. You can restore it later from Settings → Archive.` : ''}
        confirmLabel="Archive Asset"
        isWorking={archiveWorking}
        onConfirm={archiveAsset}
        onClose={() => !archiveWorking && setConfirmArchive(null)}
      />

      {filteredAssets.length === 0 ? (
        <EmptyState
          icon={'◈'}
          title="No media assets yet"
          description="Upload masters, artwork, stems, teaser files, and docs so each release has a proper home base — with version history intact from day one."
          action={<button className="btn btn--primary btn--lg" onClick={openNewAssetModal}>Upload First Asset</button>}
        />
      ) : view === 'list' ? (
        <div className="media-asset-list" role="list" aria-label="Media asset list">
          {filteredAssets.map((asset) => (
            <div key={asset.id} className="card media-asset-row" role="listitem">
              <div className="media-asset-row__main">
                <div className="media-asset-card__icon" aria-hidden="true">{getAssetIcon(asset)}</div>
                <div className="media-asset-row__content">
                  <div className="media-asset-card__title-row">
                    <div className="media-asset-card__title">{asset.title}</div>
                    <span className={`media-asset-status media-asset-status--${asset.status}`}>{STATUS_LABELS[asset.status] || asset.status}</span>
                  </div>
                  <div className="media-asset-card__meta">
                    <span>{ASSET_TYPE_LABELS[asset.assetType] || asset.assetType}</span>
                    <span>Latest v{asset.versionNumber || 1}</span>
                    <span>{asset.versionCount || asset.versions?.length || 1} versions</span>
                    <span>{formatBytes(asset.fileSize)}</span>
                    {asset.projectId && <span>{projectMap[asset.projectId]?.title || 'Linked project'}</span>}
                  </div>
                  {asset.notes && <div className="media-asset-card__notes">{asset.notes}</div>}
                </div>
              </div>
              {renderActions(asset)}
            </div>
          ))}
        </div>
      ) : (
        <div className="card-grid card-grid--auto" role="list" aria-label="Media asset grid">
          {filteredAssets.map((asset) => (
            <div key={asset.id} role="listitem">
              <div className="card media-asset-card">
                <div className="media-asset-card__header">
                  <div className="media-asset-card__icon" aria-hidden="true">{getAssetIcon(asset)}</div>
                  <span className={`media-asset-status media-asset-status--${asset.status}`}>{STATUS_LABELS[asset.status] || asset.status}</span>
                </div>
                <div className="media-asset-card__title">{asset.title}</div>
                <div className="media-asset-card__meta">
                  <span>{ASSET_TYPE_LABELS[asset.assetType] || asset.assetType}</span>
                  <span>Latest v{asset.versionNumber || 1}</span>
                  <span>{asset.versionCount || asset.versions?.length || 1} versions</span>
                  <span>{formatBytes(asset.fileSize)}</span>
                </div>
                <div className="media-asset-card__source">{asset.originalName}</div>
                {asset.projectId && (
                  <div className="media-asset-card__project">
                    Project: <strong>{projectMap[asset.projectId]?.title || 'Linked project'}</strong>
                  </div>
                )}
                {Array.isArray(asset.tags) && asset.tags.length > 0 && (
                  <div className="media-asset-card__tags">
                    {asset.tags.map(tag => <span key={tag} className="tag">{tag}</span>)}
                  </div>
                )}
                {asset.notes && <div className="media-asset-card__notes">{asset.notes}</div>}
                <div className="card__footer media-asset-card__footer">
                  {renderActions(asset)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
