import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AuthProvider, RequireAuth } from './components/Auth';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';

/*
 * Route-level code splitting: the landing and login pages ship in the main bundle (first paint), every
 * app page loads on demand. AppShell wraps its outlet in Suspense, so the sidebar stays while a page loads.
 */
const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));

const AccessibilityPage = named(() => import('./pages/AccessibilityPage'), 'AccessibilityPage');
const AdminPage = named(() => import('./pages/AdminPage'), 'AdminPage');
const DashboardPage = named(() => import('./pages/DashboardPage'), 'DashboardPage');
const IdeaPage = named(() => import('./pages/IdeaPage'), 'IdeaPage');
const IdeasPage = named(() => import('./pages/IdeasPage'), 'IdeasPage');
const LibraryPage = named(() => import('./pages/LibraryPage'), 'LibraryPage');
const SettingsPage = named(() => import('./pages/SettingsPage'), 'SettingsPage');
const StrategistPage = named(() => import('./pages/StrategistPage'), 'StrategistPage');
const TrendsPage = named(() => import('./pages/TrendsPage'), 'TrendsPage');
const TripPage = named(() => import('./pages/TripPage'), 'TripPage');
const TripsPage = named(() => import('./pages/TripsPage'), 'TripsPage');
const NewTripPage = named(() => import('./pages/TripsPage'), 'NewTripPage');

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/accessibility"
            element={
              <Suspense fallback={null}>
                <AccessibilityPage />
              </Suspense>
            }
          />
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
