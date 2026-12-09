"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { ImageManager } from "@/components/community/image-manager";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useResource } from "@/lib/itineraries/use-resource";
import { asOwnPost, MAX_TAGS, parseTags, postDate, type OwnPost } from "@/lib/blog/contracts";
import styles from "../../blog.module.css";

export function PostEditor({ id }: { id: string }) {
  const isNew = id === "new";
  const loaded = useResource(isNew ? null : `/posts/mine/${id}`, asOwnPost);
  if (!isNew && loaded.loading) return <Skeleton label="Loading your post" />;
  if (!isNew && (loaded.error || !loaded.value)) return <PageState title="This post can’t be edited" description={loaded.error || "Only its author can edit a post."}
    action={<><Button variant="secondary" onClick={loaded.refresh}>Try again</Button><LinkButton href="/blog/manage">My posts</LinkButton></>} />;
  return <EditorForm key={loaded.value?.id ?? "new"} saved={loaded.value ?? undefined} />;
}

interface Draft { title: string; body: string; tags: string; status: "draft" | "published" }
const toDraft = (post?: OwnPost): Draft => ({ title: post?.title ?? "", body: post?.body ?? "", tags: post?.tags.join(", ") ?? "", status: post?.status ?? "draft" });

function EditorForm({ saved: initial }: { saved?: OwnPost }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const base = toDraft(saved);
  // BLG-08 tags are compared the way the server stores them (trimmed, lower-case).
  const dirty = draft.title !== base.title || draft.body !== base.body || draft.status !== base.status || parseTags(draft.tags).join() !== parseTags(base.tags).join();
  const set = (change: Partial<Draft>) => { setDraft((current) => ({ ...current, ...change })); setNotice(""); };

  function check() {
    const next: typeof errors = {};
    const tags = parseTags(draft.tags);
    if (!draft.title.trim()) next.title = "Give your post a title.";
    else if (draft.title.trim().length > 150) next.title = "Titles can be up to 150 characters.";
    if (!draft.body.trim()) next.body = "Write the story before saving.";
    else if (draft.body.length > 20000) next.body = "Posts can be up to 20,000 characters.";
    if (tags.length > MAX_TAGS) next.tags = `Use at most ${MAX_TAGS} tags.`;
    else if (tags.some((tag) => tag.length > 30)) next.tags = "Each tag can be up to 30 characters.";
    return next;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problems = check();
    setErrors(problems); setFailure(""); setNotice("");
    if (Object.keys(problems).length || pending) return;
    setPending(true);
    const body = { title: draft.title.trim(), body: draft.body, tags: parseTags(draft.tags), status: draft.status };
    try {
      const post = await api.request<OwnPost>(saved ? `/posts/${saved.id}` : "/posts", { method: saved ? "PATCH" : "POST", json: body });
      setSaved(post); setDraft(toDraft(post));
      setNotice(post.status === "published" ? "Saved and published." : "Draft saved. Only you can see it.");
      if (!saved) router.replace(`/blog/editor/${post.id}`, { scroll: false });
    } catch (error) {
      // Field text stays exactly as typed, so nothing is lost on a failed save.
      setFailure(error instanceof ApiError ? error.messages.join(" ") : errorMessage(error));
    } finally { setPending(false); }
  }

  return <form className={styles.editorGrid} onSubmit={submit} noValidate aria-label={saved ? "Edit post" : "New post"}>
    <div className="form-stack">
      <div className={styles.titleField}>
        <label htmlFor="post-title">Title</label>
        <input id="post-title" className={styles.titleInput} value={draft.title} maxLength={150} placeholder="A slow week in the Black Forest"
          onChange={(event) => set({ title: event.target.value })} aria-invalid={!!errors.title} aria-describedby={errors.title ? "title-error" : undefined} />
        {errors.title && <small id="title-error" className="field-error">{errors.title}</small>}
      </div>
      <div className="field">
        <label htmlFor="post-body">Story</label>
        <textarea id="post-body" className={`${styles.textarea} ${styles.bodyInput}`} value={draft.body} maxLength={20000}
          onChange={(event) => set({ body: event.target.value })} aria-invalid={!!errors.body} aria-describedby="body-help" />
        <small id="body-help" className={errors.body ? "field-error" : styles.counter}>{errors.body ?? `${draft.body.length} / 20,000 · leave a blank line between paragraphs`}</small>
      </div>
      <section aria-labelledby="images-title" className="form-stack">
        <h2 id="images-title" style={{ fontSize: "1.3rem" }}>Images</h2>
        {saved ? <ImageManager<OwnPost> images={saved.images} basePath={`/posts/${saved.id}`} label="Post" className={styles.imageGrid}
          onSaved={(post) => { setSaved((current) => current ? { ...current, images: post.images } : post); }} />
          : <p className="muted">Save the post once (as a draft is fine) to add images.</p>}
      </section>
    </div>
    <aside className={styles.editorSide} aria-label="Publishing">
      <div className="field">
        <label htmlFor="post-status">Status</label>
        <select id="post-status" value={draft.status} onChange={(event) => set({ status: event.target.value as Draft["status"] })}>
          <option value="draft">Draft: only you</option><option value="published">Published: everyone</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="post-tags">Tags</label>
        <input id="post-tags" value={draft.tags} onChange={(event) => set({ tags: event.target.value })} placeholder="germany, trains, food"
          aria-invalid={!!errors.tags} aria-describedby="tags-help" />
        <small id="tags-help" className={errors.tags ? "field-error" : "muted"}>{errors.tags ?? `Comma separated, up to ${MAX_TAGS}. ${parseTags(draft.tags).length} used.`}</small>
      </div>
      <p className={dirty ? styles.unsaved : styles.saved} role="status">{dirty ? "● Unsaved changes" : saved ? `Saved · last change ${postDate(saved.updatedAt)}` : "Not saved yet"}</p>
      {saved?.hidden && <Alert tone="error">A moderator hid this post. Readers can’t see it, even if published.</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {failure && <Alert tone="error" title="Not saved">{failure}</Alert>}
      <Button type="submit" pending={pending}>{saved ? "Save changes" : draft.status === "published" ? "Publish" : "Save draft"}</Button>
      {saved?.status === "published" && !saved.hidden && <Link className="text-link" href={`/blog/${saved.id}`}>View the published post ↗</Link>}
      <Link className="text-link" href="/blog/manage">← My posts</Link>
    </aside>
  </form>;
}
