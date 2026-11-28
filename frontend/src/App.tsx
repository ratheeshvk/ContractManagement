import { useEffect, useState } from 'react';
import { fetchHealth } from './api';
import './App.css';

function App() {
  const [apiStatus, setApiStatus] = useState('checking...');

  useEffect(() => {
    fetchHealth()
      .then((res) => setApiStatus(res.status))
      .catch(() => setApiStatus('unreachable'));
  }, []);

  return (
    <main className="app">
      <h1>Contract Management</h1>
      <p>API status: {apiStatus}</p>
    </main>
  );
}

export default App;
