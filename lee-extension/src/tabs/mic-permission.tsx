import { useEffect, useState } from "react"
import "../style.css"

type PermissionStep = "requesting" | "granted" | "denied"

function MicPermission() {
  const [step, setStep] = useState<PermissionStep>("requesting")

  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        stream.getTracks().forEach((t) => t.stop())
        setStep("granted")
        chrome.runtime.sendMessage({ type: "MIC_PERMISSION_RESULT", granted: true })
        setTimeout(() => window.close(), 1200)
      })
      .catch(() => {
        setStep("denied")
        chrome.runtime.sendMessage({ type: "MIC_PERMISSION_RESULT", granted: false })
      })
  }, [])

  const getStepContent = () => {
    switch (step) {
      case "requesting":
        return {
          title: "Microphone Access",
          description:
            "Please allow microphone access in the browser prompt above to enable voice messages.",
          showLoading: true
        }
      case "granted":
        return {
          title: "All Set! 🎉",
          description:
            "Microphone access granted. This tab will close automatically.",
          showSuccess: true
        }
      case "denied":
        return {
          title: "Access Denied",
          description:
            "Microphone access was denied. Please enable it in your browser settings to use voice messages.",
          showError: true
        }
    }
  }

  const stepContent = getStepContent()

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-gray-50 to-gray-100">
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
              <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-indigo-50 flex items-center justify-center shadow-lg">
                <svg
                  className="w-10 h-10 text-indigo-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z"
                  />
                </svg>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              {stepContent.title}
            </h2>
            <p className="text-gray-600 mb-6">{stepContent.description}</p>

            {stepContent.showLoading && (
              <>
                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg mb-6">
                  <div className="flex items-start space-x-2">
                    <svg
                      className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                      />
                    </svg>
                    <p className="text-yellow-800 text-sm">
                      <span className="font-medium">Note:</span> This permission
                      is needed once. Future recordings will work directly from
                      the sidebar.
                    </p>
                  </div>
                </div>

                <div className="flex justify-center mb-6">
                  <div className="relative">
                    <div className="w-12 h-12 border-4 border-indigo-200 rounded-full"></div>
                    <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                  </div>
                </div>
              </>
            )}

            {stepContent.showSuccess && (
              <div className="flex justify-center mb-6">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                  <svg
                    className="w-7 h-7 text-green-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>
              </div>
            )}

            {stepContent.showError && (
              <>
                <div className="p-4 bg-red-50 border-l-4 border-red-500 rounded-r-2xl mb-6">
                  <p className="text-red-700 text-sm">
                    You can re-enable microphone access from your browser's site
                    settings for this extension.
                  </p>
                </div>

                <button
                  onClick={() => window.close()}
                  className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 transition-all duration-200 hover:scale-105 shadow-lg">
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default MicPermission
