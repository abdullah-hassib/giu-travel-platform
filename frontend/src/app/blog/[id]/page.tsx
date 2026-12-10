import { notFound } from "next/navigation";
import { isId } from "@/lib/hotels/contracts";
import { PostView } from "./post-view";
import styles from "../blog.module.css";

export const metadata = { title: "Story" };

// Rendering choice: an on-demand shell with the post read live (no ISR snapshot), because a
// moderator can hide or delete a post at any time and it must not keep being served (GEN-10).
export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <div className={`container ${styles.page}`}><PostView key={id} id={id} /></div>;
}
