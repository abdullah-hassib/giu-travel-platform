"use client";

import Link from "next/link";
import { type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { useResource } from "@/lib/itineraries/use-resource";
import { asPosts, postDate, type PostSummary } from "@/lib/blog/contracts";
import styles from "./blog.module.css";

export function BlogIndex() {
  const router = useRouter();
  const params = useSearchParams();
  const search = params.get("search")?.trim() ?? "";
  const tag = params.get("tag")?.trim().toLowerCase() ?? "";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const query = new URLSearchParams({ page: String(page) });
  if (search) query.set("search", search);
  if (tag) query.set("tag", tag);
  // Dynamic and uncached: hidden or deleted posts must drop out on the next read (GEN-10).
  const posts = useResource(`/posts?${query}`, asPosts, "public");

  function go(next: { search?: string; tag?: string; page?: number }) {
    const target = new URLSearchParams();
    const nextSearch = next.search ?? search, nextTag = next.tag ?? tag;
    if (nextSearch) target.set("search", nextSearch);
    if (nextTag) target.set("tag", nextTag);
    if (next.page && next.page > 1) target.set("page", String(next.page));
    router.push(`/blog${target.size ? `?${target}` : ""}`, { scroll: false });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    go({ search: String(data.get("search") ?? "").trim().slice(0, 100), tag: String(data.get("tag") ?? "").trim().toLowerCase().slice(0, 30) });
  }

  const list = posts.value?.data ?? [];
  const featured = page === 1 && !search && list.length > 0 ? list[0] : undefined;
  const rest = featured ? list.slice(1) : list;
  const offset = (page - 1) * 10;

  return <>
    <form className={styles.filters} onSubmit={submit} role="search" aria-label="Search the journal" key={`${search}|${tag}`}>
      <FormField name="search" label="Search titles, tags or authors" defaultValue={search} maxLength={100} />
      <FormField name="tag" label="Tag" defaultValue={tag} maxLength={30} placeholder="e.g. food" />
      <Button type="submit">Search</Button>
    </form>
    {(search || tag) && <div className={styles.activeFilters} aria-label="Active filters">
      {search && <span className={styles.chip}>“{search}” <button type="button" aria-label="Clear search" onClick={() => go({ search: "" })}>×</button></span>}
      {tag && <span className={styles.chip}>#{tag} <button type="button" aria-label="Clear tag" onClick={() => go({ tag: "" })}>×</button></span>}
      {search && <small className="muted">Search results are ordered by likes and comments, then newest.</small>}
    </div>}
    {posts.loading && !posts.value && <Skeleton label="Loading posts" />}
    {posts.error && <Alert tone="error" title="The journal could not be loaded"><p>{posts.error}</p><Button variant="secondary" onClick={posts.refresh}>Try again</Button></Alert>}
    {posts.value && list.length === 0 && <PageState title={search || tag ? "Nothing matches that yet" : "No stories published yet"}
      description={search || tag ? "Try another word or tag." : "Travelers’ published posts appear here."} />}
    {featured && <article className={styles.featured} aria-labelledby={`post-${featured.id}`}>
      <span className={styles.number} aria-hidden="true">01</span>
      <div>
        <Tags tags={featured.tags} />
        <h2 id={`post-${featured.id}`}><Link href={`/blog/${featured.id}`}>{featured.title}</Link></h2>
        <p className={styles.excerpt}>{featured.excerpt}</p>
        <Byline post={featured} />
      </div>
    </article>}
    {rest.length > 0 && <ol className={styles.index}>{rest.map((post, index) => <li key={post.id} className={styles.entry}>
      <span className={styles.entryNumber}>N° {String(offset + index + (featured ? 2 : 1)).padStart(2, "0")}</span>
      <Tags tags={post.tags} />
      <h2><Link href={`/blog/${post.id}`}>{post.title}</Link></h2>
      <p className={styles.excerpt}>{post.excerpt}</p>
      <Byline post={post} />
    </li>)}</ol>}
    {posts.value && <Pagination meta={posts.value.meta} pending={posts.loading} onPageChange={(next) => go({ page: next })} />}
  </>;
}

export function Tags({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return <ul className={styles.tagList} aria-label="Tags">{tags.map((tag) => <li key={tag}><Link className={styles.tag} href={`/blog?tag=${encodeURIComponent(tag)}`}>#{tag}</Link></li>)}</ul>;
}

export function Byline({ post }: { post: PostSummary }) {
  return <p className={styles.byline}>
    <span>By <Link href={`/authors/${post.author.id}`}>{post.author.name}</Link></span>
    <time dateTime={post.publishedAt}>{postDate(post.publishedAt)}</time>
    <span>{post.likeCount} ♥ · {post.commentCount} {post.commentCount === 1 ? "comment" : "comments"}</span>
  </p>;
}
