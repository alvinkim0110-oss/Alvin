import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BookCheck,
  CheckCircle2,
  Compass,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  buildInstantAdvice,
  computeErrorAnalytics,
} from "../lib/errorAnalytics";
import type {
  ErrorCategory,
  SavedSubmission,
  StudyAdvice,
} from "../types/mathCheck";

interface ErrorAnalyticsViewProps {
  submissions: SavedSubmission[];
  onOpenMistakeInChecker: (submissionId: string, errorId: string) => void;
  onGoToChecker: () => void;
}

const ADVICE_STORAGE_KEY = "math_error_checker_ai_advice_v1";

type CategoryFilter = "all" | ErrorCategory;

function getCategoryBarColor(category: ErrorCategory): string {
  if (category === "계산 오류") return "bg-red-600";
  if (category === "논리 오류") return "bg-amber-600";
  return "bg-blue-700";
}

function getCategoryTextColor(category: ErrorCategory): string {
  if (category === "계산 오류") return "text-red-700";
  if (category === "논리 오류") return "text-amber-700";
  return "text-blue-700";
}

export const ErrorAnalyticsView: React.FC<ErrorAnalyticsViewProps> = ({
  submissions,
  onOpenMistakeInChecker,
  onGoToChecker,
}) => {
  const analytics = useMemo(
    () => computeErrorAnalytics(submissions),
    [submissions]
  );

  const instantAdvice = useMemo(
    () => buildInstantAdvice(analytics),
    [analytics]
  );

  const [aiAdvice, setAiAdvice] = useState<StudyAdvice | null>(() => {
    try {
      const raw = localStorage.getItem(ADVICE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StudyAdvice) : null;
    } catch {
      return null;
    }
  });
  const [isGeneratingAdvice, setIsGeneratingAdvice] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  useEffect(() => {
    if (analytics.totalErrors === 0 && aiAdvice) {
      setAiAdvice(null);
      try {
        localStorage.removeItem(ADVICE_STORAGE_KEY);
      } catch {
        // Ignore storage error
      }
    }
  }, [analytics.totalErrors, aiAdvice]);

  const activeAdvice = aiAdvice ?? instantAdvice;
  const isAiStale =
    aiAdvice !== null && aiAdvice.errorCountSnapshot !== analytics.totalErrors;

  const handleGenerateAiAdvice = async () => {
    if (analytics.totalErrors === 0 || isGeneratingAdvice) return;

    setIsGeneratingAdvice(true);
    setAdviceError(null);

    try {
      const response = await fetch("/api/study-advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          totalChecked: analytics.totalChecked,
          errorSubmissionsCount: analytics.errorSubmissionsCount,
          totalErrors: analytics.totalErrors,
          categoryCounts: analytics.categoryStats.map((c) => ({
            category: c.category,
            count: c.count,
          })),
          patternCounts: analytics.patternStats.map((p) => ({
            pattern: p.pattern,
            count: p.count,
          })),
          stageCounts: analytics.stageStats.map((s) => ({
            stage: s.stage,
            count: s.count,
          })),
          recentMistakes: analytics.collectedErrors.slice(0, 12).map((m) => ({
            title: m.submissionTitle,
            stepLabel: m.error.stepLabel,
            category: m.error.category,
            pattern: m.pattern,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data?.error || "학습 조언을 불러오는 중 오류가 발생했습니다."
        );
      }

      const nextAdvice = data as StudyAdvice;
      setAiAdvice(nextAdvice);
      try {
        localStorage.setItem(ADVICE_STORAGE_KEY, JSON.stringify(nextAdvice));
      } catch {
        // Ignore storage quota error
      }
    } catch (err) {
      setAdviceError(
        err instanceof Error
          ? err.message
          : "학습 조언 생성 중 문제가 발생했습니다."
      );
    } finally {
      setIsGeneratingAdvice(false);
    }
  };

  const filteredErrors = useMemo(() => {
    if (categoryFilter === "all") return analytics.collectedErrors;
    return analytics.collectedErrors.filter(
      (item) => item.error.category === categoryFilter
    );
  }, [analytics.collectedErrors, categoryFilter]);

  if (analytics.totalChecked === 0) {
    return (
      <section className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            오류 분석 및 맞춤 조언
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            확인한 풀이에 담긴 실수 데이터를 모아 자주 틀리는 유형과 보완 방법을 안내합니다.
          </p>
        </div>

        <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <BarChart3 className="h-10 w-10 text-slate-400" />
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            아직 분석할 풀이 기록이 없습니다
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-600">
            풀이 확인 탭에서 수학 풀이 이미지를 확인하면, 틀린 부분들이 이곳에 자동으로 모여 통계와 조언을 만들어 드립니다.
          </p>
          <button
            type="button"
            onClick={onGoToChecker}
            className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            풀이 확인하러 가기
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            오류 분석 및 맞춤 조언
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            지금까지 확인한 {analytics.totalChecked}건의 풀이에서 발견된 오류를 모아 실수 유형을 분석했습니다.
          </p>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">확인한 전체 풀이</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {analytics.totalChecked}건
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            오류 없음 {analytics.correctSubmissionsCount}건
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">오류 발견 풀이</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {analytics.errorSubmissionsCount}건
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            전체 중 {analytics.errorRatePercent}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">누적 오류 지점</p>
          <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            {analytics.totalErrors}곳
          </p>
          <p className="mt-1 text-xs text-slate-500">
            저장소 전체 기준
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">가장 잦은 실수</p>
          <p className="mt-2 truncate text-xl font-bold text-slate-900">
            {analytics.topPattern ? analytics.topPattern.pattern : "오류 없음"}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {analytics.topPattern
              ? `${analytics.topPattern.count}회 · ${analytics.topPattern.percentage}%`
              : "모든 풀이가 정확합니다"}
          </p>
        </div>
      </div>

      {analytics.totalErrors === 0 ? (
        <div className="mt-6 flex items-center gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-6">
          <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              지금까지 확인한 모든 풀이에서 오류가 발견되지 않았습니다
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              새로운 풀이에서 계산이나 논리 오류가 감지되면 이곳에 실수 통계와 맞춤 보완 조언이 자동으로 표시됩니다.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Statistics Grid */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Pattern Breakdown (7 cols) */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    자주 범하는 실수 패턴 통계
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    계산 과정과 논리 전개에서 반복된 실수를 빈도순으로 모았습니다.
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                  총 {analytics.totalErrors}곳
                </span>
              </div>

              <div className="mt-5 space-y-4">
                {analytics.patternStats.map((item) => (
                  <div key={item.pattern}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-slate-900 truncate">
                          {item.pattern}
                        </span>
                        <span
                          className={`text-xs font-medium whitespace-nowrap ${getCategoryTextColor(
                            item.primaryCategory
                          )}`}
                        >
                          {item.primaryCategory}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        {item.count}회 ({item.percentage}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${getCategoryBarColor(
                          item.primaryCategory
                        )}`}
                        style={{ width: `${Math.max(4, item.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Category & Stage Breakdown (5 cols) */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              {/* Category Distribution */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">
                  오류 대분류 비율
                </h2>
                <div className="mt-4 space-y-3.5">
                  {analytics.categoryStats.map((cat) => (
                    <div key={cat.category}>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-800">
                          {cat.category}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          {cat.count}곳 · {cat.percentage}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${getCategoryBarColor(
                            cat.category
                          )}`}
                          style={{
                            width: `${cat.count > 0 ? Math.max(4, cat.percentage) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Solution Stage Distribution */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">
                  풀이 위치별 발생 빈도
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  풀이의 어느 지점(상단·중단·하단)에서 실수가 주로 시작되었는지 보여줍니다.
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {analytics.stageStats.map((st) => {
                    const isPeak =
                      analytics.topStage?.stage === st.stage && st.count > 0;
                    return (
                      <div
                        key={st.stage}
                        className={`rounded-lg border p-3 text-center ${
                          isPeak
                            ? "border-red-200 bg-red-50/60"
                            : "border-slate-200 bg-slate-50/70"
                        }`}
                      >
                        <p className="text-xs font-medium text-slate-600">
                          {st.stage}
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                          {st.percentage}%
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {st.count}곳
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Personalized Study Advice Card (Directly below statistics!) */}
          {activeAdvice && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <Compass className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-blue-700">
                        실수 통계 기반 학습 조언
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {aiAdvice
                          ? "AI 맞춤 심층 분석"
                          : "통계 패턴 자동 분석"}
                      </span>
                      {isAiStale && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-amber-700">
                            새 오류 기록 반영 필요
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-slate-900">
                      {activeAdvice.headline}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isGeneratingAdvice}
                  onClick={handleGenerateAiAdvice}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isGeneratingAdvice ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                      <span>조언 생성 중...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 text-blue-700" />
                      <span>
                        {aiAdvice ? "AI 맞춤 조언 새로고침" : "AI 심층 조언 받기"}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {adviceError && (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{adviceError}</span>
                </div>
              )}

              <p className="mt-4 text-sm leading-relaxed text-slate-700">
                {activeAdvice.diagnosis}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
                {activeAdvice.tips.map((tip, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <p className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                      개선 습관 0{idx + 1}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                      {tip}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-3">
                <BookCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div className="text-sm text-slate-800">
                  <span className="font-semibold text-blue-900">
                    다음 문제 검산 체크:{" "}
                  </span>
                  <span>{activeAdvice.checklist}</span>
                </div>
              </div>
            </div>
          )}

          {/* Collected Errors List */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  모아둔 오류 위치 목록
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  항목을 선택하면 해당 풀이 이미지의 틀린 위치로 바로 이동합니다.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="오류 유형 필터"
                className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(
                  [
                    { id: "all", label: `전체 (${analytics.totalErrors})` },
                    { id: "계산 오류", label: "계산 오류" },
                    { id: "논리 오류", label: "논리 오류" },
                    { id: "표기/조건 오류", label: "표기/조건 오류" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryFilter === tab.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredErrors.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                선택한 유형에 해당하는 오류가 없습니다.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredErrors.map((item) => (
                  <li
                    key={`${item.submissionId}-${item.error.id}`}
                    className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {item.submissionTitle}
                        </span>
                        <span className="text-xs font-medium text-red-700">
                          {item.error.stepLabel}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span>{item.pattern}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.error.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.stage}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(item.createdAt).toLocaleDateString("ko-KR")}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenMistakeInChecker(item.submissionId, item.error.id)
                      }
                      className="inline-flex items-center gap-1 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 sm:self-center whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>풀이에서 확인</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
};
