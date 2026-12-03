import { useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (res: { credential?: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  onCredential,
}: {
  onCredential: (idToken: string) => Promise<void>;
}) {
  const { config } = useStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const clientId = config?.integrations.googleClientId;

  useEffect(() => {
    if (!clientId || !containerRef.current) return;

    const initButton = () => {
      if (!window.google?.accounts?.id || !containerRef.current) return;
      containerRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) {
            onCredential(response.credential);
          }
        },
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 320,
        shape: 'pill',
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initButton;
    document.head.appendChild(script);
  }, [clientId, onCredential]);

  if (!clientId) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-xs text-neutral-600 text-center">
        Google Sign-In is disabled until <code className="font-mono">GOOGLE_CLIENT_ID</code> is
        configured in <code className="font-mono">backend/.env</code>.
      </div>
    );
  }

  return <div ref={containerRef} className="flex justify-center" />;
}
