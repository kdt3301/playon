import { Fragment, useRef, useState } from 'react';
import useBannerSlider from '../../Hooks/useBannerSlider.js';
import { swipeDirection } from '../../Hooks/bannerTiming.js';
import { bannerSlides } from './bannerSlides.js';
import './MainBanner.css';

function BannerImage({ slide }) {
  const [failed, setFailed] = useState(false);
  if (!slide.image || failed) return <div className="main-banner-image-pending">{failed ? '배너 이미지를 불러오지 못했습니다.' : '배너 이미지 파일 연결 대기'}</div>;
  return <img className="main-banner-image" src={slide.image} alt="" draggable={false} onError={() => setFailed(true)} />;
}

export default function MainBanner() {
  const slider = useBannerSlider(bannerSlides.length);
  const controls = useRef([]);
  const drag = useRef(null);
  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('a, button')) return;
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    slider.setDragging(true);
  }
  function finishDrag(event, cancelled = false) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    drag.current = null;
    slider.setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (cancelled) return;
    const direction = swipeDirection(start, { x: event.clientX, y: event.clientY });
    if (direction) slider.select(slider.index + direction);
  }
  function handleKey(event, index) {
    const next = event.key === 'ArrowRight' ? (index + 1) % bannerSlides.length
      : event.key === 'ArrowLeft' ? (index - 1 + bannerSlides.length) % bannerSlides.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? bannerSlides.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    slider.select(next);
    controls.current[next]?.focus();
  }
  return <section className={`dashboard-banner main-banner${slider.dragging ? ' is-dragging' : ''}`} role="region" aria-roledescription="캐러셀" aria-label="PLAYON 브랜드 배너"
    onPointerDown={startDrag} onPointerUp={event => finishDrag(event)} onPointerCancel={event => finishDrag(event, true)} onLostPointerCapture={event => finishDrag(event, true)}
    onMouseEnter={() => slider.setHovered(true)} onMouseLeave={() => slider.setHovered(false)}
    onFocusCapture={event => slider.setFocused(event.target.matches(':focus-visible'))} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) slider.setFocused(false); }}>
    <div className="main-banner-slides" aria-live={slider.stopped ? 'polite' : 'off'}>
      {bannerSlides.map((slide, index) => <div key={slide.id} className={`main-banner-slide${slider.index === index ? ' is-active' : ''}`} role="group" aria-roledescription="슬라이드" aria-label={`${index + 1} / ${bannerSlides.length}`} aria-hidden={slider.index !== index} inert={slider.index !== index}>
        <BannerImage slide={slide} />
        <div className="main-banner-shade" aria-hidden="true" /><div className="banner-curve" aria-hidden="true" />
        <div className="banner-copy"><p className="banner-eyebrow">{slide.eyebrow}</p><h1>{slide.title.map((line, lineIndex) => <Fragment key={lineIndex}>{lineIndex > 0 && <br />}{line.map(([text, emphasis], partIndex) => emphasis ? <em key={partIndex}>{text}</em> : <Fragment key={partIndex}>{text}</Fragment>)}</Fragment>)}</h1>
          <p>{slide.description.map((line, lineIndex) => <Fragment key={lineIndex}>{lineIndex > 0 && <br />}{line}</Fragment>)}</p>
          <a className="banner-cta" href={slide.href}>{slide.button}<span aria-hidden="true">→</span></a>
        </div>
      </div>)}
    </div>
    <div className="main-banner-controls"><button className="main-banner-pause" type="button" onClick={slider.togglePlayback} aria-label={slider.showPlay ? '자동 전환 재개' : '자동 전환 일시정지'}>{slider.showPlay ? '▶' : 'Ⅱ'}</button>
      <div className="banner-dots main-banner-dots" role="group" aria-label="배너 선택">{bannerSlides.map((slide, index) => <button key={slide.id} type="button" ref={element => { controls.current[index] = element; }} onClick={() => slider.select(index)} onKeyDown={event => handleKey(event, index)} aria-label={`${index + 1}번 배너: ${slide.eyebrow}`} aria-current={slider.index === index ? 'true' : undefined}><span className={slider.index === index ? 'is-active' : ''} /></button>)}</div>
    </div>
  </section>;
}
