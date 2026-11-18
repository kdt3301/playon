import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemberProfileStore,validateMemberProfile } from '../src/Services/memberProfileStoreCore.js';
import { createSessionStore } from '../src/Services/sessionStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
test('profile edit persists by member ID across logout and recreation without changing role, join date or login identity',async()=>{
 const bytes=new Map(),storage={getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)},member={id:'member',role:'USER',isMock:true,displayName:'일반회원',email:'login@example.invalid',joinedAt:'2026-11-01'};
 const create=()=>{const profiles=createMemberProfileStore({enabled:true,persistence:createMockStorage(storage,'profile')});return{profiles,session:createSessionStore({allowMock:true,loadSession:async()=>null,loadMockMember:async()=>member,loadProfile:profiles.get,saveProfile:profiles.save})};};
 let current=create();await current.session.loginMock();assert.equal(current.session.getSnapshot().user.phone,undefined);current.session.updateMockProfile({displayName:'수정 회원',email:'contact@example.invalid',phone:'010-0000-0000',role:'ADMIN',id:'other',joinedAt:'1900-01-01',password:'must-not-persist'});
 const saved=current.session.getSnapshot().user;assert.equal(saved.id,member.id);assert.equal(saved.role,'USER');assert.equal(saved.joinedAt,member.joinedAt);assert.equal(saved.displayName,'수정 회원');assert.equal(member.email,'login@example.invalid');assert.deepEqual(current.profiles.get('other'),{});assert.equal(bytes.get('profile').includes('must-not-persist'),false);
 await current.session.logout();await current.session.loginMock();assert.equal(current.session.getSnapshot().user.email,'contact@example.invalid');current=create();await current.session.loginMock();assert.equal(current.session.getSnapshot().user.phone,'010-0000-0000');
});
test('validation, save failures, stale writers and unauthorized sessions preserve original profile',async()=>{
 const profiles=createMemberProfileStore({enabled:true}),member={id:'m',role:'USER',isMock:true};assert.equal(Object.keys(validateMemberProfile({})).length,2);assert.ok(validateMemberProfile({displayName:'x',email:'bad',phone:'bad'}).email);
 const session=createSessionStore({allowMock:true,loadSession:async()=>null,loadMockMember:async()=>member,saveProfile:profiles.save,loadProfile:profiles.get});assert.throws(()=>session.updateMockProfile({}));await session.loginMock();assert.throws(()=>session.updateMockProfile({displayName:'',email:'bad',phone:'bad'}));assert.equal(session.getSnapshot().user,member);
 const bytes=new Map(),storage={getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)},one=createMemberProfileStore({enabled:true,persistence:createMockStorage(storage,'p')}),stale=createMemberProfileStore({enabled:true,persistence:createMockStorage(storage,'p')}),values={displayName:'회원',email:'a@example.invalid',phone:'010-0000-0000'};one.save('m',values);assert.throws(()=>stale.save('m',{...values,displayName:'stale'}));assert.deepEqual(stale.get('m'),{});const before=bytes.get('p');storage.setItem=()=>{throw new Error('quota');};assert.throws(()=>one.save('m',{...values,displayName:'failure'}));assert.equal(one.get('m').displayName,'회원');assert.equal(bytes.get('p'),before);
 const production=createSessionStore({allowMock:false,loadSession:async()=>({...member,isMock:false}),saveProfile:profiles.save,loadProfile:profiles.get});await production.refresh();assert.throws(()=>production.updateMockProfile(values));
});
