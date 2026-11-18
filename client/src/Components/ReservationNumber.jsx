import { reservationNumber } from '../Utils/reservationNumbers.js';
import './ReservationNumber.css';
export default function ReservationNumber({record,linked=true}){
 return <span className="reservation-number">{linked?<a href={`#/reservations/${encodeURIComponent(record.displayNumber||record.id)}`}>{reservationNumber(record)}</a>:<span>{reservationNumber(record)}</span>}</span>;
}
