import { Route, Routes } from "react-router-dom"

import { SignIn } from "./SignIn"
import { SignUp } from "./SignUp"
import { Dashboard } from "./Dashboard/Dashboard"
import { Opportunities } from "./Dashboard/Opportunities/Opportunities"
import { Reminders } from "./Dashboard/Reminders"
import { Settings } from "./Dashboard/Settings"
import { Account } from "./Dashboard/Account"
import { ConnectToSF } from "./ConnectToSF"
import { ConnectingSF } from "./ConnectingSF"
import { Splash } from "./Splash"
import ChatScreen from "./ChatScreen"
import OpportunityDetails from "./OpportunityDetails"
import { SFOpportunityResolver } from "./SFOpportunityResolver"
import CreateOpportunity from "./CreateOpportunity"

export const Routing = () => {

  return (
      <Routes>
        <Route path="/" element={<Splash />} />

        <Route element={<Dashboard />}>
          <Route path="/opportunities" element={<Opportunities />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/account" element={<Account />} />
        </Route>

        <Route path="/signin" element={<SignIn />} />
        <Route path="/register" element={<SignUp />} />
        <Route path="/connect" element={<ConnectToSF />} />
        <Route path="/connecting" element={<ConnectingSF />} />
        <Route path="/chat" element={<ChatScreen />} />
        <Route path="/opportunity-details" element={<OpportunityDetails />} />
        <Route path="/resolve-opportunity" element={<SFOpportunityResolver />} />
        <Route path="/create-opportunity" element={<CreateOpportunity />} />
      </Routes>
  )
}
