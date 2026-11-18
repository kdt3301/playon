export function focusFirstInvalid(form,errors) {
 const controls=Array.from(form.querySelectorAll('input,textarea,select'));
 const first=controls.find(control=>errors[control.name]);
 if(first){first.scrollIntoView?.({block:'center',behavior:'auto'});first.focus?.({preventScroll:true});}
 return errors[first?.name] || Object.values(errors)[0];
}
