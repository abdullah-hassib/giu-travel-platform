"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { ReportButton } from "@/components/community/report-button";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { loginUrl } from "@/lib/auth/routes";
import { useResource } from "@/lib/itineraries/use-resource";
import { asComments, asLike, asPost, postDate, type Comment } from "@/lib/blog/contracts";
import { Tags } from "../blog-index";
import styles from "../blog.module.css";

export function PostView({ id }: { id: string }) {
  const post = useResource(`/posts/${id}`, asPost, "public");
  const auth = useAuth();
  const [likeCount, setLikeCount] = useState<number>();

  if (post.loading) return <Skeleton label="Loading story" />;
  if (post.error || !post.value) return <PageState title="This story isn’t available" description="It may be a draft, or it was removed or hidden by a moderator."
    action={<><Button variant="secondary" onClick={post.refresh}>Try again</Button><LinkButton href="/blog">Back to the journal</LinkButton></>} />;

  const data = post.value;
  const isAuthor = auth.status === "authenticated" && auth.user.id === data.author.id;
  const [cover, ...more] = data.images;
  return <article className={styles.article} aria-labelledby="post-title">
    <Link className="text-link" href="/blog">← The Journal</Link>
    <header className={styles.articleHead}>
      <Tags tags={data.tags} />
      <h1 id="post-title">{data.title}</h1>
      <p className={styles.byline}><span>By <Link href={`/authors/${data.author.id}`}>{data.author.name}</Link></span><time dateTime={data.publishedAt}>{postDate(data.publishedAt)}</time></p>
      {isAuthor && <LinkButton variant="secondary" href={`/blog/editor/${data.id}`}>Edit your post</LinkButton>}
    </header>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {cover && <figure className={styles.figure}><img src={cover.url} alt={`${data.title}, photo 1`} /></figure>}
    <div className={styles.body}>{data.body.split(/\n{2,}/).filter((part) => part.trim()).map((part, index) => <p key={index} style={{ whiteSpace: "pre-line" }}>{part}</p>)}</div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {more.length > 0 && <div className={styles.figures}>{more.map((image, index) => <img key={image.id} src={image.url} alt={`${data.title}, photo ${index + 2}`} />)}</div>}
    <footer className={styles.articleFoot}>
      <LikeButton postId={data.id} count={likeCount ?? data.likeCount} onCount={setLikeCount} />
      <ReportButton targetType="post" targetId={data.id} what="post" />
    </footer>
    <Comments postId={data.id} />
  </article>;
}

/** BLG-06: one like per traveler; the server's count is always the one shown. */
function LikeButton({ postId, count, onCount }: { postId: string; count: number; onCount: (count: number) => void }) {
  const auth = useAuth();
  const pathname = usePathname();
  const traveler = auth.status === "authenticated" && auth.user.roles.includes("traveler");
  const status = useResource(traveler ? `/posts/${postId}/like` : null, asLike);
  const [liked, setLiked] = useState<boolean>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const current = liked ?? status.value?.liked ?? false;
  const shownCount = count;

  if (!traveler) return <p className={styles.byline}><span aria-label={`${count} likes`}>♥ {count}</span>
    {auth.status === "guest" && <Link className="text-link" href={loginUrl(pathname)}>Sign in to like</Link>}</p>;

  async function toggle() {
    setPending(true); setError("");
    try {
      const result = await api.request<{ liked: boolean; likeCount: number }>(`/posts/${postId}/like`, { method: current ? "DELETE" : "POST" });
      setLiked(result.liked); onCount(result.likeCount);
    } catch (failure) {
      // 409 "already liked" / 404 "not liked": another tab got there first. Re-read the truth.
      if (failure instanceof ApiError && (failure.status === 409 || failure.status === 404)) {
        try { const fresh = await api.request<{ liked: boolean; likeCount: number }>(`/posts/${postId}/like`); setLiked(fresh.liked); onCount(fresh.likeCount); }
        catch (again) { setError(errorMessage(again)); }
      } else setError(errorMessage(failure));
    } finally { setPending(false); }
  }

  return <div className="actions">
    <button type="button" className={styles.like} aria-pressed={current} disabled={pending || status.loading} onClick={() => void toggle()}>
      <span aria-hidden="true">{current ? "♥" : "♡"}</span>{current ? "Liked" : "Like"} · {shownCount}
    </button>
    {error && <small className="field-error" role="alert">{error}</small>}
  </div>;
}

function Comments({ postId }: { postId: string }) {
  const auth = useAuth();
  const pathname = usePathname();
  const [page, setPage] = useState(1);
  const comments = useResource(`/posts/${postId}/comments?page=${page}`, asComments, "public");
  const traveler = auth.status === "authenticated" && auth.user.roles.includes("traveler");
  const userId = auth.status === "authenticated" ? auth.user.id : null;
  const total = comments.value?.meta.total ?? 0;

  return <section className={styles.comments} aria-labelledby="comments-title">
    <h2 id="comments-title">Comments {comments.value ? `(${total})` : ""}</h2>
    {comments.loading && <Skeleton label="Loading comments" />}
    {comments.error && <Alert tone="error">{comments.error} <Button variant="quiet" onClick={comments.refresh}>Try again</Button></Alert>}
    {comments.value && total === 0 && <p className="muted">No comments yet.</p>}
    {comments.value && comments.value.data.length > 0 && <ol className={styles.commentList}>{comments.value.data.map((comment) =>
      <CommentItem key={comment.id} comment={comment} mine={comment.authorId === userId} onChanged={comments.refresh} />)}</ol>}
    {comments.value && <Pagination meta={comments.value.meta} onPageChange={setPage} />}
    {traveler ? <CommentForm postId={postId} onPosted={() => {
      const last = Math.max(1, Math.ceil((total + 1) / 10)); // comments are oldest first, so show the page with the new one
      if (last === page) comments.refresh(); else setPage(last);
    }} />
      : auth.status === "guest" ? <p><Link className="text-link" href={loginUrl(pathname)}>Sign in to join the conversation ↗</Link></p> : null}
  </section>;
}

function CommentForm({ postId, onPosted }: { postId: string; onPosted: () => void }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const id = useId();
  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text) { setError("Write something first."); return; }
    if (text.length > 500) { setError("Comments can be up to 500 characters."); return; }
    setPending(true); setError("");
    try { await api.request(`/posts/${postId}/comments`, { method: "POST", json: { body: text } }); setBody(""); onPosted(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }
  return <form className="form-stack" onSubmit={submit} noValidate aria-label="New comment">
    <div className="field"><label htmlFor={id}>Add a comment</label>
      <textarea id={id} className={styles.textarea} value={body} maxLength={500} onChange={(event) => setBody(event.target.value)} aria-invalid={!!error} />
      <small className={styles.counter}>{body.trim().length} / 500</small>
      {error && <small className="field-error" role="alert">{error}</small>}
    </div>
    <div><Button type="submit" pending={pending}>Post comment</Button></div>
  </form>;
}

function CommentItem({ comment, mine, onChanged }: { comment: Comment; mine: boolean; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.body);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const edited = comment.updatedAt !== comment.createdAt;

  async function save(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value || value.length > 500) { setError("Comments need 1 to 500 characters."); return; }
    setPending(true); setError("");
    try { await api.request(`/comments/${comment.id}`, { method: "PATCH", json: { body: value } }); setEditing(false); onChanged(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }
  async function remove() {
    setPending(true); setError("");
    try { await api.request(`/comments/${comment.id}`, { method: "DELETE" }); setDeleting(false); onChanged(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }

  return <li className={styles.comment}>
    <div className={styles.commentMeta}><strong>{comment.authorName}</strong><time dateTime={comment.createdAt}>{postDate(comment.createdAt)}</time>{edited && <span>edited</span>}</div>
    {editing ? <form className="form-stack" onSubmit={save} noValidate aria-label="Edit comment">
      <textarea className={styles.textarea} aria-label="Edit your comment" value={text} maxLength={500} onChange={(event) => setText(event.target.value)} />
      <small className={styles.counter}>{text.trim().length} / 500</small>
      {error && <small className="field-error" role="alert">{error}</small>}
      <div className="actions"><Button type="submit" pending={pending}>Save</Button><Button type="button" variant="quiet" onClick={() => { setEditing(false); setText(comment.body); setError(""); }}>Cancel</Button></div>
    </form> : <p>{comment.body}</p>}
    {!editing && <div className="actions" style={{ gap: 4 }}>
      {mine ? <><Button variant="quiet" onClick={() => setEditing(true)}>Edit</Button><Button variant="quiet" onClick={() => setDeleting(true)}>Delete</Button></>
        : <ReportButton targetType="comment" targetId={comment.id} what="comment" />}
    </div>}
    {mine && <ConfirmDialog open={deleting} title="Delete your comment?" confirmLabel="Delete" pending={pending}
      onCancel={() => { setDeleting(false); setError(""); }} onConfirm={() => void remove()}>
      <p>This can’t be undone.</p>{deleting && error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>}
  </li>;
}
