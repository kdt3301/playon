import { useEffect, useRef, useState } from 'react';
import {
  composeOperatingHours,
  emptyCenterApplication,
  hasVerifiedCenterCoordinates,
  normalizeWebsiteUrl,
  validateCenterApplication,
} from '../Utils/centerApplications.js';
import { submitCenterApplication } from '../Services/centerApplicationApi.js';
import { searchCenterLocations } from '../Services/centerAddressApi.js';
import { parseCenterInfoFromUrl } from '../Services/centerScheduleDiscountApi.js';
import useToast from './useToast.js';
import { focusFirstInvalid } from '../Utils/formFeedback.js';
import { MOCK_MODE, errorText } from '../Services/apiClient.js';

export default function useCenterRegistration() {
  const toast = useToast();
  const [values, setValues] = useState(() => ({ ...emptyCenterApplication, sports: [] }));
  const [errors, setErrors] = useState({});
  const [coordinates, setCoordinates] = useState(null);
  const [locationQuery, setLocationQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [geoMessage, setGeoMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState('success');
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiNotice, setAiNotice] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiWarnings, setAiWarnings] = useState([]);
  const [guestPreviewOpen, setGuestPreviewOpen] = useState(false);
  const lock = useRef(false);
  const generation = useRef({ value: 0 });
  const geo = useRef(null);

  useEffect(() => {
    const lifecycle = generation.current;
    return () => {
      lifecycle.value++;
      geo.current?.abort();
    };
  }, []);

  function change(event) {
    const { name, value, checked } = event.target;
    if (name === 'address') return;
    const nextValues = {
      ...values,
      [name]: name === 'sports'
        ? (checked ? [...values.sports, value] : values.sports.filter(sport => sport !== value))
        : value,
    };
    setValues(nextValues);
    setErrors(previous => ({
      ...previous,
      [name]: previous[name]
        ? validateCenterApplication(nextValues, coordinates)[name]
        : undefined,
    }));
    setMessage('');
  }

  function checkField(event) {
    const name = event.target.name;
    setErrors(previous => ({
      ...previous,
      [name]: validateCenterApplication(values, coordinates)[name],
    }));
  }

  function updateLocationQuery(nextQuery) {
    setLocationQuery(nextQuery);
    if (searchError) setSearchError('');
  }

  async function searchLocation(overrideQuery) {
    const trimmed = String(overrideQuery !== undefined ? overrideQuery : locationQuery).trim();
    if (!trimmed) {
      setSearchError('검색할 스포츠센터 이름이나 도로명 주소를 입력해 주세요.');
      setSearchResults([]);
      return;
    }
    if (overrideQuery !== undefined) {
      setLocationQuery(trimmed);
    }
    geo.current?.abort();
    const controller = new AbortController();
    geo.current = controller;
    setSearching(true);
    setSearchError('');
    try {
      const results = await searchCenterLocations(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setSearchResults(results);
      if (!results.length) {
        setSearchError('일치하는 장소나 도로명 주소를 찾지 못했습니다. 다른 검색어로 다시 시도해 주세요.');
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setSearchResults([]);
        setSearchError(error?.message || '지도 위치 검색에 실패했습니다.');
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  async function analyzeWebsiteUrl() {
    if (aiAnalyzing || pending) return;
    const urlCheck = normalizeWebsiteUrl(values.websiteUrl);
    if (!urlCheck.value) {
      setAiError(urlCheck.error || '분석할 센터 공식 홈페이지 URL을 입력해 주세요.');
      setAiNotice('');
      return;
    }
    setAiAnalyzing(true);
    setAiError('');
    setAiNotice('');
    setAiWarnings([]);
    const version = generation.current.value;
    try {
      const res = await parseCenterInfoFromUrl(urlCheck.value);
      if (version !== generation.current.value) return;

      setValues(prev => ({
        ...prev,
        websiteUrl: res?.sourceUrl || urlCheck.value,
        name: res?.name || prev.name,
        detailAddress: res?.detailAddress || prev.detailAddress,
        contact: res?.phone || prev.contact,
        weekdayHours: res?.weekdayHours || prev.weekdayHours,
        weekendHours: res?.weekendHours || prev.weekendHours,
        holidays: res?.closedDays || prev.holidays,
        sports: Array.isArray(res?.sports) && res.sports.length > 0 ? res.sports : prev.sports,
        description: res?.description || prev.description,
        facilities: res?.facilities || prev.facilities,
      }));
      setErrors(prev => {
        const next = { ...prev };
        if (res?.name) delete next.name;
        if (res?.detailAddress) delete next.detailAddress;
        if (res?.phone) delete next.contact;
        if (res?.weekdayHours) delete next.weekdayHours;
        if (res?.weekendHours) delete next.weekendHours;
        if (res?.closedDays) delete next.holidays;
        if (Array.isArray(res?.sports) && res.sports.length > 0) delete next.sports;
        if (res?.description) delete next.description;
        if (res?.facilities) delete next.facilities;
        delete next.websiteUrl;
        return next;
      });

      const warnings = Array.isArray(res?.warnings) ? res.warnings : [];
      setAiWarnings(warnings);

      const mapQuery = String(res?.address || res?.name || '').trim();
      if (mapQuery) {
        setAiNotice('AI가 정보를 채웠습니다. 상단 지도 검색 결과에서 공식 주소를 선택해 확정해 주세요.');
        void searchLocation(mapQuery);
      } else if (warnings.length === 0) {
        setAiNotice('AI가 추출한 정보를 폼에 채웠습니다. 상단 지도 검색에서 공식 도로명 주소를 선택해 주세요.');
      }
    } catch (error) {
      if (version === generation.current.value) {
        const text = errorText(error, 'AI 분석 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
        setAiError(text);
        toast.show(text);
      }
    } finally {
      if (version === generation.current.value) {
        setAiAnalyzing(false);
      }
    }
  }

  function selectLocation(item) {
    if (!item || !item.address || !Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) return;
    geo.current?.abort();
    setSearching(false);
    const officialAddress = (item.roadAddress || item.address).trim();
    const nextCoordinates = {
      address: officialAddress,
      latitude: item.latitude,
      longitude: item.longitude,
      placeName: item.placeName || '',
    };
    setValues(previous => ({ ...previous, address: officialAddress }));
    setCoordinates(nextCoordinates);
    setSearchResults([]);
    setSearchError('');
    setErrors(previous => ({ ...previous, address: undefined }));
    setGeoMessage('지도에서 공식 도로명 주소와 위치 좌표를 선택했습니다.');
    setMessage('');
  }

  function clearLocation() {
    geo.current?.abort();
    setSearching(false);
    setValues(previous => ({ ...previous, address: '' }));
    setCoordinates(null);
    setGeoMessage('');
    setSearchError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (lock.current || searching) return;
    const next = validateCenterApplication(values, coordinates);
    setErrors(next);
    setMessage('');
    if (Object.keys(next).length) {
      toast.show(focusFirstInvalid(event.currentTarget, next));
      return;
    }
    if (!hasVerifiedCenterCoordinates(values.address, coordinates)) {
      const coordError = { address: '지도 검색으로 실제 위치를 선택해 좌표를 확인해 주세요.' };
      setErrors(previous => ({ ...previous, ...coordError }));
      toast.show(focusFirstInvalid(event.currentTarget, coordError));
      return;
    }

    lock.current = true;
    setPending(true);
    const version = ++generation.current.value;
    try {
      const normalizedWebsite = normalizeWebsiteUrl(values.websiteUrl);
      const payloadValues = {
        ...values,
        websiteUrl: normalizedWebsite.value || null,
        operatingHours: composeOperatingHours(values.weekdayHours, values.weekendHours, values.operatingHours),
      };
      const response = await submitCenterApplication({ values: payloadValues, coordinates });
      if (version !== generation.current.value) return;
      if (response?.previewOnly || response?.isGuestPreview) {
        const previewMsg = '게스트 체험 모드라 실제 저장은 건너뛰었습니다. 등록 폼 체험이 완료되었습니다.';
        setMessageTone('success');
        setMessage(previewMsg);
        toast.show(previewMsg, 'success');
        setGuestPreviewOpen(true);
        return;
      }
      setMessageTone('success');
      setMessage(
        MOCK_MODE
          ? '신청서를 이 기기에 저장했습니다. 심사 후 공개됩니다.'
          : '센터 등록 신청을 접수했습니다. 관리자 승인 후 공개됩니다.',
      );
      toast.show(
        MOCK_MODE
          ? '센터 등록 신청서를 저장했습니다. 관리자 승인 후 공개됩니다.'
          : '센터 등록 신청을 접수했습니다. 관리자 승인 후 공개됩니다.',
        'success',
      );
      setValues({ ...emptyCenterApplication, sports: [] });
      setCoordinates(null);
      setLocationQuery('');
      setSearchResults([]);
      setSearchError('');
      setGeoMessage('');
      setAiNotice('');
      setAiError('');
      setAiWarnings([]);
    } catch (error) {
      if (version === generation.current.value) {
        const text = errorText(error, '신청을 처리하지 못했습니다.');
        setMessageTone('error');
        setMessage(text);
        toast.show(text);
      }
    } finally {
      if (version === generation.current.value) {
        lock.current = false;
        setPending(false);
      }
    }
  }

  return {
    values,
    errors,
    coordinates,
    hasVerifiedLocation: hasVerifiedCenterCoordinates(values.address, coordinates),
    locationQuery,
    updateLocationQuery,
    searchResults,
    searching,
    searchError,
    searchLocation,
    selectLocation,
    clearLocation,
    geoMessage,
    pending,
    message,
    messageTone,
    aiAnalyzing,
    aiNotice,
    aiError,
    aiWarnings,
    guestPreviewOpen,
    closeGuestPreview: () => setGuestPreviewOpen(false),
    analyzeWebsiteUrl,
    change,
    checkField,
    submit,
    toast,
  };
}
