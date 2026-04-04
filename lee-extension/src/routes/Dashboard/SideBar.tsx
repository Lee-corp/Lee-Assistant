import React, { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useAuthContext, useDashboardContext, useRouting } from "~Shared/Context"
import { Icons, Button } from "~Shared/UI"

interface MenuItem {
  id: string
  label: string
  icon: React.ReactNode
  path?: string
  onClick?: () => void
  bottom?: boolean
}

export const SideBar: React.FC = () => {
  const { navigate } = useRouting()
  const location = useLocation()
  const { logout } = useAuthContext()
  const { isDrawerOpen, setIsDrawerOpen, setIsSidebarHovered } = useDashboardContext()
  const [isHovered, setIsHovered] = useState(false)

  const handleHover = (hovered: boolean) => {
    setIsHovered(hovered)
    setIsSidebarHovered(hovered)
  }

  const menuItems: MenuItem[] = [
    {
      id: "opportunities",
      label: "Opportunities",
      icon: <Icons.Dashboard />,
      path: "/opportunities"
    },
    // {
    //   id: "reminders",
    //   label: "Reminders",
    //   icon: <Icons.Bell />,
    //   path: "/reminders"
    // },
    // {
    //   id: "settings",
    //   label: "Settings",
    //   icon: <Icons.Settings />,
    //   path: "/settings",
    //   bottom: true
    // },
    // {
    //   id: "account",
    //   label: "Account",
    //   icon: <Icons.User />,
    //   path: "/account",
    //   bottom: true
    // },
    {
      id: "logout",
      label: "Log Out",
      icon: <Icons.Logout />,
      onClick: async () => {
        await logout()
        navigate("/signin")
      },
      bottom: true
    }
  ]

  const topItems = menuItems.filter(item => !item.bottom)
  const bottomItems = menuItems.filter(item => item.bottom)

  const renderItem = (item: MenuItem) => {
    const isActive = item.path ? location.pathname === item.path : false
    const isLogout = item.id === "logout"

    return (
      <button
        key={item.id}
        onClick={() => {
          if (item.onClick) {
            item.onClick()
          } else if (item.path) {
            navigate(item.path)
          }
          setIsDrawerOpen(false)
        }}
        className={`w-full group flex items-center pl-[22px] pr-4 py-2.5 transition-all duration-300 outline-none font-sans
          ${isActive
            ? "text-brand-indigo bg-blue-100/30 border-r-4 border-brand-indigo"
            : `text-brand-gray/50 border-r-4 border-transparent ${isLogout ? "hover:bg-rose-50 hover:text-brand-rose" : "hover:bg-gray-100 hover:text-brand-indigo"}`
          }`}
      >
        <div className={`flex-shrink-0 transition-all duration-300 [&>svg]:w-5 [&>svg]:h-5 [&>svg]:stroke-[2]
          ${isActive ? "text-brand-indigo scale-110" : `group-hover:scale-110 ${isLogout ? "group-hover:text-brand-rose" : "group-hover:text-brand-indigo"}`}
        `}>
          {item.icon}
        </div>
        <span className={`ml-3 text-[13px] font-semibold whitespace-nowrap transition-all duration-300 overflow-hidden
          ${isHovered || isDrawerOpen ? "max-w-xs opacity-100" : "max-w-0 opacity-0"}
        `}>
          {item.label}
        </span>
      </button>
    )
  }

  return (
    <>
      <div
        className={`fixed inset-0 bg-slate-900/10 z-[100] transition-opacity duration-300 big:hidden
          ${isDrawerOpen ? "opacity-100 visible" : "opacity-0 invisible"}
        `}
        onClick={() => setIsDrawerOpen(false)}
      />

      <aside
        onMouseEnter={() => handleHover(true)}
        onMouseLeave={() => handleHover(false)}
        className={`fixed top-0 left-0 h-full bg-gray-50 border-r border-gray-200/50 z-[110] transition-all duration-300 cubic-bezier(0.4, 0, 0.2, 1) flex flex-col
          ${isDrawerOpen ? "translate-x-0 w-52" : "-translate-x-full big:translate-x-0"}
          ${!isDrawerOpen ? (isHovered ? "w-52 border-r-indigo-100/30" : "w-16") : ""}
        `}
      >

        <div className="flex items-center h-16 px-4 border-b border-gray-100/50">
          <div className="bg-gray-200/50 rounded-lg p-1">
            <Icons.Lee className="w-6 h-6 flex-shrink-0" />
          </div>
          <div className={`ml-3 transition-all duration-500 overflow-hidden font-sans ${isHovered || isDrawerOpen ? "max-w-xs opacity-100" : "max-w-0 opacity-0"}`}>
            <span className="block font-black text-base text-slate-700 tracking-tighter leading-none">Lee</span>
            <span className="text-[8px] font-bold uppercase tracking-[0.2em] text-brand-gray/40">Assistant</span>
          </div>
        </div>

        <nav className="flex-1 py-8 space-y-1 overflow-y-auto no-scrollbar">
          {topItems.map(renderItem)}
        </nav>

        <div className="py-8 border-t border-gray-100/50 space-y-1">
          {bottomItems.map(renderItem)}
        </div>
      </aside>
    </>
  )
}
