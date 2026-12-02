import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { Layout } from './components/Layout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { OrdersPage } from './pages/OrdersPage.jsx';
import { InventoryPage } from './pages/InventoryPage.jsx';
import { ProcurementPage } from './pages/ProcurementPage.jsx';
import { TransportPage } from './pages/TransportPage.jsx';
import { FinancePage } from './pages/FinancePage.jsx';
import { OperationsPage } from './pages/OperationsPage.jsx';
import { AgentMonitoringPage } from './pages/AgentMonitoringPage.jsx';
import { ApprovalsPage } from './pages/ApprovalsPage.jsx';
import { ReportsPage } from './pages/ReportsPage.jsx';
import { UsersPage } from './pages/UsersPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { ArchitecturePage } from './pages/ArchitecturePage.jsx';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-sm text-slate-400">Restoring session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route
                path="orders"
                element={
                  <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="inventory"
                element={
                  <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                    <InventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="procurement"
                element={
                  <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                    <ProcurementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="transport"
                element={
                  <ProtectedRoute roles={['ADMIN', 'MANAGER']}>
                    <TransportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="finance"
                element={
                  <ProtectedRoute roles={['ADMIN', 'DIRECTOR']}>
                    <FinancePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="operations"
                element={
                  <ProtectedRoute roles={['ADMIN', 'MANAGER', 'DIRECTOR']}>
                    <OperationsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="agents" element={<AgentMonitoringPage />} />
              <Route
                path="approvals"
                element={
                  <ProtectedRoute roles={['ADMIN', 'MANAGER', 'DIRECTOR']}>
                    <ApprovalsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <ProtectedRoute roles={['ADMIN', 'DIRECTOR', 'VIEWER']}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="architecture" element={<ArchitecturePage />} />
              <Route
                path="users"
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="settings"
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
