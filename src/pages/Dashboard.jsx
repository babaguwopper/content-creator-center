import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API = 'http://localhost:3003';

export default function Dashboard({ onNavigate }) {
  const [stats, setStats] = useState({ projects: 0, brand: 0, calendar: 0 });

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/api/projects`).catch(() => ({ data: { projects: [] } })),
      axios.get(`${API}/api/brand`).catch(() => ({ data: { assets: [] } })),
      axios.get(`${API}/api/calendar`).catch(() => ({ data: { events: [] } }))
    ]).then(([p, b, c]) => {
      setStats({
        projects: p.data.projects?.length || 0,
        brand: b.data.assets?.length || 0,
        calendar: c.data.events?.length || 0
      });
    });
  }, []);

  const quickActions = [
    { label: 'New Music Project', page: 'projects', color: 'var(--accent)' },
    { label: 'AI Creative Assistant', page: 'ai', color: 'var(--info)' },
    { label: 'Plan Content', page: 'calendar', color: 'var(--success)' },
    { label: 'Brand Kit', page: 'brand', color: 'var(--warning)' }
  ];

  return (
    <div>
      <h1 className="page-title">Welcome Back</h1>
      <p className="page-subtitle">Your creative command center</p>

      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-value">{stats.projects}</div>
          <div className="stat-label">Music Projects</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.brand}</div>
          <div className="stat-label">Brand Assets</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.calendar}</div>
          <div className="stat-label">Scheduled Content</div>
        </div>
      </div>

      <h2 style={{ fontSize: 18, marginBottom: 16 }}>Quick Actions</h2>
      <div className="card-grid">
        {quickActions.map(action => (
          <button
            key={action.page}
            className="card"
            onClick={() => onNavigate(action.page)}
            style={{ cursor: 'pointer', textAlign: 'left', border: `1px solid ${action.color}30` }}
          >
            <div style={{ color: action.color, fontWeight: 600, fontSize: 15 }}>
              {action.label}
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
              Click to get started
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
