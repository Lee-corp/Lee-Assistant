import type { EventSourceMessage } from "@microsoft/fetch-event-source";
import { useCallback, useEffect, useState } from "react";
import { set } from "react-hook-form";
import { BASE_URL } from "~Shared/Api";
import { useAuthContext } from "~Shared/Context";
import { useRouting } from "~Shared/Context/RoutingContext";
import { useOpportunities, useSalesforceConnect } from "~Shared/Hooks";

type SyncSteps = 'authorizing' | 'syncing' | 'loadingOpportunities' | 'finished' | 'error';

export const ConnectingSF = () => {
  const {navigate, goBack} = useRouting();
  const { token } = useAuthContext();

  const [error, setError] = useState<string | null>(null);
  const [syncStep, setSyncStep] = useState<SyncSteps>('authorizing');

  const handleSyncFinished = useCallback(() => {
    setSyncStep('loadingOpportunities');
  }, [navigate]);

  const { opportunities, loadingOpportunities, sync, isSyncLoading, isSyncError  } = useOpportunities({
    enabled: syncStep === 'loadingOpportunities',
    onSyncSuccess: handleSyncFinished,
  });

  const handleOnMessage = useCallback((e : EventSourceMessage) => {
    if (e.event === 'success') {
      setSyncStep('syncing');
    }
  }, [navigate]);

  const { connect, isPending, isError, error: ConnectionError } = useSalesforceConnect ({ onMessage: handleOnMessage });

  const isLoading = isPending || isSyncLoading || loadingOpportunities;

  const handleLaunchSFConnectingFlow = () => {
    window.open(`${BASE_URL}/auth/salesforce?auth_token=${token}`, '_blank');
    setSyncStep('authorizing');
    connect();
  };

  const handleRetry = () => {
    handleLaunchSFConnectingFlow();
  };

  const handleFinished = () => {
    navigate('/opportunities');
  };

  useEffect(() => {
    if (!isLoading && (isError || ConnectionError || isSyncError)) {
      setSyncStep('error');
      setError('An error occurred during the connection process. please try again.');
    }
  }, [isError, ConnectionError, isSyncError, isLoading]);

  useEffect(() => {
    if(syncStep === 'authorizing') {
      handleLaunchSFConnectingFlow();
    } else if (syncStep === 'syncing') {
      sync();
    } else if (syncStep === 'loadingOpportunities') {
      if(!!opportunities) {
        setSyncStep('finished');
      }
    }
  }, [syncStep, token, sync, navigate]);


  const getStepContent = () => {
    switch (syncStep) {
      case 'authorizing':
        return {
          title: 'Connecting to Salesforce',
          description: 'Please authorize the application in the Salesforce window to continue.',
          showWarning: true,
          showLoading: true,
        };
      case 'syncing':
        return {
          title: 'Syncing Your Data',
          description: 'We are syncing your Salesforce data. This might take some time, please wait...',
          showWarning: false,
          showLoading: true,
          showInfoBanner: true,
        };
      case 'loadingOpportunities':
        return {
          title: 'Loading Opportunities',
          description: 'Almost done! We are loading your opportunities...',
          showWarning: false,
          showLoading: true,
        };
      case 'finished':
        return {
          title: 'Success! 🎉',
          description: 'Your Salesforce data has been synced successfully. You can now access your opportunities.',
          showWarning: false,
          showLoading: false,
          showSuccess: true,
        };
      case 'error':
        return {
          title: 'Connection Failed',
          description: 'Unable to connect to Salesforce. Please try again.',
          showWarning: false,
          showLoading: false,
          showError: true,
        };
      default:
        return {
          title: 'Processing...',
          description: 'Please wait...',
          showWarning: false,
          showLoading: true,
        };
    }
  };

  const stepContent = getStepContent();

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="w-full mb-8 flex items-center justify-center pt-8">
        <img src={require('/assets/icon.png')} alt="icon" className="w-10 h-10 rounded-full shadow-md" />
        <span className="ml-3 text-2xl font-semibold text-gray-800">Lee</span>
      </div>
      
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-8 mb-auto mt-28">
          <div className="text-center">
            <div className="mb-6">
              <div className="w-20 h-20 mx-auto mb-4 rounded-2xl flex items-center justify-center shadow-lg">
                <img src={require('/assets/salesforce.svg')} alt="Salesforce" className="w-12 h-12" />
              </div>
            </div>
            
            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              {stepContent.title}
            </h2>
            <p className="text-gray-600 mb-6">
              {stepContent.description}
            </p>
            
            {stepContent.showWarning && (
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
            )}

            {stepContent.showInfoBanner && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg mb-6">
                <div className="flex items-start space-x-2">
                  <svg className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-blue-800 text-sm">
                    <span className="font-medium">Note:</span> This process may take several minutes depending on the amount of data.
                  </p>
                </div>
              </div>
            )}
            
            {stepContent.showLoading && (
              <div className="flex justify-center mb-6">
                <div className="relative">
                  <div className="w-12 h-12 border-4 border-blue-200 rounded-full"></div>
                  <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                </div>
              </div>
            )}
            
            {error && (
              <div className="p-4 bg-red-50 border-l-4 border-red-500 rounded-r-2xl mb-6">
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}
            
            {stepContent.showSuccess && (
              <div className="mb-6">
                <div className="w-20 h-20 mx-auto mb-4 bg-gradient-to-br from-green-400 to-green-600 rounded-full flex items-center justify-center shadow-lg">
                  <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
            )}

            {stepContent.showSuccess && (
              <button
                onClick={handleFinished}
                className="w-full py-4 bg-gradient-to-r from-green-500 to-green-600 text-white font-semibold rounded-full hover:from-green-600 hover:to-green-700 focus:outline-none focus:ring-4 focus:ring-green-300 transition-all duration-200 hover:scale-105 shadow-lg"
              >
                View Opportunities
              </button>
            )}
            
            {stepContent.showError && (
              <button
                onClick={handleRetry}
                className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 transition-all duration-200 hover:scale-105 shadow-lg"
              >
                Try Again
              </button>
            )}
          </div>
        </div>
      </div>
      {syncStep !== 'syncing' && syncStep !== 'loadingOpportunities' && syncStep !== 'finished' && (
        <button
          onClick={goBack}
          className="mx-8 py-4 bg-gray-200 text-gray-700 font-semibold rounded-full hover:bg-gray-200 focus:outline-none focus:ring-4 focus:ring-gray-300 transition-all duration-200 mb-8"
        >
          Cancel
        </button>
      )}
    </div>
  );
};
