import { useEffect,useRef,useState } from 'react';
import { validateNoticeImageSelection } from '../Utils/noticeImages.js';
import { safeRandomUUID } from '../Utils/randomUuid.js';
export default function useNoticeImages(initial=[],notify) {
 const [images,setImages]=useState(initial);
 const owned=useRef(new Map());
 useEffect(()=>{const urls=owned.current;return()=>{urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();};},[]);
 function add(event){
  const files=Array.from(event.target.files||[]);event.target.value='';if(!files.length)return;
  const error=validateNoticeImageSelection(files,images.length);if(error){notify(error);return;}
  const added=[];
  try{for(const file of files){const id=safeRandomUUID(),url=URL.createObjectURL(file);owned.current.set(id,url);added.push({id,file,url,name:file.name,alt:file.name});}setImages([...images,...added]);}
  catch{for(const image of added){URL.revokeObjectURL(image.url);owned.current.delete(image.id);}notify('이미지 미리보기를 만들지 못했습니다. 다시 선택해 주세요.');}
 }
 function remove(id){const url=owned.current.get(id);if(url){URL.revokeObjectURL(url);owned.current.delete(id);}setImages(previous=>previous.filter(image=>image.id!==id));}
 function acceptSaved(next){owned.current.forEach(url=>URL.revokeObjectURL(url));owned.current.clear();setImages(next||[]);}
 return {images,add,remove,acceptSaved};
}
