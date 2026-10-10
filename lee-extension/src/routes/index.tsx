import { Route, Routes } from "react-router-dom"

import { SignIn } from "./SignIn"
import { SignUp } from "./SignUp"
import { VerifyEmail } from "./VerifyEmail"
import { ForgotPassword } from "./ForgotPassword"
import { WidgetManager } from "./WidgetManager"
import { Opportunities } from "./Opportunities"
import { Reminders } from "./Reminders"
import { ConnectToSF } from "./ConnectToSF"
import { ConnectingSF } from "./ConnectingSF"
import { SetupIntegrations } from "./SetupIntegrations"
import { Settings } from "./Settings"
import { Splash } from "./Splash"
import ChatScreen from "./ChatScreen"
import OpportunityDetails from "./OpportunityDetails"
import { SFOpportunityResolver } from "./SFOpportunityResolver"
import CreateOpportunity from "./CreateOpportunity"

export const Routing = () => {

  return (
    <Routes>
      <Route path="/" element={<Splash />} />

      <Route element={<WidgetManager />}>
        <Route path="/reminders" element={<Reminders />} />
        <Route path="/opportunities" element={<Opportunities />} />
        <Route path="/settings" element={<Settings />} />
      </Route>

      <Route path="/signin" element={<SignIn />} />
      <Route path="/register" element={<SignUp />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/connect" element={<ConnectToSF />} />
      <Route path="/connecting" element={<ConnectingSF />} />
      <Route path="/setup-integrations" element={<SetupIntegrations />} />
      <Route path="/chat" element={<ChatScreen />} />
      <Route path="/opportunity-details" element={<OpportunityDetails />} />
      <Route path="/resolve-opportunity" element={<SFOpportunityResolver />} />
      <Route path="/create-opportunity" element={<CreateOpportunity />} />
    </Routes>
  )
}
