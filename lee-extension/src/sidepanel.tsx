import { MemoryRouter } from "react-router-dom"
import { Routing } from "~routes"

import GlobalContext from "~Shared/Context/GlobalContext"
import "./style.css"
import { ExpandIndicator, NewTabButton } from "~Shared/UI"

function SidePanel() {
  return (
    <div className="relative h-[100vh] min-h-[600px] w-[100vw] overflow-hidden bg-white">
      
      <div className="h-full">
        <GlobalContext>
          <MemoryRouter>
            <Routing />
          </MemoryRouter>
        </GlobalContext>
      </div>
      <ExpandIndicator />
      <NewTabButton path={'/popup.html'} />
    </div>
  )
}

export default SidePanel
