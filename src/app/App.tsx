import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'

import { Shell } from './components/Shell'
import { Spinner } from './components/ui'
import { AuthProvider, useAuth } from './lib/auth'
import { Approvals } from './pages/Approvals'
import { Customers } from './pages/Customers'
import { Dashboard } from './pages/Dashboard'
import { Login } from './pages/Login'
import { NewOrder } from './pages/NewOrder'
import { Notifications } from './pages/Notifications'
import { OrderDetail } from './pages/OrderDetail'
import { Orders } from './pages/Orders'
import { Products } from './pages/Products'
import { SettingsPage } from './pages/Settings'

function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Spinner label="Restoring your session" />
  if (status === 'signed-out') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

function RequireManager() {
  const { user } = useAuth()
  if (user && user.role === 'sales') return <Navigate to="/" replace />
  return <Outlet />
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth />}>
            <Route element={<Shell />}>
              <Route index element={<Dashboard />} />
              <Route path="orders" element={<Orders />} />
              <Route path="orders/new" element={<NewOrder />} />
              <Route path="orders/:orderId" element={<OrderDetail />} />
              <Route path="products" element={<Products />} />
              <Route path="customers" element={<Customers />} />
              <Route element={<RequireManager />}>
                <Route path="approvals" element={<Approvals />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
