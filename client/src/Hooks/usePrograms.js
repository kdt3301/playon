import { useMemo } from 'react';
import { MOCK_MODE } from '../Services/apiClient.js';
import useProgramData from './useProgramData.js';
import useRegisteredCenters from './useRegisteredCenters.js';
import useQuery from './useQuery.js';
import { getProgram, getPrograms, getPopularPrograms } from '../Services/programApi.js';
import { resolveQueryData } from '../Services/queryState.js';

export default function usePrograms(id, popular = false) {
  const data = useProgramData();
  const registered = useRegisteredCenters();
  const registeredKey = useMemo(() => registered.items.map(c => c.id).sort().join(','), [registered.items]);
  const parameter = id || registeredKey;
  const enabled = !MOCK_MODE && (Boolean(id) || (registered.canUse && registered.hasRegistered));
  const query = useQuery(id ? getProgram : popular ? getPopularPrograms : getPrograms, parameter, { enabled });

  if (MOCK_MODE) {
    if (id) {
      const found = data.programs.find(row => row.id === id)
        || data.ownedPrograms.find(row => row.id === id)
        || (data.session.isAdmin ? data.state.programs.find(row => row.id === id && !row.deleted) : null)
        || null;
      return { ...resolveQueryData(found), reload: query.reload };
    }
    const source = popular ? data.popular : data.programs;
    const filtered = registered.canUse ? source.filter(row => registered.ids.has(row.centerId)) : [];
    return { ...resolveQueryData(filtered), reload: query.reload };
  }

  if (!id && !registered.loading && (!registered.canUse || !registered.hasRegistered)) {
    return { status: 'empty', data: [], error: null, reload: query.reload };
  }
  return query;
}
