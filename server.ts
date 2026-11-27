import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface CheckMathRequestBody {
  imageBase64?: string;
  mimeType?: string;
}

interface RawDetectedError {
  stepLabel: string;
  category: "계산 오류" | "논리 오류" | "표기/조건 오류";
  mistakePattern?: string;
  box_2d: [number, number, number, number];
}

interface RawGeminiResult {
  overallStatus: "correct" | "needs_review" | "unreadable";
  summaryLabel: string;
  errors: RawDetectedError[];
}

interface StudyAdviceRequestBody {
  totalChecked?: number;
  errorSubmissionsCount?: number;
  totalErrors?: number;
  categoryCounts?: Array<{ category: string; count: number }>;
  patternCounts?: Array<{ pattern: string; count: number }>;
  stageCounts?: Array<{ stage: string; count: number }>;
  recentMistakes?: Array<{
    title: string;
    stepLabel: string;
    category: string;
    pattern: string;
  }>;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_GEMINI_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function clampCoord(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1000, Math.round(val)));
}

function normalizeBox(box: number[]): [number, number, number, number] {
  const ymin = clampCoord(box[0] ?? 0);
  const xmin = clampCoord(box[1] ?? 0);
  const ymax = clampCoord(box[2] ?? 0);
  const xmax = clampCoord(box[3] ?? 0);
  return [
    Math.min(ymin, ymax),
    Math.min(xmin, xmax),
    Math.max(ymin + 12, ymax),
    Math.max(xmin + 12, xmax),
  ];
}

function handleGeminiError(res: express.Response, error: unknown, fallbackMsg: string) {
  console.error("Gemini API error:", error);
  const message = error instanceof Error ? error.message : String(error);

  if (message === "MISSING_GEMINI_API_KEY") {
    res.status(500).json({
      error:
        "GEMINI_API_KEY가 설정되어 있지 않습니다. Settings > Secrets 패널에서 API 키를 확인해 주세요.",
    });
    return;
  }

  if (
    message.includes("API_KEY_INVALID") ||
    message.includes("PERMISSION_DENIED") ||
    message.includes("403")
  ) {
    res.status(403).json({
      error:
        "Gemini API 키가 유효하지 않거나 권한이 없습니다. Settings > Secrets 패널에서 키를 확인해 주세요.",
    });
    return;
  }

  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    res.status(429).json({
      error: "요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.",
    });
    return;
  }

  res.status(500).json({ error: fallbackMsg });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.post("/api/check-math", async (req, res) => {
    try {
      const { imageBase64, mimeType } = (req.body ?? {}) as CheckMathRequestBody;

      if (!imageBase64 || typeof imageBase64 !== "string") {
        res.status(400).json({ error: "이미지 데이터가 필요합니다." });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
      const safeMimeType =
        typeof mimeType === "string" && mimeType.startsWith("image/")
          ? mimeType
          : "image/png";

      const ai = getAiClient();

      const systemInstruction = [
        "당신은 수학 수업에서 학생의 풀이 과정을 검토해 틀린 위치만 짚어주는 보조 교사입니다.",
        "반드시 지켜야 할 교육적 원칙:",
        "1. 학생이 스스로 고칠 수 있도록 '왜 틀렸는지', '어떻게 고쳐야 하는지', '정답이 무엇인지'는 절대 설명하지 마세요.",
        "2. 오직 이미지 속에서 계산 실수나 논리적 오류가 발생한 '위치', '유형', 그리고 '통계용 세부 실수 패턴'만 간결하게 표시하세요.",
        "3. stepLabel은 12자 내외의 아주 짧은 위치 표현만 쓰세요 (예: '2번째 줄 계산', '3번째 줄 부호', '4번째 줄 논리 전개', '근호 계산 부분', '이항 과정'). 이유나 정답 수식은 절대 쓰지 마세요.",
        "4. mistakePattern은 통계 집계를 위해 다음 중 가장 알맞은 패턴 하나를 고르세요: '사칙연산 실수', '부호·괄호 실수', '이항·식 정리 실수', '분수·통분·약분 실수', '지수·근호 계산 실수', '공식 적용 오류', '문제 조건 누락', '논리 전개 비약', '표기·단위 실수'.",
        "5. 앞 단계의 실수로 인해 뒤따라 틀린 연쇄 계산은 모두 잡지 말고, 오류가 처음 시작된 지점 또는 독립적으로 잘못된 핵심 지점만 짚어주세요.",
        "6. box_2d는 [ymin, xmin, ymax, xmax] 순서의 0~1000 정규화 좌표로, 오류가 있는 수식이나 줄에 딱 맞게 지정하세요. 밑줄과 체크 표시가 정확한 위치에 그려져야 합니다.",
        "7. 풀이가 모두 맞다면 overallStatus를 'correct', errors를 빈 배열([])로 반환하세요.",
        "8. 이미지가 수학 풀이가 아니거나 글씨를 전혀 알아볼 수 없다면 overallStatus를 'unreadable', errors를 빈 배열([])로 반환하세요.",
      ].join("\n");

      const prompt =
        "첨부된 수학 풀이 이미지를 위에서 아래로 한 줄씩 검산하고 논리 과정을 확인하세요. 틀린 부분이 있다면 그 위치(box_2d: [ymin, xmin, ymax, xmax], 0~1000 기준), 짧은 위치 라벨, 오류 유형, 통계용 실수 패턴만 JSON으로 반환하세요. 왜 틀렸는지 설명하거나 정답을 알려주지 마세요.";

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMimeType,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.HIGH,
          },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallStatus: {
                type: Type.STRING,
                enum: ["correct", "needs_review", "unreadable"],
                description:
                  "풀이에 오류가 있으면 needs_review, 모두 맞으면 correct, 판독 불가면 unreadable",
              },
              summaryLabel: {
                type: Type.STRING,
                description:
                  "이유 설명 없이 상태만 요약하는 짧은 한국어 한 문장 (예: '2곳의 풀이 과정에서 확인이 필요합니다.' 또는 '오류 없이 올바른 풀이입니다.')",
              },
              errors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepLabel: {
                      type: Type.STRING,
                      description:
                        "오류 위치만 간단히 가리키는 짧은 라벨 (이유/정답 금지, 예: '2번째 줄 계산')",
                    },
                    category: {
                      type: Type.STRING,
                      enum: ["계산 오류", "논리 오류", "표기/조건 오류"],
                      description: "오류 유형 분류",
                    },
                    mistakePattern: {
                      type: Type.STRING,
                      enum: [
                        "사칙연산 실수",
                        "부호·괄호 실수",
                        "이항·식 정리 실수",
                        "분수·통분·약분 실수",
                        "지수·근호 계산 실수",
                        "공식 적용 오류",
                        "문제 조건 누락",
                        "논리 전개 비약",
                        "표기·단위 실수",
                      ],
                      description: "오류 통계 집계용 세부 실수 패턴",
                    },
                    box_2d: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                      description:
                        "오류가 발생한 식/부분의 [ymin, xmin, ymax, xmax] 좌표 (0~1000 정수)",
                    },
                  },
                  required: ["stepLabel", "category", "mistakePattern", "box_2d"],
                },
              },
            },
            required: ["overallStatus", "summaryLabel", "errors"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({
          error: "AI로부터 유효한 응답을 받지 못했습니다. 다시 시도해 주세요.",
        });
        return;
      }

      const parsed = JSON.parse(rawText) as RawGeminiResult;
      const rawErrors = Array.isArray(parsed.errors) ? parsed.errors : [];

      const errors = rawErrors.map((err, idx) => ({
        id: `err-${idx + 1}`,
        stepLabel: (err.stepLabel || `${idx + 1}번 확인 위치`).slice(0, 32),
        category: err.category || "계산 오류",
        mistakePattern: err.mistakePattern || undefined,
        box: normalizeBox(err.box_2d || [0, 0, 100, 100]),
      }));

      const hasErrors =
        parsed.overallStatus === "needs_review" || errors.length > 0;

      const overallStatus =
        parsed.overallStatus === "unreadable"
          ? "unreadable"
          : hasErrors
            ? "needs_review"
            : "correct";

      const summaryLabel =
        parsed.summaryLabel ||
        (overallStatus === "correct"
          ? "틀린 곳 없이 올바른 풀이입니다."
          : overallStatus === "unreadable"
            ? "이미지의 수식이나 풀이를 판독하기 어렵습니다."
            : `${errors.length}곳에서 확인이 필요합니다.`);

      res.json({
        hasErrors,
        overallStatus,
        summaryLabel,
        errors,
      });
    } catch (error) {
      handleGeminiError(
        res,
        error,
        "풀이 확인 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    }
  });

  app.post("/api/study-advice", async (req, res) => {
    try {
      const body = (req.body ?? {}) as StudyAdviceRequestBody;
      const totalErrors = Number(body.totalErrors) || 0;

      if (totalErrors <= 0) {
        res.status(400).json({
          error: "분석할 오류 기록이 아직 없습니다.",
        });
        return;
      }

      const ai = getAiClient();

      const systemInstruction = [
        "당신은 학생의 수학 풀이 오답 통계를 바탕으로 따뜻하고 실질적인 학습 조언을 해주는 수학 선생님입니다.",
        "제공된 오답 통계를 분석해 학생이 어떤 계산 실수나 논리 실수를 자주 하는지 짚어주고, 그 습관을 어떻게 고치면 더 잘 풀 수 있을지 구체적이고 실천 가능한 조언을 작성하세요.",
        "특정 문제의 정답을 풀거나 비난하지 말고, 풀이 습관과 검산 전략 중심으로 친근하고 명확한 한국어로 답하세요.",
      ].join("\n");

      const statsPrompt = [
        `지금까지 확인한 전체 풀이 수: ${body.totalChecked ?? 0}건`,
        `오류가 발견된 풀이 수: ${body.errorSubmissionsCount ?? 0}건`,
        `누적 오류 지점 총합: ${totalErrors}곳`,
        `오류 유형별 빈도: ${JSON.stringify(body.categoryCounts ?? [])}`,
        `세부 실수 패턴 빈도: ${JSON.stringify(body.patternCounts ?? [])}`,
        `풀이 단계별 발생 위치: ${JSON.stringify(body.stageCounts ?? [])}`,
        `최근 오류 기록: ${JSON.stringify((body.recentMistakes ?? []).slice(0, 12))}`,
        "위 실제 통계를 근거로 '이런 계산/논리 실수를 많이 하니, 이런 습관을 고치면 더 잘 풀 수 있다'는 맞춤형 학습 조언을 JSON으로 작성해 주세요.",
      ].join("\n");

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: statsPrompt,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description:
                  "가장 도드라진 실수 경향을 한 줄로 요약한 조언 제목 (예: '부호·이항 과정에서의 순간적인 실수를 줄이면 정답률이 크게 올라갑니다')",
              },
              diagnosis: {
                type: Type.STRING,
                description:
                  "통계 수치를 언급하며 어떤 유형과 단계에서 실수가 잦은지 2~3문장으로 설명",
              },
              tips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  "실수를 줄이고 더 잘 풀기 위한 구체적인 풀이 습관 개선 팁 3가지 (각 1~2문장)",
              },
              checklist: {
                type: Type.STRING,
                description:
                  "다음 문제를 풀 때 마지막에 스스로 점검할 한 줄 검산 체크리스트",
              },
            },
            required: ["headline", "diagnosis", "tips", "checklist"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({
          error: "학습 조언을 생성하지 못했습니다. 다시 시도해 주세요.",
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        headline: string;
        diagnosis: string;
        tips: string[];
        checklist: string;
      };

      res.json({
        headline: parsed.headline,
        diagnosis: parsed.diagnosis,
        tips: Array.isArray(parsed.tips) ? parsed.tips.slice(0, 4) : [],
        checklist: parsed.checklist,
        generatedAt: Date.now(),
        errorCountSnapshot: totalErrors,
      });
    } catch (error) {
      handleGeminiError(
        res,
        error,
        "학습 조언 생성 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build files not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
