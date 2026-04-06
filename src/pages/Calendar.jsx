import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API = 'http://localhost:3003';

const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'Twitter/X', 'Spotify', 'SoundCloud', 'Apple Music', 'Bandcamp', 'Website', 'Other'];
const CONTENT_TYPES = ['Single Release', 'Music Video', 'Behind the Scenes', 'Reel/Short', 'Story', 'Cover Art Reveal', 'Lyrics Post', 'Live Stream', 'Merch Drop', 'Blog Post'];

export default function Calendar() {
  const [events, setEvents] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', date: '', platform: '', contentType: '', description: '' });

  const load = () => axios.get(`${API}/api/calendar`).then(r => setEvents(r.data.events || [])).catch(() => {});

  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.title.trim() || !form.date) return;
    await axios.post(`${API}/api/calendar`, form);
    setForm({ title: '', date: '', platform: '', contentType: '', description: '' });
    setShowForm(false);
    load();
  };

  const updateStatus = async (id, status) => {
    await axios.put(`${API}/api/calendar/${id}`, { status });
    load();
  };

  const remove = async (id) => {
    await axios.delete(`${API}/api/calendar/${id}`);
    load();
  };

  const sorted = [...events].sort((a, b) => new Date(a.date) - new Date(b.date));
  const upcoming = sorted.filter(e => new Date(e.date) >= new Date().setHours(0, 0, 0, 0));
  const past = sorted.filter(e => new Date(e.date) < new Date().setHours(0, 0, 0, 0));

  const renderEvent = (e) => (
    <div key={e.id} className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
        <div>
          <div className="card-title">{e.title}</div>
          <div className="card-meta">
            {new Date(e.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            {e.platform && ` · ${e.platform}`}
            {e.contentType && ` · ${e.contentType}`}
          </div>
        </div>
        <span className={`badge badge-${e.status}`}>{e.status}</span>
      </div>
      {e.description && <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>{e.description}</p>}
      <div className="btn-group">
        {e.status === 'planned' && (
          <button className="btn btn-primary" onClick={() => updateStatus(e.id, 'published')} style={{ fontSize: 12, padding: '6px 12px' }}>
            Mark Published
          </button>
        )}
        <button className="btn btn-danger" onClick={() => remove(e.id)} style={{ fontSize: 12, padding: '6px 12px' }}>Delete</button>
      </div>
    </div>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h1 className="page-title">Content Calendar</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ Schedule Content'}
        </button>
      </div>
      <p className="page-subtitle">Plan your releases and content drops</p>

      {showForm && (
        <div className="card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Title</label>
              <input className="form-input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Content title..." />
            </div>
            <div className="form-group">
              <label className="form-label">Date</label>
              <input className="form-input" type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Platform</label>
              <select className="form-select" value={form.platform} onChange={e => setForm({ ...form, platform: e.target.value })}>
                <option value="">Select platform</option>
                {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Content Type</label>
              <select className="form-select" value={form.contentType} onChange={e => setForm({ ...form, contentType: e.target.value })}>
                <option value="">Select type</option>
                {CONTENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="form-textarea" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="What's the plan for this content?" style={{ minHeight: 60 }} />
          </div>
          <button className="btn btn-primary" onClick={create}>Schedule</button>
        </div>
      )}

      {events.length === 0 ? (
        <div className="empty-state">
          <p style={{ fontSize: 32 }}>▦</p>
          <p>No content scheduled. Start planning your drops!</p>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <div style={{ marginBottom: 32 }}>
              <h3 style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Upcoming</h3>
              <div className="card-grid">{upcoming.map(renderEvent)}</div>
            </div>
          )}
          {past.length > 0 && (
            <div>
              <h3 style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Past</h3>
              <div className="card-grid">{past.map(renderEvent)}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
