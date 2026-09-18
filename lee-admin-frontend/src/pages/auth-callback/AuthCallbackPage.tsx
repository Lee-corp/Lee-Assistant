import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { setTokens } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('error')) return;

    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = fragment.get('access_token');
    const refreshToken = fragment.get('refresh_token');
    if (accessToken && refreshToken) {
      setTokens(accessToken, refreshToken);
      navigate('/', { replace: true });
    }
  }, [navigate]);

  const error = new URLSearchParams(window.location.search).get('error');

  if (!error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 p-4">
        <p className="text-sm text-muted-foreground">Signing in...</p>
      </div>
    );
  }

  const message =
    error === 'pending'
      ? 'Your account is pending admin approval.'
      : 'Google sign-in failed. Please try again.';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Sign-in failed</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => navigate('/login', { replace: true })}
          >
            Back to login
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
