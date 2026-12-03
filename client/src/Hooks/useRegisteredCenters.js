import { useMemo, useState, useSyncExternalStore } from 'react';
import useSession from './useSession.js';
import {
  registeredCentersStore,
  registerUserCenter,
  unregisterUserCenter,
} from '../Services/registeredCentersApi.js';
import { roleOf } from '../Utils/roles.js';
import { MOCK_MODE } from '../Services/apiClient.js';

export default function useRegisteredCenters() {
  const session = useSession();
  const state = useSyncExternalStore(
    registeredCentersStore.subscribe,
    registeredCentersStore.getSnapshot,
    registeredCentersStore.getServerSnapshot,
  );
  const [busyId, setBusyId] = useState('');

  const role = roleOf(session.user);
  const canUse = Boolean(
    session.user
    && ['USER', 'CENTER_OPERATOR'].includes(role)
    && (MOCK_MODE ? session.isMock : session.source === 'server'),
  );
  const loading = session.status === 'loading' || (canUse && state.status === 'loading');
  const items = useMemo(() => (canUse ? state.items : []), [canUse, state.items]);
  const ids = useMemo(() => new Set(items.map(center => center.id)), [items]);

  async function register(centerId) {
    setBusyId(centerId);
    try {
      return await registerUserCenter(centerId);
    } finally {
      setBusyId('');
    }
  }

  async function unregister(centerId) {
    setBusyId(centerId);
    try {
      return await unregisterUserCenter(centerId);
    } finally {
      setBusyId('');
    }
  }

  async function toggle(center) {
    if (!center?.id) return false;
    if (ids.has(center.id)) {
      await unregister(center.id);
      return false;
    }
    await register(center.id);
    return true;
  }

  return {
    session,
    canUse,
    loading,
    status: loading ? 'loading' : state.status,
    error: state.error,
    items,
    ids,
    hasRegistered: items.length > 0,
    busyId,
    isRegistered: centerId => ids.has(centerId),
    register,
    unregister,
    toggle,
    reload: registeredCentersStore.reload,
  };
}
