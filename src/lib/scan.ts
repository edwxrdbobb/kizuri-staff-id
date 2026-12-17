import jsQR from "jsqr";

type Detector = { detect(src: CanvasImageSource): Promise<Array<{ rawValue: string }>> };

function nativeDetector(): Detector | null {
  const BD = (window as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
  try {
    return BD ? new BD({ formats: ["qr_code"] }) : null;
  } catch {
    return null;
  }
}

function decodeCanvas(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
}

/** Read a QR code from a photo or screenshot. Tries several sizes. */
export async function decodeImageFile(file: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(file);
  const native = nativeDetector();
  if (native) {
    try {
      const found = await native.detect(bmp);
      if (found[0]?.rawValue) return found[0].rawValue;
    } catch { /* fall back to jsQR */ }
  }
  const canvas = document.createElement("canvas");
  for (const max of [1200, 800, 500, 1800]) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d", { willReadFrequently: true })!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const text = decodeCanvas(canvas);
    if (text) return text;
  }
  return null;
}

export function cameraSupported(): boolean {
  return !!navigator.mediaDevices?.getUserMedia;
}

/** Start the back camera and call onCode for each QR code seen. Returns stop(). */
export async function startCamera(video: HTMLVideoElement, onCode: (text: string) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  video.srcObject = stream;
  video.setAttribute("playsinline", "true");
  video.muted = true;
  await video.play();

  const native = nativeDetector();
  const canvas = document.createElement("canvas");
  let stopped = false;
  let timer = 0;

  async function tick() {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth) {
      let text: string | null = null;
      if (native) {
        try {
          text = (await native.detect(video))[0]?.rawValue ?? null;
        } catch { /* ignore */ }
      } else {
        const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext("2d", { willReadFrequently: true })!.drawImage(video, 0, 0, canvas.width, canvas.height);
        text = decodeCanvas(canvas);
      }
      if (text && !stopped) onCode(text);
    }
    timer = window.setTimeout(tick, 180);
  }
  tick();

  return () => {
    stopped = true;
    clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
}
