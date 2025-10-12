import { MemoryRouter } from "react-router-dom"
import { Routing } from "~routes"

import GlobalContext from "~Shared/Context/GlobalContext";
import './style.css'

function IndexPopup() {

  return (
    <div className="relative w-full h-screen">
      <GlobalContext>
        <MemoryRouter>
          <Routing />
        </MemoryRouter>
      </GlobalContext>
    </div>
  )
}

export default IndexPopup
