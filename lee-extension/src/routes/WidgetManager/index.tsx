import { Outlet } from "react-router-dom"
import { useState, useEffect } from "react"
import { useRouting } from "~Shared/Context"
import { SideBar } from "./SideBar"
import { ChatWidget } from "../ChatWidget"
import { Resizer } from "~Shared/UI"

const WidgetManagerContent = () => {
  const { dashboardNav } = useRouting()
  const { activeWidget, setActiveWidget } = dashboardNav
  const [delayedWidget, setDelayedWidget] = useState(activeWidget)
  const [listWidth, setListWidth] = useState(500)
  const [isResizingList, setIsResizingList] = useState(false)

  useEffect(() => {
    if (activeWidget) {
      setDelayedWidget(activeWidget);
    } else {
      const timeout = setTimeout(() => {
        setDelayedWidget(null);
      }, 300)
      return () => clearTimeout(timeout)
    }
  }, [activeWidget])

  const isOpen = !!activeWidget

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden font-sans">
      <SideBar />

      <main 
        style={{ width: isOpen ? `${listWidth}px` : undefined }}
        className={`flex-col flex min-w-0 bg-white relative big:ml-16 ${!isResizingList ? 'transition-all duration-300 ease-in-out' : ''} ${
          isOpen ? 'hidden lg:flex flex-none' : 'flex-1'
        }`}
      >
        <Outlet />
      </main>

      {isOpen && (
        <Resizer 
          className="hidden lg:flex"
          onResizeStart={() => setIsResizingList(true)}
          onResize={(delta) => setListWidth(prev => Math.max(300, Math.min(800, prev + delta)))}
          onResizeEnd={() => setIsResizingList(false)}
        />
      )}

      <div 
        className={`hidden lg:flex flex-col z-20 bg-white transition-all duration-300 ease-in-out ${
          isOpen ? 'flex-1 opacity-100 translate-x-0 border-l border-gray-200' : 'w-0 opacity-0 translate-x-12 overflow-hidden border-transparent'
        }`}
      >
        {delayedWidget && (
          <ChatWidget 
            activeWidget={delayedWidget}
            onClose={() => setActiveWidget(null)} 
          />
        )}
      </div>
    </div>
  )
}

export const WidgetManager = () => {
  return (
    <WidgetManagerContent />
  )
}
