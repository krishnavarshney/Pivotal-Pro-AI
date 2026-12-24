import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './src/App';
import { DndProvider } from 'react-dnd';
import { MotionConfig } from 'framer-motion';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { DashboardProvider } from './src/contexts/DashboardProvider';
import { SidebarProvider } from './src/components/ui/sidebar.tsx';
import { AuthProvider, useAuth } from './src/contexts/AuthProvider';
import { DataProvider } from './src/contexts/DataProvider';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import 'rc-slider/assets/index.css';
import './src/styles.css';

/** The key drops everything held in memory when somebody signs out or another account signs in. */
const SignedInState = () => {
  const { user } = useAuth();
  return (
    <DataProvider key={user?.id ?? 'signed-out'}>
      <DashboardProvider>
        <SidebarProvider>
          <App />
        </SidebarProvider>
      </DashboardProvider>
    </DataProvider>
  );
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = createRoot(rootElement);
root.render(
  <React.StrictMode>
    <AuthProvider>
        <MotionConfig reducedMotion="user">
            <DndProvider backend={HTML5Backend}>
                <SignedInState />
            </DndProvider>
        </MotionConfig>
    </AuthProvider>
  </React.StrictMode>
);