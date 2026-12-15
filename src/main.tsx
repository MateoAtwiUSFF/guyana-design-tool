import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminPage } from './admin/AdminPage';
import { GalleryDesignPage, GalleryPage } from './cloud/GalleryPage';
import { MyDesignsHost } from './cloud/AccountControls';
import { SignInDialog } from './cloud/SignInDialog';
import { Designer } from './designer/Designer';
import { RenderTemplate } from './designer/RenderTemplate';
import { SharedView } from './designer/SharedView';
import { PrivacyPage, TermsPage } from './legal/LegalPage';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Designer />} />
        <Route path="/view" element={<SharedView />} />
        <Route path="/s/:id" element={<SharedView />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/gallery/:id" element={<GalleryDesignPage />} />
        <Route path="/render/:id" element={<RenderTemplate />} />
        <Route path="*" element={<Designer />} />
      </Routes>
      <SignInDialog />
      <MyDesignsHost />
    </BrowserRouter>
  </StrictMode>,
);
