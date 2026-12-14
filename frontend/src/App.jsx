import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { Layout } from './components/Layout.jsx';
import { HomePage } from './pages/HomePage.jsx';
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
import { UsersPage } from './pages/Admin/UsersPage.jsx';
import { SettingsPage } from './pages/Admin/SettingsPage.jsx';
import { ArchitecturePage } from './pages/ArchitecturePage.jsx';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-sm text-slate-500">Restoring session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="architecture" element={<ArchitecturePage />} />
              <Route path="login" element={<LoginPage />} />
              <Route
                path="dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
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
              <Route
                path="agents"
                element={
                  <ProtectedRoute>
                    <AgentMonitoringPage />
                  </ProtectedRoute>
                }
              />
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
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </SocketProvider>
    </AuthProvider>
  );
}
