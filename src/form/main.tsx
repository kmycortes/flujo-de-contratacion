import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ContractorFormApp } from './ContractorFormApp';
import '../index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ContractorFormApp />
  </StrictMode>
);
