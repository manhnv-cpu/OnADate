// Rasterise each texts[] item ONCE with canvas 2D into a 1920x1080 transparent bitmap and save it as
// spike/media/text/<id>.png (wave-3 export overlays the same files).
// Geometry: (x,y) = top-left of the text box (textBaseline='top'). Outline: strokePx visible width
// (lineWidth = 2*strokePx, drawn first, fill on top covers the inner half), lineJoin round.
export function rasterizeText(item, width, height) {
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.font = `${item.fontSizePx}px ${item.fontFamily}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  if (item.strokePx > 0) {
    ctx.strokeStyle = item.stroke;
    ctx.lineWidth = item.strokePx * 2;
    ctx.strokeText(item.text, item.x, item.y);
  }
  ctx.fillStyle = item.color;
  ctx.fillText(item.text, item.x, item.y);
  return cv;
}

export async function rasterizeAllAndSave(project) {
  const { width, height } = project.canvas;
  const out = {};
  for (const item of project.texts) {
    const cv = rasterizeText(item, width, height);
    out[item.id] = cv;
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    await window.spikeApi.saveTextPng(item.id, await blob.arrayBuffer());
  }
  return out;
}
