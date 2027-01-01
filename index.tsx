import React from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './src/contexts/AuthProvider';
import { Workspace } from './src/loadWorkspace';
import { SignedOut } from './src/views/auth/SignedOut';
import './src/styles.css';

/** The key drops everything held in memory when somebody signs out or another account signs in. */
const Root = () => {
  const { user, isLoading } = useAuth();
  return user && !isLoading && Workspace ? <Workspace key={user.id} /> : <SignedOut />;
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <MotionConfig reducedMotion="user">
        <Root />
      </MotionConfig>
    </AuthProvider>
  </React.StrictMode>
);
