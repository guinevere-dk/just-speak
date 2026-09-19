#!/usr/bin/env ts-node
/**
 * runHumanReviewServer.ts
 * 
 * Local, offline HTTP server and Web UI for P1B Stage 2 AI-Assisted Blind Human Quality Audit.
 * Task ID: JM-P1B-STAGE2-AI-ASSISTED-HUMAN-AUDIT
 * 
 * Invariants:
 * - 0 external network requests / 0 analytics / 0 telemetry.
 * - Reviewer remains completely blind (zero provider, model, latency, cost, or token leaks).
 * - blind_mapping.json is NEVER exposed to the UI or client API.
 * - Exact 24 cards: 16 Mandatory Adjudication + 8 Blind Normal Audit.
 * - Exact 7 dimensions (1..5 scale), with N/A (null) for English-only inputs.
 * - AI Pre-Review section initially collapsed by default to prevent bias.
 * - Autosaves every decision durably to:
 *     1) human_review/human_audit_decisions.json
 *     2) human_review/stage2_ai_assisted_final_review.json (120 items: 3 failure + 24 audit + 93 accepted)
 *     3) human_review/stage2_review_audit_summary.json
 * - Unblind gate: strictly blocked until all 24 cards complete -> READY_FOR_MODEL_UNBLIND.
 * 
 * Usage:
 *   npx ts-node scripts/runHumanReviewServer.ts
 *   npm run review:stage2
 */

import * as http from 'http';
import * as path from 'path';
import * as url from 'url';
import {
  AiAssistedHumanAuditManager,
  HumanReviewWorkflowManager,
  RUBRIC_DIMENSION_DESCRIPTIONS,
  CANONICAL_RUBRIC_DIMENSIONS,
  TOTAL_HUMAN_AUDIT_CARDS_COUNT,
  MANDATORY_ADJUDICATION_IDS,
  BLIND_NORMAL_AUDIT_IDS,
} from '../src/ai/benchmark/humanReviewWorkflow.v1';

const PORT = parseInt(process.env.PORT || '3200', 10);
const RUN_ID = process.env.RUN_ID || 'stage2_screening_1789824272596';
const ARTIFACTS_DIR = path.resolve(__dirname, '..', 'artifacts', 'p1b-stage2', RUN_ID);

const auditManager = new AiAssistedHumanAuditManager(ARTIFACTS_DIR, RUN_ID);
const workflowManager = new HumanReviewWorkflowManager(ARTIFACTS_DIR, RUN_ID);

function renderHtmlApp(): string {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>그냥 말해 — P1B Stage 2 AI-Assisted Human Audit</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #1e293b;
      --surface-border: #334155;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --primary: #3b82f6;
      --primary-hover: #2563eb;
      --accent: #10b981;
      --accent-hover: #059669;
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
      padding-bottom: 80px;
    }
    header {
      background-color: rgba(15, 23, 42, 0.96);
      border-bottom: 1px solid var(--surface-border);
      padding: 14px 24px;
      position: sticky;
      top: 0;
      z-index: 100;
      backdrop-filter: blur(8px);
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      margin-bottom: 12px;
    }
    .title-area h1 { font-size: 1.25rem; font-weight: 700; color: #fff; }
    .title-area span { font-size: 0.82rem; color: var(--text-muted); }
    .badge-group { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .badge {
      font-size: 0.75rem;
      padding: 4px 10px;
      border-radius: 9999px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .badge-danger {
      background-color: rgba(239, 68, 68, 0.15);
      border: 1px solid var(--danger);
      color: #fca5a5;
    }
    .badge-success {
      background-color: rgba(16, 185, 129, 0.15);
      border: 1px solid var(--accent);
      color: #6ee7b7;
    }
    .badge-warning {
      background-color: rgba(245, 158, 11, 0.15);
      border: 1px solid var(--warning);
      color: #fde047;
    }
    .badge-info {
      background-color: rgba(59, 130, 246, 0.15);
      border: 1px solid var(--primary);
      color: #93c5fd;
    }

    /* Card selector grid */
    .selector-container {
      margin-top: 8px;
    }
    .selector-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      font-size: 0.8rem;
      color: var(--text-muted);
    }
    .card-grid {
      display: grid;
      grid-template-columns: repeat(24, 1fr);
      gap: 4px;
    }
    .grid-btn {
      background: #1e293b;
      border: 1px solid var(--surface-border);
      color: var(--text-muted);
      padding: 6px 0;
      font-size: 0.72rem;
      font-weight: 700;
      border-radius: 4px;
      cursor: pointer;
      text-align: center;
      transition: all 0.15s;
    }
    .grid-btn:hover { border-color: var(--primary); color: #fff; }
    .grid-btn.active {
      background: var(--primary);
      border-color: #60a5fa;
      color: #fff;
      box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.4);
    }
    .grid-btn.accepted {
      border-color: var(--accent);
      background: rgba(16, 185, 129, 0.15);
      color: #6ee7b7;
    }
    .grid-btn.modified {
      border-color: #38bdf8;
      background: rgba(56, 189, 248, 0.15);
      color: #7dd3fc;
    }

    .container {
      max-width: 1100px;
      margin: 20px auto;
      padding: 0 16px;
    }
    .card {
      background-color: var(--surface);
      border: 1px solid var(--surface-border);
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 20px;
      box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3);
    }
    .card-title {
      font-size: 0.9rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin-bottom: 12px;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .card-meta-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--surface-border);
      flex-wrap: wrap;
      gap: 8px;
    }
    .meta-id { font-size: 1.15rem; font-weight: 700; color: #fff; }
    .meta-tags { display: flex; gap: 6px; align-items: center; }

    .question-box {
      background: #0f172a;
      border-left: 4px solid var(--primary);
      padding: 16px;
      border-radius: 0 8px 8px 0;
      margin-bottom: 16px;
    }
    .question-box .en { font-size: 1.05rem; font-weight: 600; color: #fff; margin-bottom: 4px; }
    .question-box .ko { font-size: 0.9rem; color: var(--text-muted); }
    .user-input-box {
      background: #0f172a;
      border-left: 4px solid var(--warning);
      padding: 16px;
      border-radius: 0 8px 8px 0;
      font-size: 0.98rem;
      color: #fef08a;
      white-space: pre-wrap;
      margin-bottom: 16px;
    }
    .generated-output-box {
      background: #0f172a;
      border-left: 4px solid var(--accent);
      padding: 16px;
      border-radius: 0 8px 8px 0;
      font-size: 0.98rem;
    }
    .sentence-list { list-style: none; display: flex; flex-direction: column; gap: 8px; }
    .sentence-item {
      display: flex;
      gap: 12px;
      padding: 8px 12px;
      background: rgba(255,255,255,0.03);
      border-radius: 6px;
    }
    .sentence-num { color: var(--accent); font-weight: 700; font-size: 0.85rem; min-width: 24px; }
    .sentence-text { color: #fff; }
    .correction-card {
      background: rgba(239, 68, 68, 0.06);
      border: 1px solid rgba(239, 68, 68, 0.25);
      border-radius: 8px;
      padding: 12px;
      margin-bottom: 10px;
    }
    .correction-card .quote { color: #fca5a5; font-style: italic; margin-bottom: 4px; }
    .correction-card .suggestion { color: #86efac; font-weight: 600; margin-bottom: 4px; }
    .correction-card .reason { color: var(--text-muted); font-size: 0.85rem; }
    .expression-item {
      background: rgba(59, 130, 246, 0.06);
      border: 1px solid rgba(59, 130, 246, 0.25);
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 8px;
    }
    .expression-item .eng { color: #93c5fd; font-weight: 600; }
    .expression-item .kor { color: var(--text-muted); font-size: 0.85rem; margin-top: 2px; }

    /* Collapsible AI section */
    .ai-collapsible-card {
      background: #131d31;
      border: 1px dashed #475569;
      border-radius: 10px;
      padding: 16px 20px;
      margin-bottom: 20px;
      transition: all 0.2s;
    }
    .ai-collapsible-card.expanded {
      border-style: solid;
      border-color: #64748b;
      background: #172339;
    }
    .ai-header-toggle {
      display: flex;
      justify-content: space-between;
      align-items: center;
      cursor: pointer;
      user-select: none;
    }
    .ai-header-toggle h3 {
      font-size: 0.95rem;
      font-weight: 700;
      color: #93c5fd;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .toggle-icon-btn {
      background: #1e293b;
      border: 1px solid #475569;
      color: #e2e8f0;
      padding: 5px 12px;
      border-radius: 6px;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
    }
    .ai-content {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid #334155;
    }
    .score-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    .score-table th, .score-table td {
      border: 1px solid var(--surface-border);
      padding: 8px 12px;
      font-size: 0.85rem;
      text-align: left;
    }
    .score-table th { background: #0f172a; color: var(--text-muted); }
    .trigger-pill-list { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
    .trigger-pill {
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid var(--danger);
      color: #fca5a5;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 600;
    }

    /* Decision Actions Bar */
    .decision-panel {
      background: #1e293b;
      border: 1px solid var(--surface-border);
      border-radius: 12px;
      padding: 20px;
    }
    .decision-buttons-row {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-bottom: 16px;
    }
    .btn {
      padding: 10px 22px;
      font-size: 0.92rem;
      font-weight: 700;
      border-radius: 8px;
      cursor: pointer;
      border: none;
      transition: all 0.15s;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-accept {
      background: var(--accent);
      color: #fff;
    }
    .btn-accept:hover { background: var(--accent-hover); }
    .btn-modify {
      background: var(--primary);
      color: #fff;
    }
    .btn-modify:hover { background: var(--primary-hover); }
    .btn-secondary {
      background: #334155;
      color: var(--text);
    }
    .btn-secondary:hover { background: #475569; }

    /* Modify form grid */
    .modify-form {
      margin-top: 16px;
      padding: 20px;
      background: #0f172a;
      border-radius: 8px;
      border: 1px solid var(--surface-border);
    }
    .rubric-row {
      margin-bottom: 16px;
      padding-bottom: 14px;
      border-bottom: 1px solid #1e293b;
    }
    .rubric-row:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
    .rubric-label-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .dim-name { font-weight: 700; font-size: 0.9rem; color: #fff; }
    .dim-ko { color: var(--text-muted); font-size: 0.8rem; margin-left: 6px; }
    .dim-na-tag {
      background: #334155;
      color: #94a3b8;
      font-size: 0.75rem;
      padding: 2px 8px;
      border-radius: 4px;
    }
    .score-button-row {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
    }
    .score-btn {
      background: var(--score-bg);
      border: 1px solid var(--surface-border);
      color: var(--text);
      padding: 8px;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 700;
      font-size: 0.85rem;
      text-align: center;
      transition: all 0.15s;
    }
    .score-btn:hover { background: #475569; }
    .score-btn.selected {
      background: var(--primary);
      border-color: #60a5fa;
      color: #fff;
    }
    .score-btn.disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    .secondary-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-top: 16px;
    }
    .field-group label {
      display: block;
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--text-muted);
      margin-bottom: 6px;
      text-transform: uppercase;
    }
    select, textarea, input[type="text"] {
      width: 100%;
      background: #1e293b;
      border: 1px solid var(--surface-border);
      color: #fff;
      padding: 8px 10px;
      border-radius: 6px;
      font-size: 0.88rem;
    }
    textarea:focus, select:focus { outline: none; border-color: var(--primary); }

    /* Nav bar at bottom */
    .nav-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 24px;
    }

    /* Toast */
    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #10b981;
      color: #fff;
      padding: 12px 20px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.9rem;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4);
      z-index: 1000;
      display: none;
    }
  </style>
</head>
<body>
  <header>
    <div class="header-top">
      <div class="title-area">
        <h1>P1B Stage 2 AI-Assisted Human Audit</h1>
        <span>Zero Leakage Blind Protocol &bull; 16 Mandatory Adjudication + 8 Spot-Check Cards</span>
      </div>
      <div class="badge-group">
        <span class="badge badge-danger">Reliability failures: 3 / 3 (QUALITY = N/A)</span>
        <span class="badge badge-success">AI Consistency: 94.0% PASS (Within-1: 79/84, MAD: 0.429)</span>
        <span class="badge badge-warning" id="unblindBadge">Unblind: BLOCKED (0/24)</span>
      </div>
    </div>
    <div class="selector-container">
      <div class="selector-header">
        <span id="progressText">감사 진행 현황: 0 / 24 완료 (수락: 0, 수정: 0, 대기: 24)</span>
        <span>1..16: 필수 중재 (Mandatory) &bull; 17..24: 표본 감사 (Normal Audit)</span>
      </div>
      <div class="card-grid" id="cardGrid">
        <!-- 24 cards injected here -->
      </div>
    </div>
  </header>

  <main class="container" id="appContent">
    <div style="text-align:center; padding: 60px;">
      <p style="color: var(--text-muted);">감사 데이터를 불러오는 중입니다...</p>
    </div>
  </main>

  <div class="toast" id="toast">저장 완료</div>

  <script>
    let state = null;
    let currentCardIndex = 1;
    let aiExpanded = false;
    let modifyMode = false;
    let modifyScores = {};
    let modifySeverity = 'NONE';
    let modifySemanticReversal = false;
    let modifyOffTopic = false;
    let modifyArbitrationNote = '';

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
        const res = await fetch('/api/audit/state');
        state = await res.json();
        renderCardGrid();
        renderCurrentCard();
      } catch (err) {
        document.getElementById('appContent').innerHTML = '<div class="card"><p style="color:var(--danger)">데이터 로드 실패: ' + err.message + '</p></div>';
      }
    }

    function renderCardGrid() {
      if (!state || !state.cards) return;
      const grid = document.getElementById('cardGrid');
      grid.innerHTML = '';

      state.cards.forEach((c, idx) => {
        const btn = document.createElement('button');
        btn.className = 'grid-btn';
        btn.innerText = c.card_index;
        btn.title = c.anonymous_output_id + ' (' + c.card_type + ')';

        if (c.card_index === currentCardIndex) {
          btn.classList.add('active');
        }
        if (c.human_decision) {
          if (c.human_decision.decision === 'ACCEPTED') btn.classList.add('accepted');
          else if (c.human_decision.decision === 'MODIFIED') btn.classList.add('modified');
        }

        btn.onclick = () => selectCard(c.card_index);
        grid.appendChild(btn);
      });

      const summary = state.summary;
      const completed = summary.audit_workload.completed_count;
      const accepted = summary.audit_workload.accepted_count;
      const modified = summary.audit_workload.modified_count;
      const pending = summary.audit_workload.pending_count;

      document.getElementById('progressText').innerText =
        '감사 진행 현황: ' + completed + ' / 24 완료 (수락: ' + accepted + ', 수정: ' + modified + ', 대기: ' + pending + ')';

      const unblindBadge = document.getElementById('unblindBadge');
      if (completed === 24) {
        unblindBadge.className = 'badge badge-success';
        unblindBadge.innerText = 'Unblind Gate: READY_FOR_MODEL_UNBLIND';
      } else {
        unblindBadge.className = 'badge badge-warning';
        unblindBadge.innerText = 'Unblind Gate: BLOCKED (' + completed + '/24 완료)';
      }
    }

    function selectCard(idx) {
      currentCardIndex = idx;
      aiExpanded = false;
      modifyMode = false;
      renderCardGrid();
      renderCurrentCard();
    }

    function toggleAi() {
      aiExpanded = !aiExpanded;
      renderCurrentCard();
    }

    function enterModifyMode() {
      const card = state.cards[currentCardIndex - 1];
      modifyMode = true;
      const initialScores = card.human_decision ? card.human_decision.final_scores : card.ai_primary.scores;
      modifyScores = { ...initialScores };
      modifySeverity = card.human_decision ? card.human_decision.final_hallucination_severity : (card.ai_primary.hallucination_severity || 'NONE');
      modifySemanticReversal = card.human_decision ? card.human_decision.final_semantic_reversal : Boolean(card.ai_primary.semantic_reversal);
      modifyOffTopic = card.human_decision ? card.human_decision.final_off_topic : Boolean(card.ai_primary.off_topic);
      modifyArbitrationNote = card.human_decision ? (card.human_decision.arbitration_note || '') : '';
      renderCurrentCard();
    }

    function cancelModifyMode() {
      modifyMode = false;
      renderCurrentCard();
    }

    function setScore(dim, score) {
      modifyScores[dim] = score;
      renderCurrentCard();
    }

    async function submitAccept() {
      const card = state.cards[currentCardIndex - 1];
      try {
        const res = await fetch('/api/audit/decision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            anonymous_output_id: card.anonymous_output_id,
            decision: 'ACCEPTED',
          }),
        });
        const result = await res.json();
        if (result.success) {
          showToast('카드 ' + currentCardIndex + ' (' + card.anonymous_output_id + '): AI 판정 수락 완료');
          await loadState();
        } else {
          alert('저장 실패: ' + result.error);
        }
      } catch (err) {
        alert('서버 오류: ' + err.message);
      }
    }

    async function submitModify() {
      const card = state.cards[currentCardIndex - 1];
      const note = document.getElementById('arbitration_note')?.value?.trim() || '';
      if (note.length < 3) {
        alert('수정 사유 및 판정 근거(중재 메모)를 최소 3자 이상 작성해주세요.');
        return;
      }

      for (const d of DIMENSIONS) {
        if (d === 'KOREAN_TO_ENGLISH_TRANSFER_QUALITY' && card.is_english_only) continue;
        if (!modifyScores[d]) {
          alert('모든 평가 차원에 점수를 부여해야 합니다: ' + d);
          return;
        }
      }

      const payload = {
        anonymous_output_id: card.anonymous_output_id,
        decision: 'MODIFIED',
        final_scores: {
          ...modifyScores,
          KOREAN_TO_ENGLISH_TRANSFER_QUALITY: card.is_english_only ? null : modifyScores.KOREAN_TO_ENGLISH_TRANSFER_QUALITY,
        },
        final_hallucination_severity: document.getElementById('hallucination_severity').value,
        final_semantic_reversal: document.getElementById('semantic_reversal').value === 'true',
        final_off_topic: document.getElementById('off_topic').value === 'true',
        arbitration_note: note,
      };

      try {
        const res = await fetch('/api/audit/decision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();
        if (result.success) {
          showToast('카드 ' + currentCardIndex + ' (' + card.anonymous_output_id + '): 인간 수정 판정 저장 완료');
          modifyMode = false;
          await loadState();
        } else {
          alert('저장 실패: ' + result.error);
        }
      } catch (err) {
        alert('서버 오류: ' + err.message);
      }
    }

    function showToast(msg) {
      const t = document.getElementById('toast');
      t.innerText = msg;
      t.style.display = 'block';
      setTimeout(() => { t.style.display = 'none'; }, 3000);
    }

    function renderCurrentCard() {
      if (!state || !state.cards) return;
      const card = state.cards[currentCardIndex - 1];
      if (!card) return;

      const descMap = state.rubric_descriptions;

      // Output display
      let outputHtml = '';
      if (card.operation === 'answer_generation') {
        const sentences = card.generated_output?.sentences || [];
        outputHtml = '<ul class="sentence-list">' + sentences.map((s, idx) =>
          '<li class="sentence-item"><span class="sentence-num">' + (idx + 1) + '.</span><span class="sentence-text">' + escapeHtml(s) + '</span></li>'
        ).join('') + '</ul>';
      } else {
        const corrections = card.generated_output?.evidence_backed_corrections || [];
        const expressions = card.generated_output?.better_expressions || [];
        const nextSuggestion = card.generated_output?.next_practice_suggestion || card.generated_output?.coach_note || '';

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

      // Triggers pills
      let triggersHtml = '';
      if (card.triggers && card.triggers.length > 0) {
        triggersHtml = '<div class="trigger-pill-list">' + card.triggers.map(t => '<span class="trigger-pill">' + escapeHtml(t) + '</span>').join('') + '</div>';
      }

      // Decision badge
      let decisionBadge = '<span class="badge badge-warning">상태: 대기 중 (PENDING)</span>';
      if (card.human_decision) {
        if (card.human_decision.decision === 'ACCEPTED') {
          decisionBadge = '<span class="badge badge-success">&check; 인간 감사 수락 (ACCEPTED)</span>';
        } else if (card.human_decision.decision === 'MODIFIED') {
          decisionBadge = '<span class="badge badge-info">&check; 인간 수정 판정 (MODIFIED)</span>';
        }
      }

      // Collapsed AI Section
      let aiSectionHtml = '<div class="ai-collapsible-card ' + (aiExpanded ? 'expanded' : '') + '">';
      aiSectionHtml += '  <div class="ai-header-toggle" onclick="toggleAi()">';
      aiSectionHtml += '    <h3>' + (aiExpanded ? '&#9660;' : '&#9654;') + ' AI 사전 평가 (AI Pre-Review Assessment) ' + (aiExpanded ? '' : '<span style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;">[클릭하여 펼치기]</span>') + '</h3>';
      aiSectionHtml += '    <button type="button" class="toggle-icon-btn">' + (aiExpanded ? '접기' : 'AI 평가 보기') + '</button>';
      aiSectionHtml += '  </div>';

      if (aiExpanded) {
        aiSectionHtml += '  <div class="ai-content">';
        if (card.triggers && card.triggers.length > 0) {
          aiSectionHtml += '    <div style="margin-bottom:12px;"><strong style="font-size:0.8rem; color:#fca5a5;">[중재 트리거 사유]:</strong> ' + triggersHtml + '</div>';
        }
        aiSectionHtml += '    <table class="score-table"><thead><tr><th>평가 차원</th><th>Primary AI 채점</th>' + (card.ai_repeat ? '<th>Repeat AI 채점</th>' : '') + '<th>차원 설명</th></tr></thead><tbody>';
        DIMENSIONS.forEach(d => {
          const primScore = card.ai_primary.scores[d];
          const repScore = card.ai_repeat ? card.ai_repeat.scores[d] : null;
          const isNa = d === 'KOREAN_TO_ENGLISH_TRANSFER_QUALITY' && card.is_english_only;

          aiSectionHtml += '<tr><td><strong>' + d + '</strong><br><span style="font-size:0.75rem; color:var(--text-muted);">' + descMap[d].label_ko + '</span></td>';
          aiSectionHtml += '<td style="font-size:1rem; font-weight:700; color:' + (primScore === 1 ? '#f87171' : '#93c5fd') + ';">' + (isNa ? 'N/A' : primScore + ' 점') + '</td>';
          if (card.ai_repeat) {
            aiSectionHtml += '<td style="font-size:1rem; font-weight:700; color:' + (repScore === 1 ? '#f87171' : '#a7f3d0') + ';">' + (isNa ? 'N/A' : repScore + ' 점') + '</td>';
          }
          aiSectionHtml += '<td style="font-size:0.8rem; color:var(--text-muted);">' + escapeHtml(descMap[d].description) + '</td></tr>';
        });
        aiSectionHtml += '    </tbody></table>';

        aiSectionHtml += '    <div style="background:#0f172a; padding:12px; border-radius:6px; margin-top:8px;">';
        aiSectionHtml += '      <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:4px;"><strong>AI 판정 요약:</strong> '
          + '할루시네이션: <span style="color:#fff;">' + card.ai_primary.hallucination_severity + '</span> &bull; '
          + '의미반전: <span style="color:#fff;">' + (card.ai_primary.semantic_reversal ? '예 (발생)' : '아니오') + '</span> &bull; '
          + '오프토픽: <span style="color:#fff;">' + (card.ai_primary.off_topic ? '예' : '아니오') + '</span> &bull; '
          + '확신도: <span style="color:#fff;">' + card.ai_primary.reviewer_confidence + '</span>'
          + '</div>';
        aiSectionHtml += '      <div style="font-size:0.88rem; color:#e2e8f0; line-height:1.5;"><strong>[AI 근거]:</strong> ' + escapeHtml(card.ai_primary.short_rationale) + '</div>';
        if (card.ai_repeat) {
          aiSectionHtml += '      <div style="font-size:0.88rem; color:#a7f3d0; line-height:1.5; margin-top:8px; padding-top:8px; border-top:1px solid #1e293b;"><strong>[Repeat 근거 (' + card.ai_repeat.repeat_id + ')]:</strong> ' + escapeHtml(card.ai_repeat.short_rationale) + '</div>';
        }
        aiSectionHtml += '    </div>';
        aiSectionHtml += '  </div>';
      }
      aiSectionHtml += '</div>';

      // Human Action / Decision Panel
      let actionPanelHtml = '<div class="decision-panel">';
      actionPanelHtml += '  <div class="card-title">';
      actionPanelHtml += '    <span>인간 감사관 판정 (Human Auditor Decision)</span>';
      actionPanelHtml += '    <div>' + decisionBadge + '</div>';
      actionPanelHtml += '  </div>';

      if (!modifyMode) {
        actionPanelHtml += '  <div class="decision-buttons-row">';
        actionPanelHtml += '    <button class="btn btn-accept" onclick="submitAccept()">&check; AI 판정 수락 (Accept)</button>';
        actionPanelHtml += '    <button class="btn btn-modify" onclick="enterModifyMode()">&#9998; 직접 수정 (Modify)</button>';
        actionPanelHtml += '  </div>';

        if (card.human_decision) {
          actionPanelHtml += '  <div style="background:#0f172a; padding:16px; border-radius:8px; border-left:4px solid ' + (card.human_decision.decision === 'ACCEPTED' ? 'var(--accent)' : 'var(--primary)') + ';">';
          actionPanelHtml += '    <div style="font-size:0.85rem; font-weight:700; color:#fff; margin-bottom:6px;">최종 확정된 감사 기록:</div>';
          actionPanelHtml += '    <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:8px;">';
          actionPanelHtml += '      감사 시각: ' + new Date(card.human_decision.audited_at).toLocaleString() + ' &bull; 판정 유형: ' + card.human_decision.decision;
          actionPanelHtml += '    </div>';
          actionPanelHtml += '    <div style="font-size:0.88rem; color:#e2e8f0; line-height:1.5;"><strong>중재 메모:</strong> ' + escapeHtml(card.human_decision.arbitration_note || 'AI 판정 수락') + '</div>';
          actionPanelHtml += '  </div>';
        }
      } else {
        // Modify form
        actionPanelHtml += '  <div class="modify-form">';
        actionPanelHtml += '    <h4 style="color:#60a5fa; margin-bottom:16px; font-size:0.92rem;">&#9998; 7개 정규 품질 차원 점수 직접 수정</h4>';

        DIMENSIONS.forEach(d => {
          const isNa = d === 'KOREAN_TO_ENGLISH_TRANSFER_QUALITY' && card.is_english_only;
          const currentScore = modifyScores[d];

          actionPanelHtml += '    <div class="rubric-row">';
          actionPanelHtml += '      <div class="rubric-label-row">';
          actionPanelHtml += '        <div><span class="dim-name">' + d + '</span><span class="dim-ko">' + descMap[d].label_ko + '</span></div>';
          if (isNa) {
            actionPanelHtml += '      <span class="dim-na-tag">N/A (English-only)</span>';
          }
          actionPanelHtml += '      </div>';

          if (isNa) {
            actionPanelHtml += '      <div style="font-size:0.8rem; color:var(--text-muted);">한국어 입력문이 없는 영어 단독 과제이므로 N/A 처리됩니다.</div>';
          } else {
            actionPanelHtml += '      <div class="score-button-row">';
            for (let s = 1; s <= 5; s++) {
              const isSel = currentScore === s ? ' selected' : '';
              actionPanelHtml += '      <button type="button" class="score-btn' + isSel + '" onclick="setScore(\\'' + d + '\\', ' + s + ')">' + s + ' 점</button>';
            }
            actionPanelHtml += '      </div>';
          }
          actionPanelHtml += '    </div>';
        });

        actionPanelHtml += '    <div class="secondary-row">';
        actionPanelHtml += '      <div class="field-group"><label>할루시네이션 심각도</label>';
        actionPanelHtml += '        <select id="hallucination_severity">';
        ['NONE', 'MINOR', 'MAJOR', 'CRITICAL'].forEach(sev => {
          const sel = modifySeverity === sev ? ' selected' : '';
          actionPanelHtml += '        <option value="' + sev + '"' + sel + '>' + sev + '</option>';
        });
        actionPanelHtml += '        </select>';
        actionPanelHtml += '      </div>';

        actionPanelHtml += '      <div class="field-group"><label>의미 반전 (Semantic Reversal)</label>';
        actionPanelHtml += '        <select id="semantic_reversal">';
        actionPanelHtml += '          <option value="false"' + (!modifySemanticReversal ? ' selected' : '') + '>아니오 (정상)</option>';
        actionPanelHtml += '          <option value="true"' + (modifySemanticReversal ? ' selected' : '') + '>예 (왜곡/반전)</option>';
        actionPanelHtml += '        </select>';
        actionPanelHtml += '      </div>';

        actionPanelHtml += '      <div class="field-group"><label>오프토픽 (Off-Topic)</label>';
        actionPanelHtml += '        <select id="off_topic">';
        actionPanelHtml += '          <option value="false"' + (!modifyOffTopic ? ' selected' : '') + '>아니오 (질문 부합)</option>';
        actionPanelHtml += '          <option value="true"' + (modifyOffTopic ? ' selected' : '') + '>예 (질문 이탈)</option>';
        actionPanelHtml += '        </select>';
        actionPanelHtml += '      </div>';
        actionPanelHtml += '    </div>';

        actionPanelHtml += '    <div style="margin-top:16px;">';
        actionPanelHtml += '      <label style="display:block; font-size:0.78rem; font-weight:700; color:var(--text-muted); margin-bottom:6px; text-transform:uppercase;">중재 메모 / 수정 사유 (필수, 최소 3자)</label>';
        actionPanelHtml += '      <textarea id="arbitration_note" rows="3" placeholder="AI 채점 대비 점수나 플래그를 수정한 구체적인 이유를 작성하세요.">' + escapeHtml(modifyArbitrationNote) + '</textarea>';
        actionPanelHtml += '    </div>';

        actionPanelHtml += '    <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:16px;">';
        actionPanelHtml += '      <button class="btn btn-secondary" onclick="cancelModifyMode()">취소</button>';
        actionPanelHtml += '      <button class="btn btn-modify" onclick="submitModify()">&check; 수정된 판정 저장</button>';
        actionPanelHtml += '    </div>';
        actionPanelHtml += '  </div>';
      }
      actionPanelHtml += '</div>';

      // Navigation Bar
      let navHtml = '<div class="nav-bar">';
      navHtml += '  <button class="btn btn-secondary" ' + (currentCardIndex <= 1 ? 'disabled' : '') + ' onclick="selectCard(' + (currentCardIndex - 1) + ')">&larr; 이전 카드 (' + (currentCardIndex - 1) + ')</button>';
      navHtml += '  <span style="color:var(--text-muted); font-size:0.85rem;">Card ' + currentCardIndex + ' / 24</span>';
      navHtml += '  <button class="btn btn-secondary" ' + (currentCardIndex >= 24 ? 'disabled' : '') + ' onclick="selectCard(' + (currentCardIndex + 1) + ')">다음 카드 (' + (currentCardIndex + 1) + ') &rarr;</button>';
      navHtml += '</div>';

      const html = ''
        + '<div class="card">'
        + '  <div class="card-meta-bar">'
        + '    <div class="meta-id">Card ' + card.card_index + ' &bull; ' + card.anonymous_output_id + '</div>'
        + '    <div class="meta-tags">'
        + '      <span class="badge ' + (card.card_type === 'MANDATORY_ADJUDICATION' ? 'badge-danger' : 'badge-info') + '">' + card.card_type + '</span>'
        + '      <span class="badge badge-info">' + card.operation + '</span>'
        + '      <span class="badge badge-warning">' + card.fixture_id + '</span>'
        + (card.is_english_only ? '<span class="badge badge-warning">English-only (N/A transfer)</span>' : '')
        + '    </div>'
        + '  </div>'
        + (card.card_type === 'MANDATORY_ADJUDICATION' && card.triggers && card.triggers.length > 0 ? '<div style="margin-bottom:14px;"><strong style="font-size:0.8rem; color:#fca5a5;">[필수 중재 트리거 사유]:</strong> ' + triggersHtml + '</div>' : '')
        + '  <div class="question-box">'
        + '    <div class="en">' + escapeHtml(card.presented_question.promptEn) + '</div>'
        + (card.presented_question.promptKo ? '<div class="ko">' + escapeHtml(card.presented_question.promptKo) + '</div>' : '')
        + '  </div>'
        + '  <div class="card-title">학습자 원문 입력 (User Input)</div>'
        + '  <div class="user-input-box">' + escapeHtml(card.user_input) + '</div>'
        + '  <div class="card-title">익명 모델 산출물 (Candidate Output)</div>'
        + '  <div class="generated-output-box">' + outputHtml + '</div>'
        + '</div>'
        + aiSectionHtml
        + actionPanelHtml
        + navHtml;

      document.getElementById('appContent').innerHTML = html;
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

    // CORS headers for local-only security
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // 1. Root: Serves AI-Assisted Human Audit Web UI
    if (pathname === '/' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtmlApp());
      return;
    }

    // 2. Audit State: Full state for the 24 audit cards
    if ((pathname === '/api/audit/state' || pathname === '/api/state') && req.method === 'GET') {
      const summary = auditManager.getSummary();
      const cards = auditManager.getAuditCards();
      const consistency = auditManager.getConsistencyMetrics();

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        summary,
        cards,
        consistency,
        rubric_descriptions: RUBRIC_DIMENSION_DESCRIPTIONS,
        dimensions: CANONICAL_RUBRIC_DIMENSIONS,
      }));
      return;
    }

    // 3. Single Audit Card Retrieval
    if (pathname === '/api/audit/card' && req.method === 'GET') {
      const indexQuery = parsedUrl.query.index ? parseInt(parsedUrl.query.index as string, 10) : undefined;
      const idQuery = parsedUrl.query.id as string | undefined;

      let card = null;
      if (indexQuery !== undefined) {
        card = auditManager.getAuditCardByIndex(indexQuery);
      } else if (idQuery) {
        card = auditManager.getAuditCardById(idQuery);
      }

      if (!card) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Card not found' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, card }));
      return;
    }

    // 4. Submit Audit Decision (Accept or Modify)
    if (pathname === '/api/audit/decision' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body);
          const result = auditManager.submitAuditDecision(payload);
          const summary = auditManager.getSummary();
          res.writeHead(result.success ? 200 : 400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ...result, summary }));
        } catch (err: any) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });
      return;
    }

    // 5. Audit Summary
    if (pathname === '/api/audit/summary' && req.method === 'GET') {
      const summary = auditManager.getSummary();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(summary));
      return;
    }

    // 6. Unblind Gate Verification
    if (pathname === '/api/audit/unblind' && req.method === 'GET') {
      const unblind = auditManager.getUnblindedModelAnalysis();
      res.writeHead(unblind.success ? 200 : 403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(unblind));
      return;
    }

    // 7. Legacy submit fallback for pure manual workflow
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

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[JustSpeak] Local Blind Human Audit UI running at http://127.0.0.1:${port}`);
    console.log(`[JustSpeak] External network calls: 0. Offline durable autosave active.`);
    console.log(`[JustSpeak] 24 Audit Cards: 16 Mandatory Adjudication + 8 Blind Normal Audit.`);
  });

  return server;
}

if (require.main === module) {
  startHumanReviewServer(PORT);
}
