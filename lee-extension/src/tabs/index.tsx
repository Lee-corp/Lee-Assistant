import { MemoryRouter } from "react-router-dom"
import { Routing } from "~routes"

import GlobalContext from "~Shared/Context/GlobalContext";
import '../style.css'

function IndexPopup() {

  return (
    <GlobalContext>
      <MemoryRouter>
        <Routing />
      </MemoryRouter>
    </GlobalContext>
  )
}

export default IndexPopup
