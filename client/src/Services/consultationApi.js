import { programStore,requireProgramMockUser,withProgramWrite } from './programState.js';
// TODO: Replace Mock commands with server-authorized APIs; do not invent endpoints.
export const requestConsultation=({programId,values})=>withProgramWrite(()=>programStore.requestConsultation(requireProgramMockUser(),programId,values));
export const updateConsultation=({id,...values})=>withProgramWrite(()=>programStore.updateConsultation(requireProgramMockUser(),id,values));
export const cancelConsultation=id=>withProgramWrite(()=>programStore.cancelConsultation(requireProgramMockUser(),id));
export const confirmConsultation=id=>withProgramWrite(()=>programStore.confirmConsultation(requireProgramMockUser(),id));
export const getMyConsultations=async()=>programStore.getMyConsultations(requireProgramMockUser());
export const getOperatorConsultations=async()=>programStore.getOperatorConsultations(requireProgramMockUser());
