import { useState } from 'react';
import { emptyFacility,validateFacility } from '../Utils/facilities.js';
import { focusFirstInvalid } from '../Utils/formFeedback.js';
import { saveFacility } from '../Services/facilityApi.js';
import useToast from './useToast.js';
import useApiAction from './useApiAction.js';
import useUploadImage from './useUploadImage.js';
import { editableStatus } from '../Utils/programs.js';
export default function useFacilityEditor(facility,centers,onSaved,defaultCenterId=''){
 const initialCenterId=facility?.centerId||(centers.some(row=>row.id===defaultCenterId)?defaultCenterId:centers[0]?.id||'');
 const initialVisibility=facility?.visibility||(facility?(facility.publicVisible?'PUBLIC':'PRIVATE'):'PUBLIC');
 const [values,setValues]=useState(()=>({...emptyFacility,...facility,centerId:initialCenterId,visibility:initialVisibility,weekdays:facility?.weekdays||[],maxCapacity:facility?.maxCapacity??'',managementStatus:editableStatus(facility,'bookingControl'),location:facility?.location||''})),[errors,setErrors]=useState({});
 const toast=useToast(),action=useApiAction(),image=useUploadImage(facility,toast.show);
 function change(event){const {name,value,checked}=event.target;setValues(previous=>({...previous,[name]:name==='weekdays'?(checked?[...previous.weekdays,Number(value)]:previous.weekdays.filter(day=>day!==Number(value))):value}));setErrors(previous=>({...previous,[name]:undefined}));}
 function choose(event){if(image.choose(event))setErrors(previous=>({...previous,image:undefined}));}
 async function submit(event){event.preventDefault();if(action.pending)return;const next=validateFacility(values,image.file,facility,image.imageAction);if(!facility){if(!values.location.trim())next.location='시설 위치를 입력해 주세요.';if(!values.maxCapacity)next.maxCapacity='최대 이용 인원을 입력해 주세요.';}setErrors(next);if(Object.keys(next).length){toast.show(focusFirstInvalid(event.currentTarget,next));return;}const result=await action.run(saveFacility,{values,file:image.file,id:facility?.id,imageAction:image.imageAction});if(result?.id)onSaved(result);}
 return{values,errors,change,...image,choose,submit,toast,...action};
}
