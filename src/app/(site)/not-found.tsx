import Link from "next/link";

export default function NotFound() {
  return (
    <section className="empty">
      <h1 className="empty__title">This page isn&rsquo;t here.</h1>
      <p className="empty__body mute">It may have been unpublished or the link is mistyped.</p>
      <Link href="/" className="btn">
        Back to the index
      </Link>
    </section>
  );
}
