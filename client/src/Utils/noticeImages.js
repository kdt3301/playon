export const MAX_NOTICE_IMAGES=5;
export const MAX_NOTICE_IMAGE_BYTES=5*1024*1024;
export function validateNoticeImage(file) {
 const extensions={'image/jpeg':/\.jpe?g$/i,'image/png':/\.png$/i,'image/webp':/\.webp$/i};
 if(!file||!extensions[file.type]?.test(file.name))return 'JPG, JPEG, PNG, WebP 이미지만 선택해 주세요.';
 if(!Number.isFinite(file.size)||file.size<=0||file.size>MAX_NOTICE_IMAGE_BYTES)return '이미지 한 장의 크기는 5MB 이하이어야 합니다.';
 return '';
}
export function validateNoticeImageSelection(files,existingCount=0) {
 if(existingCount+files.length>MAX_NOTICE_IMAGES)return '공지사항에는 이미지를 최대 5장까지 첨부할 수 있습니다.';
 return files.map(validateNoticeImage).find(Boolean)||'';
}
