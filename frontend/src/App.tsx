import { useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useAuthStore } from '@/store/auth';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useShortcuts } from '@/hooks/useShortcuts';
import { useNavDirection } from '@/hooks/useNavDirection';
import { Sidebar } from '@/components/Sidebar';
import { AppHeader } from '@/components/AppHeader';
import { AIChat } from '@/components/AIChat';
import { SplashScreen } from '@/components/SplashScreen';
import { ToastViewport } from '@/components/ui/Toast';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { FAB } from '@/components/FAB';
import { SpotlightTour } from '@/components/SpotlightTour';

import Login from '@/pages/Login';
import Dashboard from '@/pages/Dashboard';
import Inventory from '@/pages/Inventory';
import Invoices from '@/pages/Invoices';
import Sales from '@/pages/Sales';
import Promotions from '@/pages/Promotions';
import Settings from '@/pages/Settings';
import Suppliers from '@/pages/Suppliers';
import Shipments from '@/pages/Shipments';
import Insights from '@/pages/Insights';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.accessToken);
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/**
 * Direction-aware page transitions — 12px slide + fade, 180ms. Forward
 * (deeper) enters from the trailing edge; in RTL that's the LEFT.
 */
function AnimatedRoutes() {
  const location = useLocation();
  const dir = useNavDirection();
  const offset = 12 * dir;

  const variants = {
    initial: { opacity: 0, x: -offset, y: dir === 0 ? 6 : 0 },
    animate: { opacity: 1, x: 0, y: 0 },
    exit:    { opacity: 0, x:  offset, y: 0 },
  };

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        variants={variants}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="h-full"
      >
        <Routes location={location}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/shipments" element={<Shipments />} />
          <Route path="/suppliers" element={<Suppliers />} />
          <Route path="/invoices" element={<Invoices />} />
          <Route path="/sales" element={<Sales />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/promotions" element={<Promotions />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  useWebSocket();
  useShortcuts();
  return (
    <div className="theme-app h-screen flex relative overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <AppHeader />
        <main className="flex-1 overflow-y-auto">
          {/* the sheet — measured margins, one max width, real rhythm */}
          <div className="max-w-[1240px] mx-auto px-4 lg:px-8 py-6 lg:py-8">
            {children}
          </div>
        </main>
      </div>
      {/* Floating widgets */}
      <AIChat />
      <FAB />
      <CommandPalette />
      <SpotlightTour />
    </div>
  );
}

export default function App() {
  const [booting, setBooting] = useState(true);

  return (
    // reducedMotion="user" makes every framer animation respect the OS
    // prefers-reduced-motion setting (transforms skipped, opacity kept).
    <MotionConfig reducedMotion="user">
      {booting && <SplashScreen onDone={() => setBooting(false)} />}
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/*"
          element={
            <RequireAuth>
              <Shell>
                <AnimatedRoutes />
              </Shell>
            </RequireAuth>
          }
        />
      </Routes>
      <ToastViewport />
    </MotionConfig>
  );
}
