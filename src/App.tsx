import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  HelpCircle,
  ImagePlus,
  Loader2,
  RotateCcw,
  ScanSearch,
  Underline,
  Check,
} from "lucide-react";
import { AnnotatedImageViewer } from "./components/AnnotatedImageViewer";
import { ErrorAnalyticsView } from "./components/ErrorAnalyticsView";
import { RepositoryView } from "./components/RepositoryView";
import { downloadAnnotatedImage, prepareImageFile } from "./lib/imageUtils";
import {
  deleteSubmission,
  getAllSubmissions,
  saveSubmission,
} from "./lib/storage";
import type {
  MarkStyle,
  MathCheckResult,
  SavedSubmission,
} from "./types/mathCheck";

type ActiveTab = "checker" | "repository" | "analytics";

function createSubmissionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("checker");
  const [submissions, setSubmissions] = useState<SavedSubmission[]>([]);
  const [currentSubmissionId, setCurrentSubmissionId] = useState<string | null>(
    null
  );

  // Active workspace states
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>("image/png");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<MathCheckResult | null>(null);

  const [markStyle, setMarkStyle] = useState<MarkStyle>("both");
  const [showMarks, setShowMarks] = useState(true);
  const [selectedErrorId, setSelectedErrorId] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);

  // Load saved submissions from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    getAllSubmissions().then((items) => {
      if (mounted) {
        setSubmissions(items);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLoadImageFile = useCallback(async (blob: Blob) => {
    try {
      setApiError(null);
      setTitleError(null);
      const prepared = await prepareImageFile(blob);
      setImageDataUrl(prepared.dataUrl);
      setImageBase64(prepared.base64);
      setImageMimeType(prepared.mimeType);
      setResult(null);
      setCurrentSubmissionId(null);
      setSelectedErrorId(null);
      setShowMarks(true);
      setActiveTab("checker");
      // Focus title field immediately so user can enter a title right after pasting
      setTimeout(() => {
        titleInputRef.current?.focus();
      }, 60);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : "이미지를 불러오는 중 문제가 발생했습니다."
      );
    }
  }, []);

  // Global clipboard paste handler (Ctrl+V / Cmd+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (isAnalyzing) return;
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleLoadImageFile(file);
            return;
          }
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [handleLoadImageFile, isAnalyzing]);

  const handleResetWorkspace = () => {
    setCurrentSubmissionId(null);
    setTitle("");
    setTitleError(null);
    setImageDataUrl(null);
    setImageBase64(null);
    setResult(null);
    setApiError(null);
    setSelectedErrorId(null);
    setShowMarks(true);
    setActiveTab("checker");
  };

  const handleCheckMath = async () => {
    if (!imageDataUrl) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError("저장소에 보관할 문제 제목을 먼저 입력해 주세요.");
      titleInputRef.current?.focus();
      return;
    }

    setTitleError(null);
    setApiError(null);
    setSelectedErrorId(null);
    setIsAnalyzing(true);

    try {
      const payloadBase64 =
        imageBase64 ?? imageDataUrl.replace(/^data:[^;]+;base64,/, "");

      const response = await fetch("/api/check-math", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: payloadBase64,
          mimeType: imageMimeType,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data?.error || "풀이 확인 요청 처리 중 오류가 발생했습니다."
        );
      }

      const checkedResult = data as MathCheckResult;
      setResult(checkedResult);
      setShowMarks(true);

      const now = Date.now();
      const existing = currentSubmissionId
        ? submissions.find((s) => s.id === currentSubmissionId)
        : undefined;

      const submission: SavedSubmission = {
        id: existing ? existing.id : createSubmissionId(),
        title: trimmedTitle,
        imageDataUrl,
        mimeType: imageMimeType,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
        result: checkedResult,
        preferredMarkStyle: markStyle,
      };

      await saveSubmission(submission);
      setCurrentSubmissionId(submission.id);
      setSubmissions((prev) => [
        submission,
        ...prev.filter((item) => item.id !== submission.id),
      ]);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : "확인 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectSubmission = (submission: SavedSubmission) => {
    setCurrentSubmissionId(submission.id);
    setTitle(submission.title);
    setTitleError(null);
    setImageDataUrl(submission.imageDataUrl);
    setImageBase64(submission.imageDataUrl.replace(/^data:[^;]+;base64,/, ""));
    setImageMimeType(submission.mimeType);
    setResult(submission.result);
    setMarkStyle(submission.preferredMarkStyle || "both");
    setShowMarks(true);
    setSelectedErrorId(null);
    setApiError(null);
    setActiveTab("checker");
  };

  const handleOpenMistakeInChecker = (
    submissionId: string,
    errorId: string
  ) => {
    const target = submissions.find((s) => s.id === submissionId);
    if (!target) return;
    handleSelectSubmission(target);
    setSelectedErrorId(errorId);
    setShowMarks(true);
  };

  const handleUpdateMarkStyle = async (nextStyle: MarkStyle) => {
    setMarkStyle(nextStyle);
    if (currentSubmissionId) {
      const target = submissions.find((s) => s.id === currentSubmissionId);
      if (target) {
        const updated: SavedSubmission = {
          ...target,
          preferredMarkStyle: nextStyle,
          updatedAt: Date.now(),
        };
        await saveSubmission(updated);
        setSubmissions((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s))
        );
      }
    }
  };

  const handleRenameSubmission = async (id: string, newTitle: string) => {
    const target = submissions.find((s) => s.id === id);
    if (!target) return;
    const updated: SavedSubmission = {
      ...target,
      title: newTitle,
      updatedAt: Date.now(),
    };
    await saveSubmission(updated);
    setSubmissions((prev) =>
      prev.map((item) => (item.id === id ? updated : item))
    );
    if (currentSubmissionId === id) {
      setTitle(newTitle);
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    await deleteSubmission(id);
    setSubmissions((prev) => prev.filter((item) => item.id !== id));
    if (currentSubmissionId === id) {
      setCurrentSubmissionId(null);
    }
  };

  const recentSubmissions = submissions.slice(0, 4);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("checker")}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            수학 풀이 체커
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="주요 메뉴"
            className="flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab("checker")}
              className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "checker"
                  ? "border-blue-700 text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              풀이 확인
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("repository")}
              className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                activeTab === "repository"
                  ? "border-blue-700 text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              질문 저장소 ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "analytics"
                  ? "border-blue-700 text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              오류 분석
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleResetWorkspace}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              새 풀이 입력
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {activeTab === "analytics" ? (
          <ErrorAnalyticsView
            submissions={submissions}
            onOpenMistakeInChecker={handleOpenMistakeInChecker}
            onGoToChecker={() => setActiveTab("checker")}
          />
        ) : activeTab === "repository" ? (
          <RepositoryView
            submissions={submissions}
            activeId={currentSubmissionId}
            onSelectSubmission={handleSelectSubmission}
            onRenameSubmission={handleRenameSubmission}
            onDeleteSubmission={handleDeleteSubmission}
            onCreateNew={handleResetWorkspace}
          />
        ) : (
          <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              {/* Left Stage (8 cols): Pasted Image & Error Markings */}
              <section className="lg:col-span-8 flex flex-col gap-3">
                {/* Workspace Toolbar */}
                {imageDataUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                        표시 방식
                      </span>
                      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                        <button
                          type="button"
                          onClick={() => handleUpdateMarkStyle("underline")}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            markStyle === "underline"
                              ? "bg-white text-slate-900 shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <Underline className="h-3.5 w-3.5" />
                          <span>밑줄</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateMarkStyle("check")}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            markStyle === "check"
                              ? "bg-white text-slate-900 shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>체크</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateMarkStyle("both")}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            markStyle === "both"
                              ? "bg-white text-slate-900 shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <span>밑줄 + 체크</span>
                        </button>
                      </div>

                      {result && result.errors.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowMarks((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            showMarks
                              ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {showMarks ? (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>틀린 곳 표시 켜짐</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>원본만 보기</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {result && result.errors.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadAnnotatedImage(
                              imageDataUrl,
                              result.errors,
                              markStyle,
                              title
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>결과 이미지 저장</span>
                        </button>
                      )}

                      <input
                        ref={replaceFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleLoadImageFile(file);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isAnalyzing}
                        onClick={() => replaceFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>다른 사진</span>
                      </button>
                    </div>
                  </div>
                )}

                <AnnotatedImageViewer
                  imageDataUrl={imageDataUrl}
                  errors={result?.errors ?? []}
                  markStyle={markStyle}
                  showMarks={showMarks}
                  isAnalyzing={isAnalyzing}
                  selectedErrorId={selectedErrorId}
                  onSelectError={setSelectedErrorId}
                  onFileSelected={handleLoadImageFile}
                />
              </section>

              {/* Right Control & Repository Deck (4 cols) */}
              <aside className="lg:col-span-4 flex flex-col gap-5">
                {/* Title & Check Action Panel */}
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-semibold text-slate-900">
                    풀이 정보 및 확인
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    제목을 입력한 뒤 확인하면 틀린 위치만 표시되고 저장소에 보관됩니다.
                  </p>

                  <div className="mt-4">
                    <label
                      htmlFor="problem-title"
                      className="block text-sm font-medium text-slate-800"
                    >
                      제목 <span className="text-red-600">*</span>
                    </label>
                    <input
                      ref={titleInputRef}
                      id="problem-title"
                      type="text"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (titleError) setTitleError(null);
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          imageDataUrl &&
                          !isAnalyzing
                        ) {
                          handleCheckMath();
                        }
                      }}
                      placeholder="예: 중2 일차방정식 서술형 3번"
                      className={`mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        titleError
                          ? "border-red-500 focus:border-red-600 focus:ring-red-100"
                          : "border-slate-300 focus:border-blue-600 focus:ring-blue-100"
                      }`}
                    />
                    {titleError && (
                      <p className="mt-1.5 text-xs font-medium text-red-600">
                        {titleError}
                      </p>
                    )}
                  </div>

                  {apiError && (
                    <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      <span>{apiError}</span>
                    </div>
                  )}

                  <div className="mt-5 flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!imageDataUrl || isAnalyzing}
                      onClick={handleCheckMath}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap cursor-pointer"
                    >
                      {isAnalyzing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>진행중입니다...</span>
                        </>
                      ) : result ? (
                        <>
                          <RotateCcw className="h-4 w-4" />
                          <span>다시 틀린 곳 확인하기</span>
                        </>
                      ) : (
                        <>
                          <ScanSearch className="h-4 w-4" />
                          <span>틀린 곳 확인하기</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Result Section */}
                  {result && !isAnalyzing && (
                    <div className="mt-5 border-t border-slate-200 pt-5">
                      <div className="flex items-start gap-2.5">
                        {result.overallStatus === "unreadable" ? (
                          <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                        ) : result.hasErrors ? (
                          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                        )}
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {result.summaryLabel}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {result.hasErrors
                              ? "표시된 번호를 누르면 이미지에서 해당 위치가 강조됩니다."
                              : "저장소에 자동으로 보관되었습니다."}
                          </p>
                        </div>
                      </div>

                      {result.errors.length > 0 && (
                        <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
                          {result.errors.map((err, idx) => {
                            const isSelected = selectedErrorId === err.id;
                            return (
                              <li key={err.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowMarks(true);
                                    setSelectedErrorId(
                                      isSelected ? null : err.id
                                    );
                                  }}
                                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                    isSelected
                                      ? "bg-red-50/80"
                                      : "hover:bg-slate-50"
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-600 font-mono text-xs font-bold text-white tabular-nums">
                                      {idx + 1}
                                    </span>
                                    <span className="truncate text-sm font-medium text-slate-900">
                                      {err.stepLabel}
                                    </span>
                                  </div>
                                  <span className="shrink-0 text-xs font-medium text-slate-500">
                                    {err.category}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {/* Recent Repository Quick Access */}
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      최근 질문 저장소
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("repository")}
                      className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      전체 보기 →
                    </button>
                  </div>

                  {recentSubmissions.length === 0 ? (
                    <div className="mt-4 flex flex-col items-center py-6 text-center">
                      <FolderOpen className="h-6 w-6 text-slate-300" />
                      <p className="mt-2 text-xs text-slate-500">
                        확인한 풀이가 여기에 최근 순으로 저장됩니다.
                      </p>
                    </div>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {recentSubmissions.map((item) => {
                        const isActive = item.id === currentSubmissionId;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectSubmission(item)}
                              className={`flex w-full items-center gap-3 py-2.5 text-left transition-colors cursor-pointer ${
                                isActive
                                  ? "text-blue-700"
                                  : "text-slate-800 hover:text-blue-700"
                              }`}
                            >
                              <img
                                src={item.imageDataUrl}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 shrink-0 rounded border border-slate-200 bg-slate-50 object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {item.title}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                  {new Date(item.createdAt).toLocaleDateString(
                                    "ko-KR"
                                  )}{" "}
                                  ·{" "}
                                  {item.result.hasErrors
                                    ? `오류 ${item.result.errors.length}곳`
                                    : "오류 없음"}
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
