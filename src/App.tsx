import { useEffect, useState } from 'react';
import { currentUser, logout } from './features/oturum/auth';
import { AuthScreen } from './features/oturum/AuthScreen';
import { Workspace } from './features/tuval/Workspace';

export function App() {
  const [user, setUser] = useState(currentUser);

  // Başka sekmede çıkış ya da hesap değişimi bu sekmeye de yansır.
  useEffect(() => {
    const sync = () =>
      setUser((previous) => {
        const next = currentUser();
        return next?.id === previous?.id ? previous : next;
      });
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  if (!user) return <AuthScreen onSignedIn={setUser} />;
  return (
    <Workspace
      key={user.id}
      user={user}
      onLogout={() => {
        logout();
        setUser(null);
      }}
    />
  );
}
