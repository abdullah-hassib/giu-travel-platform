import { SessionGuard } from "@/components/auth/session-guard";
import { LinkButton } from "@/components/ui/button";
import { MyPosts } from "./my-posts";
import styles from "../blog.module.css";

export const metadata = { title: "My posts" };

export default function ManagePostsPage() {
  return <div className={`container ${styles.page}`}>
    <header className={styles.masthead} style={{ textAlign: "left" }}>
      <div className={styles.issueLine}><span>The Journal</span><span>Your desk</span></div>
      <h1 style={{ fontSize: "clamp(2.6rem, 6vw, 4.5rem)" }}>My <em>posts</em></h1>
      <div className={styles.issueLine}><span>Drafts are private until you publish them.</span><LinkButton href="/blog/editor/new">Write a new story</LinkButton></div>
    </header>
    <SessionGuard roles={["traveler"]}><MyPosts /></SessionGuard>
  </div>;
}
