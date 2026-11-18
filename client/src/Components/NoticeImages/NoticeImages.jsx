import { useState } from 'react';
import './NoticeImages.css';
export default function NoticeImages({images=[]}) {
 return images.length?<div className="notice-attachments">{images.map((image,index)=><Attachment key={`${image.id}-${image.url}`} image={image} index={index} />)}</div>:null;
}
function Attachment({image,index}) {
 const [failed,setFailed]=useState(false);
 return failed?<p className="notice-attachment-error">첨부 이미지 {index+1}을 표시할 수 없습니다.</p>:<img src={image.url} alt={image.alt||`공지사항 첨부 이미지 ${index+1}`} onError={()=>setFailed(true)} loading="lazy" />;
}
