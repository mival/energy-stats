// Browser helpers for meter photos.

/** Makes a photo smaller (longest side maxSize px) and returns a JPEG file. */
export async function shrinkPhoto(file: File, maxSize = 1600): Promise<File> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await canvas.convertToBlob({
    type: "image/jpeg",
    quality: 0.85,
  });
  return new File([blob], "meter.jpg", { type: "image/jpeg" });
}
