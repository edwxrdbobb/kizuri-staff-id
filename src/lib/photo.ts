/** Centre-crop a picked photo to a square JPEG (default 640 px) for the ID card. */
export async function squarePhoto(file: Blob, size = 640): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (JPG or PNG).");
  if (file.size > 15 * 1024 * 1024) throw new Error("That photo is over 15 MB. Please choose a smaller one.");
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bmp = await new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error("This photo couldn't be opened. Try a JPG or PNG."));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = bmp.width, h = bmp.height;
  const side = Math.min(w, h);
  // Portraits: bias the crop upward so faces aren't cut off.
  const sx = (w - side) / 2;
  const sy = h > w ? Math.max(0, (h - side) * 0.2) : 0;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't process the photo."))), "image/jpeg", 0.86),
  );
}
