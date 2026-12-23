import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { PasswordGateRoute, ProtectedRoute } from './routes/ProtectedRoute.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { ChangePasswordPage } from './pages/ChangePasswordPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { GalleryPage } from './pages/GalleryPage.jsx';
import { GalleryFolderPage } from './pages/GalleryFolderPage.jsx';
import { TripsPage } from './pages/TripsPage.jsx';
import { TripDetailPage } from './pages/TripDetailPage.jsx';
import { ChatPage } from './pages/ChatPage.jsx';
import { WallPage } from './pages/WallPage.jsx';
import { VaultPage } from './pages/VaultPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<PasswordGateRoute />}>
                <Route path="/change-password" element={<ChangePasswordPage />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/gallery/:id" element={<GalleryFolderPage />} />
                  <Route path="/trips" element={<TripsPage />} />
                  <Route path="/trips/:id" element={<TripDetailPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/wall" element={<WallPage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  <Route element={<ProtectedRoute adminOnly />}>
                    <Route path="/vault" element={<VaultPage />} />
                    <Route path="/admin" element={<AdminDashboardPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>

          <Toaster
            position="bottom-right"
            toastOptions={{
              style: {
                background: '#181818',
                color: '#F5F5F0',
                border: '2px solid #CCFF00',
                borderRadius: '0px',
                fontFamily: 'Space Grotesk, sans-serif',
                fontSize: '13px',
                fontWeight: 600,
              },
            }}
          />
        </SocketProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
