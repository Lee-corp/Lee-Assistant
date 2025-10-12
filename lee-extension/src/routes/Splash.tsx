import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthContext, useUserContext } from '~Shared/Context';

export const Splash = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isValidating } = useAuthContext();
  const { user, isLoading: isUserLoading } = useUserContext();
  
  useEffect(() => {
    if(!isValidating && !isUserLoading){
      if(user && !user.isConnectedToSF){
        navigate("/connect")
      }
      else if (isAuthenticated) {
        navigate("/opportunities");
      } else {
        navigate("/signin");
      }  
    }
  }, [isValidating, isUserLoading, isAuthenticated, user, navigate]);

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

