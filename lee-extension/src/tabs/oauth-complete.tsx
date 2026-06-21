import { useEffect, useState } from "react"
import { storage } from "~Shared/Config"
import { TOKEN_KEY, REFRESH_TOKEN_KEY } from "~Shared/Constants"
import "../style.css"

type OAuthState = "processing" | "success" | "error"

function OAuthComplete() {
  const [state, setState] = useState<OAuthState>("processing")
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    const processOAuth = async () => {
      try {
        const hash = location.hash.slice(1)
        if (!hash) {
          setState("error")
          setErrorMsg("No tokens received")
          return
        }

        const params = new URLSearchParams(hash)
        const accessToken = params.get("access_token")
        const refreshToken = params.get("refresh_token")

        if (!accessToken || !refreshToken) {
          setState("error")
          setErrorMsg("Missing tokens in response")
          return
        }

        await storage.set(TOKEN_KEY, accessToken)
        await storage.set(REFRESH_TOKEN_KEY, refreshToken)

        setState("success")

        chrome.runtime.sendMessage({ type: "OAUTH_COMPLETE" }).catch(() => {})

        setTimeout(() => window.close(), 1500)
      } catch (err: any) {
        setState("error")
        setErrorMsg(err?.message ?? "OAuth processing failed")
      }
    }

    processOAuth()
  }, [])

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-8 text-center">
          {state === "processing" && (
            <>
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-indigo-50 flex items-center justify-center shadow-lg">
                <svg className="w-8 h-8 text-indigo-600 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Signing you in...</h2>
            </>
          )}

          {state === "success" && (
            <>
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-emerald-50 flex items-center justify-center shadow-lg">
                <svg className="w-8 h-8 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Signed in!</h2>
              <p className="text-sm text-gray-500">You can close this tab.</p>
            </>
          )}

          {state === "error" && (
            <>
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-red-50 flex items-center justify-center shadow-lg">
                <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Sign in failed</h2>
              <p className="text-sm text-gray-500 mb-4">{errorMsg}</p>
              <button
                onClick={() => window.close()}
                className="px-6 py-3 bg-indigo-600 text-white font-semibold rounded-full hover:bg-indigo-700 transition-colors"
              >
                Close
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default OAuthComplete
