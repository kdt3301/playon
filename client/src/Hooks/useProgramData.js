import { governanceStore } from '../Services/governanceState.js';
import { useEffect,useState,useSyncExternalStore } from 'react';
import { programStore } from '../Services/programState.js';
import { centerApplicationStore } from '../Services/centerApplicationApi.js';
import useSession from './useSession.js';
import { roleOf } from '../Utils/roles.js';
export default function useProgramData(){
 const governance=useSyncExternalStore(governanceStore.subscribe,governanceStore.getSnapshot,governanceStore.getServerSnapshot);
 const state=useSyncExternalStore(programStore.subscribe,programStore.getSnapshot,programStore.getServerSnapshot);
 const centers=useSyncExternalStore(centerApplicationStore.subscribe,centerApplicationStore.getSnapshot,centerApplicationStore.getServerSnapshot);
 const session=useSession();const [,tick]=useState(0);
 useEffect(()=>{if(!import.meta.env.DEV)return;const timer=setInterval(()=>tick(value=>value+1),30000);return()=>clearInterval(timer);},[]);
 const mockMember=import.meta.env.DEV&&session.isMock&&roleOf(session.user)==='USER';
 return {governance,session,state,centers,programs:import.meta.env.DEV?programStore.getPrograms():[],popular:import.meta.env.DEV?programStore.getPopular():[],dashboard:mockMember?programStore.getMyDashboard(session.user):null,reservations:mockMember?programStore.getMyReservations(session.user):[],ownedCenters:import.meta.env.DEV&&session.isMock?programStore.getOwnedCenters(session.user):[],ownedPrograms:import.meta.env.DEV&&session.isMock?programStore.getOwnedPrograms(session.user):[]};
}
