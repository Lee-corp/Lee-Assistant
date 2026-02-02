import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"

import { AuthProvider } from "./AuthContext"
import { RoutingProvider } from "./RoutingContext"
import { SyncProvider } from "./SyncContext"
import { UserProvider } from "./UserContext"

interface GlobalContextProps {
  children: React.ReactNode
}

export const GlobalContext: React.FC<GlobalContextProps> = ({ children }) => {
  const queryClient = new QueryClient()

  return (
    <QueryClientProvider client={queryClient}>
      <RoutingProvider>
        <AuthProvider>
          <UserProvider>
            <SyncProvider>{children}</SyncProvider>
          </UserProvider>
        </AuthProvider>
      </RoutingProvider>
    </QueryClientProvider>
  )
}

export default GlobalContext
