import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MyDesignsHost } from './cloud/AccountControls';
import { SignInDialog } from './cloud/SignInDialog';
import { Designer } from './designer/Designer';
import './styles.css';

// The designer loads first; every other page (and the 3D engine) is fetched
// only when it is opened, so the first visit downloads less.
const AdminPage = lazy(() => import('./admin/AdminPage').then((m) => ({ default: m.AdminPage })));
const GalleryPage = lazy(() => import('./cloud/GalleryPage').then((m) => ({ default: m.GalleryPage })));
const GalleryDesignPage = lazy(() => import('./cloud/GalleryPage').then((m) => ({ default: m.GalleryDesignPage })));
const RenderTemplate = lazy(() => import('./designer/RenderTemplate').then((m) => ({ default: m.RenderTemplate })));
const SharedView = lazy(() => import('./designer/SharedView').then((m) => ({ default: m.SharedView })));
const PrivacyPage = lazy(() => import('./legal/LegalPage').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./legal/LegalPage').then((m) => ({ default: m.TermsPage })));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<div className="shared-msg">Loading…</div>}>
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
      </Suspense>
      <SignInDialog />
      <MyDesignsHost />
    </BrowserRouter>
  </StrictMode>,
);
