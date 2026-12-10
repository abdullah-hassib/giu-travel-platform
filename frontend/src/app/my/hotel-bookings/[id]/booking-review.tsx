"use client";

import { useCallback, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert, Skeleton } from "@/components/ui/status";
import { Stars } from "@/components/hotels/hotel-ui";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useResource } from "@/lib/itineraries/use-resource";
import { dateLabel, type Review } from "@/lib/hotels/contracts";
import styles from "../../../hotels/hotels.module.css";

const asMine = (value: unknown) => value as { review: Review | null };

/** HTL-23: one rating (1-5) and optional review per Completed stay; the owner can edit or delete it. */
export function BookingReview({ bookingId }: { bookingId: string }) {
  const mine = useResource(`/hotel-bookings/${bookingId}/review`, asMine);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const refresh = mine.refresh;
  const done = useCallback((message: string) => { setEditing(false); setNotice(message); refresh(); }, [refresh]);

  async function remove(id: string) {
    setPending(true); setError("");
    try { await api.request(`/reviews/${id}`, { method: "DELETE" }); setDeleting(false); done("Review deleted. The hotel’s average was recalculated."); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }

  const review = mine.value?.review;
  return <section className={styles.panel} aria-labelledby="review-title">
    <h2 id="review-title">Your review</h2>
    {notice && <Alert tone="success">{notice}</Alert>}
    {mine.loading && <Skeleton label="Loading your review" />}
    {mine.error && <Alert tone="error">{mine.error} <Button variant="quiet" onClick={mine.refresh}>Try again</Button></Alert>}
    {mine.value && !review && <ReviewForm bookingId={bookingId} onSaved={() => done("Thanks! Your review is published on the hotel page.")} />}
    {review && !editing && <>
      {review.hidden && <Alert>An administrator hid this review after a report. Only you can still see it.</Alert>}
      <div className={styles.review}>
        <div className={styles.reviewMeta}><Stars count={review.rating} /><time dateTime={review.updatedAt}>{dateLabel(review.updatedAt)}</time></div>
        {review.comment ? <p>{review.comment}</p> : <p className="muted">Rating only, no written review.</p>}
        {review.reply && <div className={styles.reply}><small>Response from the hotel</small><p>{review.reply.comment}</p></div>}
      </div>
      <div className="actions">
        <Button variant="secondary" onClick={() => { setEditing(true); setNotice(""); }}>Edit review</Button>
        <Button variant="quiet" onClick={() => setDeleting(true)}>Delete review</Button>
      </div>
    </>}
    {review && editing && <ReviewForm bookingId={bookingId} existing={review} onSaved={() => done("Review updated.")} onCancel={() => setEditing(false)} />}
    {review && <ConfirmDialog open={deleting} title="Delete your review?" confirmLabel="Delete review" pending={pending}
      onCancel={() => { setDeleting(false); setError(""); }} onConfirm={() => void remove(review.id)}>
      <p>Your rating and text are removed from the hotel page. You can write a new one afterwards.</p>
      {error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>}
  </section>;
}

function ReviewForm({ bookingId, existing, onSaved, onCancel }: { bookingId: string; existing?: Review; onSaved: () => void; onCancel?: () => void }) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const commentId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (rating < 1) { setError("Choose a rating from 1 to 5 stars."); return; }
    if (comment.trim().length > 1000) { setError("Keep the review to 1,000 characters."); return; }
    setPending(true); setError("");
    try {
      const body = { rating, comment: comment.trim() };
      if (existing) await api.request(`/reviews/${existing.id}`, { method: "PATCH", json: body });
      else await api.request(`/hotel-bookings/${bookingId}/review`, { method: "POST", json: body });
      onSaved();
    } catch (failure) { setError(errorMessage(failure)); } // e.g. 409 "You already reviewed this stay"
    finally { setPending(false); }
  }

  return <form className="form-stack" onSubmit={submit} noValidate aria-label={existing ? "Edit review" : "Write a review"}>
    <fieldset className={styles.ratingPicker}>
      <legend>Your rating</legend>
      {[1, 2, 3, 4, 5].map((value) => <label key={value} data-on={value <= rating}>
        <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} aria-label={`${value} out of 5`} />★
      </label>)}
    </fieldset>
    <div className="field">
      <label htmlFor={commentId}>Review (optional)</label>
      <textarea id={commentId} className={styles.textarea} value={comment} maxLength={1000} onChange={(event) => setComment(event.target.value)} />
      <small className={styles.counter}>{comment.trim().length} / 1000</small>
    </div>
    {error && <Alert tone="error">{error}</Alert>}
    <div className="actions">
      <Button type="submit" pending={pending}>{existing ? "Save changes" : "Publish review"}</Button>
      {onCancel && <Button type="button" variant="quiet" onClick={onCancel}>Cancel</Button>}
    </div>
  </form>;
}
