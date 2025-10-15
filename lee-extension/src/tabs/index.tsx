import { MemoryRouter } from "react-router-dom"
import { Routing } from "~routes"

import GlobalContext from "~Shared/Context/GlobalContext";
import '../style.css'

function IndexPopup() {

  return (
    <MemoryRouter>
      <GlobalContext>
        <Routing />
      </GlobalContext>
    </MemoryRouter>
  )
}

export default IndexPopup
