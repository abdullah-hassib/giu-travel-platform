"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { PageState, Skeleton } from "@/components/ui/status";
import { useResource } from "@/lib/itineraries/use-resource";
import { asAuthor, postDate } from "@/lib/blog/contracts";
import { dateLabel, plural } from "@/lib/hotels/contracts";
import { Byline, Tags } from "../../blog/blog-index";
import styles from "../../blog/blog.module.css";

/** BLG-12: name, join date, published posts and public itineraries. Drafts never appear here. */
export function AuthorView({ id }: { id: string }) {
  const [postsPage, setPostsPage] = useState(1);
  const [itinerariesPage, setItinerariesPage] = useState(1);
  const author = useResource(`/authors/${id}?postsPage=${postsPage}&itinerariesPage=${itinerariesPage}`, asAuthor, "public");
  const [shown, setShown] = useState<typeof author.value>(null);
  if (author.value && author.value !== shown) setShown(author.value); // keep the page visible while the next one loads
  const data = author.value ?? shown;

  if (!data && author.loading) return <Skeleton label="Loading author" />;
  if (!data) return <PageState title="Author not found" description={author.error || "This profile is not available."}
    action={<><Button variant="secondary" onClick={author.refresh}>Try again</Button><LinkButton href="/blog">The Journal</LinkButton></>} />;

  return <>
    <header className={styles.authorHead}>
      <span className={styles.monogram} aria-hidden="true">{data.name.charAt(0).toUpperCase()}</span>
      <div><p className="eyebrow">Contributor</p><h1>{data.name}</h1>
        <p className="muted">{data.joinedAt ? `Travelling with GIU since ${postDate(data.joinedAt)}` : "GIU Travel member"} · {data.posts.meta.total === 1 ? "1 story" : `${data.posts.meta.total} stories`}</p></div>
    </header>
    <div className={styles.twoCols}>
      <section aria-labelledby="author-posts">
        <h2 id="author-posts" className="eyebrow" style={{ marginBottom: 6 }}>Published stories</h2>
        {data.posts.data.length === 0 ? <p className="muted">No published stories yet.</p>
          : <ol className={styles.commentList}>{data.posts.data.map((post) => <li key={post.id} className={styles.entry}>
            <Tags tags={post.tags} />
            <h2><Link href={`/blog/${post.id}`}>{post.title}</Link></h2>
            <p className={styles.excerpt}>{post.excerpt}</p>
            <Byline post={post} />
          </li>)}</ol>}
        <Pagination meta={data.posts.meta} pending={author.loading} onPageChange={setPostsPage} />
      </section>
      <aside aria-labelledby="author-itineraries">
        <h2 id="author-itineraries" className="eyebrow" style={{ marginBottom: 6 }}>Public itineraries</h2>
        {data.itineraries.data.length === 0 ? <p className="muted">No public itineraries.</p>
          : <ul className={styles.sideList}>{data.itineraries.data.map((itinerary) => <li key={itinerary.id}>
            <Link href={`/itineraries/${itinerary.id}`}>{itinerary.title}</Link>
            <small>{plural(itinerary.days, "day")} · from {dateLabel(itinerary.startDate)} · {itinerary.countryCodes.join(", ")}</small>
          </li>)}</ul>}
        <Pagination meta={data.itineraries.meta} pending={author.loading} onPageChange={setItinerariesPage} />
      </aside>
    </div>
  </>;
}
