import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { CreateTripPage } from './pages/CreateTripPage';
import { TripWorkspacePage } from './pages/TripWorkspacePage';
import { ContentStudioPage } from './pages/ContentStudioPage';
import { ExportPage } from './pages/ExportPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/trips/new" element={<CreateTripPage />} />
        <Route path="/trips/:tripId" element={<TripWorkspacePage />} />
        <Route path="/trips/:tripId/studio" element={<ContentStudioPage />} />
        <Route path="/trips/:tripId/export" element={<ExportPage />} />
        <Route path="/studio" element={<ContentStudioPage />} />
        <Route path="/export" element={<ExportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
