import { useAuth } from '@clerk/tanstack-react-start';
import { Button } from '@rc/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@rc/ui/components/card';
import { createFileRoute, Link, Outlet } from '@tanstack/react-router';

import { ClerkBoundary } from '../../components/ClerkBoundary.tsx';
import { DispensaProvider } from '../../features/dispensa/lib/useDispensa.tsx';
import { clerkEnabled } from '../../lib/clerk.ts';

export const Route = createFileRoute('/dispensa')({
  component: DispensaLayout,
});

// La Dispensa è per-utente: serve un'identità. Con Clerk attivo montiamo il
// boundary (clerk-js) come fa /app e usiamo il token reale; in modalità key-less
// (offline/e2e) saltiamo Clerk e l'API risolve l'utente via OFFLINE_AUTH.
function DispensaLayout() {
  if (!clerkEnabled) {
    return (
      <DispensaProvider getToken={async () => null}>
        <Outlet />
      </DispensaProvider>
    );
  }
  return (
    <ClerkBoundary>
      <AuthedDispensa />
    </ClerkBoundary>
  );
}

function AuthedDispensa() {
  const { isLoaded, isSignedIn, getToken } = useAuth();

  if (!isLoaded) return <p className="text-muted-foreground">Caricamento…</p>;
  if (!isSignedIn) return <SignInPrompt />;

  return (
    <DispensaProvider getToken={() => getToken()}>
      <Outlet />
    </DispensaProvider>
  );
}

function SignInPrompt() {
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>Accedi alla Dispensa</CardTitle>
        <CardDescription>
          La Dispensa salva prodotti, scorte e consumi sul tuo account. Accedi per iniziare.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button render={<Link to="/sign-in" />} nativeButton={false}>
          Accedi
        </Button>
      </CardContent>
    </Card>
  );
}
