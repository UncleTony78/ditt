# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + Supabase (Postgres, Auth, Storage) + Vercel. Hugging Face Inference for image generation, called server-side only.

## Users

- **Readers:** anyone who lands on the URL. They arrive to read anthony.'s writing and look at images. No account, no sign-up.
- **The author (anthony.):** the single owner. Writes, edits, publishes, and unpublishes posts and images from a private CMS, and generates images with Hugging Face models.

## Product Purpose

DITT is a personal writing and publishing site. The URL opens straight onto the body of work: a list of written posts and image posts. There is no landing page, no marketing, no newsletter pitch. Success is a reader who arrives and starts reading within one glance, and an author who can go from blank page to published in one place.

## Positioning

A one-person publication, not a blog template or a social profile. The index is the product.

## Operating Context

- Public: the writing index (home), individual posts, image posts, and a separate gallery page of black-and-white images.
- Private: a CMS at a non-advertised route, behind Supabase email login, single-owner.
- Images can be uploaded or generated via Hugging Face models from inside the CMS, then attached to posts or the gallery.

## Capabilities and Constraints

- Post types: written posts (long-form text) and image posts.
- Drafts vs published; only published content is publicly readable.
- Security is a hard requirement because the site is public: row-level security on every table, writes restricted to the owner's user ID at the database level, Hugging Face token and service keys never shipped to the browser, uploads validated.
- Byline is exactly `anthony.` (lowercase, with the period).
- Open: custom domain, analytics (none assumed).

## Brand Commitments

- Name: DITT.
- Byline: `anthony.`
- Binding visual constraint from the owner: strictly black-on-white or white-on-black; Notion-like clarity but simpler; lines, grid, hierarchical text; a typewriter/newspaper feel. No landing page.

## Evidence on Hand

No posts or images exist yet. Do not fabricate published writing as if it were real; any seed content must be clearly marked as sample and removable.

## Product Principles

1. The work is the interface. Everything else recedes.
2. Arrive and read: zero steps between URL and writing.
3. One author, one key: the database itself enforces who can write.
4. Publishing should feel like typing, not configuring.

## Accessibility & Inclusion

WCAG 2.1 AA: pure black/white contrast, keyboard-navigable CMS, alt text required on images.
