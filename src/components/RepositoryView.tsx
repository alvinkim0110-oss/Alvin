import React, { useMemo, useState } from "react";
import {
  Search,
  Trash2,
  FolderOpen,
  Pencil,
  Check,
  X,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import type { SavedSubmission } from "../types/mathCheck";

interface RepositoryViewProps {
  submissions: SavedSubmission[];
  activeId: string | null;
  onSelectSubmission: (submission: SavedSubmission) => void;
  onRenameSubmission: (id: string, newTitle: string) => void;
  onDeleteSubmission: (id: string) => void;
  onCreateNew: () => void;
}

type RepoFilter = "all" | "errors" | "correct";

function formatKoreanDate(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const RepositoryView: React.FC<RepositoryViewProps> = ({
  submissions,
  activeId,
  onSelectSubmission,
  onRenameSubmission,
  onDeleteSubmission,
  onCreateNew,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<RepoFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      if (filter === "errors" && !item.result.hasErrors) return false;
      if (filter === "correct" && item.result.hasErrors) return false;
      if (q && !item.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [submissions, searchQuery, filter]);

  const startRename = (item: SavedSubmission) => {
    setEditingId(item.id);
    setEditingTitle(item.title);
  };

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameSubmission(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <section className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            질문 저장소
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            지금까지 확인한 수학 풀이와 오답 위치를 제목별로 다시 꺼내볼 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="제목 검색..."
              className="w-56 rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div
            role="tablist"
            aria-label="저장소 상태 필터"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === "all"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              전체 ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("errors")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === "errors"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              오류 있음
            </button>
            <button
              type="button"
              onClick={() => setFilter("correct")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === "correct"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              오류 없음
            </button>
          </div>
        </div>
      </div>

      {/* Empty states */}
      {submissions.length === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <FolderOpen className="h-10 w-10 text-slate-400" />
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            저장된 풀이가 아직 없습니다
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-slate-600">
            풀이 이미지를 붙여넣고 제목을 입력한 뒤 틀린 곳을 확인하면 자동으로 이곳에 보관됩니다.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            첫 번째 풀이 확인하기
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-800">
            검색 조건과 일치하는 풀이가 없습니다.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setFilter("all");
            }}
            className="mt-3 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const isSelected = activeId === item.id;
            const errorCount = item.result.errors.length;

            return (
              <article
                key={item.id}
                className={`flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${
                  isSelected
                    ? "border-blue-600 ring-1 ring-blue-600"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                {/* Thumbnail with miniature mark preview */}
                <button
                  type="button"
                  onClick={() => onSelectSubmission(item)}
                  className="relative h-48 w-full overflow-hidden border-b border-slate-100 bg-slate-100 text-left cursor-pointer group"
                >
                  <img
                    src={item.imageDataUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    {editingId === item.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitRename(item.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="min-w-0 flex-1 rounded-md border border-blue-600 px-2 py-1 text-sm font-semibold text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(item.id)}
                          aria-label="제목 저장"
                          className="rounded-md p-1 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="수정 취소"
                          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectSubmission(item)}
                          className="text-left text-base font-semibold text-slate-900 hover:text-blue-700 line-clamp-1 cursor-pointer"
                        >
                          {item.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(item)}
                          aria-label="제목 수정"
                          title="제목 수정"
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Unboxed metadata line per Zero-Pill rule */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                      <span>{formatKoreanDate(item.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      {item.result.overallStatus === "unreadable" ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <HelpCircle className="h-3.5 w-3.5" />
                          판독 불가
                        </span>
                      ) : item.result.hasErrors ? (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          오류 {errorCount}곳
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          오류 없음
                        </span>
                      )}
                    </div>

                    {item.result.errors.length > 0 && (
                      <p className="mt-2 truncate text-xs text-slate-600">
                        {item.result.errors.map((e) => e.stepLabel).join(", ")}
                      </p>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => onSelectSubmission(item)}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      틀린 곳 다시 보기 →
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSubmission(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                        >
                          삭제 확인
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs text-slate-500 hover:underline cursor-pointer"
                        >
                          취소
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="저장된 풀이 삭제"
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>삭제</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
