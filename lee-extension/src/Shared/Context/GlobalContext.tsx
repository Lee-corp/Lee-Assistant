import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AuthProvider } from './AuthContext';
import { UserProvider } from './UserContext';
import { RoutingProvider } from './RoutingContext';

interface GlobalContextProps {
  children: React.ReactNode;
}

export const GlobalContext: React.FC<GlobalContextProps> = ({ children }) => {
  const queryClient = new QueryClient();
 
  return (
    <QueryClientProvider client={queryClient}>
      <RoutingProvider>
        <AuthProvider>
          <UserProvider>
            {children}
          </UserProvider>
        </AuthProvider>
      </RoutingProvider>
    </QueryClientProvider>
  );
};

export default GlobalContext;
