import { branches, paths, parent, number, today } from "./archive";
export function pedigree(rows, b) {
  const canvas = document.createElement("canvas");
  canvas.width = 2400;
  canvas.height = 1696;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 2400, 1696);
  function text(s, x, y, size, color = "#173f42", width = 520) {
    ctx.fillStyle = color;
    ctx.font = size + "px sans-serif";
    ctx.fillText(s, x, y, width);
  }
  text("归羽   /   信鸽血统书", 80, 105, 58);
  text(today(), 2030, 96, 32);
  for (let i = -1; i < 14; i++) {
    const path = paths[i] || "",
      r = parent(rows, b, path),
      d = path.length;
    const x = 70 + 575 * d,
      h = 1440 / 2 ** d,
      y = 175 + h * (i + 2 - 2 ** d + 0.5);
    ctx.strokeStyle = "#90b6b2";
    ctx.lineWidth = 3;
    if (d < 3) {
      ctx.beginPath();
      ctx.moveTo(x + 530, y);
      ctx.lineTo(x + 552, y);
      ctx.moveTo(x + 552, y - h / 4);
      ctx.lineTo(x + 552, y + h / 4);
      for (const s of [-1, 1]) {
        ctx.moveTo(x + 552, y + (s * h) / 4);
        ctx.lineTo(x + 575, y + (s * h) / 4);
      }
      ctx.stroke();
    }
    ctx.fillStyle = d ? "#eff7f6" : "#d7ece8";
    ctx.fillRect(x, y - 80, 530, 160);
    text(
      [branches[i] || "本鸽", r?.name].filter(Boolean).join("   "),
      x + 18,
      y - 36,
      30,
      "#10776e",
      490,
    );
    const raw = parent(rows, b, path.slice(0, -1))?.[
      path.endsWith("f") ? "father" : "mother"
    ];
    text(
      r && !r.stub ? number(r) : raw || "待补录",
      x + 18,
      y + 12,
      36,
      "#1a3844",
      490,
    );
    text(
      [r?.country, r?.sex, r?.color, r?.eye].filter(Boolean).join("   "),
      x + 18,
      y + 56,
      26,
    );
  }
  // Embed the Chinese canvas as one JPEG page so PDF readers need no installed fonts.
  const jpeg = atob(canvas.toDataURL("image/jpeg", 0.93).split(",")[1]);
  const draw = "q 842 0 0 595 0 0 cm /Image1 Do Q";
  const parts = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Image1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /XObject /Subtype /Image /Width 2400 /Height 1696 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
      jpeg.length +
      " >>\nstream\n" +
      jpeg +
      "\nendstream",
    "<< /Length " + draw.length + " >>\nstream\n" + draw + "\nendstream",
  ];
  let data = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  parts.forEach((s, i) => {
    xref += String(data.length).padStart(10, "0") + " 00000 n \n";
    data += i + 1 + " 0 obj\n" + s + "\nendobj\n";
  });
  data +=
    xref +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    data.length +
    "\n%%EOF";
  if (window.PigeonStore) return window.PigeonStore.pdf(btoa(data));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([Uint8Array.from(data, (c) => c.charCodeAt(0))], {
      type: "application/pdf",
    }),
  );
  a.download = number(b) + "-血统书.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
