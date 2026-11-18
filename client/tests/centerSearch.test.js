import assert from 'node:assert/strict';
import test from 'node:test';
import { mockCenters } from '../src/Data/MockCenters.js';
import { distanceKm, filterCenters } from '../src/Utils/centerSearch.js';
import { requestCurrentPosition } from '../src/Services/geolocationApi.js';

test('eight distinct mock centers have valid data and reference locations', () => {
  assert.equal(mockCenters.length,8);
  assert.equal(new Set(mockCenters.map(item=>item.id)).size,8);
  for(const center of mockCenters) {
    assert.ok(center.isMock && center.name && center.region && center.address && center.description && center.status && center.referencePlace && center.sourceUrl);
    assert.ok(center.sports.length);
    assert.equal(distanceKm(center,center),0);
  }
});

test('name, region, whitespace and combined search work without changing source data', () => {
  const snapshot=JSON.stringify(mockCenters);
  assert.equal(filterCenters(mockCenters,'').length,8);
  const first=mockCenters[0];
  assert.ok(filterCenters(mockCenters,first.name).some(item=>item.id===first.id));
  assert.ok(filterCenters(mockCenters,first.region).some(item=>item.id===first.id));
  assert.equal(filterCenters(mockCenters,'   ').length,8);
  assert.equal(filterCenters(mockCenters,'no-such-center').length,0);
  assert.equal(filterCenters(mockCenters,first.region+' '+first.name).length,1);
  assert.equal(JSON.stringify(mockCenters),snapshot);
});

test('Haversine distance and inclusive 10km filtering are correct and ordered', () => {
  assert.ok(Math.abs(distanceKm({latitude:0,longitude:0},{latitude:0,longitude:1})-111.1949266)<0.0001);
  const origin=mockCenters[0];
  const nearby=filterCenters(mockCenters,'',origin);
  assert.ok(nearby.length>0 && nearby.length<8);
  assert.ok(nearby.every(item=>item.distanceKm<=10));
  assert.ok(nearby.every((item,index)=>index===0 || item.distanceKm>=nearby[index-1].distanceKm));
  assert.equal(nearby[0].id,origin.id);
  assert.equal(filterCenters(mockCenters,'',null).length,8);
  assert.ok(filterCenters(mockCenters,origin.name,origin).length===1);
  const degreeFor10km=10/6371*180/Math.PI;
  assert.equal(filterCenters([{id:'inside',name:'test',region:'test',latitude:0,longitude:degreeFor10km-0.000001},{id:'outside',name:'test',region:'test',latitude:0,longitude:degreeFor10km+0.000001}],'',{latitude:0,longitude:0}).length,1);
  assert.throws(()=>distanceKm({latitude:NaN,longitude:0},origin));
});

test('location is requested with a timeout and returns only validated coordinates', async () => {
  let calls=0;
  const position=await requestCurrentPosition({secure:true,geolocation:{getCurrentPosition(success,error,options){calls++;assert.equal(options.timeout,10000);success({coords:{latitude:37,longitude:127}});}}});
  assert.equal(calls,1);
  assert.deepEqual(position,{latitude:37,longitude:127});
});

test('permission denial, timeout, missing geolocation, invalid position and insecure context fail safely', async () => {
  for(const code of [1,2,3]) await assert.rejects(requestCurrentPosition({secure:true,geolocation:{getCurrentPosition(success,error){error({code});}}}));
  await assert.rejects(requestCurrentPosition({secure:true,geolocation:null}));
  await assert.rejects(requestCurrentPosition({secure:false,geolocation:null}));
  await assert.rejects(requestCurrentPosition({secure:true,geolocation:{getCurrentPosition(success){success({coords:{latitude:1000,longitude:0}});}}}));
});
