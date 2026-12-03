import { noticeCategories } from '../Utils/noticeCategories.js';
import { validateNoticeImageSelection } from '../Utils/noticeImages.js';
import { safeRandomUUID } from '../Utils/randomUuid.js';
// 개발용 CRUD. 실제 번호/작성자/작성 시각/업로드/권한은 서버가 결정해야 합니다.
export function createNoticeStore({enabled=false,authorize=()=>{throw new Error('관리자 권한이 필요합니다.');},persistence=null,createImage=()=>{throw new Error('이미지 미리보기를 지원하지 않는 환경입니다.');},releaseImage=()=>{}}) {
 const restored=enabled?persistence?.read():null;
 let rows=([1,2].includes(restored?.version)&&Array.isArray(restored.rows)?restored.rows:[]).filter(row=>row&&typeof row.id==='string'&&typeof row.title==='string'&&typeof row.content==='string'&&typeof row.createdAt==='string').map(row=>({id:row.id,displayNumber:row.displayNumber,title:row.title,content:row.content,category:noticeCategories[row.category]?row.category:'GENERAL',pinned:row.pinned===true,createdAt:row.createdAt,updatedAt:row.updatedAt,author:typeof row.author==='string'?row.author:'관리자',views:Number.isSafeInteger(row.views)&&row.views>=0?row.views:0,isMock:true,images:[]}));
 const validNumber=value=>Number.isSafeInteger(value)&&value>0;
 let nextNumber=Math.max(1,validNumber(restored?.nextNumber)?restored.nextNumber:1,...rows.map(row=>validNumber(row.displayNumber)?row.displayNumber+1:1));
 const used=new Set();
 // 기존 UUID 게시글은 작성 순서로 한 번 번호를 부여하고 이후 수정/삭제/정렬로 바꾸지 않습니다.
 rows=[...rows].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id)).map(row=>{if(!validNumber(row.displayNumber)||used.has(row.displayNumber))row={...row,displayNumber:nextNumber++};used.add(row.displayNumber);return row;});
 const listeners=new Set();let snapshot;
 const refresh=()=>{snapshot=[...rows].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.createdAt.localeCompare(a.createdAt)||b.displayNumber-a.displayNumber);};
 refresh();const initial=snapshot;
 function publish(){
  // 이미지 파일/Base64/Blob URL은 localStorage에 보관하지 않습니다. 이미지 지속성은 실제 업로드 API 연동 대상입니다.
  persistence?.write({version:2,nextNumber,rows:rows.map(({images,...row})=>{void images;return row;})});
  refresh();listeners.forEach(listener=>listener());
 }
 function check(){if(!enabled)throw new Error('공지사항 API 연결을 준비 중입니다.');authorize();}
 function content(payload){const title=payload.title?.trim(),content=payload.content?.trim();if(!title||!content)throw new Error('제목과 본문을 입력해 주세요.');return{title,content,category:noticeCategories[payload.category]?payload.category:'GENERAL',pinned:payload.pinned===true};}
 function prepareImages(incoming=[],existing=[]) {
  if(!Array.isArray(incoming)||incoming.length>5)throw new Error('공지사항에는 이미지를 최대 5장까지 첨부할 수 있습니다.');
  const error=validateNoticeImageSelection(incoming.filter(item=>item?.file).map(item=>item.file),incoming.filter(item=>!item?.file).length);
  if(error)throw new Error(error);
  const allocated=[];
  try{return incoming.map(item=>{
   if(item?.file){const url=createImage(item.file);allocated.push(url);return{id:safeRandomUUID(),url,name:item.file.name,alt:typeof item.alt==='string'&&item.alt.trim()?item.alt.trim():item.file.name};}
   const original=existing.find(image=>image.id===item?.id);
   if(!original)throw new Error('첨부 이미지를 확인하지 못했습니다. 다시 선택해 주세요.');
   return {...original,alt:typeof item.alt==='string'&&item.alt.trim()?item.alt.trim():original.alt};
  });}catch(error){allocated.forEach(releaseImage);throw error;}
 }
 function releaseRemoved(previous,next){for(const image of previous)if(!next.some(item=>item.id===image.id))releaseImage(image.url);}
 return {
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getSnapshot:()=>snapshot,getServerSnapshot:()=>initial,
  get:id=>snapshot.find(row=>row.id===id)||null,
  create(payload){check();const data=content(payload),images=prepareImages(payload.images);const now=new Date().toISOString();const row={...data,id:`notice-${Date.now()}-${safeRandomUUID()}`,displayNumber:nextNumber++,createdAt:now,updatedAt:now,author:'관리자',views:0,isMock:true,images};rows=[...rows,row];publish();return row;},
  update(payload){check();const previous=rows.find(row=>row.id===payload.id);if(!previous)throw new Error('공지사항이 삭제되었거나 존재하지 않습니다.');const data=content(payload),images=prepareImages(payload.images===undefined?previous.images:payload.images,previous.images);rows=rows.map(row=>row.id===payload.id?{...row,...data,images,updatedAt:new Date().toISOString()}:row);releaseRemoved(previous.images,images);publish();return snapshot.find(row=>row.id===payload.id);},
  remove(id){check();const row=rows.find(row=>row.id===id);if(!row)throw new Error('이미 삭제된 공지사항입니다.');rows=rows.filter(row=>row.id!==id);releaseRemoved(row.images,[]);publish();return{isMock:true};},
  reset(){check();rows.forEach(row=>releaseRemoved(row.images,[]));rows=[];nextNumber=1;publish();},storageError:()=>persistence?.getError()||'',
 };
}
