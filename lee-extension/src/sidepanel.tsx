import { useEffect } from "react"
import { MemoryRouter } from "react-router-dom"

import { Routing } from "~routes"
import GlobalContext from "~Shared/Context/GlobalContext"

import "./style.css"

import { ExpandIndicator, NewTabButton } from "~Shared/UI"

function SidePanel() {
  useEffect(() => {
    chrome.runtime.sendMessage({ type: "SIDEBAR_OPENED" }).catch(() => {})
  }, [])

  return (
    <div className="relative h-[100vh] min-h-[600px] w-[100vw] overflow-hidden bg-white">
      <div className="h-full">
        <MemoryRouter>
          <GlobalContext>
            <Routing />
          </GlobalContext>
        </MemoryRouter>
      </div>
      <ExpandIndicator />
      <NewTabButton path={"/popup.html"} />
    </div>
  )
}

export default SidePanel
