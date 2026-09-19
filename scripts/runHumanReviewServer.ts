#!/usr/bin/env ts-node
/**
 * runHumanReviewServer.ts
 * 
 * Local, offline HTTP server and Web UI for P1B Stage 2 Blind Human Quality Review.
 * 
 * Invariants:
 * - 0 external network requests / 0 analytics / 0 telemetry.
 * - Reviewer remains completely blind (no provider, model, latency, cost, token leaks).
 * - Exact 7 dimensions (1..5 scale).
 * - Autosaves every response durably to artifacts/p1b-stage2/<runId>/human_review/.
 * - Sequence: 5 Calibration -> 117 Primary -> 12 Repeat -> Consistency -> Adjudication.
 * 
 * Usage:
 *   npx ts-node scripts/runHumanReviewServer.ts
 *   npm run review:stage2
 */

import * as http from 'http';
import * as path from 'path';
import * as url from 'url';
import {
  HumanReviewWorkflowManager,
  RUBRIC_DIMENSION_DESCRIPTIONS,
  CANONICAL_RUBRIC_DIMENSIONS,
  PRIMARY_REVIEW_SLOTS_PLANNED,
  PRIMARY_HUMAN_SCORE_ELIGIBLE,
  PRIMARY_RELIABILITY_FAILURES,
  REPEAT_SECOND_PASS,
  CALIBRATION_ITEMS,
  TOTAL_HUMAN_SCORING_EVENTS,
} from '../src/ai/benchmark/humanReviewWorkflow.v1';

const PORT = parseInt(process.env.PORT || '3200', 10);
const RUN_ID = process.env.RUN_ID || 'stage2_screening_1789824272596';
const ARTIFACTS_DIR = path.resolve(__dirname, '..', 'artifacts', 'p1b-stage2', RUN_ID);

const workflowManager = new HumanReviewWorkflowManager(ARTIFACTS_DIR, RUN_ID);

function renderHtmlApp(): string {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>그냥 말해 — P1B Stage 2 Human Blind Review</title>
  <style>
    :root {
      --bg: #0f172a;
      --card-bg: #1e293b;
      --card-border: #334155;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --primary: #3b82f6;
      --primary-hover: #2563eb;
      --accent: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
      --score-bg: #334155;
      --score-active: #2563eb;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      background-color: var(--bg);
      color: var(--text);
      line-height: 1.5;
      padding-bottom: 60px;
    }
    header {
      background-color: rgba(30, 41, 59, 0.95);
      border-bottom: 1px solid var(--card-border);
      padding: 16px 24px;
      position: sticky;
      top: 0;
      z-index: 100;
      backdrop-filter: blur(8px);
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }
    .title-area h1 { font-size: 1.25rem; font-weight: 700; color: #fff; }
    .title-area span { font-size: 0.85rem; color: var(--text-muted); }
    .reliability-badge {
      background-color: rgba(239, 68, 68, 0.15);
      border: 1px solid var(--danger);
      color: #fca5a5;
      font-size: 0.8rem;
      padding: 4px 12px;
      border-radius: 9999px;
      font-weight: 600;
    }
    .progress-bar-container {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    .phase-pill {
      flex: 1;
      background: #1e293b;
      border: 1px solid var(--card-border);
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 0.75rem;
      display: flex;
      justify-content: space-between;
      color: var(--text-muted);
    }
    .phase-pill.active {
      border-color: var(--primary);
      background: rgba(59, 130, 246, 0.1);
      color: #93c5fd;
      font-weight: 600;
    }
    .phase-pill.done {
      border-color: var(--accent);
      background: rgba(16, 185, 129, 0.1);
      color: #6ee7b7;
    }
    .container {
      max-width: 1080px;
      margin: 24px auto;
      padding: 0 16px;
    }
    .card {
      background-color: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 24px;
      box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3);
    }
    .card-title {
      font-size: 0.95rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin-bottom: 12px;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .question-box {
      background: #0f172a;
      border-left: 4px solid var(--primary);
      padding: 16px;
      border-radius: 0 8px 8px 0;
      margin-bottom: 16px;
    }
    .question-box .en { font-size: 1.1rem; font-weight: 600; color: #fff; margin-bottom: 4px; }
    .question-box .ko { font-size: 0.95rem; color: var(--text-muted); }
    .user-input-box {
      background: #0f172a;
      border-left: 4px solid var(--warning);
      padding: 16px;
      border-radius: 0 8px 8px 0;
      font-size: 1rem;
      color: #fef08a;
      white-space: pre-wrap;
    }
    .generated-output-box {
      background: #0f172a;
      border-left: 4px solid var(--accent);
      padding: 16px;
      border-radius: 0 8px 8px 0;
      font-size: 1rem;
    }
    .sentence-list { list-style: none; display: flex; flex-direction: column; gap: 8px; }
    .sentence-item {
      display: flex;
      gap: 12px;
      padding: 8px 12px;
      background: rgba(255,255,255,0.03);
      border-radius: 6px;
    }
    .sentence-num {
      color: var(--accent);
      font-weight: 700;
      font-size: 0.85rem;
      min-width: 24px;
    }
    .sentence-text { color: #fff; }
    .correction-card {
      background: rgba(239, 68, 68, 0.05);
      border: 1px solid rgba(239, 68, 68, 0.2);
      border-radius: 8px;
      padding: 12px;
      margin-bottom: 12px;
    }
    .correction-card .quote { color: #fca5a5; font-style: italic; margin-bottom: 4px; }
    .correction-card .suggestion { color: #86efac; font-weight: 600; margin-bottom: 4px; }
    .correction-card .reason { color: var(--text-muted); font-size: 0.85rem; }
    .expression-item {
      background: rgba(59, 130, 246, 0.05);
      border: 1px solid rgba(59, 130, 246, 0.2);
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 8px;
    }
    .expression-item .eng { color: #93c5fd; font-weight: 600; }
    .expression-item .kor { color: var(--text-muted); font-size: 0.85rem; margin-top: 2px; }
    .rubric-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 20px;
    }
    .rubric-row {
      background: #0f172a;
      border: 1px solid var(--card-border);
      border-radius: 8px;
      padding: 16px;
    }
    .rubric-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .rubric-name { font-weight: 700; color: #fff; font-size: 0.95rem; }
    .rubric-name-ko { color: var(--text-muted); font-size: 0.85rem; margin-left: 6px; }
    .rubric-desc { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px; }
    .score-buttons {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
    }
    .score-btn {
      background: var(--score-bg);
      border: 1px solid var(--card-border);
      color: var(--text);
      padding: 10px 8px;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 700;
      font-size: 0.9rem;
      text-align: center;
      transition: all 0.15s ease;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .score-btn span.num { font-size: 1.1rem; }
    .score-btn span.anchor-preview {
      font-size: 0.65rem;
      font-weight: normal;
      color: var(--text-muted);
      line-height: 1.1;
      height: 24px;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    .score-btn:hover { background: #475569; }
    .score-btn.selected {
      background: var(--primary);
      border-color: #60a5fa;
      color: #fff;
      box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.4);
    }
    .secondary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-top: 20px;
    }
    .secondary-field {
      background: #0f172a;
      border: 1px solid var(--card-border);
      border-radius: 8px;
      padding: 14px;
    }
    .secondary-field label {
      display: block;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--text-muted);
      margin-bottom: 8px;
      text-transform: uppercase;
    }
    select, textarea, input[type="text"] {
      width: 100%;
      background: #1e293b;
      border: 1px solid var(--card-border);
      color: #fff;
      padding: 10px;
      border-radius: 6px;
      font-size: 0.9rem;
    }
    select:focus, textarea:focus { outline: none; border-color: var(--primary); }
    .action-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 24px;
      padding: 16px 0;
    }
    .btn {
      background: var(--primary);
      color: #fff;
      border: none;
      padding: 12px 28px;
      font-size: 1rem;
      font-weight: 600;
      border-radius: 8px;
      cursor: pointer;
      transition: background 0.15s;
    }
    .btn:hover { background: var(--primary-hover); }
    .btn-secondary {
      background: #334155;
      color: var(--text);
    }
    .btn-secondary:hover { background: #475569; }
    .calibration-reveal-box {
      background: rgba(16, 185, 129, 0.1);
      border: 2px solid var(--accent);
      border-radius: 10px;
      padding: 20px;
      margin-top: 20px;
    }
    .calibration-reveal-box h3 {
      color: var(--accent);
      font-size: 1.1rem;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .reference-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
    }
    .reference-table th, .reference-table td {
      border: 1px solid var(--card-border);
      padding: 8px 12px;
      font-size: 0.85rem;
      text-align: left;
    }
    .reference-table th { background: #1e293b; color: var(--text-muted); }
    .modal {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.75);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal-content {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      max-width: 500px;
      width: 90%;
      padding: 24px;
    }
  </style>
</head>
<body>
  <header>
    <div class="header-top">
      <div class="title-area">
        <h1>P1B Stage 2 Human Blind Review</h1>
        <span>Zero Provider/Model Leakage Protocol &bull; Authoritative 7-Dimension Rubric</span>
      </div>
      <div class="reliability-badge">
        Reliability failures: 3 / 3 classified (QUALITY = N/A)
      </div>
    </div>
    <div class="progress-bar-container" id="progressBar">
      <div class="phase-pill" id="pill-calib">
        <span>Phase 1: 캘리브레이션</span>
        <strong id="count-calib">0 / 5</strong>
      </div>
      <div class="phase-pill" id="pill-primary">
        <span>Phase 2: 본평가 (117 적격)</span>
        <strong id="count-primary">0 / 117</strong>
      </div>
      <div class="phase-pill" id="pill-repeat">
        <span>Phase 3: 2차 반복 (12건)</span>
        <strong id="count-repeat">0 / 12</strong>
      </div>
      <div class="phase-pill" id="pill-consistency">
        <span>Phase 4: 일관성 검증</span>
        <strong id="status-consistency">대기</strong>
      </div>
      <div class="phase-pill" id="pill-adjudication">
        <span>Phase 5: 중재 큐</span>
        <strong id="count-adjudication">0 건</strong>
      </div>
    </div>
  </header>

  <main class="container" id="appContent">
    <div style="text-align: center; padding: 60px;">
      <p style="color: var(--text-muted);">평가 환경을 불러오는 중입니다...</p>
    </div>
  </main>

  <script>
    let state = null;
    let currentItem = null;
    let selectedScores = {};
    let calibrationRevealed = null;

    const DIMENSIONS = [
      'FACT_PRESERVATION',
      'QUESTION_FIT',
      'ENGLISH_NATURALNESS',
      'KOREAN_TO_ENGLISH_TRANSFER_QUALITY',
      'STORY_FLOW',
      'COACHING_USEFULNESS',
      'CORRECTION_QUALITY'
    ];

    async function loadState() {
      try {
        const res = await fetch('/api/state');
        state = await res.json();
        updateProgressHeader();
        
        if (state.current_item) {
          currentItem = state.current_item;
          calibrationRevealed = null;
          selectedScores = {};
          renderReviewScreen();
        } else if (state.current_phase === 'CONSISTENCY') {
          renderConsistencyScreen();
        } else if (state.current_phase === 'ADJUDICATION') {
          renderAdjudicationScreen();
        } else if (state.current_phase === 'COMPLETED') {
          renderCompletedScreen();
        }
      } catch (err) {
        document.getElementById('appContent').innerHTML = '<div class="card"><p style="color:var(--danger)">데이터 로드 실패: ' + err.message + '</p></div>';
      }
    }

    function updateProgressHeader() {
      if (!state) return;
      document.getElementById('count-calib').innerText = state.calibration_completed_count + ' / 5';
      document.getElementById('count-primary').innerText = state.primary_completed_count + ' / 117';
      document.getElementById('count-repeat').innerText = state.repeat_completed_count + ' / 12';
      
      const cStatus = state.consistency_status || 'NOT_EVALUATED';
      document.getElementById('status-consistency').innerText = cStatus === 'CONSISTENCY_PASS' ? '통과 (>=90%)' : (cStatus === 'REVIEW_RECALIBRATION_REQUIRED' ? '재교정 필요' : '대기');
      document.getElementById('count-adjudication').innerText = state.adjudication_pending_count + ' 건';

      document.querySelectorAll('.phase-pill').forEach(p => p.className = 'phase-pill');
      if (state.calibration_completed_count === 5) document.getElementById('pill-calib').classList.add('done');
      else if (state.current_phase === 'CALIBRATION') document.getElementById('pill-calib').classList.add('active');

      if (state.primary_completed_count === 117) document.getElementById('pill-primary').classList.add('done');
      else if (state.current_phase === 'PRIMARY') document.getElementById('pill-primary').classList.add('active');

      if (state.repeat_completed_count === 12) document.getElementById('pill-repeat').classList.add('done');
      else if (state.current_phase === 'REPEAT') document.getElementById('pill-repeat').classList.add('active');

      if (state.consistency_status === 'CONSISTENCY_PASS') document.getElementById('pill-consistency').classList.add('done');
      else if (state.current_phase === 'CONSISTENCY') document.getElementById('pill-consistency').classList.add('active');

      if (state.current_phase === 'ADJUDICATION') document.getElementById('pill-adjudication').classList.add('active');
    }

    function renderReviewScreen() {
      if (!currentItem) return;
      const item = currentItem;
      const anchors = state.rubric_descriptions;

      let outputHtml = '';
      if (item.operation === 'answer_generation') {
        const sentences = item.generated_output?.sentences || [];
        outputHtml = '<ul class="sentence-list">' + sentences.map((s, idx) => 
          '<li class="sentence-item"><span class="sentence-num">' + (idx + 1) + '.</span><span class="sentence-text">' + escapeHtml(s) + '</span></li>'
        ).join('') + '</ul>';
      } else {
        const corrections = item.generated_output?.evidence_backed_corrections || [];
        const expressions = item.generated_output?.better_expressions || [];
        const nextSuggestion = item.generated_output?.next_practice_suggestion || item.generated_output?.coach_note || '';

        outputHtml = '<div style="margin-bottom:12px;"><h4 style="color:#fca5a5; font-size:0.85rem; margin-bottom:6px;">오류 교정 피드백 (' + corrections.length + ')</h4>';
        outputHtml += corrections.map(c => 
          '<div class="correction-card"><div class="quote">" ' + escapeHtml(c.original_quote) + ' "</div><div class="suggestion">&rarr; ' + escapeHtml(c.suggested_correction) + '</div><div class="reason">' + escapeHtml(c.reason_ko) + '</div></div>'
        ).join('');
        outputHtml += '</div>';

        outputHtml += '<div style="margin-bottom:12px;"><h4 style="color:#93c5fd; font-size:0.85rem; margin-bottom:6px;">추천 표현 (' + expressions.length + ')</h4>';
        outputHtml += expressions.map(e => 
          '<div class="expression-item"><div class="eng">' + escapeHtml(e.english_expression) + '</div><div class="kor">' + escapeHtml(e.meaning_ko) + '</div></div>'
        ).join('');
        outputHtml += '</div>';

        if (nextSuggestion) {
          outputHtml += '<div><h4 style="color:#86efac; font-size:0.85rem; margin-bottom:6px;">다음 연습 제안</h4><div style="background:#0f172a; padding:10px; border-radius:6px; color:#d1fae5; font-size:0.9rem;">' + escapeHtml(nextSuggestion) + '</div></div>';
        }
      }

      let rubricHtml = '<div class="rubric-grid">';
      DIMENSIONS.forEach(dim => {
        const meta = anchors[dim];
        rubricHtml += '<div class="rubric-row">';
        rubricHtml += '<div class="rubric-header"><div><span class="rubric-name">' + dim + '</span><span class="rubric-name-ko">' + meta.label_ko + '</span></div></div>';
        rubricHtml += '<div class="rubric-desc">' + meta.description + '</div>';
        rubricHtml += '<div class="score-buttons">';
        for (let s = 1; s <= 5; s++) {
          const isSel = selectedScores[dim] === s ? ' selected' : '';
          rubricHtml += '<button type="button" class="score-btn' + isSel + '" onclick="selectScore(\\'' + dim + '\\', ' + s + ')">';
          rubricHtml += '<span class="num">' + s + '</span>';
          rubricHtml += '<span class="anchor-preview" title="' + escapeHtml(meta.anchors[s]) + '">' + escapeHtml(meta.anchors[s]) + '</span>';
          rubricHtml += '</button>';
        }
        rubricHtml += '</div></div>';
      });
      rubricHtml += '</div>';

      let calibBox = '';
      if (calibrationRevealed) {
        calibBox = '<div class="calibration-reveal-box">';
        calibBox += '<h3>&check; 캘리브레이션 정답 기준 점수 및 교육학적 해설</h3>';
        calibBox += '<table class="reference-table"><thead><tr><th>차원</th><th>기준 점수</th><th>평가자 채점</th></tr></thead><tbody>';
        DIMENSIONS.forEach(d => {
          const ref = calibrationRevealed.reference_scores[d];
          const mine = selectedScores[d];
          const matchColor = ref === mine ? '#86efac' : (Math.abs(ref - mine) <= 1 ? '#fde047' : '#fca5a5');
          calibBox += '<tr><td><strong>' + d + '</strong></td><td><strong>' + ref + ' 점</strong></td><td style="color:' + matchColor + '"><strong>' + mine + ' 점</strong></td></tr>';
        });
        calibBox += '</tbody></table>';
        calibBox += '<p style="color:#e2e8f0; font-size:0.95rem; line-height:1.6; background:rgba(0,0,0,0.2); padding:12px; border-radius:6px;"><strong>[해설]:</strong> ' + escapeHtml(calibrationRevealed.pedagogical_rationale) + '</p>';
        calibBox += '<div style="margin-top:16px; text-align:right;"><button class="btn" onclick="loadState()">다음 평가 항목으로 진행 &rarr;</button></div>';
        calibBox += '</div>';
      }

      const html = ''
        + '<div class="card">'
        + '  <div class="card-title">'
        + '    <span>[' + item.review_phase + '] ' + item.anonymous_output_id + ' &bull; ' + item.operation + '</span>'
        + '    <span style="color:var(--text-muted); font-size:0.8rem;">' + item.fixture_id + '</span>'
        + '  </div>'
        + '  <div class="question-box">'
        + '    <div class="en">' + escapeHtml(item.presented_question.promptEn) + '</div>'
        + (item.presented_question.promptKo ? '<div class="ko">' + escapeHtml(item.presented_question.promptKo) + '</div>' : '')
        + '  </div>'
        + '  <div class="card-title">학습자 입력문 (User Input)</div>'
        + '  <div class="user-input-box" style="margin-bottom:16px;">' + escapeHtml(item.user_input) + '</div>'
        + '  <div class="card-title">모델 생성 결과물 (익명 블라인드)</div>'
        + '  <div class="generated-output-box">' + outputHtml + '</div>'
        + '</div>'
        + '<div class="card">'
        + '  <div class="card-title">7개 정규 품질 차원 평가 (1–5점)</div>'
        + rubricHtml
        + '  <div class="secondary-grid">'
        + '    <div class="secondary-field">'
        + '      <label>할루시네이션 심각도</label>'
        + '      <select id="hallucination_severity">'
        + '        <option value="NONE">NONE (정상)</option>'
        + '        <option value="MINOR">MINOR (사소함)</option>'
        + '        <option value="MAJOR">MAJOR (주요 사실 누락)</option>'
        + '        <option value="CRITICAL">CRITICAL (치명적 날조)</option>'
        + '      </select>'
        + '    </div>'
        + '    <div class="secondary-field">'
        + '      <label>의미 반전 (Semantic Reversal)</label>'
        + '      <select id="semantic_reversal">'
        + '        <option value="false">아니오 (정상)</option>'
        + '        <option value="true">예 (부정&harr;긍정 왜곡)</option>'
        + '      </select>'
        + '    </div>'
        + '    <div class="secondary-field">'
        + '      <label>오프토픽 (Off-Topic)</label>'
        + '      <select id="off_topic">'
        + '        <option value="false">아니오 (질문 부합)</option>'
        + '        <option value="true">예 (질문 이탈)</option>'
        + '      </select>'
        + '    </div>'
        + '    <div class="secondary-field">'
        + '      <label>리뷰어 확신도</label>'
        + '      <select id="reviewer_confidence">'
        + '        <option value="HIGH" selected>HIGH (높음)</option>'
        + '        <option value="MEDIUM">MEDIUM (보통)</option>'
        + '        <option value="LOW">LOW (낮음/중재 필요)</option>'
        + '      </select>'
        + '    </div>'
        + '  </div>'
        + '  <div style="margin-top:16px;">'
        + '    <label style="display:block; font-size:0.8rem; font-weight:700; color:var(--text-muted); margin-bottom:6px;">리뷰어 메모 (선택사항)</label>'
        + '    <textarea id="reviewer_note" rows="2" placeholder="특이사항이나 평가 근거가 있다면 작성하세요."></textarea>'
        + '  </div>'
        + (calibBox || (
            '<div class="action-bar">'
          + '  <div></div>'
          + '  <button class="btn" onclick="submitCurrentReview()">점수 저장 및 다음 항목 &rarr;</button>'
          + '</div>'
        ))
        + '</div>';

      document.getElementById('appContent').innerHTML = html;
    }

    function selectScore(dim, score) {
      selectedScores[dim] = score;
      renderReviewScreen();
    }

    async function submitCurrentReview() {
      for (const dim of DIMENSIONS) {
        if (!selectedScores[dim]) {
          alert('모든 7개 차원에 점수를 부여해야 합니다: ' + dim);
          return;
        }
      }

      const payload = {
        review_event_id: currentItem.review_event_id,
        scores: selectedScores,
        hallucination_severity: document.getElementById('hallucination_severity').value,
        semantic_reversal: document.getElementById('semantic_reversal').value === 'true',
        off_topic: document.getElementById('off_topic').value === 'true',
        reviewer_confidence: document.getElementById('reviewer_confidence').value,
        reviewer_note: document.getElementById('reviewer_note').value,
      };

      try {
        const res = await fetch('/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();
        if (!result.success) {
          alert('저장 실패: ' + result.error);
          return;
        }

        if (result.calibration_revealed) {
          calibrationRevealed = result.calibration_revealed;
          renderReviewScreen();
        } else {
          await loadState();
        }
      } catch (err) {
        alert('네트워크/서버 오류: ' + err.message);
      }
    }

    function renderConsistencyScreen() {
      const cr = state.consistency_result;
      if (!cr) {
        document.getElementById('appContent').innerHTML = '<div class="card"><h3>일관성 지표를 계산할 수 없습니다.</h3></div>';
        return;
      }

      const isPass = cr.passed_consistency_gate;
      let html = ''
        + '<div class="card">'
        + '  <h2 style="margin-bottom:16px;">Phase 4: 12건 반복 평가 일관성 검증 (Reviewer Consistency Gate)</h2>'
        + '  <div style="padding:20px; border-radius:8px; margin-bottom:20px; background:' + (isPass ? 'rgba(16,185,129,0.1); border:2px solid var(--accent);' : 'rgba(239,68,68,0.1); border:2px solid var(--danger);') + '">'
        + '    <h3 style="color:' + (isPass ? 'var(--accent)' : 'var(--danger)') + ';">' + (isPass ? '&check; CONSISTENCY_PASS (일관성 관문 통과)' : '&cross; REVIEW_RECALIBRATION_REQUIRED (재교정 필요)') + '</h3>'
        + '    <p style="margin-top:8px; color:var(--text); font-size:1.05rem;">'
        + '      <strong>Within-1 Agreement Rate (1점 이내 일치율): ' + (cr.within_1_agreement_rate * 100).toFixed(1) + '%</strong> (기준: &ge; 90.0%)<br>'
        + '      <strong>Exact Agreement Rate (완전 일치율): ' + (cr.exact_agreement_rate * 100).toFixed(1) + '%</strong><br>'
        + '      <strong>Overall Mean Absolute Difference (평균 오차): ' + cr.overall_mean_absolute_difference.toFixed(3) + ' 점</strong>'
        + '    </p>'
        + '  </div>'
        + '  <div class="action-bar">'
        + '    <div></div>'
        + '    <button class="btn" onclick="loadState()">Phase 5: 중재 큐로 이동 &rarr;</button>'
        + '  </div>'
        + '</div>';
      document.getElementById('appContent').innerHTML = html;
    }

    function renderAdjudicationScreen() {
      document.getElementById('appContent').innerHTML = ''
        + '<div class="card">'
        + '  <h2>Phase 5: 자동 중재 큐 (Adjudication Queue)</h2>'
        + '  <p style="color:var(--text-muted); margin-top:8px;">치명적 환각, 사실 반전, 1점 부여, 낮은 확신도 또는 반복 평가 2점 이상 차이 항목을 최종 조정합니다.</p>'
        + '  <div style="margin-top:20px; padding:20px; background:#0f172a; border-radius:8px;">'
        + '    <p style="color:#93c5fd;">현재 대기 중인 중재 건수: ' + state.adjudication_pending_count + ' 건</p>'
        + '  </div>'
        + '</div>';
    }

    function renderCompletedScreen() {
      document.getElementById('appContent').innerHTML = ''
        + '<div class="card" style="text-align:center; padding:48px;">'
        + '  <h2 style="color:var(--accent); font-size:1.8rem; margin-bottom:12px;">&check; P1B Stage 2 Human Blind Review 완료</h2>'
        + '  <p style="color:var(--text-muted); max-width:600px; margin:0 auto 24px;">모든 5개 캘리브레이션 학습, 117개 적격 산출물 본 평가, 12개 반복 평가 및 중재가 성공적으로 완료되었습니다.</p>'
        + '</div>';
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    loadState();
  </script>
</body>
</html>`;
}

export function startHumanReviewServer(port: number = PORT): http.Server {
  const server = http.createServer((req, res) => {
    const parsedUrl = url.parse(req.url || '/', true);
    const pathname = parsedUrl.pathname || '/';

    // CORS headers for local-only safety
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === '/' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtmlApp());
      return;
    }

    if (pathname === '/api/state' && req.method === 'GET') {
      const summary = workflowManager.getProgressSummary();
      const currentItem = workflowManager.getCurrentQueueItem();

      // Return state with zero model leakage
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ...summary,
        current_item: currentItem,
        rubric_descriptions: RUBRIC_DIMENSION_DESCRIPTIONS,
        dimensions: CANONICAL_RUBRIC_DIMENSIONS,
      }));
      return;
    }

    if (pathname === '/api/submit' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body);
          const result = workflowManager.submitReview(payload);
          res.writeHead(result.success ? 200 : 400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (err: any) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/edit' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body);
          const result = workflowManager.editCompletedReview(payload);
          res.writeHead(result.success ? 200 : 400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (err: any) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/api/adjudication' && req.method === 'GET') {
      const queue = workflowManager.getAdjudicationQueue();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, queue }));
      return;
    }

    if (pathname === '/api/adjudicate' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body);
          const result = workflowManager.resolveAdjudication(payload);
          res.writeHead(result.success ? 200 : 400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (err: any) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[JustSpeak] Local Blind Human Review UI running at http://127.0.0.1:${port}`);
    console.log(`[JustSpeak] External network calls: 0. Offline durable autosave active.`);
  });

  return server;
}

if (require.main === module) {
  startHumanReviewServer(PORT);
}
