import { useMemo } from 'react';
import useQuery from '../../Hooks/useQuery.js';
import { fetchCenterDiscounts } from '../../Services/centerScheduleDiscountApi.js';
import './CenterDiscountSection.css';

const loadDiscounts = ({ id: params, signal }) => fetchCenterDiscounts({ ...params, signal });

export default function CenterDiscountSection({ centerId, heading = '' }) {
  const params = useMemo(() => ({ centerId }), [centerId]);
  const query = useQuery(loadDiscounts, params, { enabled: Boolean(centerId) });

  if (query.status === 'loading') {
    return (
      <div className="center-discount-state" role="status">
        <p>할인·혜택 정보를 불러오고 있습니다...</p>
      </div>
    );
  }

  if (query.status === 'error') {
    return (
      <div className="center-discount-state is-error" role="alert">
        <p>{query.error?.message || '할인·혜택 정보를 불러오지 못했습니다.'}</p>
        <button type="button" className="portal-button" onClick={query.reload}>다시 시도</button>
      </div>
    );
  }

  const items = query.data?.items || [];
  const note = (query.data?.note || '').trim();
  const isEmpty = items.length === 0 && !note;

  return (
    <div className="center-discount-section">
      {heading && <h3 className="center-discount-heading">{heading}</h3>}
      {isEmpty ? (
        <div className="center-discount-empty" role="status">
          <p>할인 혜택 정보가 준비 중입니다.</p>
        </div>
      ) : (
        <>
          {items.length > 0 && (
            <div className="portal-table-wrap center-discount-table-wrap">
              <table className="portal-table center-discount-table">
                <thead>
                  <tr>
                    <th>대상자</th>
                    <th>감면율</th>
                    <th>필요서류</th>
                    <th>즉시감면 가능</th>
                    <th>세부내용</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(row => (
                    <tr key={row.id}>
                      <td><strong>{row.targetGroup}</strong></td>
                      <td><span className="center-discount-rate">{row.discountRate}</span></td>
                      <td>{row.requiredDocs || '-'}</td>
                      <td className="center-discount-instant-cell">
                        <span className={`center-discount-instant${row.isInstantDiscount ? ' is-yes' : ''}`}>
                          {row.isInstantDiscount ? 'O' : '-'}
                        </span>
                      </td>
                      <td className="center-discount-details">{row.details || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {note && (
            <div className="center-discount-note">
              <h4>추가 안내</h4>
              <p>{note}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
