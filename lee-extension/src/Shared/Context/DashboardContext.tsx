import React, { createContext, useContext, useState } from "react"
import type { Opportunity } from "~Shared/Types"

export type WidgetType = 'opportunity-chat' | 'opportunity-create'

export interface ActiveWidget {
  type: WidgetType
  opportunity?: Opportunity
}

interface DashboardContextType {
  isDrawerOpen: boolean
  setIsDrawerOpen: (open: boolean) => void
  toggleDrawer: () => void
  isSidebarHovered: boolean
  setIsSidebarHovered: (hovered: boolean) => void
  activeWidget: ActiveWidget | null
  setActiveWidget: (widget: ActiveWidget | null) => void
}

const DashboardContext = createContext<DashboardContextType | undefined>(undefined)

export const DashboardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isSidebarHovered, setIsSidebarHovered] = useState(false)
  const [activeWidget, setActiveWidget] = useState<ActiveWidget | null>(null)

  const toggleDrawer = () => setIsDrawerOpen((prev) => !prev)

  return (
    <DashboardContext.Provider value={{
      isDrawerOpen,
      setIsDrawerOpen,
      toggleDrawer,
      isSidebarHovered,
      setIsSidebarHovered,
      activeWidget,
      setActiveWidget
    }}>
      {children}
    </DashboardContext.Provider>
  )
}

export const useDashboardContext = () => {
  const context = useContext(DashboardContext)
  if (!context) {
    throw new Error("useDashboardContext must be used within a DashboardProvider")
  }
  return context
}
