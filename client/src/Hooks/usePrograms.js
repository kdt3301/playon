import useProgramData from './useProgramData.js';
import useQuery from './useQuery.js';
import { getProgram,getPrograms,getPopularPrograms } from '../Services/programApi.js';
import { resolveQueryData } from '../Services/queryState.js';
export default function usePrograms(id,popular=false){
 const data=useProgramData();const query=useQuery(id?getProgram:popular?getPopularPrograms:getPrograms,id);
 return import.meta.env.DEV?{...resolveQueryData(id?data.programs.find(row=>row.id===id)||null:popular?data.popular:data.programs),reload:query.reload}:query;
}
