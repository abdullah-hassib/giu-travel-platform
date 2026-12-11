import { notFound } from "next/navigation";
import { isId } from "@/lib/hotels/contracts";
import { AuthorView } from "./author-view";
import styles from "../../blog/blog.module.css";

export const metadata = { title: "Author" };

// Same rendering choice as posts: read live, so hidden posts or a deactivated author disappear (ACC-12).
export default async function AuthorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <div className={`container ${styles.page}`}><AuthorView key={id} id={id} /></div>;
}
