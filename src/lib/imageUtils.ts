import type { DetectedError, MarkStyle } from "../types/mathCheck";

export interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

const MAX_DIMENSION = 1800;

export async function prepareImageFile(file: Blob): Promise<PreparedImage> {
  const originalDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("이미지를 읽을 수 없습니다."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("이미지 형식을 인식할 수 없습니다."));
    image.src = originalDataUrl;
  });

  const needsResize =
    img.naturalWidth > MAX_DIMENSION || img.naturalHeight > MAX_DIMENSION;

  if (!needsResize && originalDataUrl.length < 3_500_000) {
    const mimeMatch = originalDataUrl.match(/^data:([^;]+);base64,(.*)$/);
    return {
      dataUrl: originalDataUrl,
      mimeType: mimeMatch?.[1] || file.type || "image/png",
      base64: mimeMatch?.[2] || "",
    };
  }

  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight)
  );
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("캔버스 초기화에 실패했습니다.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const outputMime = "image/jpeg";
  const resizedDataUrl = canvas.toDataURL(outputMime, 0.9);
  const base64 = resizedDataUrl.split(",")[1] || "";

  return {
    dataUrl: resizedDataUrl,
    mimeType: outputMime,
    base64,
  };
}

export async function downloadAnnotatedImage(
  imageDataUrl: string,
  errors: DetectedError[],
  markStyle: MarkStyle,
  title: string
): Promise<void> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("이미지를 불러올 수 없습니다."));
    image.src = imageDataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.drawImage(img, 0, 0);

  const strokeBase = Math.max(3, Math.round(img.naturalWidth * 0.0045));
  const badgeRadius = Math.max(12, Math.round(img.naturalWidth * 0.017));

  errors.forEach((err, index) => {
    const [ymin, xmin, ymax, xmax] = err.box;
    const x1 = (xmin / 1000) * img.naturalWidth;
    const y1 = (ymin / 1000) * img.naturalHeight;
    const x2 = (xmax / 1000) * img.naturalWidth;
    const y2 = (ymax / 1000) * img.naturalHeight;
    const w = Math.max(20, x2 - x1);
    const h = Math.max(16, y2 - y1);

    ctx.save();
    ctx.strokeStyle = "#DC2626";
    ctx.fillStyle = "rgba(220, 38, 38, 0.08)";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Subtle tint box
    ctx.fillRect(x1, y1, w, h);

    if (markStyle === "underline" || markStyle === "both") {
      ctx.lineWidth = strokeBase * 1.15;
      ctx.beginPath();
      const underlineY = Math.min(img.naturalHeight - 4, y2 + strokeBase * 0.8);
      ctx.moveTo(x1, underlineY);
      ctx.quadraticCurveTo(
        x1 + w * 0.5,
        underlineY + strokeBase * 0.8,
        x2,
        underlineY - strokeBase * 0.3
      );
      ctx.stroke();
    }

    if (markStyle === "check" || markStyle === "both") {
      ctx.lineWidth = strokeBase * 1.2;
      const cx = Math.max(badgeRadius + 4, x1 - badgeRadius * 0.9);
      const cy = y1 + h * 0.5;
      const r = badgeRadius * 0.72;
      // Grading check mark (V-shaped teacher mark)
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.75, cy - r * 0.1);
      ctx.lineTo(cx - r * 0.15, cy + r * 0.6);
      ctx.lineTo(cx + r * 0.85, cy - r * 0.75);
      ctx.stroke();
    }

    // Number marker
    const tagX = Math.min(img.naturalWidth - badgeRadius - 4, x2 + badgeRadius * 0.7);
    const tagY = Math.max(badgeRadius + 4, y1 + badgeRadius * 0.4);
    ctx.fillStyle = "#DC2626";
    ctx.beginPath();
    ctx.arc(tagX, tagY, badgeRadius * 0.78, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${Math.round(badgeRadius * 0.95)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(index + 1), tagX, tagY + 1);
    ctx.restore();
  });

  const safeName = (title.trim() || "수학풀이_확인결과").replace(
    /[\\/:*?"<>|]/g,
    "_"
  );
  const link = document.createElement("a");
  link.download = `${safeName}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
