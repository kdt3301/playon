import { useSyncExternalStore } from 'react';
import { centerApplicationStore } from '../Services/centerApplicationApi.js';
export default function useCenterApplications() {
  return useSyncExternalStore(centerApplicationStore.subscribe,centerApplicationStore.getSnapshot,centerApplicationStore.getServerSnapshot);
}
