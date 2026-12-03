import { MOCK_MODE } from '../Services/apiClient.js';
import useProgramData from './useProgramData.js';
import useQuery from './useQuery.js';
import { getMyReservation, getMyReservations } from '../Services/reservationApi.js';
import { resolveQueryData } from '../Services/queryState.js';
import { roleOf } from '../Utils/roles.js';

export default function useReservations(id) {
  const data = useProgramData();
  const isMember = ['USER', 'CENTER_OPERATOR'].includes(roleOf(data.session.user));
  const query = useQuery(id ? getMyReservation : getMyReservations, id, { enabled: !MOCK_MODE && isMember });
  if (!MOCK_MODE && !isMember) {
    return { status: 'idle', data: [], error: null, reload: query.reload, isMember: false, isMock: false };
  }
  const result = MOCK_MODE && data.session.isMock
    ? { ...resolveQueryData(id ? data.reservations.find(row => row.id === id || row.displayNumber === id) || null : data.reservations), reload: query.reload }
    : query;
  return { ...result, isMember, isMock: data.session.isMock };
}
