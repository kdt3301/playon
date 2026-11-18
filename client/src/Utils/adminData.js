import { roleOf } from './roles.js';
export function searchMembers(members,search='',role='ALL') {
 const value=search.trim().toLocaleLowerCase();
 return members.filter(row=>(role==='ALL'||roleOf(row)===role)&&(!value||`${row.displayName} ${row.email||row.maskedEmail||''}`.toLocaleLowerCase().includes(value)));
}
export function adminStatistics(members,centers,applications,notices){return{members:members.length,approved:centers.filter(row=>row.approvalStatus==='APPROVED').length,pending:applications.filter(row=>row.approvalStatus==='PENDING').length,notices:notices.length};}
