import { useEffect, useState } from 'react';
import { fetchHealth } from './api';
import { ThemeToggle } from './components/ThemeToggle';
import { ThemePreview } from './pages/ThemePreview';
import './App.css';

function App() {
  const [apiStatus, setApiStatus] = useState('checking...');

  useEffect(() => {
    fetchHealth()
      .then((res) => setApiStatus(res.status))
      .catch(() => setApiStatus('unreachable'));
  }, []);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">N</span>
          Northstar CLM
        </div>
        <nav className="nav">
          <a className="nav-item" href="#">Contracts</a>
          <a className="nav-item" href="#">My approvals<span className="nav-badge">3</span></a>
          <a className="nav-item active" href="#" aria-current="page">Theme</a>
        </nav>
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="subtle">API: {apiStatus}</span>
          <span className="spacer" />
          <ThemeToggle />
          <span className="user-chip">Ravi Kumar · Legal</span>
        </header>
        <main className="content">
          <ThemePreview />
        </main>
      </div>
    </div>
  );
}

export default App;
