import React, { useRef, useState } from "react";
import {
  ClipboardPaste,
  ImagePlus,
  Loader2,
  AlertCircle,
} from "lucide-react";
import type { DetectedError, MarkStyle } from "../types/mathCheck";

interface AnnotatedImageViewerProps {
  imageDataUrl: string | null;
  errors: DetectedError[];
  markStyle: MarkStyle;
  showMarks: boolean;
  isAnalyzing: boolean;
  selectedErrorId: string | null;
  onSelectError: (id: string | null) => void;
  onFileSelected: (file: File) => void;
}

export const AnnotatedImageViewer: React.FC<AnnotatedImageViewerProps> = ({
  imageDataUrl,
  errors,
  markStyle,
  showMarks,
  isAnalyzing,
  selectedErrorId,
  onSelectError,
  onFileSelected,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({
    w: 1000,
    h: 1000,
  });
  const [imgLoadFailed, setImgLoadFailed] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onFileSelected(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = "";
    }
  };

  if (!imageDataUrl) {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`bg-math-grid relative flex min-h-[460px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isDragging
            ? "border-blue-600 bg-blue-50/70"
            : "border-slate-300 hover:border-slate-400"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-700 shadow-xs">
          <ClipboardPaste className="h-7 w-7" />
        </div>

        <h2 className="text-lg font-semibold text-slate-900">
          수학 풀이 이미지를 붙여넣거나 올려주세요
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          화면 캡처나 사진 복사 후{" "}
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-medium text-slate-800">
            Ctrl + V
          </kbd>{" "}
          (Mac은{" "}
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-medium text-slate-800">
            ⌘ + V
          </kbd>
          )로 바로 붙여넣을 수 있습니다.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImagePlus className="h-4 w-4" />
            <span>이미지 파일 선택</span>
          </button>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          지원 형식: PNG, JPG, WEBP · 손글씨 노트 사진 또는 태블릿 캡처
        </p>
      </div>
    );
  }

  const baseStroke = Math.max(2.5, Math.round(imgSize.w * 0.004));
  const markerRadius = Math.max(11, Math.round(imgSize.w * 0.015));

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`bg-math-grid relative flex min-h-[460px] w-full items-center justify-center overflow-hidden rounded-xl border p-4 sm:p-6 ${
        isDragging ? "border-blue-600 bg-blue-50/40" : "border-slate-200"
      }`}
    >
      {imgLoadFailed ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-slate-600">
          <AlertCircle className="h-8 w-8 text-red-600" />
          <p className="text-sm font-medium text-slate-800">
            이미지를 표시할 수 없습니다.
          </p>
          <p className="text-xs text-slate-500">
            다른 이미지 파일을 선택하거나 다시 붙여넣어 주세요.
          </p>
        </div>
      ) : (
        <div className="relative inline-block max-w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <img
            src={imageDataUrl}
            alt="학생의 수학 풀이 이미지"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              setImgLoadFailed(false);
              const target = e.currentTarget;
              if (target.naturalWidth && target.naturalHeight) {
                setImgSize({
                  w: target.naturalWidth,
                  h: target.naturalHeight,
                });
              }
            }}
            onError={() => setImgLoadFailed(true)}
            className="block max-h-[68vh] w-auto max-w-full object-contain select-none"
          />

          {showMarks && !isAnalyzing && errors.length > 0 && (
            <svg
              viewBox={`0 0 ${imgSize.w} ${imgSize.h}`}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-label="틀린 위치 표시 오버레이"
            >
              {errors.map((err, idx) => {
                const [ymin, xmin, ymax, xmax] = err.box;
                const x1 = (xmin / 1000) * imgSize.w;
                const y1 = (ymin / 1000) * imgSize.h;
                const x2 = (xmax / 1000) * imgSize.w;
                const y2 = (ymax / 1000) * imgSize.h;
                const w = Math.max(18, x2 - x1);
                const h = Math.max(14, y2 - y1);
                const isSelected = selectedErrorId === err.id;
                const hasSelection = selectedErrorId !== null;
                const opacity = hasSelection && !isSelected ? 0.35 : 1;

                const underlineY = Math.min(
                  imgSize.h - baseStroke * 2,
                  y2 + baseStroke * 0.7
                );
                const checkCx = Math.max(markerRadius + 4, x1 - markerRadius * 0.85);
                const checkCy = y1 + h * 0.5;
                const checkR = markerRadius * 0.75;

                const badgeCx = Math.min(
                  imgSize.w - markerRadius - 4,
                  x2 + markerRadius * 0.65
                );
                const badgeCy = Math.max(
                  markerRadius + 4,
                  y1 + markerRadius * 0.4
                );

                return (
                  <g
                    key={err.id}
                    opacity={opacity}
                    className="pointer-events-auto cursor-pointer transition-opacity duration-150"
                    onClick={() =>
                      onSelectError(isSelected ? null : err.id)
                    }
                  >
                    {/* Subtle area tint */}
                    <rect
                      x={x1}
                      y={y1}
                      width={w}
                      height={h}
                      rx={4}
                      fill={
                        isSelected
                          ? "rgba(220, 38, 38, 0.14)"
                          : "rgba(220, 38, 38, 0.06)"
                      }
                      stroke={
                        isSelected ? "rgba(220, 38, 38, 0.7)" : "transparent"
                      }
                      strokeWidth={baseStroke * 0.6}
                      strokeDasharray={isSelected ? "6 4" : undefined}
                    />

                    {/* Underline marking */}
                    {(markStyle === "underline" || markStyle === "both") && (
                      <path
                        d={`M ${x1} ${underlineY} Q ${x1 + w * 0.5} ${
                          underlineY + baseStroke * 0.9
                        } ${x2} ${underlineY - baseStroke * 0.25}`}
                        fill="none"
                        stroke="#DC2626"
                        strokeWidth={
                          isSelected ? baseStroke * 1.6 : baseStroke * 1.25
                        }
                        strokeLinecap="round"
                      />
                    )}

                    {/* Teacher grading checkmark */}
                    {(markStyle === "check" || markStyle === "both") && (
                      <path
                        d={`M ${checkCx - checkR * 0.75} ${
                          checkCy - checkR * 0.05
                        } L ${checkCx - checkR * 0.15} ${
                          checkCy + checkR * 0.65
                        } L ${checkCx + checkR * 0.85} ${
                          checkCy - checkR * 0.75
                        }`}
                        fill="none"
                        stroke="#DC2626"
                        strokeWidth={
                          isSelected ? baseStroke * 1.6 : baseStroke * 1.3
                        }
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Number index pin */}
                    <circle
                      cx={badgeCx}
                      cy={badgeCy}
                      r={markerRadius * 0.78}
                      fill="#DC2626"
                    />
                    <text
                      x={badgeCx}
                      y={badgeCy + markerRadius * 0.08}
                      fill="#FFFFFF"
                      fontSize={markerRadius * 0.95}
                      fontWeight="700"
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      {idx + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      )}

      {/* Analyzing state overlay: clearly displays "진행중입니다" */}
      {isAnalyzing && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/55 backdrop-blur-xs px-6 text-center"
        >
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-8 py-6 shadow-lg">
            <Loader2 className="h-9 w-9 animate-spin text-blue-700" />
            <p className="mt-3 text-lg font-bold text-slate-900">
              진행중입니다
            </p>
            <p className="mt-1 text-sm text-slate-600">
              풀이 과정의 계산과 논리 흐름을 확인하고 있습니다
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
