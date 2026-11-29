import React from 'react';
import ReactDOM from 'react-dom/client';

import '~/assets/styles/global.css';

import { installerGestionnaireErreurs } from '~/lib/error-handler';

import App from './App';

installerGestionnaireErreurs();

const racine = document.getElementById('root');
if (!racine) throw new Error('Élément racine du tableau de bord introuvable');

ReactDOM.createRoot(racine).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
