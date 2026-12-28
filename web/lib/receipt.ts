// Shrinks a receipt photo in the browser before it is sent. Redrawing it also drops location and camera details.
export async function prepareReceipt(file: File): Promise<{ image: string; lookHash: string }> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("We couldn't open that file. Please use a JPG, PNG or WebP photo.");
  });
  const draw = (w: number, h: number) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.fillStyle = "#fff"; // clear areas in a PNG would turn black
    context.fillRect(0, 0, w, h);
    context.drawImage(picture, 0, 0, w, h);
    return { canvas, context };
  };
  // Each bit says whether a spot is brighter than the one to its right, so resized copies still match.
  const pixels = draw(9, 8).context.getImageData(0, 0, 9, 8).data;
  const light = (x: number, y: number) => { const i = (y * 9 + x) * 4; return pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11; };
  let lookHash = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) lookHash += light(x, y) > light(x + 1, y) ? "1" : "0";

  for (const longest of [1100, 800, 600]) {
    const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
    const { canvas } = draw(Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale)));
    for (const quality of [0.7, 0.5]) {
      const image = canvas.toDataURL("image/jpeg", quality);
      if (image.length <= 270000) return { image, lookHash };
    }
  }
  throw new Error("That photo is too detailed to send. Please crop it to the bill.");
}
