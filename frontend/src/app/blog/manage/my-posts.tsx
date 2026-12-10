"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useResource } from "@/lib/itineraries/use-resource";
import { asOwnPosts, postDate, type OwnPost } from "@/lib/blog/contracts";
import styles from "../blog.module.css";

/** BLG-03: my posts, drafts included, with status, date, likes and comments. */
export function MyPosts() {
  const [page, setPage] = useState(1);
  const posts = useResource(`/posts/mine?page=${page}`, asOwnPosts);
  const [busy, setBusy] = useState<string>();
  const [deleting, setDeleting] = useState<OwnPost>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function setStatus(post: OwnPost, status: OwnPost["status"]) {
    setBusy(post.id); setError(""); setNotice("");
    try {
      await api.request(`/posts/${post.id}`, { method: "PATCH", json: { status } });
      setNotice(status === "published" ? `“${post.title}” is now published.` : `“${post.title}” is back to draft and hidden from readers.`);
      posts.refresh();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(undefined); }
  }

  async function remove() {
    if (!deleting) return;
    setBusy(deleting.id); setError("");
    try {
      await api.request(`/posts/${deleting.id}`, { method: "DELETE" });
      setNotice(`“${deleting.title}” was deleted with its comments, likes and images.`);
      setDeleting(undefined);
      if (posts.value?.data.length === 1 && page > 1) setPage(page - 1); else posts.refresh();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(undefined); }
  }

  return <>
    {notice && <Alert tone="success">{notice}</Alert>}
    {error && !deleting && <Alert tone="error">{error}</Alert>}
    {posts.loading && <Skeleton label="Loading your posts" />}
    {posts.error && <PageState title="Your posts could not be loaded" description={posts.error} action={<Button onClick={posts.refresh}>Try again</Button>} />}
    {posts.value?.data.length === 0 && <PageState title="No posts yet" description="Your drafts and published stories will be listed here." action={<LinkButton href="/blog/editor/new">Write your first story</LinkButton>} />}
    {posts.value && posts.value.data.length > 0 && <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{posts.value.data.map((post) => <li key={post.id} className={styles.manageRow}>
      <div>
        <span className="actions" style={{ gap: 8 }}>
          <span className={styles.badge} data-kind={post.status}>{post.status}</span>
          {post.hidden && <span className={styles.badge} data-kind="hidden">Hidden by moderator</span>}
        </span>
        <h2>{post.status === "published" && !post.hidden ? <Link href={`/blog/${post.id}`}>{post.title}</Link> : post.title}</h2>
        <p className={styles.byline}>
          <span>{post.status === "published" ? `Published ${postDate(post.publishedAt)}` : `Last edited ${postDate(post.updatedAt)}`}</span>
          <span>{post.likeCount} ♥ · {post.commentCount} {post.commentCount === 1 ? "comment" : "comments"}</span>
        </p>
      </div>
      <div className="actions" style={{ gap: 8 }}>
        <LinkButton variant="secondary" href={`/blog/editor/${post.id}`} aria-label={`Edit ${post.title}`}>Edit</LinkButton>
        {post.status === "draft"
          ? <Button variant="secondary" pending={busy === post.id} onClick={() => void setStatus(post, "published")} aria-label={`Publish ${post.title}`}>Publish</Button>
          : <Button variant="quiet" pending={busy === post.id} onClick={() => void setStatus(post, "draft")} aria-label={`Unpublish ${post.title}`}>Unpublish</Button>}
        <Button variant="quiet" onClick={() => { setDeleting(post); setError(""); }} aria-label={`Delete ${post.title}`}>Delete</Button>
      </div>
    </li>)}</ul>}
    {posts.value && <Pagination meta={posts.value.meta} pending={posts.loading} onPageChange={setPage} />}
    <ConfirmDialog open={!!deleting} title="Delete this post?" confirmLabel="Delete post" pending={!!busy}
      onCancel={() => { setDeleting(undefined); setError(""); }} onConfirm={() => void remove()}>
      <p>“{deleting?.title}” will be removed together with its comments, likes and images. This can’t be undone.</p>
      {error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </>;
}
