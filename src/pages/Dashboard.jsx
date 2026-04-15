import React, { useState, useEffect } from 'react';
import WaveformBg from '../components/WaveformBg';
import { useApi } from '../hooks/useApi';
import { IDEA_GENERATOR_PROMPT } from '../lib/aiStudioConfig';

export default function Dashboard({ onNavigate, counts }) {
  const [recentProjects, setRecentProjects] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const { get } = useApi();

  useEffect(() => {
    get('/api/projects').then(data => {
      setRecentProjects((data.projects || []).slice(-3).reverse());
    }).catch(() => {});
    get('/api/calendar').then(data => {
      const now = new Date().setHours(0, 0, 0, 0);
      const upcoming = (data.events || [])
        .filter(e => new Date(e.date) >= now)
        .sort((a, b) => new Date(a.date) - new Date(b.date))
        .slice(0, 4);
      setUpcomingEvents(upcoming);
    }).catch(() => {});
  }, [get]);

  const quickActions = [
    {
      id: 'projects',
      icon: '\u266B',
      label: 'New Music Project',
      desc: 'Start tracking a new song or beat',
      bg: 'var(--accent-glow)',
      color: 'var(--accent-400)'
    },
    {
      id: 'ai',
      icon: '\u2726',
      label: 'AI Creative Assistant',
      desc: 'Generate lyrics, ideas, and strategies',
      bg: 'var(--info-dim)',
      color: 'var(--info)'
    },
    {
      id: 'calendar',
      icon: '\u25A6',
      label: 'Schedule Content',
      desc: 'Plan your next release or post',
      bg: 'var(--success-dim)',
      color: 'var(--success)'
    },
    {
      id: 'assets',
      icon: '\u25C8',
      label: 'Media Library',
      desc: 'Upload masters, artwork, stems, and docs',
      bg: 'var(--warning-dim)',
      color: 'var(--warning)'
    }
  ];

  const statusColors = {
    idea: 'var(--info)',
    'in-progress': 'var(--warning)',
    mixing: 'var(--accent-400)',
    done: 'var(--success)',
    released: 'var(--success)'
  };

  const launchIdeaGenerator = () => {
    onNavigate('ai', {
      context: 'ideas',
      prompt: IDEA_GENERATOR_PROMPT
    });
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-header__top">
          <div>
            <h1 className="page-header__title">Welcome Back</h1>
            <p className="page-header__subtitle">
              Your creative command center. Track projects, build your brand, and plan releases.
            </p>
          </div>
          <WaveformBg bars={16} />
        </div>
      </div>

      {/* Stats Row */}
      <div className="dashboard-stats" role="list" aria-label="Overview statistics">
        <div className="stat-card" role="listitem">
          <div className="stat-card__icon" aria-hidden="true">{'\u266B'}</div>
          <div className="stat-card__value">{counts.projects}</div>
          <div className="stat-card__label">Music Projects</div>
        </div>
        <div className="stat-card" role="listitem">
          <div className="stat-card__icon" aria-hidden="true">{'\u25C6'}</div>
          <div className="stat-card__value">{counts.brand}</div>
          <div className="stat-card__label">Brand Assets</div>
        </div>
        <div className="stat-card" role="listitem">
          <div className="stat-card__icon" aria-hidden="true">{'\u25A6'}</div>
          <div className="stat-card__value">{counts.calendar}</div>
          <div className="stat-card__label">Scheduled Content</div>
        </div>
        <div className="stat-card" role="listitem">
          <div className="stat-card__icon" aria-hidden="true">{'\u2726'}</div>
          <div className="stat-card__value">{counts.aiRuns || 0}</div>
          <div className="stat-card__label">AI Runs</div>
          <button className="btn btn--ghost btn--sm stat-card__cta" onClick={launchIdeaGenerator}>
            Idea Generator
          </button>
        </div>
      </div>

      {/* Bento Layout */}
      <div className="dashboard-bento">
        {/* Quick Actions - Main column */}
        <div className="dashboard-bento__main">
          <div className="section-label">Quick Actions</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {quickActions.map(action => (
              <button
                key={action.id}
                className="quick-action"
                onClick={() => onNavigate(action.id)}
                aria-label={`${action.label} — ${action.desc}`}
              >
                <div
                  className="quick-action__icon"
                  style={{ background: action.bg, color: action.color }}
                  aria-hidden="true"
                >
                  {action.icon}
                </div>
                <div>
                  <div className="quick-action__label">{action.label}</div>
                  <div className="quick-action__desc">{action.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Projects */}
        <div>
          <div className="section-label">Recent Projects</div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {recentProjects.length === 0 ? (
              <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                No projects yet
              </div>
            ) : (
              <div className="activity-feed" role="list">
                {recentProjects.map(p => (
                  <div key={p.id} className="activity-item" role="listitem">
                    <div
                      className="activity-item__dot"
                      style={{ background: statusColors[p.status] || 'var(--text-muted)' }}
                      aria-hidden="true"
                    />
                    <div className="activity-item__text">
                      <strong>{p.title}</strong>
                      {p.genre && <span style={{ color: 'var(--text-muted)' }}> &middot; {p.genre}</span>}
                    </div>
                    <button className="btn btn--ghost btn--sm activity-item__action" onClick={() => onNavigate('projects')}>
                      Open
                    </button>
                    <span className={`badge badge--dot badge--${p.status}`}>{p.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Content */}
        <div>
          <div className="section-label">Upcoming Content</div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {upcomingEvents.length === 0 ? (
              <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                Nothing scheduled
              </div>
            ) : (
              <div className="activity-feed" role="list">
                {upcomingEvents.map(e => (
                  <div key={e.id} className="activity-item" role="listitem">
                    <div
                      className="activity-item__dot"
                      style={{ background: e.status === 'published' ? 'var(--success)' : 'var(--info)' }}
                      aria-hidden="true"
                    />
                    <div className="activity-item__text">{e.title}</div>
                    <div className="activity-item__time">
                      {new Date(e.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
