import { MOCK_MODE } from '../Services/apiClient.js';
import { useMemo } from 'react';
import useProgramData from './useProgramData.js';
import useRegisteredCenters from './useRegisteredCenters.js';
import useQuery from './useQuery.js';
import { programStore } from '../Services/programState.js';
import { getFacilities, getFacility, getFacilitySlots } from '../Services/facilityApi.js';
import { resolveQueryData } from '../Services/queryState.js';

const load = ({ id: request, signal }) => (
  request.facilityId
    ? getFacility({ id: request.facilityId, date: request.date, signal })
    : getFacilities({ id: request.date, signal })
);
const loadSlots = ({ id: request, signal }) => (
  request.facilityId ? getFacilitySlots({ ...request, signal }) : Promise.resolve([])
);

export default function useFacilities(facilityId, date) {
  useProgramData();
  const registered = useRegisteredCenters();
  const registeredKey = useMemo(() => registered.items.map(c => c.id).sort().join(','), [registered.items]);
  const request = useMemo(() => ({ facilityId, date, registeredKey }), [facilityId, date, registeredKey]);
  const enabled = !MOCK_MODE && (Boolean(facilityId) || (registered.canUse && registered.hasRegistered));
  const query = useQuery(load, request, { enabled });

  if (MOCK_MODE) {
    if (facilityId) return { ...resolveQueryData(programStore.getFacility(facilityId, date)), reload: query.reload };
    const filtered = registered.canUse
      ? programStore.getFacilities(date).filter(row => registered.ids.has(row.centerId))
      : [];
    return { ...resolveQueryData(filtered), reload: query.reload };
  }

  if (!facilityId && !registered.loading && (!registered.canUse || !registered.hasRegistered)) {
    return { status: 'empty', data: [], error: null, reload: query.reload };
  }
  return query;
}

export function useFacilitySlots(facilityId, date) {
  useProgramData();
  const request = useMemo(() => ({ facilityId, date }), [facilityId, date]);
  const query = useQuery(loadSlots, request, { enabled: !MOCK_MODE && Boolean(facilityId) });
  return MOCK_MODE
    ? { ...resolveQueryData(facilityId ? programStore.getFacilitySlots(facilityId, date) : []), reload: query.reload }
    : query;
}
