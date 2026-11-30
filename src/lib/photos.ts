import { newId } from "./kaarya";

export interface PreparedPhoto {
  id: string;
  name: string;
  blob: Blob;
  width: number;
  height: number;
}

const MAX_SIDE = 1600;
const QUALITY = 0.8;

async function decode(
  file: Blob,
): Promise<{ image: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      // "from-image" applies the camera's EXIF rotation, so portrait photos stay upright.
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        image: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to <img>, which some browsers decode more formats with.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return { image, width: image.naturalWidth, height: image.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Resizes to at most 1600px, flattens onto white (transparent PNGs would turn black), saves as JPEG. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/")) throw new Error("not-an-image");
  const decoded = await decode(file);
  try {
    if (!decoded.width || !decoded.height) throw new Error("empty-image");
    const scale = Math.min(1, MAX_SIDE / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no-canvas");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(decoded.image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", QUALITY),
    );
    if (!blob) throw new Error("encode-failed");
    const name = file.name.replace(/\.[^.]+$/u, "") || "photo";
    return { id: newId("p-"), name: `${name}.jpg`, blob, width, height };
  } finally {
    decoded.close();
  }
}

/** Prepares every file it can; one unreadable photo (say, a HEIC) no longer sinks the rest. */
export async function preparePhotos(files: File[]) {
  const results = await Promise.allSettled(files.map(preparePhoto));
  return {
    photos: results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
    failed: results.filter((result) => result.status === "rejected").length,
  };
}

export async function dataUrlToBlob(dataUrl: string) {
  const response = await fetch(dataUrl);
  return response.blob();
}
