import { useSyncExternalStore } from 'react';
import { navigationHistory } from '../Services/navigationHistory.js';

export default function BackButton({ fallbackHref = '#/main', fallbackLabel = '', label = '' }) {
  const nav = useSyncExternalStore(
    navigationHistory.subscribe,
    navigationHistory.getSnapshot,
    navigationHistory.getServerSnapshot,
  );

  const text = label || (nav.canGoBack ? '뒤로가기' : fallbackLabel || '뒤로가기');
  const title = nav.canGoBack && nav.previousLabel
    ? `${nav.previousLabel}(으)로 돌아가기`
    : fallbackLabel
      ? `${fallbackLabel}(으)로 이동`
      : '이전 화면으로 돌아가기';

  return (
    <button
      type="button"
      className="portal-back"
      title={title}
      aria-label={title}
      onClick={() => navigationHistory.goBack(fallbackHref)}
    >
      ← {text}
    </button>
  );
}
