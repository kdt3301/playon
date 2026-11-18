import test from 'node:test';
import assert from 'node:assert/strict';
import { createCenterApplicationStore } from '../src/Services/centerApplicationStoreCore.js';
import { validateCenterApplication,validateCenterImage } from '../src/Utils/centerApplications.js';
import { mockCenters } from '../src/Data/MockCenters.js';
import { filterCenters } from '../src/Utils/centerSearch.js';
import { resolveRoute } from '../src/Services/routeUtils.js';
const user={id:'test-member',role:'member',isMock:true};
const image={name:'test.png',type:'image/png',size:1024};
const values={name:'Test Center',representative:'Test operator',contact:'010-0000-0000',address:mockCenters[0].address,detailAddress:'test floor',description:'Test only description',sports:[mockCenters[0].sports[0]],operatingHours:'09:00-20:00',holidays:'Sunday',facilities:'Test facility'};
const create=(overrides={})=>createCenterApplicationStore({seedCenters:mockCenters,enabled:true,allowReview:true,...overrides});

test('registration -> pending -> approval -> search and distance filtering share the same state',()=>{
 const store=create();let updates=0;const unsubscribe=store.subscribe(()=>updates++);
 const row=store.submit({user,values,image,coordinates:{address:values.address,latitude:mockCenters[0].latitude,longitude:mockCenters[0].longitude}});
 assert.equal(row.approvalStatus,'PENDING');assert.equal(store.getApproved().length,8);assert.equal(filterCenters(store.getApproved(),values.name).length,0);
 assert.equal(store.getMy(user)[0].id,row.id);
 store.review(row.id,'APPROVED');assert.equal(store.getApproved().length,9);
 assert.equal(filterCenters(store.getApproved(),values.name).length,1);
 assert.equal(filterCenters(store.getApproved(),values.name,mockCenters[0]).length,1);
 assert.equal(store.getById(row.id).name,values.name);
 assert.equal(updates,2);unsubscribe();
});

test('rejected and suspended centers are excluded and rejection reason is retained',()=>{
 const store=create();const row=store.submit({user,values,image});
 assert.throws(()=>store.review(row.id,'REJECTED',''));
 store.review(row.id,'REJECTED','Test reason');assert.equal(store.getApproved().length,8);assert.equal(store.getMy(user)[0].rejectionReason,'Test reason');
 store.review(row.id,'APPROVED');assert.equal(store.getApproved().length,9);
 store.review(row.id,'SUSPENDED');assert.equal(store.getApproved().length,8);assert.equal(store.getById(row.id),null);
});

test('missing, mismatched and invalid coordinates never enter 10km results',()=>{
 for(const coordinates of [undefined,{address:'different',latitude:37,longitude:127},{address:values.address,latitude:999,longitude:0}]){
  const store=create();const row=store.submit({user,values,image,coordinates});assert.equal(row.latitude,null);store.review(row.id,'APPROVED');
  assert.equal(filterCenters(store.getApproved(),values.name).length,1);assert.equal(filterCenters(store.getApproved(),values.name,mockCenters[0]).length,0);
 }
});

test('production and non-member gates block submissions and review is independently disabled',()=>{
 assert.throws(()=>create({enabled:false}).submit({user,values,image}));
 for(const badUser of [null,{id:'test',role:'member'},{id:'test',role:'admin',isMock:true}])assert.throws(()=>create().submit({user:badUser,values,image}));
 const store=create({allowReview:false});const row=store.submit({user,values,image});assert.throws(()=>store.review(row.id,'APPROVED'));assert.throws(()=>store.reset());
});

test('duplicates are blocked, private fields are not public and reset preserves seeds',()=>{
 const released=[];const store=create({createImage:()=> 'blob:test-only',releaseImage:url=>released.push(url)});
 const row=store.submit({user,values,image});assert.throws(()=>store.submit({user,values,image}));
 assert.equal(store.getMy({...user,id:'other-member'}).length,0);
 store.review(row.id,'APPROVED');const publicRow=store.getById(row.id);
 for(const key of ['contact','representative','ownerId'])assert.equal(Object.hasOwn(publicRow,key),false);
 store.reset();assert.equal(store.getApproved().length,8);assert.equal(store.getMy(user).length,0);assert.deepEqual(released,['blob:test-only']);
});

test('required fields, phone, sports and image format/size are validated',()=>{
 assert.deepEqual(validateCenterApplication(values,image),{});
 assert.ok(Object.keys(validateCenterApplication({},null)).length>=8);
 assert.ok(validateCenterApplication({...values,contact:'invalid'},image).contact);
 assert.ok(validateCenterApplication({...values,sports:[]},image).sports);
 assert.ok(validateCenterImage({...image,type:'image/svg+xml'}));
 assert.ok(validateCenterImage({...image,size:6*1024*1024}));
 assert.ok(validateCenterImage({...image,name:'test.exe'}));
 assert.ok(validateCenterImage({...image,size:0}));
});

test('intro tab routes, legacy location alias, registration and developer tool resolve',()=>{
 assert.deepEqual(resolveRoute('#/location'),{page:'center-intro',tab:'location'});
 for(const tab of ['greeting','services','location'])assert.deepEqual(resolveRoute('#/center-intro/'+tab),{page:'center-intro',tab});
 assert.deepEqual(resolveRoute('#/center-intro/guide'),{page:'center-intro',tab:'greeting'});
 assert.deepEqual(resolveRoute('#/center-register'),{page:'center-register'});
 assert.deepEqual(resolveRoute('#/dev/center-review'),{page:'dev-center-review'});
 assert.equal(resolveRoute('#/center-intro/unknown').page,'missing');
});
