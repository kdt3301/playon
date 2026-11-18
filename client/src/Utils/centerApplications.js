export const centerApplicationStatuses = Object.freeze({ HELD:'승인 보류',PENDING:'승인 대기', APPROVED:'승인 완료', REJECTED:'반려', SUSPENDED:'운영 중지 / 비공개' });
export const sportsOptions = Object.freeze(['헬스','수영','요가','필라테스','배드민턴','테니스','축구','탁구','클라이밍']);
import { validateOperatingHours } from './operatingHours.js';
export const emptyCenterApplication = { name:'', representative:'', contact:'', address:'', detailAddress:'', description:'', sports:[], operatingHours:'', weekdayHours:'', weekendHours:'', holidays:'', facilities:'' };
export function validateCenterImage(file) {
  if (!file) return '대표 이미지를 선택해 주세요.';
  const extensions = { 'image/jpeg': /\.jpe?g$/i, 'image/png': /\.png$/i, 'image/webp': /\.webp$/i };
  if (!extensions[file.type]?.test(file.name)) return 'JPG, PNG, WebP 이미지만 사용할 수 있습니다.';
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 5 * 1024 * 1024) return '이미지는 5MB 이하의 비어 있지 않은 파일이어야 합니다.';
  return '';
}
export function validateCenterApplication(values, image, staticMapImage = null) {
  const errors = {};
  const required={name:'센터명을 입력해 주세요.',representative:'대표자 또는 운영 담당자 이름을 입력해 주세요.',contact:'연락처를 입력해 주세요.',address:'센터 주소를 입력해 주세요.',description:'센터 소개를 입력해 주세요.',operatingHours:'운영시간을 입력해 주세요.',facilities:'주요 시설 정보를 입력해 주세요.'};
  for (const [field,message] of Object.entries(required)) if (!values[field]?.trim()) errors[field] = message;
  if (values.contact?.trim() && !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(values.contact.trim())) errors.contact = '올바른 연락처를 입력해 주세요.';
  for(const field of ['operatingHours','weekdayHours','weekendHours'])if(values[field]?.trim()){
    const error=validateOperatingHours(values[field],{allowClosed:field!=='operatingHours'});
    if(error)errors[field]=error;
  }
  if (!values.sports?.length || values.sports.some(sport => !sportsOptions.includes(sport))) errors.sports = '운영 종목을 하나 이상 선택해 주세요.';
  const imageError = validateCenterImage(image);
  if (imageError) errors.image = imageError;
  if (staticMapImage) {
    const mapError = validateCenterImage(staticMapImage);
    if (mapError) errors.staticMapImage = mapError;
  }
  return errors;
}
