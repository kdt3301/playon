import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
test('development service adapters enforce roles and complete the cross-login approval flow',async()=>{
const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try {
 const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');
 const centers=await server.ssrLoadModule('/src/Services/centerApplicationApi.js');
 const notices=await server.ssrLoadModule('/src/Services/noticeApi.js');
 const admin=await server.ssrLoadModule('/src/Services/adminApi.js');
 const {default:AdminPage}=await server.ssrLoadModule('/src/Pages/AdminPage/AdminPage.jsx');
 // SSR UI checks use current test snapshots; these do not simulate browser layout or pointer input.
 sessionStore.getServerSnapshot=sessionStore.getSnapshot;
 centers.centerApplicationStore.getServerSnapshot=centers.centerApplicationStore.getSnapshot;
 assert.equal(renderToStaticMarkup(createElement(AdminPage)).includes('class="admin-menu"'),false);
 assert.throws(()=>admin.getAdminMockMembers());
 await sessionStore.loginMock();
 assert.equal(renderToStaticMarkup(createElement(AdminPage)).includes('class="admin-menu"'),false);
 assert.throws(()=>centers.reviewCenterApplication('missing','APPROVED'));
 const image=new File([new Uint8Array(100)],'test.png',{type:'image/png'});
 const values={name:'Smoke test center',representative:'Test operator',contact:'010-0000-0000',address:'Test address',description:'Test description',facilities:'Test facility',sports:['\uD5EC\uC2A4'],operatingHours:'09:00-20:00'};
 const row=await centers.submitCenterApplication({values,image});
 assert.equal(centers.getCenterById(row.id),null);
 assert.equal((await centers.getMyCenterApplications())[0].approvalStatus,'PENDING');
 await sessionStore.logout();await sessionStore.loginMockAdmin();
 assert.equal(admin.getAdminMockMembers().length,3);
 for(const section of ['dashboard','applications','centers','members','notices'])assert.ok(renderToStaticMarkup(createElement(AdminPage,{section})).includes('class="admin-menu"'));
 assert.ok(renderToStaticMarkup(createElement(AdminPage,{section:'applications'})).includes(values.name));
 centers.reviewCenterApplication(row.id,'APPROVED');
 assert.throws(()=>centers.reviewCenterApplication(row.id,'APPROVED'));
 assert.throws(()=>centers.reviewCenterApplication(row.id,'REJECTED','duplicate'));
 await sessionStore.logout();assert.ok(centers.getCenterById(row.id));
 await assert.rejects(notices.createNotice({title:'guest',content:'forbidden'}));
 await sessionStore.loginMockAdmin();
 centers.setCenterOperatingStatus(row.id,'SUSPENDED','검수 운영 중지');assert.equal(centers.getCenterById(row.id),null);
 centers.setCenterOperatingStatus(row.id,'APPROVED','검수 운영 재개');
 const notice=await notices.createNotice({title:'Smoke notice',content:'Mock only',pinned:true});
 await notices.updateNotice({...notice,title:'Updated smoke notice'});
 await sessionStore.logout();assert.equal((await notices.getNotice({id:notice.id})).title,'Updated smoke notice');
 await assert.rejects(notices.deleteNotice({id:notice.id}));
 await sessionStore.loginMock();assert.equal((await centers.getMyCenterApplications())[0].approvalStatus,'APPROVED');
 await sessionStore.logout();await sessionStore.loginMockAdmin();
 const rejecting=centers.centerApplicationStore.submit({user:{id:'second-mock',role:'member',isMock:true},values:{...values,name:'Rejected smoke test'},image});
 assert.throws(()=>centers.reviewCenterApplication(rejecting.id,'REJECTED',''));
 centers.reviewCenterApplication(rejecting.id,'REJECTED','Test reason');assert.equal(centers.getCenterById(rejecting.id),null);
 await notices.deleteNotice({id:notice.id});admin.resetAdminMockData();
 
}finally {await server.close();}

});

