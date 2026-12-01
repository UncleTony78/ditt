/**
 * Text-to-image models offered in the studio. Edit this list to add or remove models.
 * `provider` decides which API (and which key in .env.local) the server uses.
 */
export const IMAGE_PROVIDERS = {
  openai: { label: "OpenAI", env: "OPENAI_API_KEY" },
  hf: { label: "Hugging Face", env: "HF_TOKEN" },
} as const;

export type ImageProvider = keyof typeof IMAGE_PROVIDERS;

export const IMAGE_MODELS = [
  { id: "gpt-image-2", provider: "openai", label: "GPT Image 2", note: "Best quality" },
  { id: "gpt-image-1-mini", provider: "openai", label: "GPT Image 1 mini", note: "Cheaper, faster" },
  { id: "black-forest-labs/FLUX.1-schnell", provider: "hf", label: "FLUX.1 schnell", note: "Fast drafts" },
  { id: "black-forest-labs/FLUX.1-dev", provider: "hf", label: "FLUX.1 dev", note: "Higher detail, slower" },
  { id: "black-forest-labs/FLUX.1-Krea-dev", provider: "hf", label: "FLUX.1 Krea", note: "Natural, photographic" },
  { id: "Qwen/Qwen-Image", provider: "hf", label: "Qwen-Image", note: "Good with lettering" },
  { id: "stabilityai/stable-diffusion-3.5-large", provider: "hf", label: "SD 3.5 Large", note: "Painterly range" },
] as const satisfies readonly { id: string; provider: ImageProvider; label: string; note: string }[];

export type ImageModelId = (typeof IMAGE_MODELS)[number]["id"];

/** OpenAI only renders fixed sizes, so each shape lists both. */
export const IMAGE_SIZES = [
  { id: "landscape", label: "Landscape", width: 1024, height: 768, openai: "1536x1024" },
  { id: "portrait", label: "Portrait", width: 768, height: 1024, openai: "1024x1536" },
  { id: "square", label: "Square", width: 1024, height: 1024, openai: "1024x1024" },
] as const;

export type ImageSizeId = (typeof IMAGE_SIZES)[number]["id"];

/** Appended when "Black and white" is on, so generated images suit the gallery. */
export const MONO_STYLE =
  "black and white photograph, monochrome, silver gelatin print, rich blacks, fine film grain, high contrast, minimal composition";
