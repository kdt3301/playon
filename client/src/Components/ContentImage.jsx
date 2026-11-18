import { useState } from 'react';
export default function ContentImage({src,alt,className='',fallback,loading='lazy'}){
 const [failed,setFailed]=useState(null);
 return src&&failed!==src?<img src={src} alt={alt} className={className} loading={loading} onError={()=>setFailed(src)} />:fallback||<div className={`${className} content-image-empty`}>이미지 준비 중</div>;
}
