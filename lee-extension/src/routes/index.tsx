import { Route, Routes } from "react-router-dom"

import { SignIn } from "./SignIn"
import { SignUp } from "./SignUp"
import { Opportunities } from "./Opportunities"
import { ConnectToSF } from "./ConnectToSF"
import { ConnectingSF } from "./ConnectingSF"
import { Splash } from "./Splash"
import ChatScreen from "./ChatScreen"
import OpportunityDetails from "./OpportunityDetails"
import { SFOpportunityResolver } from "./SFOpportunityResolver"
import CreateOpportunity from "./CreateOpportunity"
import { Alerts } from "./Alerts"

export const Routing = () => {

  return (
  <Routes>
    <Route path="/" element={<Splash />} />
    <Route path="/opportunities" element={<Opportunities/>} />
    <Route path="/signin" element={<SignIn />} />
    <Route path="/register" element={<SignUp />} />
    <Route path="/connect" element={<ConnectToSF />} />
    <Route path="/connecting" element={<ConnectingSF />} />
    <Route path="/chat" element={<ChatScreen />} />
    <Route path="/opportunity-details" element={<OpportunityDetails />} />
    <Route path="/resolve-opportunity" element={<SFOpportunityResolver />} />
    <Route path="/create-opportunity" element={<CreateOpportunity />} />
    <Route path="/alerts" element={<Alerts />} />
  </Routes>
  )
}
