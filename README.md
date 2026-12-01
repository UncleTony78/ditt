# DITT

Writing and images by anthony.: a public reading site and a private studio for writing and publishing.

- **`/`**: the index of everything published, newest first. The latest entry leads.
- **`/p/<address>`**: a single post.
- **`/images`**: the black-and-white image gallery.
- **`/studio`**: the private CMS (not linked anywhere on the site). Posts, the editor, and the image desk with Hugging Face generation.

Stack: Next.js 16 (App Router) · Supabase (Postgres, Auth, Storage) · Hugging Face Inference · Vercel.

---

## Setup

### 1. Keys

```powershell
Copy-Item .env.example .env.local
```

Fill in `.env.local`:

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page → `anon` / publishable key. **Never** the `service_role` key. |
| `OPENAI_API_KEY` | platform.openai.com → API keys. Used for GPT Image models. |
| `HF_TOKEN` | Optional. huggingface.co → Settings → Access Tokens → *Fine-grained*, with only **"Make calls to Inference Providers"** ticked |

### 2. Database

In Supabase → **SQL Editor**, paste and run [`supabase/migrations/0001_ditt.sql`](supabase/migrations/0001_ditt.sql), then [`0002_post_display.sql`](supabase/migrations/0002_post_display.sql) and [`0003_layouts_sidebar.sql`](supabase/migrations/0003_layouts_sidebar.sql). It creates the tables, row-level security, and the `media` storage bucket.

### 3. Your account (the only writer)

1. Supabase → **Authentication → Users → Add user**. Enter your email and a long password, and tick *Auto confirm*.
2. Supabase → **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". Nobody else can create an account.
3. In the SQL Editor, register yourself as the owner:

   ```sql
   insert into public.owners (user_id)
   select id from auth.users where email = 'YOUR_EMAIL_HERE';
   ```

### 4. Run

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:3000. The studio is at http://localhost:3000/studio.

Without Supabase keys the public site shows clearly marked sample posts so you can preview the layout. They disappear once the keys are set.

### 5. Deploy (Vercel)

Import the repo in Vercel and add the same environment variables. In Supabase → Authentication → URL Configuration, set the Site URL to your production domain.

---

## Security model

Every write is checked by the database itself, not only by the app:

- **Row-level security** on `posts`, `images` and storage. Anonymous readers can only `select` published posts and public images. Insert, update and delete require `is_owner()`, which checks your user ID against the `owners` table. Even with the public anon key, nobody else can write.
- **`owners` table** is invisible to the API. It's only editable from the SQL Editor.
- **No service-role key** in the app at all. The server acts as you, through your session.
- **Every studio page, server action and the `/api/generate` route re-checks ownership** (`getUser()` + `is_owner()`). The `proxy.ts` redirect is only a first gate.
- **OpenAI and Hugging Face keys** are server-only (no `NEXT_PUBLIC_`), used only in `/api/generate` after the owner check. That route also rejects cross-origin requests and throttles bursts.
- **Uploads**: 10 MB cap (app + bucket), type checked by file signature and not only by the browser's claim, random file names, and a bucket restricted to image MIME types.
- **Post bodies** render through `react-markdown` with raw HTML disabled, so no script injection through posts.
- **Headers**: strict Content-Security-Policy, `frame-ancestors 'none'`, HSTS, `nosniff`, a strict referrer policy, and `noindex` + `no-store` on `/studio`.
- **Sign-in** gives the same error for any failure, so it never reveals which emails exist. Supabase rate-limits auth attempts.

Recommended in the Supabase dashboard: enable **MFA** for your account, turn on **leaked-password protection**, and keep sign-ups disabled.

## Writing

- The toolbar formats for you: heading, subheading, bold, italic, strikethrough, link, quote, bulleted / numbered / check lists, code, section break, image. Shortcuts: Ctrl/⌘+B, I, K, Shift+X. It's Markdown underneath.
- **Preview** shows the post exactly as it will look on the site.
- Press Enter once for a new paragraph.
- Per post, in the sidebar: **Layout** (Classic, Wide cover, Split, Text only), **Other posts** (a list of your other posts to the Left, Right, or Off), **Spacing** (Tight / Normal / Airy), **Text size** (Small / Medium / Large) and **Alignment** (Justified / Left). The writing area follows your size, spacing and alignment as you type.
- When inserting an image into the text, choose **Left of text**, **Full width** or **Right of text**.
- **Text** posts can have an optional cover image. **Image** posts need an image before they can be published.
- Drafts are never visible on the public site. **Unpublish** takes a post down without deleting it.
- `Ctrl/⌘ + S` saves.

## Images

On **Studio → Images**:

- **Generate** with a prompt. Pick a model (OpenAI GPT Image 2 or GPT Image 1 mini; or, with `HF_TOKEN`, FLUX.1, Qwen-Image, SD 3.5) and a shape. "Black and white" adds a monochrome photographic style to the prompt. Edit the model list in `src/lib/models.ts`.
- **Upload** your own files.
- Tick **Show on Images page** to hang an image in the public gallery. The gallery always renders in black and white.
- Generation uses your OpenAI (or Hugging Face) credits.
