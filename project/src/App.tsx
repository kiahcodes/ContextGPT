import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './components/theme-provider';
import { Toaster } from './components/ui/toaster';
import { LoginPage } from './pages/LoginPage';
import { ChatPage } from './pages/ChatPage';
import { FilesPage } from './pages/FilesPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { SettingsPage } from './pages/SettingsPage';
import { ProtectedRoute, PublicRoute } from './layouts/AppLayout';

function App() {
  return (
    <ThemeProvider defaultTheme="dark" storageKey="contextgpt-theme">
      <BrowserRouter>
        <Routes>
          <Route element={<PublicRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<LoginPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/chat">
              <Route index element={<Navigate to="new" replace />} />
              <Route path="new" element={<ChatPage />} />
              <Route path=":sessionId" element={<ChatPage />} />
            </Route>
            <Route path="/files" element={<FilesPage />} />
            <Route path="/monitoring" element={<MonitoringPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route path="/" element={<Navigate to="/chat/new" replace />} />
          <Route path="*" element={<Navigate to="/chat/new" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster />
    </ThemeProvider>
  );
}

export default App;
