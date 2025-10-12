import type { EventSourceMessage } from "@microsoft/fetch-event-source";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BASE_URL } from "~Shared/Api";
import { useAuthContext } from "~Shared/Context";
import { useSalesforceConnect } from "~Shared/Hooks";

export const ConnectingSF = () => {
  const navigate = useNavigate();
    const { token } = useAuthContext();

  const handleOnMessage = useCallback((e : EventSourceMessage) => {
    if (e.event === 'success') {
    navigate("/opportunities"); 
    }
  }, [navigate]);

  const { refetch, isFetching, isError, error } = useSalesforceConnect ({ onMessage: handleOnMessage });
  const [canRetry, setCanRetry] = useState(false);

  useEffect(() => {
    if (!isFetching) {
      setCanRetry(false);
      return;
    }

    const timer = window.setTimeout(() => setCanRetry(true), 5000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isFetching]);

  const handleRetry = () => {
    window.open(`${BASE_URL}/auth/salesforce?auth_token=${token}`, '_blank');
    refetch();
  };

  const handleGoBack = () => {
    navigate(-1)
  }

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="w-full mb-8 flex items-center justify-center pt-8">
        <img src={require('/assets/icon.png')} alt="icon" className="w-10 h-10 rounded-full shadow-md" />
        <span className="ml-3 text-2xl font-semibold text-gray-800">Lee</span>
      </div>
      
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-8 mb-auto mt-28">
          {isFetching && (
            <>
            <div className="text-center">
              <div className="mb-6">
                <div className="w-20 h-20 mx-auto mb-4 rounded-2xl flex items-center justify-center shadow-lg">
                  <img src={require('/assets/salesforce.svg')} alt="Salesforce" className="w-12 h-12" />
                </div>
              </div>
              
              <h2 className="text-2xl font-bold text-gray-800 mb-4">
                {"Connecting to Salesforce"}
              </h2>
              <p className="text-gray-600 mb-6">
                {"Please authorize the application in the Salesforce window to continue."}
              </p>
              
              <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg mb-6">
                <div className="flex items-start space-x-2">
                  <svg className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                  <p className="text-yellow-800 text-sm">
                    <span className="font-medium">Warning:</span> Do not close the extension from the sidebar during the authorization process.
                  </p>
                </div>
              </div>
              
              <div className="flex justify-center mb-6">
                <div className="relative">
                  <div className="w-12 h-12 border-4 border-blue-200 rounded-full"></div>
                  <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                </div>
              </div>
              
            </div>
              {isError && (
                <div className="p-4 bg-red-50 border-l-4 border-red-500 rounded-r-2xl mb-6">
                  <p className="text-red-700 text-sm">{error?.message}</p>
                </div>
              )}
              
              {(canRetry || isError) && (
                <> 
                <p className="text-gray-600 mb-2">Unable to connect to Salesforce ? </p>
                  <button
                    onClick={handleRetry}
                    className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 transition-all duration-200 hover:scale-105 shadow-lg"
                  >
                    Try Again
                  </button>
                </> 
              )}
            </>)}
        </div>
      </div>
      <button
          onClick={handleGoBack}
          className="mx-8 py-4 bg-gray-200 text-gray-700 font-semibold rounded-full hover:bg-gray-200 focus:outline-none focus:ring-4 focus:ring-gray-300 transition-all duration-200 mb-8"
        >
          Cancel
        </button>
    </div>
  );
};
