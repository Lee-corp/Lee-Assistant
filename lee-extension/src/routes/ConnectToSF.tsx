import { BASE_URL } from "~Shared/Api"
import { useAuthContext } from "~Shared/Context"
import { useRouting } from "~Shared/Context/RoutingContext"

export const ConnectToSF = () => {
  const { navigate } = useRouting()
  const { token, logout } = useAuthContext()

  const handleConnectToSalesforce = async () => {
    if (!token) {
      throw "Not connected"
    }
    navigate("/connecting")
  }

  const handleDisconnect = async () => {
    await logout()
    navigate("/")
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="w-full mb-8 flex items-center justify-center pt-8">
        <img
          src={require("/assets/icon.png")}
          alt="icon"
          className="w-10 h-10 rounded-full shadow-md"
        />
        <span className="ml-3 text-2xl font-semibold text-gray-800">Lee</span>
      </div>

      <div className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-8 mb-auto mt-28">
          <div className="text-center">
            <div className="mb-6">
              <div className="w-20 h-20 mx-auto mb-4 rounded-2xl flex items-center justify-center shadow-lg">
                <img
                  src={require("/assets/salesforce.svg")}
                  alt="Salesforce"
                  className="w-12 h-12"
                />
              </div>
            </div>

            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              Connect to Salesforce
            </h2>
            <p className="text-gray-600 mb-8 leading-relaxed">
              Connect your Salesforce account to access your opportunities and
              start intelligent conversations with Lee.
            </p>

            <div className="mb-8 space-y-3 text-left">
              <div className="flex items-center space-x-3">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <p className="text-sm text-gray-600">
                  Access your opportunities instantly
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <p className="text-sm text-gray-600">
                  AI-powered conversation insights
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <p className="text-sm text-gray-600">
                  Secure and encrypted connection
                </p>
              </div>
            </div>

            <button
              onClick={handleConnectToSalesforce}
              className="w-full py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white font-semibold rounded-full hover:from-blue-700 hover:to-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-300 transition-all duration-200 hover:scale-105 shadow-lg mb-4">
              <div className="flex items-center justify-center space-x-2">
                <span>Connect to Salesforce</span>
              </div>
            </button>

            <div className="my-6 flex items-center">
              <div className="flex-1 border-t border-gray-200"></div>
              <span className="px-4 text-sm text-gray-500">or</span>
              <div className="flex-1 border-t border-gray-200"></div>
            </div>

            <button
              onClick={() => navigate("/opportunities")}
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-green-600 text-white font-semibold rounded-full hover:from-emerald-600 hover:to-green-700 focus:outline-none focus:ring-4 focus:ring-emerald-300 transition-all duration-200 hover:scale-105 shadow-lg mb-4"
            >
              <div className="flex items-center justify-center space-x-2">
                <span>Skip for Now</span>
              </div>
            </button>

            <p className="text-xs text-gray-500 text-center mb-6">
              Create and manage opportunities manually. You can connect Salesforce anytime later.
            </p>

            <button
              onClick={handleDisconnect}
              className="w-full py-4 bg-gray-100 text-gray-700 font-semibold rounded-full hover:bg-gray-200 focus:outline-none focus:ring-4 focus:ring-gray-300 transition-all duration-200 hover:scale-105"
            >
              Log Out
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
