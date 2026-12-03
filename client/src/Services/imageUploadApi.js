import { apiRequest } from './apiClient.js';

// 서버 모드 이미지 업로드 (5-4, server/docs/04-8-images.md)
// POST /api/v1/images 에 파일 내용을 그대로 보내고 { id, url } 을 받습니다.
// 받은 id 를 센터 신청·프로그램·시설 저장 요청의 imageId 로 보냅니다. (업로드만으로는 화면 데이터가 바뀌지 않으므로 새로고침 신호는 보내지 않음)
export function uploadImage(file, { alt } = {}) {
  return apiRequest('POST', '/images', {
    rawBody: file,
    silent: true,
    headers: {
      'Content-Type': file.type,
      'X-File-Name': encodeURIComponent(file.name || ''),
      ...(alt ? { 'X-Alt-Text': encodeURIComponent(alt) } : {}),
    },
  });
}

// 방금 올린 이미지 삭제 (아직 어디에도 연결되지 않은 본인 이미지만 서버가 허용)
export const deleteUploadedImage = id => apiRequest('DELETE', `/images/${encodeURIComponent(id)}`, { silent: true });

// 이미지를 먼저 올리고 저장합니다. 업로드 도중이나 저장 요청이 실패하면(검증 오류·중복 신청 등)
// 이번에 올린 이미지를 지워서, 연결되지 않은 이미지가 DB에 쌓이지 않게 합니다.
//   uploads: [{ file, alt }] → save(올린 이미지 id 배열)
export async function saveWithUploads(uploads, save) {
  const uploaded = [];
  try {
    for (const { file, alt } of uploads) uploaded.push((await uploadImage(file, { alt })).id);
    return await save(uploaded);
  } catch (error) {
    for (const id of uploaded) void deleteUploadedImage(id).catch(() => { /* 정리 실패는 저장 오류 안내를 가리지 않음 */ });
    throw error;
  }
}

// 대표 이미지 1장 폼: 새 파일 → 올린 id / "이미지 삭제" → null / 그대로 → undefined(보내지 않음)
export const imageIdOf = (uploadedId, imageAction) => uploadedId ?? (imageAction === 'remove' ? null : undefined);
