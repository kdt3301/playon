import { useEffect,useRef } from 'react';
import { toastTop } from '../../Utils/toastLayout.js';
import './Toast.css';
export default function Toast({notification,onClose}) {
 const container=useRef(null);
 useEffect(()=>{if(!notification)return;const timer=setTimeout(onClose,4000);return()=>clearTimeout(timer);},[notification,onClose]);
 useEffect(()=>{
  if(!notification)return;
  const node=container.current,header=node?.closest('.portal-shell')?.querySelector('.portal-header');
  const update=()=>node?.style.setProperty('--playon-toast-top',`${toastTop(header?.getBoundingClientRect().bottom||0,window.innerHeight)}px`);
  update();
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(update):null;
  if(header)observer?.observe(header);
  window.addEventListener('resize',update);
  return()=>{observer?.disconnect();window.removeEventListener('resize',update);};
 },[notification]);
 if(!notification)return null;
 return <div ref={container} key={notification.id} className={`playon-toast is-${notification.type}`}><p role={notification.type==='error'?'alert':'status'} aria-atomic="true"><strong>{notification.type==='error'?'확인 필요':'완료'}</strong>{notification.message}</p><button type="button" onClick={onClose} aria-label="알림 닫기">×</button></div>;
}
