import React, { Suspense } from 'react';
import ReactDOM from 'react-dom/client';

// Saklar tampilan: tampilan baru (v2) secara default.
// Untuk kembali ke tampilan lama, buat file frontend/.env berisi:  REACT_APP_UI=old
const App = process.env.REACT_APP_UI === 'old'
  ? React.lazy(() => import('./App'))
  : React.lazy(() => import('./v2/AppV2'));

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <App />
    </Suspense>
  </React.StrictMode>
);
