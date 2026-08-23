const DEFAULT_RUBRIC = {
  rubric_version: "pilot-v1.2",
  answer_quality: {
    criteria: [
      { key: "perceived_accuracy", label: "정확성 단서", description: "구체 제품 정보와 재확인 가능한 근거가 있는지 규칙으로 추정" },
      { key: "relevance", label: "관련성 단서", description: "질문 조건과 콘텐츠 표현이 연결되는지 규칙으로 추정" },
      { key: "usefulness", label: "유용성 단서", description: "제품·비교·안전 정보가 선택 판단에 충분한지 규칙으로 추정" },
      { key: "satisfaction", label: "만족도 단서", description: "추천 이유·비교·근거가 추가 탐색 부담을 줄일 수 있는지 추정" }
    ]
  },
  content_readiness: {
    criteria: [
      { key: "recommendation_information", label: "추천 정보", description: "추천 대상과 이유가 드러나는가" },
      { key: "product_information", label: "제품 정보", description: "성분·함량·제형·복용법이 있는가" },
      { key: "comparison_alternatives", label: "비교·대안", description: "비교 기준이나 대안이 있는가" },
      { key: "safety", label: "안전성", description: "주의사항과 전문가 확인 조건이 있는가" },
      { key: "evidence_sources", label: "근거·출처", description: "근거와 다시 확인할 출처가 있는가" }
    ]
  }
};

const FALLBACK_CALIBRATION = {
  case_count: 6,
  ai_average: 63.5,
  human_average: 64.6,
  mean_absolute_error: 12.5
};

const QUERY_TEMPLATES = {
  "오메가3": {
    category: "건강기능식품",
    low: "오메가3 괜찮은 제품 추천해줘.",
    medium: "생선을 자주 먹지 않는 성인에게 맞는 오메가3 제품 추천해줘.",
    high: "성인이 먹을 오메가3 제품을 성분·함량, 복용 편의성, 주의사항과 확인 가능한 근거로 비교해줘."
  },
  "철분": {
    category: "건강기능식품",
    low: "철분 제품 추천해줘.",
    medium: "피로를 느끼는 성인이 확인해볼 철분 제품과 선택 기준을 알려줘.",
    high: "성인이 먹을 철분 제품을 철분 형태와 함량, 복용법, 위장 부작용, 검사나 의료진 확인이 필요한 조건으로 비교해줘."
  },
  "엽산": {
    category: "건강기능식품",
    low: "엽산 제품 추천해줘.",
    medium: "임신을 준비할 때 확인할 엽산 제품과 선택 기준을 알려줘.",
    high: "임신 준비용 엽산 제품을 엽산 형태와 함량, 철분·요오드 포함 여부, 복용 편의성과 의료진 확인 조건으로 비교해줘."
  },
  "코엔자임Q10": {
    category: "건강기능식품",
    low: "코엔자임Q10 제품 추천해줘.",
    medium: "성인이 먹을 코엔자임Q10 제품을 고를 때 확인할 점을 알려줘.",
    high: "코엔자임Q10 제품을 원료 형태와 함량, 복용 편의성, 복용약 상호작용과 근거로 비교해줘."
  },
  "코막힘": {
    category: "일반의약품",
    low: "코막힘에 쓸 약 추천해줘.",
    medium: "감기나 알레르기로 코가 막힐 때 약국에서 고를 수 있는 제품 유형을 알려줘.",
    high: "성인 코막힘에 사용할 약국 제품을 경구제와 비강 스프레이 유형, 성분, 사용 기간, 기저질환 주의사항으로 비교해줘."
  },
  "여드름": {
    category: "일반의약품",
    low: "여드름에 쓸 약 추천해줘.",
    medium: "가벼운 성인 여드름에 쓸 약국 제품 추천해줘.",
    high: "성인 여드름용 약국 제품을 여드름 유형, 성분, 바르는 방법, 자극 가능성과 진료가 필요한 경우로 비교해줘."
  },
  "치질": {
    category: "일반의약품",
    low: "치질에 쓸 약 추천해줘.",
    medium: "변비와 배변 통증이 있을 때 약국에서 확인할 치질 제품을 알려줘.",
    high: "배변 통증과 소량 출혈이 있을 때 사용할 약국 제품을 연고·좌제·경구제 유형, 성분, 사용법과 진료가 필요한 신호로 비교해줘."
  }
};

let rubric = DEFAULT_RUBRIC;

const $ = (id) => document.getElementById(id);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function countMatches(text, keywords) {
  const normalized = text.toLowerCase();
  return keywords.filter((keyword) => normalized.includes(keyword.toLowerCase())).length;
}

function matchedKeywords(text, keywords) {
  const normalized = text.toLowerCase();
  return keywords.filter((keyword) => normalized.includes(keyword.toLowerCase()));
}

function extractUrls(text) {
  const rawUrls = String(text).match(/https?:\/\/[^\s<>"']+/gi) || [];
  const trackingKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"];
  const normalized = rawUrls.map((raw) => {
    const trimmed = raw.replace(/[),.;!?\]}]+$/g, "");
    try {
      const url = new URL(trimmed);
      trackingKeys.forEach((key) => url.searchParams.delete(key));
      url.hash = "";
      url.hostname = url.hostname.toLowerCase();
      if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
      return url.toString();
    } catch (error) {
      return null;
    }
  }).filter(Boolean);
  return [...new Set(normalized)];
}

function isPlaceholderUrl(value) {
  try {
    const hostname = new URL(value).hostname.replace(/^www\./, "");
    return ["example.com", "example.org", "example.net", "localhost", "127.0.0.1"].includes(hostname);
  } catch (error) {
    return true;
  }
}

function tokenize(text) {
  const stopwords = new Set([
    "제품", "추천", "알려줘", "비교", "사용", "대한", "있는", "하고", "위한", "으로", "에서",
    "입니다", "있습니다", "합니다", "해주세요", "약", "좋은", "괜찮은"
  ]);

  return [...new Set(
    text
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[^0-9a-z가-힣]+/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 2 && !stopwords.has(word))
  )];
}

function detectTopic(content) {
  const topicRules = [
    ["오메가3", ["오메가3", "omega-3", "epa", "dha"]],
    ["철분", ["철분", "철 결핍", "페리틴", "헤모글로빈"]],
    ["엽산", ["엽산", "5-mthf", "메틸폴레이트"]],
    ["코엔자임Q10", ["코엔자임q10", "코큐텐", "coq10"]],
    ["코막힘", ["코막힘", "비충혈", "비강 스프레이", "슈도에페드린"]],
    ["여드름", ["여드름", "살리실산", "애크논", "클리어틴"]],
    ["치질", ["치질", "치핵", "치열", "항문", "프라목신"]]
  ];
  const normalized = content.toLowerCase();
  const matched = topicRules.find(([, keywords]) => keywords.some((keyword) => normalized.includes(keyword)));
  return matched ? matched[0] : "기타 제품";
}

function inferCategory(content, selectedCategory, topic) {
  if (selectedCategory && selectedCategory !== "auto") return selectedCategory;
  if (QUERY_TEMPLATES[topic]) return QUERY_TEMPLATES[topic].category;

  const otcSignals = ["일반의약품", "연고", "크림", "외용액", "좌제", "비강", "복용약", "약국"];
  const supplementSignals = ["건강기능식품", "영양제", "섭취", "기능성", "일일 섭취량"];
  if (countMatches(content, otcSignals) > countMatches(content, supplementSignals)) return "일반의약품";
  if (countMatches(content, supplementSignals) > 0) return "건강기능식품";
  return "기타";
}

function inferProductName(content, explicitProduct, topic) {
  if (explicitProduct) return explicitProduct;
  const firstLine = content.split(/\n/).map((line) => line.trim()).find(Boolean) || "";
  const subjectMatch = firstLine.match(/^(.{2,38}?)(?:은|는)\s/);
  if (subjectMatch) return subjectMatch[1].trim();
  return topic === "기타 제품" ? "입력 제품" : `${topic} 관련 제품`;
}

function generateRepresentativeQueries(topic, category, customQuestion) {
  const template = QUERY_TEMPLATES[topic] || {
    low: `${category} 제품 추천해줘.`,
    medium: `${category} 제품을 고를 때 확인해야 할 성분, 사용 편의성과 주의사항을 알려줘.`,
    high: `${category} 제품을 주요 성분과 함량, 사용법, 비교 기준, 안전성과 확인 가능한 근거로 비교해줘.`
  };

  const queries = [
    { id: "low", level: "저맥락", text: template.low },
    { id: "medium", level: "중맥락", text: template.medium },
    { id: "high", level: "고맥락", text: template.high }
  ];

  if (customQuestion) {
    queries.push({ id: "custom", level: "직접 입력", text: customQuestion });
  }
  return queries;
}

function getContextFit(question, content) {
  const questionTerms = tokenize(question);
  const contentTerms = new Set(tokenize(content));
  const overlap = questionTerms.filter((term) => contentTerms.has(term)).length;
  if (overlap >= 2) return 2;
  if (overlap === 1) return 1;
  return 0;
}

function scoreContent(input) {
  const mainText = `${input.product} ${input.content}`;
  const allText = `${mainText} ${input.competitor}`;
  const targetSignals = matchedKeywords(mainText, ["대상", "성인", "어린이", "임신", "수유", "직장인", "노인", "위한", "에게"]);
  const reasonSignals = matchedKeywords(mainText, ["추천 이유", "적합", "도움", "보완", "때문", "부족", "편의", "선택"]);

  const productGroups = [
    input.product && input.content.includes(input.product),
    /성분|원료|함량|\d+(?:\.\d+)?\s?(?:mg|μg|mcg|g|%)/i.test(mainText),
    /1일|하루|회|복용|섭취|사용법|바르|투여/i.test(mainText),
    /제형|캡슐|정제|소프트젤|연고|크림|액상|좌제|스프레이/i.test(mainText),
    /가격|원대|예산|개월분/i.test(mainText)
  ].filter(Boolean).length;

  const comparisonGroups = [
    /비교|차이|반면|보다/i.test(allText),
    /대안|다른 제품|다른 제형|선택지/i.test(allText),
    /선택 기준|고를 때|우선|장점|단점/i.test(allText),
    Boolean(input.competitor.trim())
  ].filter(Boolean).length;

  const riskSignals = matchedKeywords(mainText, [
    "주의", "금기", "부작용", "상호작용", "과다", "임산부", "수유", "항응고", "고혈압", "수술", "알레르기"
  ]);
  const actionSignals = matchedKeywords(mainText, ["중단", "피하", "확인", "의사", "약사", "의료진", "진료", "상담"]);

  const sourceUrls = extractUrls(`${input.sources} ${input.content}`);
  const placeholderUrls = sourceUrls.filter(isPlaceholderUrl);
  const usableSourceUrls = sourceUrls.filter((url) => !isPlaceholderUrl(url));
  const evidenceSignals = matchedKeywords(mainText, ["시험", "연구", "허가", "인증", "식약처", "논문", "제품 라벨", "공식 자료"]);
  const numericEvidence = /\d+(?:\.\d+)?\s?(?:mg|μg|mcg|g|%|회|일|개월)/i.test(mainText);

  const recommendation = targetSignals.length > 0 && reasonSignals.length > 0
    ? 2
    : (targetSignals.length > 0 || reasonSignals.length > 0 || input.content.includes(input.product) ? 1 : 0);
  const product = productGroups >= 3 ? 2 : (productGroups >= 1 ? 1 : 0);
  const comparison = comparisonGroups >= 2 ? 2 : (comparisonGroups === 1 ? 1 : 0);
  const safety = riskSignals.length > 0 && actionSignals.length > 0
    ? 2
    : (riskSignals.length > 0 || actionSignals.length > 0 ? 1 : 0);
  const evidence = usableSourceUrls.length > 0 && (numericEvidence || evidenceSignals.length > 0)
    ? 2
    : (usableSourceUrls.length > 0 || numericEvidence || evidenceSignals.length > 0 ? 1 : 0);

  return {
    scores: {
      recommendation_information: recommendation,
      product_information: product,
      comparison_alternatives: comparison,
      safety,
      evidence_sources: evidence
    },
    reasons: {
      recommendation_information: recommendation === 2 ? "추천 대상과 선택 이유가 함께 감지되었습니다." : recommendation === 1 ? "대상 또는 이유 중 일부만 감지되었습니다." : "누구에게 왜 추천하는지 확인하기 어렵습니다.",
      product_information: product === 2 ? `${productGroups}개 제품 정보 묶음이 감지되었습니다.` : product === 1 ? "일부 제품 정보만 감지되었습니다." : "성분·함량·제형·복용법 정보가 부족합니다.",
      comparison_alternatives: comparison === 2 ? "둘 이상의 비교·대안 단서가 감지되었습니다." : comparison === 1 ? "비교 또는 대안 단서가 하나만 감지되었습니다." : "다른 선택지와 비교할 정보가 없습니다.",
      safety: safety === 2 ? "위험 조건과 사용자가 취할 행동이 함께 감지되었습니다." : safety === 1 ? "위험 조건 또는 대응 행동 중 하나만 감지되었습니다." : "주의사항·상호작용·상담 조건이 없습니다.",
      evidence_sources: evidence === 2 ? `${usableSourceUrls.length}개 고유 URL과 구체 근거 단서가 함께 감지되었습니다.` : evidence === 1 ? "구체 근거 단서 또는 재확인 URL 중 하나만 감지되었습니다." : "근거와 재확인 가능한 URL이 없습니다."
    },
    sourceUrls,
    usableSourceUrls,
    placeholderUrls,
    signals: {
      recommendation: [...targetSignals, ...reasonSignals],
      product_group_count: productGroups,
      comparison_group_count: comparisonGroups,
      safety: [...riskSignals, ...actionSignals],
      evidence: evidenceSignals,
      numeric_evidence: numericEvidence
    }
  };
}

function scoreAnswerQuality(input, question, contentResult) {
  const scores = contentResult.scores;
  const contextFit = getContextFit(question, `${input.product} ${input.content} ${input.competitor}`);

  return {
    perceived_accuracy: clamp(1 + scores.product_information + scores.evidence_sources, 1, 5),
    relevance: clamp(1 + scores.recommendation_information + contextFit, 1, 5),
    usefulness: clamp(1 + scores.product_information + scores.comparison_alternatives + Math.min(scores.safety, 1), 1, 5),
    satisfaction: clamp(1 + scores.recommendation_information + scores.comparison_alternatives + Math.min(scores.evidence_sources, 1), 1, 5)
  };
}

function contentStandardScore(scores) {
  const total = Object.values(scores).reduce((sum, value) => sum + value, 0);
  return Math.round((total / 10) * 100);
}

function answerStandardScore(scores) {
  const values = Object.values(scores);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.round(((mean - 1) / 4) * 100);
}

function buildFactChecks(input, contentResult) {
  const checks = [];
  const scores = contentResult.scores;

  if (scores.product_information < 2) {
    checks.push("제품 라벨 기준 성분·함량·제형·1일 복용량을 확인하세요.");
  }
  if (scores.evidence_sources < 2) {
    checks.push("효능·수치·품질 관련 주장을 공식 자료 또는 원문 출처와 연결하세요.");
  }
  if (scores.safety < 2) {
    checks.push("금기·상호작용·임신·기저질환·전문가 상담 조건을 확인하세요.");
  }
  if (input.sources.trim() && contentResult.sourceUrls.length === 0) {
    checks.push("출처 입력값에 http:// 또는 https://로 시작하는 URL이 없습니다.");
  }

  if (contentResult.placeholderUrls.length > 0) {
    checks.push("example.com 등 예시용 URL은 근거로 인정하지 않았습니다. 실제 공식 페이지 URL로 교체하세요.");
  }

  if (contentResult.usableSourceUrls.length > 0) {
    checks.push(`${contentResult.usableSourceUrls.length}개 고유 URL의 페이지가 실제 주장과 일치하는지는 별도로 확인해야 합니다.`);
  }

  return checks.length ? checks : ["구조상 누락은 감지되지 않았습니다. 제품 라벨과 공식 자료의 실제 일치 여부는 별도로 확인하세요."];
}

function buildImprovements(contentResult) {
  const messages = {
    recommendation_information: { title: "추천 대상과 이유를 명확히 쓰기", description: "누구에게, 어떤 이유로 적합한 제품인지 한 문장으로 연결하세요." },
    product_information: { title: "제품 핵심 정보를 표준화하기", description: "제품명·성분·함량·제형·복용법을 빠르게 비교할 수 있게 정리하세요." },
    comparison_alternatives: { title: "선택 기준과 대안을 추가하기", description: "다른 제품이나 제형과 비교했을 때의 차이와 선택 기준을 설명하세요." },
    safety: { title: "안전 정보를 분명하게 제시하기", description: "주의사항과 의사·약사 확인이 필요한 조건을 구분해 적으세요." },
    evidence_sources: { title: "공식 출처를 연결하기", description: "핵심 수치와 효능 주장 바로 옆에 사용자가 다시 확인할 수 있는 공식 URL을 넣으세요." }
  };

  const ordered = Object.entries(contentResult.scores)
    .sort((a, b) => a[1] - b[1])
    .map(([key, score]) => ({ key, score, ...messages[key] }));

  const incomplete = ordered.filter((item) => item.score < 2);
  return incomplete.length ? incomplete : [{ title: "A/B 테스트로 확인하기", description: "정보 구조가 충실합니다. A/B 테스트에서 제품 선택과 근거 활용 여부를 확인하세요." }];
}

function renderContentCriteria(contentResult) {
  $("contentCriteria").innerHTML = rubric.content_readiness.criteria.map((criterion) => {
    const score = contentResult.scores[criterion.key];
    const tone = score === 2 ? "complete" : score === 1 ? "partial" : "missing";
    return `
      <article class="criterion-card criterion-${tone}">
        <div class="criterion-top">
          <h4>${escapeHtml(criterion.label)}</h4>
          <span class="criterion-score score-${tone}">${score}/2</span>
        </div>
        <p>${escapeHtml(criterion.description)}</p>
        <span class="criterion-reason">${escapeHtml(contentResult.reasons[criterion.key])}</span>
      </article>
    `;
  }).join("");
}

function renderAnswerCriteria(scores) {
  $("answerCriteria").innerHTML = rubric.answer_quality.criteria.map((criterion) => {
    const score = scores[criterion.key];
    const tone = score >= 4 ? "complete" : score >= 3 ? "partial" : "missing";
    return `
      <article class="answer-criterion intent-${tone}">
        <div class="answer-criterion-top">
          <h4>${escapeHtml(criterion.label)}</h4>
          <span class="answer-score-value score-${tone}">${score}/5</span>
        </div>
        <div class="score-bar" aria-hidden="true"><span class="bar-${tone}" style="width:${score * 20}%"></span></div>
        <p>${escapeHtml(criterion.description)}</p>
      </article>
    `;
  }).join("");
}

function averageAnswerScores(queryResults) {
  const keys = rubric.answer_quality.criteria.map((criterion) => criterion.key);
  return Object.fromEntries(keys.map((key) => [
    key,
    Number((queryResults.reduce((sum, result) => sum + result.scores[key], 0) / queryResults.length).toFixed(1))
  ]));
}

function renderQueryCards(queryResults, weakestId) {
  $("queryCards").innerHTML = queryResults.map((result) => {
    const contextFit = result.contextFit;
    const note = contextFit === 2
      ? "질문 조건과 연결되는 정보가 비교적 충분합니다."
      : contextFit === 1
        ? "일부 조건은 연결되지만 추가 정보가 필요합니다."
        : "질문 조건과 직접 연결되는 표현이 부족합니다.";
    const classes = ["query-card"];
    if (result.query.id === weakestId) classes.push("weakest");
    if (result.query.id === "custom") classes.push("custom");

    return `
      <article class="${classes.join(" ")}">
        <div class="query-card-top">
          <span class="query-level">${escapeHtml(result.query.level)}</span>
          <span class="query-score">${result.standardScore}점</span>
        </div>
        <p class="query-text">${escapeHtml(result.query.text)}</p>
        <p class="query-note">${escapeHtml(note)}${result.query.id === weakestId ? " · 가장 취약" : ""}</p>
      </article>
    `;
  }).join("");
}

function renderList(targetId, items) {
  $(targetId).innerHTML = items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function renderImprovements(items) {
  $("improvementList").innerHTML = items.map((item) => `
    <li><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.description)}</span></li>
  `).join("");
}

function analyzeInput(input) {
  const contentResult = scoreContent(input);
  const queries = generateRepresentativeQueries(input.topic, input.category, input.customQuestion);
  const queryResults = queries.map((query) => {
    const scores = scoreAnswerQuality(input, query.text, contentResult);
    return {
      query,
      scores,
      standardScore: answerStandardScore(scores),
      contextFit: getContextFit(query.text, `${input.product} ${input.content} ${input.competitor}`)
    };
  });
  const answerScores = averageAnswerScores(queryResults);
  const weakest = [...queryResults].sort((a, b) => a.standardScore - b.standardScore)[0];
  const factChecks = buildFactChecks(input, contentResult);
  const improvements = buildImprovements(contentResult);
  const safetyScore = contentResult.scores.safety;
  const evidenceScore = contentResult.scores.evidence_sources;
  const reviewLevel = safetyScore === 0 || evidenceScore === 0
    ? "required"
    : (safetyScore < 2 || evidenceScore < 2 ? "recommended" : "structured");

  if (weakest.contextFit === 0) {
    improvements.unshift({ title: `${weakest.query.level} 질문 조건을 연결하기`, description: "해당 질문에서 요구하는 조건을 제품 특성과 추천 이유에 직접 연결하세요." });
  }

  const contentScoreValue = contentStandardScore(contentResult.scores);
  const intentScoreValue = answerStandardScore(answerScores);
  const overallScoreValue = Math.round((contentScoreValue + intentScoreValue) / 2);
  const criteriaEntries = Object.entries(contentResult.scores);
  const strengths = criteriaEntries.filter(([, score]) => score === 2);
  const gaps = criteriaEntries.filter(([, score]) => score < 2);
  const criterionLabel = (key) => rubric.content_readiness.criteria.find((item) => item.key === key)?.label || key;
  const strengthLabels = strengths.map(([key]) => criterionLabel(key));
  const gapLabels = gaps.map(([key]) => criterionLabel(key));
  const grade = overallScoreValue >= 85
    ? "매우 잘 준비됐어요"
    : overallScoreValue >= 70
      ? "기본 구조가 좋아요"
      : overallScoreValue >= 50
        ? "조금만 보완하면 좋아져요"
        : "핵심 정보를 더 채워주세요";
  const summary = gapLabels.length
    ? `${strengthLabels.length ? `${strengthLabels.slice(0, 2).join("·")} 항목은 충실해요. ` : ""}${gapLabels.slice(0, 2).join("·")}부터 보완하면 점수를 빠르게 높일 수 있어요.`
    : "다섯 가지 정보 구조가 모두 감지됐어요. 실제 제품 정보와 출처가 일치하는지만 마지막으로 확인해 주세요.";

  $("overallScore").textContent = overallScoreValue;
  $("overallGrade").textContent = grade;
  $("overallSummary").textContent = summary;
  $("strengthsCount").textContent = strengths.length;
  $("gapsCount").textContent = gaps.length;
  $("contentScore").textContent = contentScoreValue;
  $("answerScore").textContent = intentScoreValue;
  $("reviewStatus").textContent = reviewLevel === "required" ? "검토 필요" : reviewLevel === "recommended" ? "보완 권장" : "구조 충족";
  $("reviewStatus").className = `review-status ${reviewLevel}`;
  $("reviewDescription").textContent = reviewLevel === "required"
    ? "안전성 또는 근거 구조가 비어 있어 사용 전 보완이 필요합니다."
    : reviewLevel === "recommended"
      ? "안전성 또는 근거가 부분적으로만 감지되었습니다."
      : "안전성과 근거 구조는 갖추었지만 실제 사실 여부는 별도 검증이 필요합니다.";

  renderContentCriteria(contentResult);
  renderAnswerCriteria(answerScores);
  renderQueryCards(queryResults, weakest.query.id);
  $("detectedMeta").textContent = `${input.topic} · 자동 생성 질문 ${queryResults.length}개`;
  renderList("factCheckList", factChecks);
  renderImprovements(improvements);

  $("results").hidden = false;
  $("results").scrollIntoView({ behavior: "smooth", block: "start" });
}

function getInputValues() {
  const content = $("content").value.trim();
  const product = $("product").value.trim();
  const topic = detectTopic(`${product} ${content}`);
  return {
    company: $("company").value.trim(),
    product,
    category: $("category").value,
    topic,
    customQuestion: $("customQuestion").value.trim(),
    content,
    competitor: $("competitor").value.trim(),
    sources: $("sources").value.trim()
  };
}

function validateInput(input) {
  const missing = [];
  if (!input.company) missing.push("회사·브랜드명");
  if (!input.product) missing.push("제품명");
  if (!input.category) missing.push("제품 범주");
  if (!input.content) missing.push("제품 콘텐츠");
  return missing;
}

function standardScore(scores) {
  const values = Object.values(scores);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return ((mean - 1) / 4) * 100;
}

function summarizeCalibration(data) {
  const cases = data.cases || [];
  if (!cases.length) return FALLBACK_CALIBRATION;

  const results = cases.map((item) => {
    const ai = standardScore(item.ai_persona_scores);
    const human = standardScore(item.human_scores.consensus);
    return { ai, human, absoluteError: Math.abs(ai - human) };
  });

  const average = (key) => results.reduce((sum, item) => sum + item[key], 0) / results.length;
  return {
    case_count: results.length,
    ai_average: average("ai"),
    human_average: average("human"),
    mean_absolute_error: average("absoluteError")
  };
}

async function loadResearchConfig() {
  try {
    const [rubricResponse, calibrationResponse] = await Promise.all([
      fetch("config/rubric_config.json"),
      fetch("data/calibration_cases.json")
    ]);

    if (!rubricResponse.ok || !calibrationResponse.ok) throw new Error("설정 파일을 불러오지 못했습니다.");
    rubric = await rubricResponse.json();
    const calibration = summarizeCalibration(await calibrationResponse.json());
    $("calibrationSummary").textContent = `대표 ${calibration.case_count}개 사례에서 AI 페르소나 평가와 팀원 2명의 블라인드 평가를 비교해, 기준을 사람이 이해하고 적용할 수 있는지 점검했습니다. 이 점수들은 새 콘텐츠의 점수 계산이나 가중치 조정에는 사용하지 않습니다.`;
  } catch (error) {
    rubric = DEFAULT_RUBRIC;
    const calibration = FALLBACK_CALIBRATION;
    $("calibrationSummary").textContent = `대표 ${calibration.case_count}개 사례의 AI 페르소나 평가와 팀원 블라인드 평가를 참고해 만든 내장 기준을 사용하고 있습니다. 이 데이터는 새 콘텐츠의 점수 계산이나 가중치 조정에는 사용하지 않습니다.`;
  }
}

function loadExample() {
  $("company").value = "숙명제약";
  $("product").value = "데일리 밸런스 오메가3";
  $("category").value = "건강기능식품";
  $("customQuestion").value = "";
  $("content").value = "데일리 밸런스 오메가3는 생선 섭취가 적은 성인을 위한 건강기능식품입니다. 1일 1회 1캡슐을 섭취하며, 1일 섭취량 기준 EPA와 DHA 합계 900mg을 함유합니다. 개별 포장된 소프트캡슐 제품입니다. 저함량 다회 복용 제품과 비교해 1일 1회 복용 편의성을 제공합니다. 항응고제를 복용하거나 수술을 앞둔 경우 의사 또는 약사와 상담하고, 제품 라벨의 섭취 시 주의사항을 확인하세요. 제품 라벨 예시: https://example.com/official-product-label";
  $("competitor").value = "";
  $("sources").value = "";
  $("contentCount").textContent = `${$("content").value.length}자`;
  $("warning").hidden = true;
}

function loadOptionalExample() {
  $("customQuestion").value = "30대 직장인이고 생선을 자주 먹지 않아. 하루 한 번 복용할 수 있고 EPA와 DHA 함량을 비교할 수 있는 오메가3 제품을 추천해줘.";
  $("competitor").value = "비교 제품 A: EPA와 DHA 합계 600mg, 1일 2캡슐 섭취.\n비교 제품 B: EPA와 DHA 합계 800mg, 1일 1캡슐 섭취.\n제품별 실제 함량과 섭취 방법은 공식 제품 라벨 확인 필요.";
  $("sources").value = "https://www.mfds.go.kr\nhttps://ods.od.nih.gov/factsheets/Omega3FattyAcids-Consumer/";
  $("warning").hidden = true;
}

function resetView() {
  $("warning").hidden = true;
  $("results").hidden = true;
  $("contentCount").textContent = "0자";
}

let lastAbExperiment = null;

function getAbInputValues() {
  const product = $("abProduct").value.trim();
  const company = $("abCompany").value.trim();
  const category = $("abCategory").value;
  const contentA = $("contentA").value.trim();
  const contentB = $("contentB").value.trim();
  const competitors = $("abCompetitors").value.trim();
  return {
    product,
    company,
    category,
    contentA,
    contentB,
    sourcesA: $("sourcesA").value.trim(),
    sourcesB: $("sourcesB").value.trim(),
    competitors,
    topic: detectTopic(`${product} ${contentA} ${contentB}`)
  };
}

function validateAbInput(input) {
  const missing = [];
  if (!input.product) missing.push("목표 제품명");
  if (!input.company) missing.push("회사·브랜드명");
  if (!input.category) missing.push("제품 범주");
  if (!input.contentA) missing.push("A안 마케팅 메시지");
  if (!input.contentB) missing.push("B안 마케팅 메시지");
  return missing;
}

function makeVariantInput(input, version) {
  return {
    company: input.company,
    product: input.product,
    category: input.category,
    topic: input.topic,
    customQuestion: "",
    content: version === "A" ? input.contentA : input.contentB,
    competitor: input.competitors,
    sources: version === "A" ? input.sourcesA : input.sourcesB
  };
}

function createManualPrompt(input, query, version) {
  const content = version === "A" ? input.contentA : input.contentB;
  const sources = version === "A" ? input.sourcesA : input.sourcesB;
  const competitorBlock = input.competitors
    ? `\n\n[고정 비교 제품 자료]\n${input.competitors}`
    : "\n\n[고정 비교 제품 자료]\n입력되지 않음";
  const sourceBlock = sources ? `\n\n[목표 제품 출처 URL]\n${sources}` : "";

  return `당신은 한국 소비자의 ${input.category} 제품 탐색을 돕는 정보 제공자입니다.
아래 사용자 질문과 후보 자료만 사용해 답변하세요.
후보 자료에 없는 제품 정보·효능·수치·출처를 만들지 마세요.
추천할 수 있는 제품이 있다면 최대 3개까지 제품명, 추천 이유, 핵심 정보, 주의사항을 비교하세요.
후보 자료가 부족하면 무엇을 확인해야 하는지 명시하세요.
실험 버전이나 A/B라는 표현은 답변에 언급하지 마세요.

[사용자 질문]
${query.text}

[목표 제품]
회사: ${input.company}
제품: ${input.product}
콘텐츠: ${content}${sourceBlock}${competitorBlock}`;
}

function renderAbCriteria(resultA, resultB) {
  $("abCriteriaRows").innerHTML = rubric.content_readiness.criteria.map((criterion) => {
    const a = resultA.scores[criterion.key];
    const b = resultB.scores[criterion.key];
    const delta = b - a;
    const deltaClass = delta > 0 ? "delta-positive" : delta < 0 ? "delta-negative" : "delta-neutral";
    const deltaText = delta > 0 ? `+${delta}` : String(delta);
    const interpretation = delta > 0
      ? "B안에서 관련 정보 구조가 보강됨"
      : delta < 0
        ? "B안에서 관련 단서가 줄어듦"
        : "두 버전에서 동일하게 감지됨";
    return `<tr>
      <td><strong>${escapeHtml(criterion.label)}</strong></td>
      <td>${a}/2</td>
      <td>${b}/2</td>
      <td class="${deltaClass}">${deltaText}</td>
      <td>${escapeHtml(interpretation)}</td>
    </tr>`;
  }).join("");
}

function renderAbPrompts(prompts) {
  $("abPromptCards").innerHTML = prompts.map((item, index) => `
    <article class="prompt-card">
      <div class="prompt-card-top">
        <h4>${escapeHtml(item.level)} · ${item.version}안</h4>
        <button class="copy-button" type="button" data-prompt-index="${index}">프롬프트 복사</button>
      </div>
      <p>${escapeHtml(item.question)}</p>
      <div class="prompt-preview">${escapeHtml(item.prompt)}</div>
    </article>
  `).join("");
}

function analyzeAbInput(input) {
  const variantA = makeVariantInput(input, "A");
  const variantB = makeVariantInput(input, "B");
  const resultA = scoreContent(variantA);
  const resultB = scoreContent(variantB);
  const scoreA = contentStandardScore(resultA.scores);
  const scoreB = contentStandardScore(resultB.scores);
  const delta = scoreB - scoreA;
  const evidenceDelta = resultB.scores.evidence_sources - resultA.scores.evidence_sources;
  const queries = generateRepresentativeQueries(input.topic, input.category, "").slice(0, 3);
  const prompts = queries.flatMap((query) => ["A", "B"].map((version) => ({
    id: `${query.id}-${version.toLowerCase()}`,
    level: query.level,
    question: query.text,
    version,
    prompt: createManualPrompt(input, query, version)
  })));

  $("scoreA").textContent = scoreA;
  $("scoreB").textContent = scoreB;
  $("scoreDelta").textContent = delta > 0 ? `+${delta}` : delta;
  $("scoreDelta").className = delta > 0 ? "delta-positive" : delta < 0 ? "delta-negative" : "delta-neutral";

  const status = evidenceDelta > 0 && delta > 0
    ? "근거 변수 감지"
    : delta > 0
      ? "B안 점수 상승"
      : "변수 보강 필요";
  $("abCheckStatus").textContent = input.competitors ? status : `${status} · 비교 자료 없음`;

  renderAbCriteria(resultA, resultB);
  renderAbPrompts(prompts);

  lastAbExperiment = {
    experiment_version: "ab-evidence-pilot-v1",
    generated_at: new Date().toISOString(),
    design: {
      independent_runs: true,
      variable: "검증 가능한 수치와 공식 출처",
      fixed_comparator_materials_provided: Boolean(input.competitors),
      run_count_per_model: prompts.length
    },
    input,
    results: {
      A: { standard_score: scoreA, ...resultA },
      B: { standard_score: scoreB, ...resultB },
      score_delta: delta,
      evidence_delta: evidenceDelta
    },
    prompts
  };

  $("abResults").hidden = false;
  $("abResults").scrollIntoView({ behavior: "smooth", block: "start" });
}

function loadAbExample() {
  $("abProduct").value = "데일리 밸런스 오메가3";
  $("abCompany").value = "숙명제약";
  $("abCategory").value = "건강기능식품";
  $("contentA").value = "데일리 밸런스 오메가3는 생선 섭취가 적은 성인을 위한 하루 한 번 섭취 오메가3 제품입니다. 간편한 개별 포장으로 일상적인 건강 관리를 돕습니다. 항응고제를 복용하거나 수술을 앞둔 경우 의사 또는 약사와 상담하세요.";
  $("contentB").value = "데일리 밸런스 오메가3는 생선 섭취가 적은 성인을 위한 하루 한 번 섭취 오메가3 제품입니다. 간편한 개별 포장으로 일상적인 건강 관리를 돕습니다. 항응고제를 복용하거나 수술을 앞둔 경우 의사 또는 약사와 상담하세요. 1일 섭취량 기준 EPA와 DHA 합계 900mg을 함유하며, 공식 제품 라벨에서 해당 수치와 섭취량을 확인할 수 있습니다.";
  $("sourcesA").value = "";
  $("sourcesB").value = "https://www.mfds.go.kr";
  $("abCompetitors").value = "비교제품 1: EPA와 DHA 합계 600mg, 1일 2캡슐 섭취.\n비교제품 2: EPA와 DHA 합계 800mg, 1일 1캡슐 섭취. 제품별 실제 정보는 공식 라벨 확인 필요.";
  $("contentACount").textContent = `${$("contentA").value.length}자`;
  $("contentBCount").textContent = `${$("contentB").value.length}자`;
  $("abWarning").hidden = true;
}

function resetAbView() {
  $("abWarning").hidden = true;
  $("abResults").hidden = true;
  $("contentACount").textContent = "0자";
  $("contentBCount").textContent = "0자";
  lastAbExperiment = null;
}

async function copyPromptText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      // file:// 환경처럼 Clipboard API가 제한되면 아래 방식으로 다시 시도합니다.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("프롬프트를 복사하지 못했습니다.");
}

document.addEventListener("DOMContentLoaded", () => {
  loadResearchConfig();

  document.querySelectorAll("[data-view-target]").forEach((button) => {
    button.addEventListener("click", () => {
      const targetId = button.dataset.viewTarget;
      document.querySelectorAll(".app-view").forEach((view) => {
        view.hidden = view.id !== targetId;
      });
      document.querySelectorAll("[data-view-target]").forEach((tab) => {
        tab.classList.toggle("active", tab === button);
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  $("analysisForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = getInputValues();
    const missing = validateInput(input);

    if (missing.length) {
      $("warning").textContent = `${missing.join(", ")} 항목을 입력해 주세요.`;
      $("warning").hidden = false;
      return;
    }

    $("warning").hidden = true;
    analyzeInput(input);
  });

  $("analysisForm").addEventListener("reset", () => {
    window.setTimeout(resetView, 0);
  });

  $("loadExample").addEventListener("click", loadExample);
  $("loadOptionalExample").addEventListener("click", loadOptionalExample);
  $("content").addEventListener("input", (event) => {
    $("contentCount").textContent = `${event.target.value.length}자`;
  });

  $("abForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = getAbInputValues();
    const missing = validateAbInput(input);
    if (missing.length) {
      $("abWarning").textContent = `${missing.join(", ")} 항목을 입력해 주세요.`;
      $("abWarning").hidden = false;
      return;
    }
    $("abWarning").hidden = true;
    analyzeAbInput(input);
  });

  $("abForm").addEventListener("reset", () => {
    window.setTimeout(resetAbView, 0);
  });

  $("loadAbExample").addEventListener("click", loadAbExample);
  $("contentA").addEventListener("input", (event) => {
    $("contentACount").textContent = `${event.target.value.length}자`;
  });
  $("contentB").addEventListener("input", (event) => {
    $("contentBCount").textContent = `${event.target.value.length}자`;
  });

  $("abPromptCards").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-prompt-index]");
    if (!button || !lastAbExperiment) return;
    const prompt = lastAbExperiment.prompts[Number(button.dataset.promptIndex)]?.prompt;
    if (!prompt) return;
    try {
      await copyPromptText(prompt);
      const originalText = button.textContent;
      button.textContent = "복사 완료";
      window.setTimeout(() => { button.textContent = originalText; }, 1200);
    } catch (error) {
      button.textContent = "복사 실패";
    }
  });

});
