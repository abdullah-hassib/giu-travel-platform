export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export async function validateImage(file: File): Promise<void> {
  if (file.size < 1 || file.size > MAX_IMAGE_BYTES) throw new Error("Choose a JPG or PNG image up to 5 MB.");
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte);
  if (!jpeg && !png) throw new Error("Only actual JPG and PNG image files are supported.");
}
