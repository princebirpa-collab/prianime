import { createClient } from '@base44/sdk';
import { appParams } from '@/lib/app-params';

const { appId, token, functionsVersion, appBaseUrl } = appParams;

export const base44 = createClient({
  appId,
  token,
  functionsVersion,
  serverUrl: '',
  appBaseUrl,
  // The production app has no Base44 app ID configured; avoid broken /apps/undefined analytics POSTs.
  analytics: { enabled: false }
});
