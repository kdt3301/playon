import { useCallback,useRef,useState } from 'react';
export default function useToast() {
 const [notification,setNotification]=useState(null),sequence=useRef(0);
 const show=useCallback((message,type='error')=>setNotification({id:++sequence.current,message,type}),[]);
 const close=useCallback(()=>setNotification(null),[]);
 return {notification,show,close};
}
