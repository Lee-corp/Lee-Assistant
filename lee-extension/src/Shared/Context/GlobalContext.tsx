import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"

import { AuthProvider } from "./AuthContext"
import { RoutingProvider } from "./RoutingContext"
import { SyncProvider } from "./SyncContext"
import { UserProvider } from "./UserContext"
import { FilterProvider } from "./FilterContext"
import { OpportunitiesProvider } from "./OpportunitiesContext"
import { DashboardProvider } from "./DashboardContext"

interface GlobalContextProps {
  children: React.ReactNode
}

export const GlobalContext: React.FC<GlobalContextProps> = ({ children }) => {
  const queryClient = new QueryClient()

  return (
    <QueryClientProvider client={queryClient}>
      <DashboardProvider>
        <RoutingProvider>
          <AuthProvider>
            <UserProvider>
              <SyncProvider>
                <FilterProvider>
                  <OpportunitiesProvider>{children}</OpportunitiesProvider>
                </FilterProvider>
              </SyncProvider>
            </UserProvider>
          </AuthProvider>
        </RoutingProvider>
      </DashboardProvider>
    </QueryClientProvider >
  )
}

export default GlobalContext
