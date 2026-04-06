import React, { useState } from 'react';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import BrandKit from './pages/BrandKit';
import Calendar from './pages/Calendar';
import AIStudio from './pages/AIStudio';
import './styles/global.css';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: '⌂' },
  { id: 'projects', label: 'Music Projects', icon: '♫' },
  { id: 'brand', label: 'Brand Kit', icon: '◆' },
  { id: 'calendar', label: 'Content Calendar', icon: '▦' },
  { id: 'ai', label: 'AI Studio', icon: '✦' }
];

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');

  const renderPage = () => {
    switch (activePage) {
      case 'projects': return <Projects />;
      case 'brand': return <BrandKit />;
      case 'calendar': return <Calendar />;
      case 'ai': return <AIStudio />;
      default: return <Dashboard onNavigate={setActivePage} />;
    }
  };

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="sidebar-header">
          <h1 className="logo">CCC</h1>
          <p className="logo-sub">Content Creator Center</p>
        </div>
        <ul className="nav-list">
          {NAV_ITEMS.map(item => (
            <li key={item.id}>
              <button
                className={`nav-btn ${activePage === item.id ? 'active' : ''}`}
                onClick={() => setActivePage(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main className="main-content">
        {renderPage()}
      </main>
    </div>
  );
}
