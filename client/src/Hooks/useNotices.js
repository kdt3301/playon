import { MOCK_MODE } from '../Services/apiClient.js';
import { useSyncExternalStore } from 'react';
import { noticeStore,getNotice,getNotices } from '../Services/noticeApi.js';
import useQuery from './useQuery.js';
import { resolveQueryData } from '../Services/queryState.js';
export default function useNotices(id) {
 const rows=useSyncExternalStore(noticeStore.subscribe,noticeStore.getSnapshot,noticeStore.getServerSnapshot);
 const query=useQuery(id?getNotice:getNotices,id);
 return MOCK_MODE?{...resolveQueryData(id?rows.find(row=>row.id===id)||null:rows),reload:query.reload}:query;
}
