import React from 'react';

const NAV_SECTIONS = [
  {
    label: 'Create',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: '\u2302' },
      { id: 'projects', label: 'Music Projects', icon: '\u266B' },
      { id: 'ai', label: 'AI Studio', icon: '\u2726' },
    ]
  },
  {
    label: 'Manage',
    items: [
      { id: 'assets', label: 'Media Library', icon: '\u25C8' },
      { id: 'brand', label: 'Brand Kit', icon: '\u25C6' },
      { id: 'calendar', label: 'Content Calendar', icon: '\u25A6' },
      { id: 'connections', label: 'Connections', icon: '\u21C6' },
      { id: 'settings', label: 'Settings', icon: '\u2699' },
    ]
  }
];

export default function Sidebar({ activePage, onNavigate, counts, isMobileOpen, onClose, user, onLogout }) {
  const userName = user?.name || 'Creator';
  const userMeta = user?.email || user?.role || 'Authenticated session';
  const avatarLabel = userName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('') || 'CC';

  return (
    <aside
      className={`sidebar ${isMobileOpen ? 'sidebar--mobile-open' : ''}`}
      id="sidebar-navigation"
      role="navigation"
      aria-label="Main navigation"
    >
      <div className="sidebar__header">
        <div className="sidebar__brand">
          <div className="sidebar__logo" aria-hidden="true">C</div>
          <div className="sidebar__brand-text">
            <div className="sidebar__title">Creator Center</div>
            <div className="sidebar__subtitle">Music &middot; Brand &middot; Content</div>
          </div>
        </div>

        <button type="button" className="sidebar__close" onClick={onClose} aria-label="Close navigation menu">
          &times;
        </button>
      </div>

      <nav className="sidebar__nav">
        {NAV_SECTIONS.map(section => (
          <div key={section.label} className="nav-section" role="group" aria-label={section.label}>
            <div className="nav-section__label" aria-hidden="true">{section.label}</div>
            {section.items.map(item => (
              <button
                key={item.id}
                className={`nav-item ${activePage === item.id ? 'nav-item--active' : ''}`}
                onClick={() => onNavigate(item.id)}
                aria-current={activePage === item.id ? 'page' : undefined}
                title={item.label}
              >
                <span className="nav-item__icon" aria-hidden="true">{item.icon}</span>
                <span className="nav-item__label">{item.label}</span>
                {counts[item.id] > 0 && (
                  <span className="nav-item__badge" aria-label={`${counts[item.id]} items`}>
                    {counts[item.id]}
                  </span>
                )}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__user">
          <div className="sidebar__avatar" aria-hidden="true">{avatarLabel}</div>
          <div className="sidebar__user-info">
            <div className="sidebar__user-name">{userName}</div>
            <div className="sidebar__user-role">{userMeta}</div>
          </div>
        </div>

        <button
          type="button"
          className="sidebar__logout"
          onClick={() => {
            onClose?.();
            onLogout?.();
          }}
        >
          <span className="sidebar__logout-icon" aria-hidden="true">↪</span>
          <span className="sidebar__logout-label">Log out</span>
        </button>
      </div>
    </aside>
  );
}
