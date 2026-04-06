import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API = 'http://localhost:3003';

const ASSET_TYPES = [
  { value: 'color', label: 'Color' },
  { value: 'font', label: 'Font' },
  { value: 'tagline', label: 'Tagline' },
  { value: 'voice-guideline', label: 'Voice Guideline' },
  { value: 'logo-note', label: 'Logo Note' },
  { value: 'social-handle', label: 'Social Handle' }
];

export default function BrandKit() {
  const [assets, setAssets] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'color', value: '', description: '' });

  const load = () => axios.get(`${API}/api/brand`).then(r => setAssets(r.data.assets || [])).catch(() => {});

  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.name.trim()) return;
    await axios.post(`${API}/api/brand`, form);
    setForm({ name: '', type: 'color', value: '', description: '' });
    setShowForm(false);
    load();
  };

  const remove = async (id) => {
    await axios.delete(`${API}/api/brand/${id}`);
    load();
  };

  const grouped = ASSET_TYPES.reduce((acc, t) => {
    acc[t.value] = assets.filter(a => a.type === t.value);
    return acc;
  }, {});

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h1 className="page-title">Brand Kit</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ Add Asset'}
        </button>
      </div>
      <p className="page-subtitle">Define your visual identity and brand voice</p>

      {showForm && (
        <div className="card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Name</label>
              <input className="form-input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Primary Purple" />
            </div>
            <div className="form-group">
              <label className="form-label">Type</label>
              <select className="form-select" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                {ASSET_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Value</label>
            <input className="form-input" value={form.value} onChange={e => setForm({ ...form, value: e.target.value })}
              placeholder={form.type === 'color' ? '#7c3aed' : 'Enter value...'} />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="form-textarea" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="How and when to use this asset..." style={{ minHeight: 60 }} />
          </div>
          <button className="btn btn-primary" onClick={create}>Add to Brand Kit</button>
        </div>
      )}

      {assets.length === 0 ? (
        <div className="empty-state">
          <p style={{ fontSize: 32 }}>◆</p>
          <p>No brand assets yet. Start building your identity!</p>
        </div>
      ) : (
        Object.entries(grouped).map(([type, items]) => {
          if (items.length === 0) return null;
          const typeLabel = ASSET_TYPES.find(t => t.value === type)?.label || type;
          return (
            <div key={type} style={{ marginBottom: 24 }}>
              <h3 style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{typeLabel}s</h3>
              <div className="card-grid">
                {items.map(a => (
                  <div key={a.id} className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                      <div>
                        <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {a.type === 'color' && (
                            <span style={{
                              display: 'inline-block', width: 16, height: 16, borderRadius: 4,
                              background: a.value, border: '1px solid var(--border)'
                            }} />
                          )}
                          {a.name}
                        </div>
                        <div className="card-meta">{a.value}</div>
                      </div>
                      <button className="btn btn-danger" onClick={() => remove(a.id)} style={{ fontSize: 11, padding: '4px 8px' }}>Remove</button>
                    </div>
                    {a.description && <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>{a.description}</p>}
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
