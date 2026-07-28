import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"

import { AuthProvider } from "./AuthContext"
import { RoutingProvider } from "./RoutingContext"
import { SyncProvider } from "./SyncContext"
import { UserProvider } from "./UserContext"
import { FilterProvider } from "./FilterContext"
import { OpportunitiesProvider } from "./OpportunitiesContext"
import { RemindersFilterProvider } from "./RemindersFilterContext"
import { RemindersProvider } from "./RemindersContext"
import { ToastProvider } from "./ToastContext"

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
            <SyncProvider>
              <FilterProvider>
                <OpportunitiesProvider>
                  <RemindersFilterProvider>
                    <RemindersProvider>
                      <ToastProvider>
                        {children}
                      </ToastProvider>
                    </RemindersProvider>
                  </RemindersFilterProvider>
                </OpportunitiesProvider>
              </FilterProvider>
            </SyncProvider>
          </UserProvider>
        </AuthProvider>
      </RoutingProvider>
    </QueryClientProvider >
  )
}

export default GlobalContext
