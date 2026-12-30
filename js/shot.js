// Saves the page on screen as a sharp PNG by repainting its text and pictures on a canvas.
import { book } from "./book.js";
import { slots } from "./pages.js";

export async function savePage() {
  const pick = innerWidth < 700 ? [slots[book.pan >= 0.5 ? 1 : 0]] : slots;
  const boxes = pick.map((s) => s.getBoundingClientRect());
  const x0 = boxes[0].left, y0 = boxes[0].top, W = boxes.at(-1).right - x0, H = boxes[0].height, k = 2400 / H;
  const c = document.createElement("canvas"); c.width = Math.round(W * k); c.height = 2400;
  const g = c.getContext("2d");
  g.fillStyle = "#f1e6cd"; g.fillRect(0, 0, c.width, c.height);
  g.scale(k, k); g.translate(-x0, -y0);
  for (const slot of pick) {
    for (const img of slot.querySelectorAll("img")) {
      const r = img.getBoundingClientRect();
      if (img.complete && img.naturalWidth) g.drawImage(img, r.left, r.top, r.width, r.height);
    }
    for (const el of slot.querySelectorAll(".month, .date, .written, .note")) {
      const s = getComputedStyle(el), node = el.firstChild;
      if (!node || node.nodeType !== 3) continue;
      g.font = `${s.fontSize} ${s.fontFamily}`; g.fillStyle = s.color; g.textBaseline = "middle";
      const range = document.createRange();
      for (const m of node.data.matchAll(/\S+/g)) {
        range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
        const r = range.getClientRects()[0];
        if (r) g.fillText(m[0], r.left, r.top + r.height / 2);
      }
    }
  }
  const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
  const file = new File([blob], `diary-${Date.now()}.png`, { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
}
