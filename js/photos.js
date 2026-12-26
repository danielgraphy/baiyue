// 照片縮圖：長邊縮到 1280 像素再存，一張約 200～300 KB。重新壓過之後，原檔裡的拍攝地點等資訊也會去掉。
const EDGE = 1280;
export async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { throw new Error(`${file.name}：這張照片讀不出來，請改用 JPG 或 PNG`); } finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .8));
  if (!blob) throw new Error(`${file.name}：這張照片縮不了，請換一張`);
  return { blob, w: c.width, h: c.height };
}
