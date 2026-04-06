import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API = 'http://localhost:3003';

const STATUSES = ['idea', 'in-progress', 'mixing', 'done', 'released'];
const GENRES = ['Hip-Hop', 'R&B', 'Pop', 'Electronic', 'Rock', 'Jazz', 'Lo-Fi', 'Trap', 'Soul', 'Other'];

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', genre: '', bpm: '', key: '', mood: '', notes: '' });

  const load = () => axios.get(`${API}/api/projects`).then(r => setProjects(r.data.projects || [])).catch(() => {});

  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.title.trim()) return;
    await axios.post(`${API}/api/projects`, { ...form, bpm: form.bpm ? Number(form.bpm) : null });
    setForm({ title: '', genre: '', bpm: '', key: '', mood: '', notes: '' });
    setShowForm(false);
    load();
  };

  const updateStatus = async (id, status) => {
    await axios.put(`${API}/api/projects/${id}`, { status });
    load();
  };

  const remove = async (id) => {
    await axios.delete(`${API}/api/projects/${id}`);
    load();
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h1 className="page-title">Music Projects</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New Project'}
        </button>
      </div>
      <p className="page-subtitle">Track your songs from idea to release</p>

      {showForm && (
        <div className="card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Title</label>
              <input className="form-input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Song title..." />
            </div>
            <div className="form-group">
              <label className="form-label">Genre</label>
              <select className="form-select" value={form.genre} onChange={e => setForm({ ...form, genre: e.target.value })}>
                <option value="">Select genre</option>
                {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">BPM</label>
              <input className="form-input" type="number" value={form.bpm} onChange={e => setForm({ ...form, bpm: e.target.value })} placeholder="120" />
            </div>
            <div className="form-group">
              <label className="form-label">Key</label>
              <input className="form-input" value={form.key} onChange={e => setForm({ ...form, key: e.target.value })} placeholder="C minor" />
            </div>
            <div className="form-group">
              <label className="form-label">Mood</label>
              <input className="form-input" value={form.mood} onChange={e => setForm({ ...form, mood: e.target.value })} placeholder="Dark, energetic..." />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Notes</label>
            <textarea className="form-textarea" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Ideas, references, inspiration..." />
          </div>
          <button className="btn btn-primary" onClick={create}>Create Project</button>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="empty-state">
          <p style={{ fontSize: 32 }}>♫</p>
          <p>No projects yet. Create your first track!</p>
        </div>
      ) : (
        <div className="card-grid">
          {projects.map(p => (
            <div key={p.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                <div>
                  <div className="card-title">{p.title}</div>
                  <div className="card-meta">{[p.genre, p.bpm && `${p.bpm} BPM`, p.key].filter(Boolean).join(' · ')}</div>
                </div>
                <span className={`badge badge-${p.status}`}>{p.status}</span>
              </div>
              {p.mood && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8 }}>Mood: {p.mood}</div>}
              {p.notes && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{p.notes}</div>}
              <div className="btn-group">
                <select
                  className="form-select"
                  value={p.status}
                  onChange={e => updateStatus(p.id, e.target.value)}
                  style={{ width: 'auto', padding: '6px 10px', fontSize: 12 }}
                >
                  {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <button className="btn btn-danger" onClick={() => remove(p.id)} style={{ fontSize: 12, padding: '6px 12px' }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
