import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// The variable Inter file is bundled locally. Custom UI runs inside a Jira
// iframe, so loading a remote font would depend on the host's CSP.
import '@fontsource-variable/inter';
import './index.css';

// Standard React 18 entry point. StrictMode is intentionally enabled so that
// accidental side effects in render are caught during development.
const container = document.getElementById('root');

if (!container) {
  throw new Error('BusinessHub: #root element was not found in index.html');
}

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
