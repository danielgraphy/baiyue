// 照片縮圖：長邊縮到 1280 像素再存，一張約 200～300 KB。重新壓過之後，原檔裡的拍攝地點等資訊也會去掉。
const EDGE = 1280, FACE = 256;
async function read(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { throw new Error(`${file.name}：這張照片讀不出來，請改用 JPG 或 PNG`); } finally { URL.revokeObjectURL(url); }
  return img;
}
function paint(img, w, h, ...from) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h;
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(img, ...from, 0, 0, w, h);
  return c;
}
export async function shrink(file) {
  const img = await read(file), W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, EDGE / Math.max(W, H)), c = paint(img, Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)), 0, 0, W, H);
  let blob; for (const q of [.8, .65, .5]) { blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); if (blob?.size < 9e5) break; } // 細節特別多的照片再壓小一點
  if (!blob) throw new Error(`${file.name}：這張照片縮不了，請換一張`);
  return { blob, w: c.width, h: c.height };
}
/** 頭貼：取中間的正方形，縮成小圖，直接存成一串文字 */
export async function portrait(file) {
  const img = await read(file), W = img.naturalWidth, H = img.naturalHeight, s = Math.min(W, H);
  return paint(img, FACE, FACE, (W - s) / 2, (H - s) / 2, s, s).toDataURL('image/jpeg', .85);
}
