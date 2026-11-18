import PortalLayout from '../../Components/PortalLayout.jsx';
import QueryState from '../../Components/QueryState.jsx';
import useQuery from '../../Hooks/useQuery.js';
import { getEvents } from '../../Services/eventApi.js';
import CenterFinderPage from '../CenterFinderPage/CenterFinderPage.jsx';
import FacilityPage from '../FacilityPage/FacilityPage.jsx';
import SchedulePage from '../SchedulePage/SchedulePage.jsx';
import GuidePage from '../GuidePage/GuidePage.jsx';
const info={guide:['이용 안내','센터 검색, 수강신청, 시설 예약 및 본인 예약 조회를 이용할 수 있습니다. 결제는 진행되지 않습니다.'], 'center-register':['센터 등록','센터 등록 신청을 준비하고 있습니다.'],'account-link':['외부 계정 연동','외부 스포츠센터 계정 연동 기능은 준비 중입니다.'],missing:['페이지를 찾을 수 없습니다.','메뉴를 확인하거나 홈으로 돌아가 주세요.']};
export default function ServicePage({service}){
 if(service==='guide')return <GuidePage />;
 if(service==='centers')return <CenterFinderPage />;
 if(service==='facilities')return <FacilityPage />;
 if(service==='schedules')return <SchedulePage />;
 const [title,description]=service==='events'?['할인/혜택','']:info[service]||info.missing;
 return <PortalLayout active={service}><main className="portal-content"><a className="portal-back" href="#/main">← 홈</a><div className="portal-page-heading"><h1>{title}</h1></div><section className="portal-panel">{service==='events'?<EventList />:<p>{description}</p>}</section></main></PortalLayout>;
}
function EventList(){const query=useQuery(getEvents);return <QueryState query={query} emptyText="등록된 할인 및 이벤트가 없습니다.">{items=><div className="portal-data-grid">{items.map(item=><article className="portal-data-card" key={item.id}><h2>{item.name}</h2><p>{item.description}</p></article>)}</div>}</QueryState>;}
