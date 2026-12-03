import { programChanges } from '../Utils/programChanges.js';
import { useState } from 'react';
import { editableStatus,emptyProgram,validateProgram } from '../Utils/programs.js';
import { focusFirstInvalid } from '../Utils/formFeedback.js';
import { manageProgram } from '../Services/programApi.js';
import useToast from './useToast.js';
import useApiAction from './useApiAction.js';
import useUploadImage from './useUploadImage.js';
export default function useProgramEditor(program,centers,onSaved,defaultCenterId=''){
 const initialCenterId=program?.centerId||(centers.some(row=>row.id===defaultCenterId)?defaultCenterId:centers[0]?.id||'');
 const initialVisibility=program?.visibility||(program?(program.publicVisible?'PUBLIC':'PRIVATE'):'PUBLIC');
 const [values,setValues]=useState(()=>({...emptyProgram,...program,centerId:initialCenterId,visibility:initialVisibility,managementStatus:editableStatus(program,'recruitmentControl'),weekdays:program?.weekdays||[]}));
 const [confirmation,setConfirmation]=useState(null);
 const [errors,setErrors]=useState({});const toast=useToast(),action=useApiAction(),image=useUploadImage(program,toast.show);
 function change(event){const {name,value}=event.target;setValues(previous=>({...previous,[name]:name==='weekdays'?(event.target.checked?[...previous.weekdays,Number(value)]:previous.weekdays.filter(day=>day!==Number(value))):value,...(name==='centerId'?{sport:''}:{})}));setErrors(previous=>({...previous,[name]:undefined}));}
 function choose(event){if(image.choose(event))setErrors(previous=>({...previous,image:undefined}));}
 async function save(acknowledged=false){const result=await action.run(manageProgram,{values,file:image.file,id:program?.id,imageAction:image.imageAction,changeAcknowledged:acknowledged});if(result?.id){setConfirmation(null);onSaved(result);return result;}if(acknowledged)throw new Error('저장하지 못했습니다. 입력 항목과 폼 안내를 확인해 주세요.');}
 async function submit(event){event.preventDefault();if(action.pending)return;const next=validateProgram(values,image.file,program,image.imageAction);setErrors(next);if(Object.keys(next).length){toast.show(focusFirstInvalid(event.currentTarget,next));return;}const changes=programChanges(program,values);if(program?.applicantCount>0&&changes.length){setConfirmation(changes);return;}await save();}
 return {confirmation,confirmChanges:()=>save(true),closeConfirmation:()=>setConfirmation(null),values,errors,...image,choose,removeImage:image.remove,change,submit,toast,...action};
}
