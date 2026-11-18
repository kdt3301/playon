import { useEffect, useRef, useState } from 'react';
import { emptyCenterApplication, validateCenterApplication, validateCenterImage } from '../Utils/centerApplications.js';
import { submitCenterApplication } from '../Services/centerApplicationApi.js';
import { resolveCenterAddress } from '../Services/centerAddressApi.js';
import useToast from './useToast.js';
import { focusFirstInvalid } from '../Utils/formFeedback.js';
export default function useCenterRegistration() {
  const toast=useToast();
  const [values,setValues]=useState(()=>({...emptyCenterApplication,sports:[]}));
  const [image,setImage]=useState(null);
  const [staticMapImage,setStaticMapImage]=useState(null);
  const [mapFileVersion,setMapFileVersion]=useState(0);
  const [fileVersion,setFileVersion]=useState(0);
  const [errors,setErrors]=useState({});
  const [coordinates,setCoordinates]=useState(null);
  const [locating,setLocating]=useState(false);
  const [geoMessage,setGeoMessage]=useState('');
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState('');
  const lock=useRef(false);
  const generation=useRef({value:0});
  const geo=useRef(null);
  useEffect(()=>{const lifecycle=generation.current;return()=>{lifecycle.value++;geo.current?.abort();};},[]);
  function change(event) {
    const {name,value,checked}=event.target;
    const nextValues={...values,[name]:name==='sports'?(checked?[...values.sports,value]:values.sports.filter(sport=>sport!==value)):value};
    setValues(nextValues);
    setErrors(previous=>({...previous,[name]:previous[name]?validateCenterApplication(nextValues,image,staticMapImage)[name]:undefined}));setMessage('');
    if(name==='address'){setStaticMapImage(null);setMapFileVersion(value=>value+1);geo.current?.abort();setCoordinates(null);setGeoMessage('');setLocating(false);}
  }
  function checkField(event) {
    const name=event.target.name;
    setErrors(previous=>({...previous,[name]:validateCenterApplication(values,image,staticMapImage)[name]}));
  }
  function chooseImage(event) {
    const file=event.target.files?.[0] || null;
    setImage(file);setErrors(previous=>({...previous,image:validateCenterImage(file)}));
  }
  function chooseStaticMapImage(event) {
    const file=event.target.files?.[0] || null;
    setStaticMapImage(file);setErrors(previous=>({...previous,staticMapImage:file?validateCenterImage(file):undefined}));
  }
  async function checkAddress() {
    if(!values.address.trim()){setErrors(previous=>({...previous,address:'주소를 먼저 입력해 주세요.'}));return;}
    geo.current?.abort();const controller=new AbortController();geo.current=controller;
    setCoordinates(null);setLocating(true);setGeoMessage('주소 좌표를 확인하고 있습니다.');
    try {
      const result=await resolveCenterAddress(values.address.trim(),controller.signal);
      if(!controller.signal.aborted){setCoordinates(result);setGeoMessage('입력 주소의 좌표를 확인했습니다. 실제 센터 소재지 및 소유권 심사는 별도입니다.');}
    } catch(error) {if(!controller.signal.aborted)setGeoMessage(error.message || '주소를 확인하지 못했습니다. 좌표 없이 신청할 수 있습니다.');}
    finally {if(!controller.signal.aborted)setLocating(false);}
  }
  async function submit(event) {
    event.preventDefault();if(lock.current || locating)return;
    const next=validateCenterApplication(values,image,staticMapImage);setErrors(next);setMessage('');
    if(Object.keys(next).length){toast.show(focusFirstInvalid(event.currentTarget,next));return;}
    lock.current=true;setPending(true);const version=++generation.current.value;
    try {
      await submitCenterApplication({values,image,coordinates,staticMapImage});
      if(version!==generation.current.value)return;
      setMessage('신청서를 이 기기에 저장했습니다. 심사 후 공개됩니다.');
      toast.show('센터 등록 신청서를 저장했습니다. 관리자 승인 후 공개됩니다.','success');
      setValues({...emptyCenterApplication,sports:[]});setImage(null);setStaticMapImage(null);setMapFileVersion(value=>value+1);setFileVersion(value=>value+1);setCoordinates(null);setGeoMessage('');
    } catch(error) {if(version===generation.current.value){const text=error.message || '신청을 처리하지 못했습니다.';setMessage(text);toast.show(text);}}
    finally {if(version===generation.current.value){lock.current=false;setPending(false);}}
  }
  return {values,image,staticMapImage,mapFileVersion,chooseStaticMapImage,fileVersion,errors,coordinates,locating,geoMessage,pending,message,change,checkField,chooseImage,checkAddress,submit,toast};
}
