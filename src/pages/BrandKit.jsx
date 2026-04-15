import React, { useState, useEffect, useCallback } from 'react';
import ConfirmActionModal from '../components/ConfirmActionModal';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { useApi } from '../hooks/useApi';

const ASSET_TYPES = [
  { value: 'color',           label: 'Colors',           icon: '\u25CF', bg: 'var(--accent-glow)',  color: 'var(--accent-400)' },
  { value: 'font',            label: 'Fonts',            icon: 'Aa',     bg: 'var(--info-dim)',     color: 'var(--info)' },
  { value: 'tagline',         label: 'Taglines',         icon: '\u275D', bg: 'var(--warning-dim)',  color: 'var(--warning)' },
  { value: 'voice-guideline', label: 'Voice Guidelines', icon: '\u2630', bg: 'var(--success-dim)',  color: 'var(--success)' },
  { value: 'logo-note',       label: 'Logo Notes',       icon: '\u2B21', bg: 'var(--danger-dim)',   color: 'var(--danger)' },
  { value: 'social-handle',   label: 'Social Handles',   icon: '@',      bg: 'var(--info-dim)',     color: 'var(--info)' }
];

const EMPTY_FORM = { name: '', type: 'color', value: '', description: '' };

export default function BrandKit({ onRefreshCounts }) {
  const [assets, setAssets] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingAsset, setEditingAsset] = useState(null);
  const [confirmArchive, setConfirmArchive] = useState(null);
  const [archiveWorking, setArchiveWorking] = useState(false);
  const { get, post, put } = useApi();
  const toast = useToast();

  const load = useCallback(() => {
    get('/api/brand').then(data => setAssets(data.assets || [])).catch(() => {});
  }, [get]);

  useEffect(() => { load(); }, [load]);

  const closeModal = () => {
    setShowModal(false);
    setEditingAsset(null);
    setForm(EMPTY_FORM);
  };

  const openCreateModal = () => {
    setEditingAsset(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEditModal = (asset) => {
    setEditingAsset(asset);
    setForm({
      name: asset.name || '',
      type: asset.type || 'color',
      value: asset.value || '',
      description: asset.description || ''
    });
    setShowModal(true);
  };

  const save = async () => {
    if (!form.name.trim() || !form.type) return;
    try {
      if (editingAsset) {
        await put(`/api/brand/${editingAsset.id}`, form);
      } else {
        await post('/api/brand', form);
      }
      load();
      onRefreshCounts?.();
      toast(editingAsset ? 'Brand asset updated' : 'Brand asset added', 'success');
      closeModal();
    } catch { toast(editingAsset ? 'Failed to update asset' : 'Failed to add asset', 'error'); }
  };

  const restoreAsset = async (id) => {
    try {
      await post(`/api/archive/brandAssets/${id}/restore`, {});
      load();
      onRefreshCounts?.();
      toast('Asset restored', 'success');
    } catch { toast('Failed to restore asset', 'error'); }
  };

  const archiveAsset = async () => {
    if (!confirmArchive) return;
    setArchiveWorking(true);
    try {
      await post(`/api/archive/brandAssets/${confirmArchive.id}`, {});
      load();
      onRefreshCounts?.();
      toast('Asset archived', 'info', {
        action: { label: 'Undo', onClick: () => restoreAsset(confirmArchive.id) },
        persist: true
      });
      setConfirmArchive(null);
    } catch { toast('Failed to archive asset', 'error'); }
    setArchiveWorking(false);
  };

  const set = (key, val) => setForm(prev => ({ ...prev, [key]: val }));

  // Group assets by type
  const grouped = ASSET_TYPES.reduce((acc, t) => {
    acc[t.value] = assets.filter(a => a.type === t.value);
    return acc;
  }, {});

  const placeholders = {
    color: '#7c3aed',
    font: 'Inter, 600 weight',
    tagline: 'Making noise that matters',
    'voice-guideline': 'Bold, authentic, confident...',
    'logo-note': 'Minimal wordmark, purple gradient',
    'social-handle': '@yourcreatorname'
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">Brand Kit</h1>
            <p className="page-header__subtitle">Define your visual identity and brand voice in one place</p>
          </div>
          <button className="btn btn--primary" onClick={openCreateModal}>
            + Add Asset
          </button>
        </div>
      </div>

      {/* Create Modal */}
      <Modal
        title={editingAsset ? 'Edit Brand Asset' : 'Add Brand Asset'}
        isOpen={showModal}
        onClose={closeModal}
        footer={
          <>
            <button className="btn btn--secondary" onClick={closeModal}>Cancel</button>
            <button className="btn btn--primary" onClick={save} disabled={!form.name.trim()}>
              {editingAsset ? 'Save Changes' : 'Add to Brand Kit'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="brand-name">
              Name <span className="form-label__required">*</span>
            </label>
            <input id="brand-name" className="form-input" value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Primary Purple" autoFocus />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="brand-type">Type</label>
            <select id="brand-type" className="form-select" value={form.type} onChange={e => set('type', e.target.value)}>
              {ASSET_TYPES.map(t => <option key={t.value} value={t.value}>{t.label.replace(/s$/, '')}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="brand-value">Value</label>
          <input
            id="brand-value"
            className="form-input"
            value={form.value}
            onChange={e => set('value', e.target.value)}
            placeholder={placeholders[form.type] || 'Enter value...'}
          />
          {form.type === 'color' && form.value && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
              <div className="swatch" style={{ background: form.value }} />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                Preview
              </span>
            </div>
          )}
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="brand-desc">Description</label>
          <textarea id="brand-desc" className="form-textarea" value={form.description} onChange={e => set('description', e.target.value)} placeholder="How and when to use this asset..." style={{ minHeight: 60 }} />
        </div>
      </Modal>

      {assets.length === 0 ? (
        <EmptyState
          icon={'\u25C6'}
          title="No brand assets yet"
          description="Start building your brand identity. Add colors, fonts, taglines, and voice guidelines."
          action={<button className="btn btn--primary btn--lg" onClick={openCreateModal}>Add First Asset</button>}
        />
      ) : (
        ASSET_TYPES.map(type => {
          const items = grouped[type.value];
          if (items.length === 0) return null;

          return (
            <div key={type.value} className="brand-section" role="region" aria-label={type.label}>
              <div className="brand-section__header">
                <div className="brand-section__icon" style={{ background: type.bg, color: type.color }}>
                  {type.icon}
                </div>
                <span className="brand-section__title">{type.label}</span>
                <span className="brand-section__count">{items.length}</span>
              </div>

              {type.value === 'color' ? (
                /* Special color palette display */
                <div className="color-grid" role="list">
                  {items.map(a => (
                    <div key={a.id} className="color-card" role="listitem" aria-label={`${a.name}: ${a.value}`}>
                      <div className="color-card__swatch" style={{ background: a.value || 'var(--bg-overlay)' }} />
                      <div className="color-card__info">
                        <div className="color-card__name">{a.name}</div>
                        <div className="color-card__value">{a.value}</div>
                        {a.description && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4 }}>{a.description}</div>
                        )}
                        <div className="color-card__actions">
                          <button className="btn btn--secondary btn--sm" onClick={() => openEditModal(a)} aria-label={`Edit ${a.name}`}>
                            Edit
                          </button>
                          <button className="btn btn--danger btn--sm" onClick={() => setConfirmArchive(a)} aria-label={`Archive ${a.name}`}>
                            Archive
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                /* Standard card grid */
                <div className="card-grid card-grid--auto" role="list">
                  {items.map(a => (
                    <div key={a.id} className="card" role="listitem">
                      <div className="card__header">
                        <div>
                          <div className="card__title">{a.name}</div>
                          <div className="card__meta">{a.value}</div>
                        </div>
                        <div className="btn-group">
                          <button className="btn btn--secondary btn--sm" onClick={() => openEditModal(a)} aria-label={`Edit ${a.name}`}>
                            Edit
                          </button>
                          <button className="btn btn--danger btn--sm" onClick={() => setConfirmArchive(a)} aria-label={`Archive ${a.name}`}>
                            Archive
                          </button>
                        </div>
                      </div>
                      {a.description && <div className="card__body">{a.description}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmArchive)}
        title="Archive brand asset"
        message={confirmArchive ? `Archive ${confirmArchive.name}? You can restore it later from Settings → Archive.` : ''}
        confirmLabel="Archive Asset"
        isWorking={archiveWorking}
        onConfirm={archiveAsset}
        onClose={() => !archiveWorking && setConfirmArchive(null)}
      />
    </div>
  );
}
