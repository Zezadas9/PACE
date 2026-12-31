import { useEffect, useState } from 'react';
import { useApp } from '../../app/providers/appContext';

/** Se dá para recuperar contas pelo email. Enquanto não se sabe, não se oferece. */
export function useRecovery(): boolean {
  const { platform } = useApp();
  const [on, setOn] = useState(false);
  useEffect(() => {
    let current = true;
    if (platform.account.available()) {
      void platform.account.recovery().then((value) => { if (current) setOn(value); });
    }
    return () => { current = false; };
  }, [platform]);
  return on;
}
