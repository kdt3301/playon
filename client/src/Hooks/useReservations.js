import useProgramData from './useProgramData.js';
import useQuery from './useQuery.js';
import { getMyReservation,getMyReservations } from '../Services/reservationApi.js';
import { resolveQueryData } from '../Services/queryState.js';
import { roleOf } from '../Utils/roles.js';
export default function useReservations(id){
 const data=useProgramData();const query=useQuery(id?getMyReservation:getMyReservations,id);
 const result=import.meta.env.DEV&&data.session.isMock?{...resolveQueryData(id?data.reservations.find(row=>row.id===id||row.displayNumber===id)||null:data.reservations),reload:query.reload}:query;
 return {...result,isMember:roleOf(data.session.user)==='USER',isMock:data.session.isMock};
}
