import { notFound } from "next/navigation";
import { SessionGuard } from "@/components/auth/session-guard";
import { isId } from "@/lib/hotels/contracts";
import { PostEditor } from "./post-editor";
import styles from "../../blog.module.css";

export const metadata = { title: "Write a post" };

// /blog/editor/new creates a post; /blog/editor/<id> edits one of your own (BLG-01/BLG-04).
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== "new" && !isId(id)) notFound();
  return <div className={`container ${styles.page}`}>
    <header><p className="eyebrow">The Journal · {id === "new" ? "New story" : "Editing"}</p></header>
    <SessionGuard roles={["traveler"]}><PostEditor key={id} id={id} /></SessionGuard>
  </div>;
}
