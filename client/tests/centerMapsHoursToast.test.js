import test from 'node:test';
import assert from 'node:assert/strict';
import { mockCenters } from '../src/Data/MockCenters.js';
import { centerMapFiles } from '../src/Data/centerMapFiles.js';
import { attachCenterMap } from '../src/Utils/centerMapAssets.js';
import { centerDetailData } from '../src/Utils/centerDetail.js';
import { validateOperatingHours } from '../src/Utils/operatingHours.js';
import { validateCenterApplication } from '../src/Utils/centerApplications.js';
import { toastTop } from '../src/Utils/toastLayout.js';
test('all eight centers have distinct ID-address-file mappings that survive reordering',()=>{
 assert.deepEqual(Object.keys(centerMapFiles).sort(),mockCenters.map(row=>row.id).sort());
 assert.equal(new Set(Object.values(centerMapFiles).map(row=>row.fileName)).size,8);
 const assets=Object.fromEntries(Object.values(centerMapFiles).map(row=>[`../Assets/CenterMaps/${row.fileName}`,`/test-assets/${row.fileName}`]));
 for(const center of [...mockCenters].reverse()){
  const target=centerMapFiles[center.id];assert.equal(target.address,center.address);
  const result=attachCenterMap(center,assets);assert.equal(result.staticMapImage,`/test-assets/${target.fileName}`);assert.equal(result.id,center.id);
 }
});
test('missing files, wrong addresses and another center image never substitute a location map',()=>{
 const center=mockCenters[0];
 assert.equal(centerDetailData(attachCenterMap(center,{})).staticMapImage,'');
 const onlyAnother={'../Assets/CenterMaps/CenterMap02.png':'/test-assets/another.png'};
 assert.equal(attachCenterMap(center,onlyAnother).staticMapImage,null);
 const assets={'../Assets/CenterMaps/CenterMap01.png':'/test-assets/target.png'};
 assert.equal(attachCenterMap({...center,address:'changed address'},assets).staticMapImage,null);
 const application={id:'application-99',address:'new address',staticMapImage:'blob:application'};
 assert.equal(attachCenterMap(application,assets),application);
});
test('operating hours accept real intervals, labelled schedules, 24-hour and explicit overnight hours',()=>{
 for(const value of ['09:00 ~ 21:00','9:00-18:00','09:00–21:00','평일 09:00 ~ 21:00 / 주말 10:00 ~ 18:00','00:00 ~ 24:00','22:00 ~ 익일 02:00','평일 09:00~18:00 / 주말 휴무'])assert.equal(validateOperatingHours(value),'',value);
 assert.equal(validateOperatingHours('휴무',{allowClosed:true}),'');
});
test('arbitrary words, invalid clocks, ambiguous overnight and empty segments are rejected',()=>{
 for(const value of ['안뇽','hello','오전부터 저녁까지','25:00~26:00','09:60~21:00','24:00~24:00','09:00~24:01','21:00~09:00','09:00~09:00','09:00~21:00 안뇽','09:00~21:00 /','휴무','09:00~익일 22:00'])assert.ok(validateOperatingHours(value),value);
 const invalid=validateCenterApplication({operatingHours:'안뇽',weekdayHours:'잘못된 시간',weekendHours:'휴무'},null);
 assert.ok(invalid.operatingHours);assert.ok(invalid.weekdayHours);assert.equal(invalid.weekendHours,undefined);
 const corrected=validateCenterApplication({operatingHours:'09:00~21:00',weekdayHours:'09:00~18:00',weekendHours:''},null);
 assert.equal(corrected.operatingHours,undefined);assert.equal(corrected.weekdayHours,undefined);
});
test('toast offset clears normal PC and mobile headers and stays within short viewports',()=>{
 assert.equal(toastTop(88,900),104);assert.equal(toastTop(76,640),92);
 assert.equal(toastTop(0,640),16);assert.ok(toastTop(500,200)<=200-64);
});
