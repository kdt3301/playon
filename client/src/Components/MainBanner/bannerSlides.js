// 설정은 정적 브랜드 콘텐츠입니다. 관리자 API/서버 응답 계약을 정의하지 않습니다.
import originalBanner from '../../Assets/Banners/Banner01.jpg';
import runningBanner from '../../Assets/Banners/Banner04.png';
import gymBanner from '../../Assets/Banners/Banner05.png';
import centerBanner from '../../Assets/Banners/Banner03.png';

export const bannerSlides = [
  {
    id: 'brand', image: originalBanner,
    eyebrow: 'BOOK · TRAIN · PLAY',
    title: [[['원하는 ', false], ['스포츠', true], ['를,', false]], [['원하는 ', false], ['순간', true], ['에.', false]]],
    description: ['가까운 스포츠센터에서 수강신청부터 시설 대관까지,', 'PLAYON 하나로 간편하게.'],
    button: '지금 예약하기', href: '#/centers',
  },
  {
    id: 'programs', image: runningBanner,
    eyebrow: 'FIND YOUR SPORT',
    title: [[['오늘의 ', false], ['움직임', true], ['이,', false]], [['내일의 ', false], ['변화', true], ['를.', false]]],
    description: ['헬스부터 수영, 배드민턴까지', '나에게 맞는 운동을 찾아보세요.'],
    button: '프로그램 찾기', href: '#/programs',
  },
  {
    id: 'facilities', image: gymBanner,
    eyebrow: 'YOUR SPACE · YOUR TIME',
    title: [[['운동할 ', false], ['공간', true], ['도,', false]], [['원하는 ', false], ['시간', true], ['에.', false]]],
    description: ['체육관부터 경기장까지', '필요한 시설을 편리하게 예약하세요.'],
    button: '시설 예약하기', href: '#/facilities',
  },
  {
    id: 'centers', image: centerBanner,
    eyebrow: 'MEET PLAYON',
    title: [[['지역의 ', false], ['스포츠', true], ['를,', false]], [['하나의 ', false], ['플랫폼', true], ['으로.', false]]],
    description: ['여러 지역 스포츠센터를 연결하는 PLAYON,', '우리의 서비스와 이용 방법을 만나보세요.'],
    button: '센터 소개 보기', href: '#/center-intro',
  },
];
