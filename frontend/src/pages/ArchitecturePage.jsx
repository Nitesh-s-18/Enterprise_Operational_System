import { Bot, Cpu, ShieldCheck, Layers, AlertCircle, Rocket, CheckCircle2, ArrowRight } from 'lucide-react';

const AI_VS_CODE_ROWS = [
  {
    module: 'Order Intake',
    codeLogic: 'Zod schema validation, duplicate order blocking, BOM explosion',
    aiRole: 'Google Gemini parses plain-English orders into structured JSON (+ regex fallback)',
  },
  {
    module: 'Inventory Agent',
    codeLogic: 'Available = On-Hand − Reserved, Shortage, Safety Stock, EOQ, ABC, Moving Avg/Exp Smoothing MAPE',
    aiRole: 'Statistical demand forecasting & Z-score unusual stock-drop detection',
  },
  {
    module: 'Procurement Agent',
    codeLogic: 'Normalized weighted score (0.40 Price + 0.35 Lead + 0.25 Rating), deadline check, landed cost',
    aiRole: 'Gemini explains vendor trade-offs in plain English; Logistic Regression predicts delay risk',
  },
  {
    module: 'Transport Agent',
    codeLogic: 'Trips = ceil(Weight / Capacity), Freight = Distance × Rate × Trips, cheapest vehicle selection',
    aiRole: 'Nearest-neighbour route optimization heuristic for multi-stop delivery',
  },
  {
    module: 'Finance Agent',
    codeLogic: 'Net-30 exposure calculation, >15% baseline spike, duplicate PO, split PO & budget checks',
    aiRole: 'Statistical Z-score outlier detection with Precision/Recall evaluation',
  },
  {
    module: 'Operations & Orchestrator',
    codeLogic: 'Completion = ETA + Production Days, Slack = Due − Completion, LangGraph.js state routing',
    aiRole: 'Gemini generates executive management summaries for human approvers (+ template fallback)',
  },
];

const USE_CASE_STEPS = [
  { step: '1', title: 'Identify Materials', agent: 'Order + BOM', detail: 'Explodes the customer order into required raw materials and quantities.' },
  { step: '2', title: 'Check Inventory', agent: 'Inventory Agent', detail: 'Reserves free stock, flags low-stock items, and computes exact shortages.' },
  { step: '3', title: 'Compare Suppliers', agent: 'Procurement Agent', detail: 'Ranks quotations by price, lead time, and rating while enforcing deadlines.' },
  { step: '4', title: 'Propose Delivery Plan', agent: 'Transport Agent', detail: 'Selects the cheapest suitable vehicle, calculates trips & freight, and sets ETA.' },
  { step: '5', title: 'Track Execution & Delays', agent: 'Finance & Operations', detail: 'Detects price/duplicate/exposure anomalies and computes schedule slack & blockers.' },
  { step: '6', title: 'Management & Approval', agent: 'Orchestrator + Human', detail: 'Consolidates summary and routes POs to Manager/Director based on risk tier.' },
];

export function ArchitecturePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Solution Architecture &amp; AI Design</h1>
        <p className="text-sm text-slate-500">
          How AgentOps coordinates 6 specialized agents with deterministic math, LLM explanations, and human oversight
        </p>
      </div>

      {/* 6-Step Illustrative Use Case Flow */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Bot className="w-4 h-4 text-indigo-600" />
          <span>End-to-End Multi-Agent Workflow (Illustrative Use Case)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {USE_CASE_STEPS.map((item) => (
            <div key={item.step} className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Step {item.step}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">{item.agent}</span>
              </div>
              <div className="text-sm font-semibold text-slate-900">{item.title}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Where & Why AI is Used */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Where &amp; Why AI Is Used (&ldquo;Code Does the Numbers, LLM Only Explains&rdquo;)</h2>
          </div>
          <span className="text-xs text-slate-500">Zero LLM hallucination on financial or stock math</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Module / Agent</th>
                <th className="px-4 py-3">Deterministic Code &amp; Math</th>
                <th className="px-4 py-3">AI / Statistical Role (with Fallback)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {AI_VS_CODE_ROWS.map((r) => (
                <tr key={r.module} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-xs text-indigo-700 whitespace-nowrap">{r.module}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">{r.codeLogic}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.aiRole}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tech Stack, Guardrails, Limitations & Future Improvements */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Layers className="w-4 h-4 text-indigo-600" />
            <span>Architecture &amp; Stack</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span><strong>MERN Core:</strong> MongoDB (Mongoose), Express.js, React 19 (Vite + Tailwind + Recharts), Node.js.</span>
            </li>
            <li className="flex items-start gap-2">
              <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span><strong>Orchestration:</strong> LangGraph.js (`StateGraph`) passing structured state across 6 specialized JS agents.</span>
            </li>
            <li className="flex items-start gap-2">
              <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span><strong>Real-Time Sync:</strong> Authenticated Socket.IO rooms push cross-module updates without manual refresh.</span>
            </li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Validation &amp; Human Guardrails</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span><strong>Risk-Tiered Approvals:</strong> &lt; ₹20k auto-approved; ₹20k–₹60k Manager; ≥ ₹60k or finance-flagged Director.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span><strong>Backend Enforcement:</strong> Zod schemas, JWT + RBAC, duplicate order/PO/payment blocking, and shipment/production authorization gates.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span><strong>Full Audit Trail:</strong> Every agent run and human approval is persisted in MongoDB `AgentActivityLog`.</span>
            </li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            <span>Limitations &amp; Future Work</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <Rocket className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span><strong>Synthetic Data:</strong> Uses deterministic seeded enterprise data and simulated delays for reproducible evaluation.</span>
            </li>
            <li className="flex items-start gap-2">
              <Rocket className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span><strong>LLM Fallback:</strong> Works offline via rule-based fallbacks when `GEMINI_API_KEY` is omitted.</span>
            </li>
            <li className="flex items-start gap-2">
              <Rocket className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span><strong>Future Roadmap:</strong> ERP/SAP webhooks, automated email/Slack approval escalations, and multi-warehouse routing.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
