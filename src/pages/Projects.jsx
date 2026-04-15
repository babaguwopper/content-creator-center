import React, { useState, useEffect, useCallback } from 'react';
import ConfirmActionModal from '../components/ConfirmActionModal';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { useApi } from '../hooks/useApi';

const STATUSES = ['idea', 'in-progress', 'mixing', 'done', 'released'];
const GENRES = ['Hip-Hop', 'R&B', 'Pop', 'Electronic', 'Rock', 'Jazz', 'Lo-Fi', 'Trap', 'Soul', 'Afrobeats', 'Drill', 'House', 'Other'];
const GENRE_COLORS = {
  'Hip-Hop': 'var(--track-red)', 'R&B': 'var(--track-plum)', 'Pop': 'var(--track-blue)',
  'Electronic': 'var(--track-teal)', 'Rock': 'var(--track-gold)', 'Jazz': 'var(--track-sage)',
  'Lo-Fi': 'var(--track-mint)', 'Trap': 'var(--track-red)', 'Soul': 'var(--track-plum)',
  'Afrobeats': 'var(--track-yellow)', 'Drill': 'var(--track-red)', 'House': 'var(--track-teal)',
  'Other': 'var(--text-muted)'
};

const EMPTY_FORM = { title: '', genre: '', bpm: '', key: '', mood: '', notes: '' };

export default function Projects({ onRefreshCounts }) {
  const [projects, setProjects] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [view, setView] = useState('grid');
  const [confirmArchive, setConfirmArchive] = useState(null);
  const [archiveWorking, setArchiveWorking] = useState(false);
  const { get, post, put } = useApi();
  const toast = useToast();

  const load = useCallback(() => {
    get('/api/projects').then(data => setProjects(data.projects || [])).catch(() => {});
  }, [get]);

  useEffect(() => { load(); }, [load]);

  const create = async () => {
    if (!form.title.trim()) return;
    try {
      await post('/api/projects', { ...form, bpm: form.bpm ? Number(form.bpm) : null });
      setForm(EMPTY_FORM);
      setShowModal(false);
      load();
      onRefreshCounts?.();
      toast('Project created', 'success');
    } catch { toast('Failed to create project', 'error'); }
  };

  const restoreProject = async (id, message = 'Project restored') => {
    try {
      await post(`/api/archive/projects/${id}/restore`, {});
      load();
      onRefreshCounts?.();
      toast(message, 'success');
    } catch {
      toast('Failed to restore project', 'error');
    }
  };

  const updateStatus = async (project, status) => {
    try {
      await put(`/api/projects/${project.id}`, { status });
      load();
      toast(
        status === 'released' ? 'Track released!' : `Project moved to ${status}`,
        'success',
        {
          action: {
            label: 'Undo',
            onClick: () => put(`/api/projects/${project.id}`, { status: project.status }).then(load)
          }
        }
      );
    } catch { toast('Failed to update status', 'error'); }
  };

  const archiveProject = async () => {
    if (!confirmArchive) return;
    setArchiveWorking(true);
    try {
      await post(`/api/archive/projects/${confirmArchive.id}`, {});
      load();
      onRefreshCounts?.();
      toast('Project archived', 'info', {
        action: {
          label: 'Undo',
          onClick: () => restoreProject(confirmArchive.id)
        },
        persist: true
      });
      setConfirmArchive(null);
    } catch { toast('Failed to archive project', 'error'); }
    setArchiveWorking(false);
  };

  const set = (key, val) => setForm(prev => ({ ...prev, [key]: val }));

  // Group by status for kanban view
  const byStatus = STATUSES.reduce((acc, s) => {
    acc[s] = projects.filter(p => p.status === s);
    return acc;
  }, {});

  const statusLabels = {
    idea: { label: 'Ideas', color: 'var(--info)' },
    'in-progress': { label: 'In Progress', color: 'var(--warning)' },
    mixing: { label: 'Mixing', color: 'var(--accent-400)' },
    done: { label: 'Done', color: 'var(--success)' },
    released: { label: 'Released', color: 'var(--success)' }
  };

  const renderProjectCard = (p) => (
    <div key={p.id} className="card project-card" role="article" aria-label={`Project: ${p.title}`}>
      <div
        className="project-card__color-bar"
        style={{ background: GENRE_COLORS[p.genre] || 'var(--accent-500)' }}
        aria-hidden="true"
      />
      <div className="project-card__top">
        <div>
          <div className="project-card__title">{p.title}</div>
          <div className="project-card__details">
            {p.genre && <span className="project-detail">{p.genre}</span>}
            {p.bpm && <span className="project-detail">{p.bpm} BPM</span>}
            {p.key && <span className="project-detail">{p.key}</span>}
          </div>
        </div>
        <span className={`badge badge--dot badge--${p.status}`}>{p.status}</span>
      </div>
      {p.mood && (
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 'var(--space-3)' }}>
          <strong>Mood:</strong> {p.mood}
        </div>
      )}
      {p.notes && <div className="project-card__notes">{p.notes}</div>}
      <div className="project-card__actions">
        <label className="sr-only" htmlFor={`status-${p.id}`}>Change status for {p.title}</label>
        <select
          id={`status-${p.id}`}
          className="form-select"
          value={p.status}
          onChange={e => updateStatus(p, e.target.value)}
          aria-label={`Status: ${p.status}`}
        >
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="project-card__actions-spacer" aria-hidden="true" />
        <button className="btn btn--danger btn--sm" onClick={() => setConfirmArchive(p)} aria-label={`Archive ${p.title}`}>
          Archive
        </button>
      </div>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">Music Projects</h1>
            <p className="page-header__subtitle">Track your songs from first idea to final release</p>
          </div>
          <div className="btn-group">
            <div className="view-toggle" role="radiogroup" aria-label="View style">
              <button
                className={`view-toggle__btn ${view === 'grid' ? 'view-toggle__btn--active' : ''}`}
                onClick={() => setView('grid')}
                role="radio"
                aria-checked={view === 'grid'}
              >Grid</button>
              <button
                className={`view-toggle__btn ${view === 'kanban' ? 'view-toggle__btn--active' : ''}`}
                onClick={() => setView('kanban')}
                role="radio"
                aria-checked={view === 'kanban'}
              >Board</button>
            </div>
            <button className="btn btn--primary" onClick={() => setShowModal(true)}>
              + New Project
            </button>
          </div>
        </div>
      </div>

      {/* Create Modal */}
      <Modal
        title="New Music Project"
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        footer={
          <>
            <button className="btn btn--secondary" onClick={() => setShowModal(false)}>Cancel</button>
            <button className="btn btn--primary" onClick={create} disabled={!form.title.trim()}>
              Create Project
            </button>
          </>
        }
      >
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="proj-title">
              Title <span className="form-label__required">*</span>
            </label>
            <input id="proj-title" className="form-input" value={form.title} onChange={e => set('title', e.target.value)} placeholder="Song title..." autoFocus />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="proj-genre">Genre</label>
            <select id="proj-genre" className="form-select" value={form.genre} onChange={e => set('genre', e.target.value)}>
              <option value="">Select genre</option>
              {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="proj-bpm">BPM</label>
            <input id="proj-bpm" className="form-input" type="number" value={form.bpm} onChange={e => set('bpm', e.target.value)} placeholder="140" min="40" max="300" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="proj-key">Key</label>
            <input id="proj-key" className="form-input" value={form.key} onChange={e => set('key', e.target.value)} placeholder="C minor" />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="proj-mood">Mood / Vibe</label>
          <input id="proj-mood" className="form-input" value={form.mood} onChange={e => set('mood', e.target.value)} placeholder="Dark, energetic, introspective..." />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="proj-notes">Notes</label>
          <textarea id="proj-notes" className="form-textarea" value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Ideas, references, inspiration..." />
        </div>
      </Modal>

      <ConfirmActionModal
        isOpen={Boolean(confirmArchive)}
        title="Archive project"
        message={confirmArchive ? `Archive ${confirmArchive.title}? You can restore it later from Settings → Archive.` : ''}
        confirmLabel="Archive Project"
        isWorking={archiveWorking}
        onConfirm={archiveProject}
        onClose={() => !archiveWorking && setConfirmArchive(null)}
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={'\u266B'}
          title="No projects yet"
          description="Start by creating your first music project. Track it from idea to release."
          action={<button className="btn btn--primary btn--lg" onClick={() => setShowModal(true)}>Create First Project</button>}
        />
      ) : view === 'kanban' ? (
        /* Kanban Board View */
        <div className="project-columns" role="list" aria-label="Project board">
          {STATUSES.map(status => (
            <div key={status} className="project-column" role="listitem">
              <div className="project-column__header">
                <span className="project-column__title" style={{ color: statusLabels[status].color }}>
                  {statusLabels[status].label}
                </span>
                <span className="project-column__count">{byStatus[status].length}</span>
              </div>
              {byStatus[status].map(renderProjectCard)}
            </div>
          ))}
        </div>
      ) : (
        /* Grid View */
        <div className="card-grid card-grid--auto" role="list" aria-label="Projects grid">
          {projects.map(p => (
            <div key={p.id} role="listitem">
              {renderProjectCard(p)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
