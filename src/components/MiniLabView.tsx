import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LabReviewResult } from '../../shared/types';

interface TraceStep {
  phase: 'Think' | 'Tool Call' | 'Observation' | 'Verify' | 'Stop';
  detail: string;
  inputTokens: number;
  outputTokens: number;
  status: 'ok' | 'retry' | 'done';
}

interface LabTutorial {
  id: string;
  number: string;
  title: string;
  habit: string;
  repoRef: string;
  installCmd: string;
  summary: string;
  filename: string;
  code: string;
  steps: TraceStep[];
}

const LAB_TUTORIALS: LabTutorial[] = [
  {
    id: 'react-scratch',
    number: '01',
    title: 'Re-implement a ReAct Tool Loop in Pure Python',
    habit: 'Re-implement one paper a month from scratch',
    repoRef: 'Pure Python · No heavy framework',
    installCmd: 'pip install google-genai pydantic',
    summary:
      'Strip away abstractions and implement a bounded Thought → Tool Call → Observation loop with full JSON trace logging and explicit cost-per-task accounting.',
    filename: 'minimal_react_agent.py',
    code: `from dataclasses import dataclass, asdict
import json

@dataclass
class TraceEvent:
    step: int
    phase: str
    payload: str
    tokens_in: int
    tokens_out: int

def run_agent(task: str, max_steps: int = 5, price_per_1k: float = 0.002) -> dict:
    traces: list[TraceEvent] = []
    history = [f"Task: {task}"]

    for step in range(1, max_steps + 1):
        # Replace with your model call returning {"action", "args"} or {"final"}
        thought = "Need to inspect failing unit test before editing."
        traces.append(TraceEvent(step, "thought", thought, 420, 110))

        if step == 1:
            obs = "pytest: test_parse_dates failed (ValueError on ISO offset)"
            traces.append(TraceEvent(step, "tool:run_pytest", obs, 180, 45))
            history.append(obs)
        elif step == 2:
            obs = "Patched parse_dates() to accept trailing 'Z' via fromisoformat()."
            traces.append(TraceEvent(step, "tool:edit_file", obs, 520, 140))
            history.append(obs)
        else:
            obs = "pytest: 14 passed in 0.42s"
            traces.append(TraceEvent(step, "verify", obs, 240, 60))
            break

    total_tokens = sum(t.tokens_in + t.tokens_out for t in traces)
    return {
        "solved": True,
        "steps": len(traces),
        "cost_usd": round((total_tokens / 1000) * price_per_1k, 4),
        "traces": [asdict(t) for t in traces],
    }

if __name__ == "__main__":
    print(json.dumps(run_agent("Fix failing ISO timestamp test"), indent=2))`,
    steps: [
      {
        phase: 'Think',
        detail: 'Parse task goal and decide to inspect the failing test suite before modifying source code.',
        inputTokens: 420,
        outputTokens: 110,
        status: 'ok',
      },
      {
        phase: 'Tool Call',
        detail: 'run_pytest(target="tests/test_dates.py") — explicit ACI command with capped output.',
        inputTokens: 180,
        outputTokens: 45,
        status: 'ok',
      },
      {
        phase: 'Observation',
        detail: 'ValueError: Invalid isoformat string "2026-12-20T10:00:00Z" in parse_dates().',
        inputTokens: 520,
        outputTokens: 140,
        status: 'ok',
      },
      {
        phase: 'Verify',
        detail: 'Re-run test suite after minimal diff. Assert non-empty patch and 14/14 green tests.',
        inputTokens: 240,
        outputTokens: 60,
        status: 'ok',
      },
      {
        phase: 'Stop',
        detail: 'Task verified within budget. Emit JSON trace file for reproducible evaluation.',
        inputTokens: 90,
        outputTokens: 35,
        status: 'done',
      },
    ],
  },
  {
    id: 'mcp-server',
    number: '02',
    title: 'Ship a Minimal MCP Tool Server in Python',
    habit: 'Ship a small public agent every quarter',
    repoRef: 'modelcontextprotocol/python-sdk',
    installCmd: 'pip install "mcp[cli]" httpx',
    summary:
      'Expose a clean arXiv paper lookup tool over the Model Context Protocol so any compliant IDE or Python agent client can discover, type-check, and invoke it safely.',
    filename: 'arxiv_mcp_server.py',
    code: `from mcp.server.fastmcp import FastMCP
import httpx

mcp = FastMCP("arxiv-digest")

@mcp.tool()
async def search_agent_papers(query: str, max_results: int = 5) -> list[dict]:
    """Search recent arXiv cs.AI, cs.CL, and cs.MA preprints."""
    bounded = max(1, min(max_results, 10))
    url = "https://export.arxiv.org/api/query"
    params = {
        "search_query": f"(cat:cs.AI OR cat:cs.MA) AND all:{query}",
        "sortBy": "submittedDate",
        "max_results": bounded,
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
    return [{"status": "fetched", "bytes": len(resp.text), "query": query}]

if __name__ == "__main__":
    mcp.run(transport="stdio")`,
    steps: [
      {
        phase: 'Think',
        detail: 'Client discovers tool schema `search_agent_papers(query: str, max_results: int)` via MCP handshake.',
        inputTokens: 290,
        outputTokens: 65,
        status: 'ok',
      },
      {
        phase: 'Tool Call',
        detail: 'Invoke search_agent_papers(query="benchmark traces", max_results=5) over stdio transport.',
        inputTokens: 160,
        outputTokens: 50,
        status: 'ok',
      },
      {
        phase: 'Observation',
        detail: 'Server clamps max_results <= 10, sets 10s HTTP timeout, and returns structured paper metadata.',
        inputTokens: 480,
        outputTokens: 120,
        status: 'ok',
      },
      {
        phase: 'Verify',
        detail: 'Validate JSON schema match against declared return type before surfacing to model context.',
        inputTokens: 150,
        outputTokens: 40,
        status: 'done',
      },
    ],
  },
  {
    id: 'instructor-pydantic',
    number: '03',
    title: 'Validated Extraction & Bounded Retries With Instructor',
    habit: 'Contribute reliability fixes to open Python SDKs',
    repoRef: '567-labs/instructor · pydantic',
    installCmd: 'pip install -U instructor pydantic',
    summary:
      'Convert noisy paper abstracts into strict Reading Heuristic records using Pydantic validators so missing traces or unreported costs never silently pass as verified.',
    filename: 'heuristic_extractor.py',
    code: `from typing import Literal
from pydantic import BaseModel, Field, field_validator

class HeuristicReport(BaseModel):
    paper_id: str = Field(..., description="arXiv ID, e.g. 2507.02825")
    verified_split: Literal["yes", "partial", "no", "unreported"]
    released_traces: Literal["yes", "partial", "no", "unreported"]
    cost_per_task_usd: float | None = Field(default=None, ge=0.0)

    @field_validator("paper_id")
    @classmethod
    def check_arxiv_format(cls, value: str) -> str:
        clean = value.replace("arXiv:", "").strip()
        if "." not in clean:
            raise ValueError("Expected format YYMM.NNNNN")
        return clean

# With instructor: client.chat.completions.create(
#   response_model=HeuristicReport, max_retries=2, ...
# )`,
    steps: [
      {
        phase: 'Think',
        detail: 'Extract structured Reading Heuristic fields directly from paper abstract text.',
        inputTokens: 610,
        outputTokens: 95,
        status: 'ok',
      },
      {
        phase: 'Tool Call',
        detail: 'Attempt #1: Pydantic validator rejects paper_id="abc123" (missing dot separator).',
        inputTokens: 210,
        outputTokens: 55,
        status: 'retry',
      },
      {
        phase: 'Observation',
        detail: 'ValidationError fed back to model; Attempt #2 emits valid paper_id="2507.02825".',
        inputTokens: 320,
        outputTokens: 85,
        status: 'ok',
      },
      {
        phase: 'Verify',
        detail: 'Schema passes with explicit cost_per_task_usd=None (flagged as unreported, not zero).',
        inputTokens: 110,
        outputTokens: 30,
        status: 'done',
      },
    ],
  },
  {
    id: 'eval-harness',
    number: '04',
    title: 'Benchmark Eval Harness: Verified Split, Traces & Cost',
    habit: 'Run new benchmarks against your own agent',
    repoRef: 'SWE-bench · τ-bench · ABC Checklist',
    installCmd: 'pip install langgraph pytest',
    summary:
      'Build a compact Python harness implementing the ABC Reading Heuristic: require non-empty side effects, save raw trajectories, and compute pass^k consistency.',
    filename: 'eval_harness.py',
    code: `from dataclasses import dataclass

@dataclass
class TaskResult:
    task_id: str
    passed: bool
    non_empty_diff: bool
    cost_usd: float
    trace_path: str

def summarize_run(results: list[TaskResult]) -> dict:
    total = len(results)
    # Prevent empty-response loophole flagged in ABC benchmark audit
    strict_passes = [r for r in results if r.passed and r.non_empty_diff]
    total_cost = sum(r.cost_usd for r in results)
    return {
        "tasks": total,
        "strict_pass_rate": round(len(strict_passes) / max(1, total), 3),
        "avg_cost_per_task_usd": round(total_cost / max(1, total), 4),
        "traces_released": all(bool(r.trace_path) for r in results),
    }

print(summarize_run([
    TaskResult("sympy-101", True, True, 0.31, "traces/sympy-101.json"),
    TaskResult("django-44", True, False, 0.08, "traces/django-44.json"),
]))`,
    steps: [
      {
        phase: 'Think',
        detail: 'Evaluate candidate agent patches on a Verified 2-task smoke split before scaling.',
        inputTokens: 380,
        outputTokens: 90,
        status: 'ok',
      },
      {
        phase: 'Tool Call',
        detail: 'Check task sympy-101: tests green + non-empty git diff + JSON trace saved.',
        inputTokens: 200,
        outputTokens: 55,
        status: 'ok',
      },
      {
        phase: 'Observation',
        detail: 'Flag task django-44: empty diff passed lenient check — downgraded to FAIL per ABC audit.',
        inputTokens: 210,
        outputTokens: 70,
        status: 'retry',
      },
      {
        phase: 'Stop',
        detail: 'Strict pass rate: 0.500 (not 1.000). Average cost-per-task logged with full trace archive.',
        inputTokens: 120,
        outputTokens: 45,
        status: 'done',
      },
    ],
  },
];

export function MiniLabView() {
  const [selectedId, setSelectedId] = useState(LAB_TUTORIALS[0].id);
  const tutorial = useMemo(
    () => LAB_TUTORIALS.find((t) => t.id === selectedId) ?? LAB_TUTORIALS[0],
    [selectedId]
  );

  const [code, setCode] = useState(tutorial.code);
  const [maxSteps, setMaxSteps] = useState(5);
  const [pricePer1k, setPricePer1k] = useState(0.002);
  const [visibleStepCount, setVisibleStepCount] = useState(2);
  const [copied, setCopied] = useState(false);

  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [review, setReview] = useState<LabReviewResult | null>(null);

  const switchTutorial = (id: string) => {
    const next = LAB_TUTORIALS.find((t) => t.id === id);
    if (!next) return;
    setSelectedId(id);
    setCode(next.code);
    setVisibleStepCount(2);
    setReview(null);
    setReviewError(null);
  };

  const activeSteps = tutorial.steps.slice(0, Math.min(visibleStepCount, maxSteps, tutorial.steps.length));
  const totalTokens = activeSteps.reduce((acc, s) => acc + s.inputTokens + s.outputTokens, 0);
  const estimatedCost = ((totalTokens / 1000) * pricePer1k).toFixed(4);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Optional
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tutorial.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReviewCode = async () => {
    setReviewLoading(true);
    setReviewError(null);
    setReview(null);
    try {
      const res = await fetch('/api/lab/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          track: tutorial.title,
          goal: tutorial.summary,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not review snippet.');
      setReview(data.review);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Review request failed.');
    } finally {
      setReviewLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="pb-6 border-b border-[#DEDAD0] dark:border-[#2A2D36] max-w-3xl">
        <p className="text-xs font-mono text-[#B91C1C] dark:text-[#F87171] font-semibold">
          Hands-on workbench · Python tutorials & trace simulator
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
          Agentic Mini-Lab
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
          Four interactive Python tutorials grounded in the weekly practice habits: re-implementing loops from scratch, shipping an MCP server, enforcing Pydantic schemas, and auditing evaluation traces.
        </p>
      </div>

      {/* Tutorial Track Selector */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
        {LAB_TUTORIALS.map((t) => {
          const active = t.id === tutorial.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTutorial(t.id)}
              className={`flex flex-col justify-between text-left rounded-sm border p-4 transition-colors cursor-pointer ${
                active
                  ? 'border-[#B91C1C] dark:border-[#F87171] bg-[#EEF2FF]/60 dark:bg-[#192236]'
                  : 'border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] hover:border-[#A1A1AA]'
              }`}
            >
              <div>
                <div className="font-mono text-xs text-[#B91C1C] dark:text-[#F87171] font-semibold">
                  {t.number} · {t.repoRef.split('·')[0].trim()}
                </div>
                <h2 className="mt-1.5 font-display text-base font-medium leading-snug text-[#18181B] dark:text-[#F4F4F5]">
                  {t.title}
                </h2>
              </div>
              <p className="mt-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">{t.habit}</p>
            </button>
          );
        })}
      </div>

      {/* Split Workspace: Editable Python Code + Interactive Trace Simulator */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Python Tutorial Editor */}
        <div className="lg:col-span-7 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B]">
            <div className="font-mono text-xs text-[#18181B] dark:text-[#F4F4F5] font-medium">
              {tutorial.filename}
              <span className="ml-2 text-[#71717A] font-normal">· {tutorial.installCmd}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-xs text-[#52525B] dark:text-[#A1A1AA] hover:text-[#B91C1C] cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#14532D]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 text-xs text-[#52525B] dark:text-[#A1A1AA] hover:text-[#B91C1C] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                .py
              </button>
            </div>
          </div>

          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            rows={20}
            aria-label="Editable Python tutorial code"
            className="w-full bg-[#151821] text-[#E4E4E7] font-mono text-xs leading-[1.65] p-4 focus:outline-none resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[#DEDAD0] dark:border-[#2A2D36] bg-[#FAF9F6] dark:bg-[#14161B]">
            <button
              type="button"
              onClick={handleReviewCode}
              disabled={reviewLoading}
              className="inline-flex items-center gap-2 rounded-sm bg-[#B91C1C] dark:bg-[#B91C1C] px-4 py-2 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {reviewLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {reviewLoading ? 'Reviewing Python...' : 'Review Snippet (Loops & Traces)'}
            </button>
            <button
              type="button"
              onClick={() => setCode(tutorial.code)}
              className="text-xs text-[#52525B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
            >
              Reset code
            </button>
          </div>
        </div>

        {/* Right: Interactive Execution Trace & Cost-per-Task Simulator */}
        <div className="lg:col-span-5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-5 space-y-5">
          <div>
            <h3 className="font-display text-lg font-medium text-[#18181B] dark:text-[#F4F4F5]">
              Interactive Trace & Cost Simulator
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              Step through the agent loop and adjust budget assumptions to see how step count changes cost-per-task.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3 border-t border-[#DEDAD0] dark:border-[#2A2D36] text-xs">
            <label className="space-y-1.5">
              <span className="text-[#52525B] dark:text-[#A1A1AA] flex justify-between">
                <span>Max steps</span>
                <span className="font-mono tabular-nums font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  {maxSteps}
                </span>
              </span>
              <input
                type="range"
                min={2}
                max={6}
                step={1}
                value={maxSteps}
                onChange={(e) => setMaxSteps(Number(e.target.value))}
                className="w-full accent-[#B91C1C]"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[#52525B] dark:text-[#A1A1AA] flex justify-between">
                <span>$/1k tokens</span>
                <span className="font-mono tabular-nums font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  ${pricePer1k.toFixed(3)}
                </span>
              </span>
              <input
                type="range"
                min={0.001}
                max={0.015}
                step={0.001}
                value={pricePer1k}
                onChange={(e) => setPricePer1k(Number(e.target.value))}
                className="w-full accent-[#B91C1C]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setVisibleStepCount((prev) =>
                  Math.min(prev + 1, Math.min(maxSteps, tutorial.steps.length))
                )
              }
              disabled={visibleStepCount >= Math.min(maxSteps, tutorial.steps.length)}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#18181B] dark:bg-[#F4F4F5] px-3 py-1.5 text-xs font-medium text-white dark:text-[#111216] disabled:opacity-40 cursor-pointer"
            >
              <StepForward className="h-3.5 w-3.5" />
              Next step
            </button>
            <button
              type="button"
              onClick={() => setVisibleStepCount(Math.min(maxSteps, tutorial.steps.length))}
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#FAF9F6] dark:hover:bg-[#1E2028] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              Run all
            </button>
            <button
              type="button"
              onClick={() => setVisibleStepCount(1)}
              className="inline-flex items-center gap-1.5 text-xs text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] px-2 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>

          <div className="divide-y divide-[#DEDAD0] dark:divide-[#2A2D36] border-t border-b border-[#DEDAD0] dark:border-[#2A2D36]">
            {activeSteps.map((s, idx) => (
              <div key={idx} className="py-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#B91C1C] dark:text-[#F87171]">
                    Step {idx + 1} · {s.phase}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      s.status === 'retry'
                        ? 'text-[#92400E] dark:text-[#FCD34D]'
                        : s.status === 'done'
                        ? 'text-[#14532D] dark:text-[#86EFAC]'
                        : 'text-[#71717A]'
                    }`}
                  >
                    {s.inputTokens + s.outputTokens} tok
                  </span>
                </div>
                <p className="text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">{s.detail}</p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-1">
            <span className="text-[#52525B] dark:text-[#A1A1AA]">
              Total: {totalTokens.toLocaleString()} tokens
            </span>
            <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Est. cost-per-task: ${estimatedCost}
            </span>
          </div>
        </div>
      </div>

      {/* Review Output */}
      {reviewError && (
        <div className="rounded-sm border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1515] p-4 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {reviewError}
        </div>
      )}

      {review && (
        <div className="rounded-sm border border-[#DEDAD0] dark:border-[#2A2D36] bg-white dark:bg-[#181A20] p-6 space-y-4">
          <h3 className="font-display text-lg font-medium text-[#18181B] dark:text-[#F4F4F5]">
            Python Code Review
          </h3>
          <p className="text-sm text-[#3F3F46] dark:text-[#D4D4D8] leading-relaxed">
            {review.summary}
          </p>
          <div className="grid gap-6 md:grid-cols-2 pt-3 border-t border-[#DEDAD0] dark:border-[#2A2D36]">
            <div>
              <p className="text-xs font-semibold text-[#14532D] dark:text-[#86EFAC]">Strengths</p>
              <ul className="mt-2 list-disc pl-4 space-y-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                {review.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#92400E] dark:text-[#FCD34D]">
                Issues to check
              </p>
              <ul className="mt-2 list-disc pl-4 space-y-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                {review.issues.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="pt-3 border-t border-[#DEDAD0] dark:border-[#2A2D36] space-y-2">
            <p className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Cost-per-task & trace advice
            </p>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              {review.costAndTraceAdvice}
            </p>
            <pre className="mt-2 overflow-x-auto rounded-sm bg-[#151821] p-3 font-mono text-xs text-[#E4E4E7]">
              <code>{review.suggestedFix}</code>
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
