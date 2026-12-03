import { useEffect, useRef, useState } from 'react';
import { getKakaoMapKey } from '../../Services/centerAddressApi.js';
import { mountCoordinateMap } from '../../Services/mapApi.js';
import './CenterLocationPicker.css';

const appKey = getKakaoMapKey();

export default function CenterLocationPicker({
  address,
  coordinates,
  query,
  onQueryChange,
  searching,
  searchResults,
  searchError,
  onSearch,
  onSelect,
  onClear,
  error,
  geoMessage,
  disabled = false,
}) {
  const hasCoordinates = Boolean(
    coordinates
    && coordinates.address === address.trim()
    && Number.isFinite(coordinates.latitude)
    && Number.isFinite(coordinates.longitude),
  );

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!disabled && !searching) void onSearch();
    }
  }

  return (
    <div className="center-location-picker">
      <label htmlFor="center-location-query">실제 지도 위치 / 도로명 주소 검색 *</label>
      <div className="center-location-search-row">
        <input
          id="center-location-query"
          type="search"
          value={query}
          onChange={event => onQueryChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="예: 안양 종합운동장, 연성대학교, 도로명 주소 입력"
          autoComplete="off"
          disabled={disabled || !appKey}
        />
        <button
          type="button"
          className="portal-button portal-button-primary"
          disabled={disabled || searching || !appKey}
          onClick={() => void onSearch()}
        >
          {searching ? '검색 중...' : '지도 검색'}
        </button>
      </div>

      {!appKey && (
        <p className="center-registration-error" role="alert">
          카카오맵 JavaScript 키(VITE_KAKAO_MAP_KEY)가 설정되지 않아 위치 검색 및 센터 등록을 진행할 수 없습니다.
        </p>
      )}

      {searchError && (
        <p className="center-registration-error" role="alert">{searchError}</p>
      )}

      {searchResults.length > 0 && (
        <ul className="center-location-results" aria-label="지도 검색 결과">
          {searchResults.map(item => {
            const selected = hasCoordinates
              && coordinates.address === item.address
              && Math.abs(coordinates.latitude - item.latitude) < 1e-6
              && Math.abs(coordinates.longitude - item.longitude) < 1e-6;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`center-location-result-btn${selected ? ' is-selected' : ''}`}
                  onClick={() => onSelect(item)}
                >
                  <span className="center-location-result-head">
                    <strong>{item.placeName || item.address}</strong>
                    {item.category && <span className="center-location-category">{item.category}</span>}
                  </span>
                  <span className="center-location-result-addr">
                    {item.roadAddress ? `도로명: ${item.roadAddress}` : item.address}
                  </span>
                  {item.jibunAddress && item.jibunAddress !== item.roadAddress && (
                    <span className="center-location-result-sub">지번: {item.jibunAddress}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="center-location-selected-field">
        <label htmlFor="center-address">선택된 공식 도로명 주소 *</label>
        <div className="center-address-row">
          <input
            id="center-address"
            name="address"
            type="text"
            value={address}
            readOnly
            required
            placeholder="위 지도 검색 결과에서 스포츠센터나 도로명 주소를 선택해 주세요"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'center-address-error' : 'center-address-help'}
          />
          {address && (
            <button type="button" className="portal-button" disabled={disabled} onClick={onClear}>
              다시 선택
            </button>
          )}
        </div>
        {error && (
          <p className="center-registration-error" id="center-address-error" role="alert">{error}</p>
        )}
        <p className="center-registration-help" id="center-address-help" role="status">
          {geoMessage || '주소는 직접 입력할 수 없습니다. 카카오맵 검색 결과에서 실제 위치를 선택해야 등록 신청할 수 있습니다.'}
        </p>
      </div>

      {hasCoordinates && (
        <div className="center-location-preview">
          <div className="center-location-coords">
            <span className="center-location-verified-badge">위치 좌표 확인됨</span>
            {coordinates.placeName && <strong>{coordinates.placeName}</strong>}
            <span>위도 {coordinates.latitude.toFixed(6)} · 경도 {coordinates.longitude.toFixed(6)}</span>
          </div>
          <SelectedLocationMiniMap
            key={`${coordinates.latitude}-${coordinates.longitude}`}
            latitude={coordinates.latitude}
            longitude={coordinates.longitude}
            title={coordinates.placeName || address}
          />
        </div>
      )}
    </div>
  );
}

function SelectedLocationMiniMap({ latitude, longitude, title }) {
  const canvasRef = useRef(null);
  const [mapState, setMapState] = useState({ status: appKey ? 'loading' : 'unavailable', message: '' });

  useEffect(() => {
    if (!appKey || !canvasRef.current) return;
    const controller = new AbortController();
    let active = true;
    let dispose;
    mountCoordinateMap(canvasRef.current, {
      appKey,
      latitude,
      longitude,
      title,
      signal: controller.signal,
    })
      .then(cleanup => {
        if (!active) { cleanup(); return; }
        dispose = cleanup;
        setMapState({ status: 'ready', message: '' });
      })
      .catch(err => {
        if (active && err?.name !== 'AbortError') {
          setMapState({ status: 'error', message: err.message || '미니 지도를 표시하지 못했습니다.' });
        }
      });
    return () => {
      active = false;
      controller.abort();
      dispose?.();
    };
  }, [latitude, longitude, title]);

  return (
    <div className="center-location-minimap" aria-label={`${title} 선택 위치 미니 지도`}>
      <div
        ref={canvasRef}
        className={`center-location-minimap-canvas${mapState.status === 'ready' ? ' is-ready' : ''}`}
      />
      {mapState.status !== 'ready' && (
        <p className="center-location-minimap-status" role={mapState.status === 'error' ? 'alert' : 'status'}>
          {mapState.status === 'error' ? mapState.message : '선택한 위치의 지도를 불러오는 중입니다...'}
        </p>
      )}
    </div>
  );
}
