// Response shapes of MK's NestJS blog module (posts.service postSummary/ownPostView, comments.service commentView).
//
// BACKEND DEPENDENCY (same PR, commit "feat(backend): read endpoints the MK frontend needs"):
// these are NOT in the M1 backend at release 37b32b2:
//   GET /api/posts/mine/:id      -> /blog/editor/[id] loads your own post (drafts too)
//   GET /api/posts/:id/like      -> like button shows Like/Unlike correctly
//   Comment.authorId             -> edit/delete shown only on your own comments
// With an older backend the editor and like state fail and no comment shows edit/delete.
import type { PageResult } from "../api/contracts";

export interface PostImage { id: string; url: string }
export interface PostSummary {
  id: string; title: string; excerpt: string; author: { id: string; name: string };
  publishedAt: string; tags: string[]; likeCount: number; commentCount: number;
}
export interface Post extends PostSummary { body: string; images: PostImage[] }
export interface OwnPost {
  id: string; title: string; body: string; tags: string[]; images: PostImage[];
  status: "draft" | "published"; hidden: boolean; publishedAt: string | null;
  likeCount: number; commentCount: number; createdAt: string; updatedAt: string;
}
export interface Comment { id: string; postId: string; body: string; authorId: string; authorName: string; createdAt: string; updatedAt: string }
export interface AuthorPage {
  id: string; name: string; joinedAt: string | null;
  posts: PageResult<PostSummary>;
  itineraries: PageResult<{ id: string; title: string; countryCodes: string[]; startDate: string; days: number }>;
}

export const asPosts = (value: unknown) => value as PageResult<PostSummary>;
export const asPost = (value: unknown) => value as Post;
export const asOwnPost = (value: unknown) => value as OwnPost;
export const asOwnPosts = (value: unknown) => value as PageResult<OwnPost>;
export const asComments = (value: unknown) => value as PageResult<Comment>;
export const asAuthor = (value: unknown) => value as AuthorPage;
export const asLike = (value: unknown) => value as { liked: boolean; likeCount: number };

export const MAX_TAGS = 5;
export const MAX_IMAGES = 5;

/** Tags are stored trimmed and lower-case, max 30 characters (blog.dto.ts). */
export function parseTags(text: string): string[] {
  return [...new Set(text.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
}

const longDate = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric" });
export function postDate(value: string | null) { return value ? longDate.format(new Date(value)) : "Not published"; }
