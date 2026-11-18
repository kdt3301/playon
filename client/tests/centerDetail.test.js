import test from 'node:test';
import assert from 'node:assert/strict';
import { centerDetailData } from '../src/Utils/centerDetail.js';
import { resolveRoute } from '../src/Services/routeUtils.js';
import { createCenterApplicationStore } from '../src/Services/centerApplicationStoreCore.js';

test('detail never substitutes representative images and discards maps linked to a different address',()=>{
 assert.equal(centerDetailData({image:'representative.png'}).staticMapImage,'');
 assert.equal(centerDetailData({address:'A',staticMapAddress:'B',staticMapImage:'wrong.png'}).staticMapImage,'');
 assert.equal(centerDetailData({address:'A',staticMapAddress:'A',staticMapImage:'correct.png'}).staticMapImage,'correct.png');
});
test('missing hours remain unknown and structured hours and holidays are retained',()=>{
 assert.equal(centerDetailData({}).weekdayHours,'운영시간 확인 중');
 assert.equal(centerDetailData({operatingHours:'운영 시간 확인 예정'}).commonHours,'');
 const data=centerDetailData({weekdayHours:'09:00–21:00',weekendHours:'10:00–18:00',holidays:'월요일'});
 assert.equal(data.weekendHours,'10:00–18:00');assert.equal(data.holidays,'월요일');
});
test('center details route separately and invalid routes fail safely',()=>{
 assert.deepEqual(resolveRoute('#/centers/center-01'),{page:'center-detail',id:'center-01'});
 assert.equal(resolveRoute('#/centers/center-01/edit').page,'missing');
 assert.equal(resolveRoute('#/centers/%ZZ').page,'missing');
});
test('static map and hours become public only after approval and both image URLs are released on reset',()=>{
 const released=[];
 const store=createCenterApplicationStore({seedCenters:[],enabled:true,allowReview:true,createImage:file=>'blob:'+file.name,releaseImage:url=>released.push(url)});
 const image={name:'representative.png',type:'image/png',size:100};
 const map={...image,name:'location.png'};
 const values={name:'test',representative:'test',contact:'010-0000-0000',address:'test address',description:'test',sports:['헬스'],operatingHours:'09:00–21:00',weekdayHours:'09:00–21:00',weekendHours:'10:00–18:00',holidays:'월요일',facilities:'test'};
 const row=store.submit({user:{id:'member',role:'member',isMock:true},values,image,staticMapImage:map});
 assert.equal(store.getById(row.id),null);
 store.review(row.id,'APPROVED');
 assert.equal(store.getById(row.id).staticMapImage,'blob:location.png');
 assert.equal(store.getById(row.id).weekendHours,values.weekendHours);
 store.review(row.id,'SUSPENDED');assert.equal(store.getById(row.id),null);
 store.reset();assert.deepEqual(released,['blob:representative.png','blob:location.png']);
});
