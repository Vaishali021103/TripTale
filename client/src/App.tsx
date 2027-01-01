import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AccessibilityPage } from './pages/AccessibilityPage';
import { AdminPage } from './pages/AdminPage';
import { AuthProvider, RequireAuth } from './components/Auth';
import { DashboardPage } from './pages/DashboardPage';
import { IdeaPage } from './pages/IdeaPage';
import { IdeasPage } from './pages/IdeasPage';
import { LandingPage } from './pages/LandingPage';
import { LibraryPage } from './pages/LibraryPage';
import { LoginPage } from './pages/LoginPage';
import { SettingsPage } from './pages/SettingsPage';
import { StrategistPage } from './pages/StrategistPage';
import { TrendsPage } from './pages/TrendsPage';
import { TripPage } from './pages/TripPage';
import { NewTripPage, TripsPage } from './pages/TripsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/accessibility" element={<AccessibilityPage />} />
          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/trips" element={<TripsPage />} />
            <Route path="/trips/new" element={<NewTripPage />} />
            <Route path="/trips/:tripId" element={<TripPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/strategist" element={<StrategistPage />} />
            <Route path="/ideas" element={<IdeasPage />} />
            <Route path="/ideas/:ideaId" element={<IdeaPage />} />
            <Route path="/trends" element={<TrendsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<AdminPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
