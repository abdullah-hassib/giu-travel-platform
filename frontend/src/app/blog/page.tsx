import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/status";
import { BlogIndex } from "./blog-index";
import styles from "./blog.module.css";

export const metadata = { title: "The Journal", description: "Travel stories, tips and field notes from GIU Travel travelers." };

// The masthead is static; the post list is fetched live so search and moderation are always current.
export default function BlogPage() {
  return <div className={`container ${styles.page}`}>
    <header className={styles.masthead}>
      <div className={styles.issueLine}><span>GIU Travel</span><span>Field notes from the road</span><span>Written by travelers</span></div>
      <h1>The <em>Journal</em></h1>
      <div className={styles.issueLine}><span>Stories · Tips · Routes</span><LinkButton href="/blog/manage" variant="quiet">Write for the journal ↗</LinkButton></div>
    </header>
    <Suspense fallback={<Skeleton label="Loading posts" />}><BlogIndex /></Suspense>
  </div>;
}
