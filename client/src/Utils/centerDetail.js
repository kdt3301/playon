// 상세 화면은 해당 센터에 명시적으로 연결된 정적 지도만 사용합니다. 대표 이미지/다른 센터 이미지는 대체 사용하지 않습니다.
export function centerDetailData(center) {
  const text=value=>typeof value==='string'?value.trim():'';
  const weekday=text(center.weekdayHours);
  const weekend=text(center.weekendHours);
  const legacy=text(center.operatingHours);
  const mapMatches=!center.staticMapAddress || center.staticMapAddress===center.address;
  return {
    weekdayHours:weekday || '운영시간 확인 중',
    weekendHours:weekend || '운영시간 확인 중',
    commonHours:!weekday&&!weekend&&legacy&&!/확인 (중|예정)/.test(legacy)?legacy:'',
    holidays:text(center.holidays),
    staticMapImage:mapMatches?text(center.staticMapImage):'',
  };
}
