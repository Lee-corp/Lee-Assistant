import { useEffect } from 'react';
import { useAuthContext, useUserContext } from '~Shared/Context';
import { useRouting } from '~Shared/Context/RoutingContext';

export const Splash = () => {
  const { navigate } = useRouting();
  const { isAuthenticated, isValidating } = useAuthContext();
  const { user, isLoading: isUserLoading, hasCompletedOnboarding } = useUserContext();
  
  useEffect(() => {
    if(!isValidating && !isUserLoading){
      if (isAuthenticated && user && !hasCompletedOnboarding) {
        navigate("/setup-integrations");
      }
      else if(user && !user.isConnectedToSF){
        navigate("/connect")
      }
      else if (isAuthenticated) {
        navigate("/reminders");
      } else {
        navigate("/signin");
      }  
    }
  }, [isValidating, isUserLoading, isAuthenticated, user, hasCompletedOnboarding, navigate]);

  return (
    <div className="flex justify-center items-center h-full max-w-full">
      <img 
        src={require('/assets/icon.png')} 
        alt="icon" 
        className="w-32 h-32 rounded-full pulse-zoom" 
      />
    </div>
  );
};

