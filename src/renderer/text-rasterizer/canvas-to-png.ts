// The PNG bytes of a rasterised canvas (what export:start carries; main checks the signature and the IHDR size).
export async function canvasToPng(canvas: OffscreenCanvas): Promise<Uint8Array> {
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}
