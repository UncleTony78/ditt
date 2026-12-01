import type { Metadata } from "next";
import { Plates } from "@/components/Plates";
import { getGalleryImages } from "@/lib/content";
import { publicImageUrl } from "@/lib/env";
import { shortDate } from "@/lib/format";

export const metadata: Metadata = { title: "Images" };

export default async function ImagesPage() {
  const images = await getGalleryImages();

  return (
    <>
      <div className="section-head">
        <h1 className="section-head__title">Images</h1>
        <p className="section-head__meta type mute">
          {images.length} {images.length === 1 ? "plate" : "plates"}, black and white
        </p>
      </div>
      {images.length === 0 ? (
        <section className="empty empty--inline">
          <p className="empty__title">No images yet.</p>
          <p className="empty__body mute">Photographs and studies will be hung here.</p>
        </section>
      ) : (
        <Plates
          plates={images.map((img, i) => ({
            id: img.id,
            src: publicImageUrl(img.path),
            alt: img.alt,
            width: img.width,
            height: img.height,
            no: images.length - i,
            date: shortDate(img.created_at),
          }))}
        />
      )}
    </>
  );
}
