// 기존 예약 예시 3건이 참조할 가상 시설입니다. 실제 운영 정보/요금이 아닙니다.
const shared={description:'개발용 가상 시설입니다.',rules:'정해진 이용 시간을 준수하고 운동 장비를 정리해 주세요. 개발용 안내입니다.',hourlyFee:10000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,imageUrl:null,imageId:null,imageName:null,deleted:false,isMock:true};
export const mockFacilityCatalog=Object.freeze([
 {...shared,id:'mock-facility-anyang-a',centerId:'mock-anyang',centerBinding:'seed:mock-anyang',name:'실내 운동 공간 A',type:'운동 공간'},
 {...shared,id:'mock-facility-sanbon-gym',centerId:'mock-sanbon',centerBinding:'seed:mock-sanbon',name:'다목적 체육관',type:'체육관'},
 {...shared,id:'mock-facility-uiwang-court',centerId:'mock-uiwang',centerBinding:'seed:mock-uiwang',name:'테니스 코트 A',type:'테니스 코트'},
].map(row=>Object.freeze(row)));
export const legacyFacilityLinks=Object.freeze({'dev-facility-01':'mock-facility-anyang-a','dev-facility-02':'mock-facility-sanbon-gym','dev-facility-03':'mock-facility-uiwang-court'});
