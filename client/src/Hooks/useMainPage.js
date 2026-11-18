import { ongoingReservations } from '../Utils/recordHistory.js';
import usePrograms from './usePrograms.js';
import useReservations from './useReservations.js';
import useNotices from './useNotices.js';
import { reservationPreview } from '../Utils/reservationPreview.js';
export default function useMainPage(){const programs=usePrograms(null,true),reservations=useReservations(),notices=useNotices();return{programs,reservations:{...reservations,count:Array.isArray(reservations.data)?ongoingReservations(reservations.data).length:0,data:Array.isArray(reservations.data)?reservationPreview(reservations.data):reservations.data},notices};}
