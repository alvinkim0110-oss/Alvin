import type {
  DetectedError,
  ErrorCategory,
  SavedSubmission,
  StudyAdvice,
} from "../types/mathCheck";

export type SolutionStage = "초반 풀이" | "중간 전개" | "마무리 단계";

export interface CollectedErrorItem {
  submissionId: string;
  submissionTitle: string;
  createdAt: number;
  error: DetectedError;
  pattern: string;
  stage: SolutionStage;
}

export interface CategoryStat {
  category: ErrorCategory;
  count: number;
  percentage: number;
}

export interface PatternStat {
  pattern: string;
  count: number;
  percentage: number;
  primaryCategory: ErrorCategory;
}

export interface StageStat {
  stage: SolutionStage;
  count: number;
  percentage: number;
}

export interface ErrorAnalyticsSummary {
  totalChecked: number;
  errorSubmissionsCount: number;
  correctSubmissionsCount: number;
  totalErrors: number;
  errorRatePercent: number;
  categoryStats: CategoryStat[];
  patternStats: PatternStat[];
  stageStats: StageStat[];
  collectedErrors: CollectedErrorItem[];
  topCategory: CategoryStat | null;
  topPattern: PatternStat | null;
  topStage: StageStat | null;
}

export function inferMistakePattern(err: DetectedError): string {
  if (err.mistakePattern && err.mistakePattern.trim()) {
    return err.mistakePattern.trim();
  }

  const label = err.stepLabel;
  if (/(부호|괄호|음수|양수|-|\+)/.test(label)) return "부호·괄호 실수";
  if (/(이항|정리|전개|인수분해)/.test(label)) return "이항·식 정리 실수";
  if (/(분수|통분|약분|분모)/.test(label)) return "분수·통분·약분 실수";
  if (/(근호|루트|제곱|지수|거듭)/.test(label)) return "지수·근호 계산 실수";
  if (/(공식|근의|판별|피타|삼각)/.test(label)) return "공식 적용 오류";
  if (/(조건|범위|정의역|단서|누락)/.test(label)) return "문제 조건 누락";
  if (/(단위|표기|기호|변수|문자)/.test(label)) return "표기·단위 실수";

  if (err.category === "논리 오류") return "논리 전개 비약";
  if (err.category === "표기/조건 오류") return "문제 조건 누락";
  return "사칙연산 실수";
}

export function getSolutionStage(box: [number, number, number, number]): SolutionStage {
  const yCenter = ((box[0] ?? 0) + (box[2] ?? 0)) / 2;
  if (yCenter < 350) return "초반 풀이";
  if (yCenter < 700) return "중간 전개";
  return "마무리 단계";
}

export function computeErrorAnalytics(
  submissions: SavedSubmission[]
): ErrorAnalyticsSummary {
  const totalChecked = submissions.length;
  let errorSubmissionsCount = 0;
  let correctSubmissionsCount = 0;

  const collectedErrors: CollectedErrorItem[] = [];
  const categoryMap = new Map<ErrorCategory, number>([
    ["계산 오류", 0],
    ["논리 오류", 0],
    ["표기/조건 오류", 0],
  ]);
  const patternMap = new Map<
    string,
    { count: number; categoryCounts: Map<ErrorCategory, number> }
  >();
  const stageMap = new Map<SolutionStage, number>([
    ["초반 풀이", 0],
    ["중간 전개", 0],
    ["마무리 단계", 0],
  ]);

  for (const sub of submissions) {
    if (sub.result.errors.length > 0) {
      errorSubmissionsCount += 1;
    } else if (sub.result.overallStatus === "correct") {
      correctSubmissionsCount += 1;
    }

    for (const err of sub.result.errors) {
      const pattern = inferMistakePattern(err);
      const stage = getSolutionStage(err.box);

      collectedErrors.push({
        submissionId: sub.id,
        submissionTitle: sub.title,
        createdAt: sub.createdAt,
        error: err,
        pattern,
        stage,
      });

      categoryMap.set(err.category, (categoryMap.get(err.category) ?? 0) + 1);
      stageMap.set(stage, (stageMap.get(stage) ?? 0) + 1);

      const entry = patternMap.get(pattern) ?? {
        count: 0,
        categoryCounts: new Map<ErrorCategory, number>(),
      };
      entry.count += 1;
      entry.categoryCounts.set(
        err.category,
        (entry.categoryCounts.get(err.category) ?? 0) + 1
      );
      patternMap.set(pattern, entry);
    }
  }

  const totalErrors = collectedErrors.length;

  const categoryStats: CategoryStat[] = Array.from(categoryMap.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage: totalErrors > 0 ? Math.round((count / totalErrors) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const patternStats: PatternStat[] = Array.from(patternMap.entries())
    .map(([pattern, info]) => {
      let primaryCategory: ErrorCategory = "계산 오류";
      let maxCatCount = -1;
      for (const [cat, cnt] of info.categoryCounts.entries()) {
        if (cnt > maxCatCount) {
          maxCatCount = cnt;
          primaryCategory = cat;
        }
      }
      return {
        pattern,
        count: info.count,
        percentage:
          totalErrors > 0 ? Math.round((info.count / totalErrors) * 100) : 0,
        primaryCategory,
      };
    })
    .sort((a, b) => b.count - a.count);

  const stageStats: StageStat[] = (
    ["초반 풀이", "중간 전개", "마무리 단계"] as SolutionStage[]
  ).map((stage) => {
    const count = stageMap.get(stage) ?? 0;
    return {
      stage,
      count,
      percentage: totalErrors > 0 ? Math.round((count / totalErrors) * 100) : 0,
    };
  });

  const topCategory =
    categoryStats[0] && categoryStats[0].count > 0 ? categoryStats[0] : null;
  const topPattern =
    patternStats[0] && patternStats[0].count > 0 ? patternStats[0] : null;
  const topStage =
    [...stageStats].sort((a, b) => b.count - a.count)[0]?.count
      ? [...stageStats].sort((a, b) => b.count - a.count)[0]
      : null;

  return {
    totalChecked,
    errorSubmissionsCount,
    correctSubmissionsCount,
    totalErrors,
    errorRatePercent:
      totalChecked > 0
        ? Math.round((errorSubmissionsCount / totalChecked) * 100)
        : 0,
    categoryStats,
    patternStats,
    stageStats,
    collectedErrors,
    topCategory,
    topPattern,
    topStage,
  };
}

const PATTERN_ADVICE_MAP: Record<
  string,
  { headline: string; tips: string[]; checklist: string }
> = {
  "부호·괄호 실수": {
    headline:
      "부호 변환과 괄호 전개에서의 순간적인 실수를 줄이면 정답률이 크게 올라갑니다",
    tips: [
      "마이너스(-)가 괄호 앞에 있을 때는 계산하기 전에 괄호 안 모든 항의 부호 위에 작은 표시를 먼저 해보세요.",
      "암산으로 한 번에 두 단계를 건너뛰지 말고, 부호를 바꾸는 줄과 숫자를 계산하는 줄을 분리해 적으면 실수가 확 줄어듭니다.",
      "방정식 풀이가 끝난 뒤에는 구한 값을 원래 식에 대입해 좌변과 우변의 부호까지 일치하는지 5초만 확인해 보세요.",
    ],
    checklist: "괄호를 풀거나 등호를 넘길 때 부호(+, -)가 모두 맞게 바뀌었는가?",
  },
  "이항·식 정리 실수": {
    headline:
      "항을 옮기고 동류항을 정리하는 과정을 한 줄씩 차분히 적으면 실수를 막을 수 있습니다",
    tips: [
      "등호를 넘어가는 항에는 밑줄을 긋거나 화살표로 표시해 부호 누락이나 중복 계산을 방지해 보세요.",
      "동류항을 묶을 때 같은 차수의 항끼리 서로 다른 모양(밑줄, 물결 등)으로 표시한 뒤 계산하면 빠뜨리는 항이 없어집니다.",
      "식이 길어질수록 한 줄에 하나의 변형만 적는 습관을 들이면 나중에 어느 줄에서 어긋났는지도 금방 찾을 수 있습니다.",
    ],
    checklist: "이항한 항의 부호가 바뀌었고, 모든 동류항이 빠짐없이 정리되었는가?",
  },
  "사칙연산 실수": {
    headline:
      "기본 사칙연산에서 아깝게 틀리는 빈도를 줄이면 실력이 그대로 점수로 이어집니다",
    tips: [
      "곱셈·나눗셈과 덧셈·뺄셈이 섞인 식에서는 계산 순서를 숫자로 작게 매긴 뒤 순서대로 처리해 보세요.",
      "두 자리 수 이상의 곱셈이나 나눗셈은 식 옆 여백에 세로셈을 깔끔하게 적어 암산 부담을 줄이는 것이 좋습니다.",
      "문제를 다 푼 뒤 바로 넘어가지 말고, 중간 계산 중 가장 숫자가 커진 줄만 한 번 더 거꾸로 검산해 보세요.",
    ],
    checklist: "사칙연산 순서가 올바르고, 중간 숫자 계산에 암산 착오가 없었는가?",
  },
  "분수·통분·약분 실수": {
    headline:
      "분모 정리와 약분 과정만 꼼꼼히 짚고 넘어가면 훨씬 안정적으로 풀 수 있습니다",
    tips: [
      "방정식 양변에 최소공배수를 곱할 때 분수 항뿐만 아니라 정수 상수항에도 빠짐없이 곱했는지 확인하세요.",
      "분자 전체에 마이너스가 걸린 분수를 통분할 때는 반드시 분자를 괄호로 묶어 적는 습관을 들이세요.",
      "약분할 때는 덧셈으로 연결된 일부 항만 지우지 말고, 공통인수로 묶인 뒤에만 약분하세요.",
    ],
    checklist: "양변 모든 항에 분모를 곱했고, 분자 앞 부호를 괄호로 보호했는가?",
  },
  "지수·근호 계산 실수": {
    headline:
      "지수와 근호 규칙을 적용하기 전에 밑과 조건을 먼저 확인하면 실수가 줄어듭니다",
    tips: [
      "지수법칙을 쓸 때 곱셈은 지수끼리 더하고 거듭제곱은 지수끼리 곱하는 규칙을 헷갈리지 않게 한 번 더 확인하세요.",
      "근호 밖으로 숫자를 꺼내거나 제곱할 때 음수 여부와 괄호 위치(예: (-2)² vs -2²)를 꼭 구분해 적으세요.",
      "유리화나 근호 덧셈은 반드시 근호 안의 숫자를 가장 작은 형태로 정리한 뒤 진행하세요.",
    ],
    checklist: "괄호의 위치에 따른 거듭제곱 계산과 근호 밖 부호 처리가 정확한가?",
  },
  "공식 적용 오류": {
    headline:
      "공식을 바로 대입하기 전에 계수와 부호 조건을 먼저 확인하면 정확도가 높아집니다",
    tips: [
      "근의 공식이나 곱셈 공식을 쓸 때는 식 옆에 공식의 표준 형태와 a, b, c 값을 먼저 적어두고 대입해 보세요.",
      "공식이 적용될 수 있는 전제 조건(예: 계수가 0이 아닌지, 직각삼각형인지)을 먼저 확인하세요.",
      "공식에 대입한 직후의 첫 줄은 생략하지 말고 괄호를 쳐서 그대로 적어둔 뒤 다음 줄에서 계산하세요.",
    ],
    checklist: "문제 상황에 맞는 공식을 선택했고, 각 문자의 계수를 부호까지 정확히 대입했는가?",
  },
  "문제 조건 누락": {
    headline:
      "문제 속 핵심 조건을 풀기 전에 따로 표시해 두면 불필요한 감점을 막을 수 있습니다",
    tips: [
      "문제를 읽으며 '자연수', '단, x > 0', '서로 다른 두 실근' 같은 제한 조건에 바로 동그라미를 쳐두세요.",
      "식을 세우기 전 구해야 하는 대상이 x인지, 아니면 x를 이용한 다른 식(예: 넓이, 합)인지 끝에 메모해 두세요.",
      "최종 답이 나온 뒤에는 처음 표시해 둔 조건에 어긋나는 값이 섞여 있지 않은지 꼭 걸러내세요.",
    ],
    checklist: "문제의 단서 조건(범위, 정수 조건, 구하는 값)을 최종 답에 모두 반영했는가?",
  },
  "논리 전개 비약": {
    headline:
      "풀이 단계 사이의 근거를 한 줄씩 연결하면 논리 흐름이 훨씬 탄탄해집니다",
    tips: [
      "식에서 다음 식으로 넘어갈 때 '왜 성립하는지'(예: 양변 제곱 시 부호 조건, 나누는 식이 0이 아닌 이유)를 짧게 확인하세요.",
      "경우를 나누어야 하는 문제(절댓값, 미지수 계수 등)에서는 각 경우의 범위를 먼저 써두고 풀이를 시작하세요.",
      "풀이가 막히거나 이상한 값이 나오면 마지막 줄만 보지 말고, 논리 연결이 처음 갈라진 줄부터 다시 점검하세요.",
    ],
    checklist: "각 단계가 앞 단계로부터 조건 빠짐없이 논리적으로 이어지는가?",
  },
  "표기·단위 실수": {
    headline:
      "문자 표기와 단위를 또박또박 구분해 적는 습관만으로도 아까운 실수를 줄일 수 있습니다",
    tips: [
      "비슷하게 생겨 헷갈리기 쉬운 문자(예: 2와 z, 1과 l, x와 ×, +와 t)는 풀이할 때 의식적으로 모양을 구분해 적으세요.",
      "미지수를 새로 정했다면 풀이 맨 위에 'x = ~'라고 한 줄 정의한 뒤 식을 전개하세요.",
      "문장제나 도형 문제에서는 마지막 답을 쓸 때 문제에서 요구한 단위를 다시 확인하세요.",
    ],
    checklist: "손글씨 문자와 숫자, 그리고 최종 답의 단위가 문제 요구와 일치하는가?",
  },
};

export function buildInstantAdvice(
  summary: ErrorAnalyticsSummary
): StudyAdvice | null {
  if (summary.totalErrors === 0) return null;

  const topPatternName = summary.topPattern?.pattern ?? "사칙연산 실수";
  const matched =
    PATTERN_ADVICE_MAP[topPatternName] ?? PATTERN_ADVICE_MAP["사칙연산 실수"];

  const stageNote = summary.topStage
    ? `특히 풀이의 '${summary.topStage.stage}'에서 전체 오류의 ${summary.topStage.percentage}%가 발생했습니다.`
    : "";

  const categoryNote = summary.topCategory
    ? `지금까지 모인 ${summary.totalErrors}곳의 오류 중 '${summary.topCategory.category}'가 ${summary.topCategory.count}건(${summary.topCategory.percentage}%)으로 가장 많고, 세부적으로는 '${topPatternName}'(${summary.topPattern?.count ?? 0}건) 비중이 가장 높습니다.`
    : "";

  return {
    headline: matched.headline,
    diagnosis: `${categoryNote} ${stageNote}`.trim(),
    tips: matched.tips,
    checklist: matched.checklist,
    generatedAt: Date.now(),
    errorCountSnapshot: summary.totalErrors,
  };
}
