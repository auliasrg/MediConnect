import React, { useEffect, useState } from 'react';
import { api, errMsg, formatDate } from '../api';
import { Button, Modal, Spinner, Stars, useToast } from '../ui';

/* Reviews of one doctor: summary + list. Used in the "See reviews" popup and on the doctor's profile page. */
export function ReviewList({ doctorId }) {
  const toast = useToast();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get(`/api/reviews/doctor/${doctorId}`)
      .then((res) => setData(res.data.data))
      .catch((e) => { toast.error(errMsg(e)); setData({ summary: { average: 0, count: 0, distribution: {} }, reviews: [] }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId]);

  if (!data) return <Spinner />;
  const { summary, reviews } = data;
  if (summary.count === 0) return <p style={{ color: 'var(--muted)' }}>No reviews yet.</p>;
  return (
    <>
      <div className="mc-ratingbox">
        <div><div className="mc-bigrate">{summary.average}</div><Stars value={summary.average} size={18} /><div className="mc-hint" style={{ marginTop: 4 }}>{summary.count} review{summary.count > 1 ? 's' : ''}</div></div>
        <div className="mc-bars">
          {[5, 4, 3, 2, 1].map((n) => (
            <div className="mc-barrow" key={n}><span>{n}</span><div className="mc-bar"><i style={{ width: `${(100 * (summary.distribution[n] || 0)) / summary.count}%` }} /></div><span>{summary.distribution[n] || 0}</span></div>
          ))}
        </div>
      </div>
      {reviews.map((r) => (
        <div className="mc-review" key={r._id}>
          <div className="mc-review-head"><span><b>{r.patient}</b> <Stars value={r.rating} size={14} /></span><small>{formatDate(r.createdAt)}</small></div>
          {r.comment && <p>{r.comment}</p>}
        </div>
      ))}
    </>
  );
}

export function ReviewsModal({ doctor, onClose }) {
  return (
    <Modal title={`Reviews for Dr. ${doctor.fullName}`} onClose={onClose} footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
      <ReviewList doctorId={doctor._id} />
    </Modal>
  );
}
