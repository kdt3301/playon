import { useEffect,useRef,useState } from 'react';
import { validateCenterImage } from '../Utils/centerApplications.js';
export default function useUploadImage(previous,notify){
 const [file,setFile]=useState(null),[url,setUrl]=useState(null),[imageAction,setAction]=useState('keep');const owned=useRef(null);
 useEffect(()=>()=>{if(owned.current)URL.revokeObjectURL(owned.current);},[]);
 function release(){if(owned.current)URL.revokeObjectURL(owned.current);owned.current=null;}
 function choose(event){const selected=event.target.files?.[0];event.target.value='';if(!selected)return false;const error=validateCenterImage(selected);if(error){notify(error);return false;}try{const next=URL.createObjectURL(selected);release();owned.current=next;setUrl(next);setFile(selected);setAction('replace');return true;}catch{notify('이미지 미리보기를 만들지 못했습니다.');return false;}}
 function remove(){release();setUrl(null);setFile(null);setAction('remove');}
 return{file,imageAction,preview:imageAction==='keep'?previous?.imageUrl||null:url,choose,remove};
}
