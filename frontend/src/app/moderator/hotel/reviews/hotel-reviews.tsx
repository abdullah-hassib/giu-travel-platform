"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { AssignedHotel, ModeratorHeading } from "@/components/hotels/assigned-hotel";
import { Stars } from "@/components/hotels/hotel-ui";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useResource } from "@/lib/itineraries/use-resource";
import { asReviews, dateLabel, type Hotel, type Review } from "@/lib/hotels/contracts";
import styles from "../../../hotels/hotels.module.css";

export function HotelReviewsDesk() {
  return <AssignedHotel>{(hotel) => <Reviews hotel={hotel} />}</AssignedHotel>;
}

function Reviews({ hotel }: { hotel: Hotel }) {
  const [page, setPage] = useState(1);
  // Same public list guests see: hidden reviews are excluded, newest first (HTL-24).
  const reviews = useResource(hotel.active ? `/hotels/${hotel.id}/reviews?page=${page}` : null, asReviews, "public");
  return <div className="admin-page">
    <ModeratorHeading title="Guest reviews" hotel={hotel}>Reply once to each review. Replies are shown publicly as “Response from the hotel”, without your name.</ModeratorHeading>
    {!hotel.active && <PageState title="Reviews are closed" description="A deactivated hotel has no public review page, so replies are not possible." />}
    {reviews.loading && <Skeleton label="Loading reviews" />}
    {reviews.error && <Alert tone="error">{reviews.error} <Button variant="quiet" onClick={reviews.refresh}>Try again</Button></Alert>}
    {reviews.value?.data.length === 0 && <PageState title="No reviews yet" description="Guests can review after a completed stay." />}
    {reviews.value && reviews.value.data.length > 0 && <ol className={`${styles.reviewList} ${styles.panel}`}>{reviews.value.data.map((review) =>
      <ReviewRow key={review.id} review={review} onReplied={reviews.refresh} />)}</ol>}
    {reviews.value && <Pagination meta={reviews.value.meta} onPageChange={setPage} />}
  </div>;
}

/** HTL-26: one reply per visible review of the moderator's own active hotel. */
function ReviewRow({ review, onReplied }: { review: Review; onReplied: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const id = useId();
  async function submit(event: FormEvent) {
    event.preventDefault();
    const comment = text.trim();
    if (!comment || comment.length > 1000) { setError("Write a reply of 1 to 1,000 characters."); return; }
    setPending(true); setError("");
    try { await api.request(`/reviews/${review.id}/reply`, { method: "POST", json: { comment } }); setOpen(false); onReplied(); }
    catch (failure) {
      // 409: someone already replied (only the first reply is kept); refresh to show it.
      if (failure instanceof ApiError && failure.status === 409) { setError(failure.message); onReplied(); }
      else setError(errorMessage(failure));
    } finally { setPending(false); }
  }
  return <li className={styles.review}>
    <div className={styles.reviewMeta}><Stars count={review.rating} /><strong>{review.authorName}</strong><time dateTime={review.createdAt}>{dateLabel(review.createdAt)}</time></div>
    {review.comment ? <p>{review.comment}</p> : <p className="muted">Rating only.</p>}
    {review.reply ? <div className={styles.reply}><small>Your hotel’s response · {dateLabel(review.reply.createdAt)}</small><p>{review.reply.comment}</p></div>
      : open ? <form className="form-stack" onSubmit={submit} noValidate aria-label={`Reply to ${review.authorName}`}>
        <div className="field"><label htmlFor={id}>Your reply</label>
          <textarea id={id} className={styles.textarea} value={text} maxLength={1000} onChange={(event) => setText(event.target.value)} />
          <small className={styles.counter}>{text.trim().length} / 1000 · a reply can’t be edited later</small></div>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="actions"><Button type="submit" pending={pending}>Publish reply</Button><Button type="button" variant="quiet" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form> : <div><Button variant="secondary" onClick={() => setOpen(true)}>Reply</Button></div>}
  </li>;
}
