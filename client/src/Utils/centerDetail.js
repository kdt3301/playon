// 센터 상세 화면 표시용 정규화 유틸리티 (빈 값/NULL 안전 처리)
export function centerDetailData(center) {
  const text = value => (typeof value === 'string' ? value.trim() : '');
  const address = text(center?.address);
  const detailAddress = text(center?.detailAddress);
  const contact = text(center?.contact || center?.phone);
  const websiteUrl = text(center?.websiteUrl || center?.website_url);
  const weekday = text(center?.weekdayHours);
  const weekend = text(center?.weekendHours);
  const legacy = text(center?.operatingHours);
  const hasSplitHours = Boolean(weekday || weekend);
  const sports = Array.isArray(center?.sports) ? center.sports.map(text).filter(Boolean) : [];
  const description = text(center?.description);
  const facilitiesInfo = text(center?.facilities || center?.facilitiesInfo);
  const publicFacilities = Array.isArray(center?.publicFacilities) ? center.publicFacilities : [];
  const mapMatches = !center?.staticMapAddress || center.staticMapAddress === center.address;

  return {
    address,
    detailAddress,
    fullAddress: `${address}${detailAddress ? ` ${detailAddress}` : ''}`.trim(),
    contact,
    websiteUrl,
    sports,
    hasSplitHours,
    weekdayHours: weekday || '등록된 정보가 없습니다.',
    weekendHours: weekend || '등록된 정보가 없습니다.',
    commonHours: !hasSplitHours && legacy && !/확인 (중|예정)/.test(legacy) ? legacy : '',
    holidays: text(center?.holidays),
    description,
    facilitiesInfo,
    publicFacilities,
    staticMapImage: mapMatches ? text(center?.staticMapImage) : '',
  };
}
