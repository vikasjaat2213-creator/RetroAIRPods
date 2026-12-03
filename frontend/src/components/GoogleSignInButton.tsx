import { useEffect, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            ux_mode?: 'popup' | 'redirect';
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';

export function GoogleSignInButton({
  onCredential,
}: {
  onCredential: (idToken: string) => Promise<void>;
}) {
  const { config } = useStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;
  const [gsiError, setGsiError] = useState<string | null>(null);

  const clientId = config?.integrations.googleClientId;

  useEffect(() => {
    if (!clientId || !containerRef.current) return;
    let cancelled = false;
    setGsiError(null);

    const initButton = () => {
      if (cancelled || !window.google?.accounts?.id || !containerRef.current) return;
      containerRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: 'popup',
        callback: (response) => {
          if (response.credential) {
            onCredentialRef.current(response.credential);
          } else {
            setGsiError('Google Sign-In did not return a credential token.');
          }
        },
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 300,
        shape: 'pill',
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      initButton();
      return () => {
        cancelled = true;
      };
    }

    let script = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    const handleLoad = () => initButton();
    const handleError = () => {
      if (!cancelled) {
        setGsiError(
          'Unable to load Google Identity Services (check network or browser tracking/ad blocker).'
        );
      }
    };

    if (!script) {
      script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);

    return () => {
      cancelled = true;
      script?.removeEventListener('load', handleLoad);
      script?.removeEventListener('error', handleError);
    };
  }, [clientId]);

  if (!clientId) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 text-xs text-neutral-600 text-center">
        Google Sign-In is disabled until <code className="font-mono">GOOGLE_CLIENT_ID</code> is
        configured in <code className="font-mono">backend/.env</code> (and Database is connected).
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div ref={containerRef} className="flex justify-center min-h-[44px]" />
      {gsiError && (
        <p className="text-xs text-red-600 text-center">{gsiError}</p>
      )}
    </div>
  );
}
