import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ArrowRight,
  Bot,
  Package,
  Briefcase,
  Truck,
  Landmark,
  Factory,
  Workflow,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const AGENTS = [
  { name: 'Inventory Agent', icon: Package, desc: 'Tracks free stock, explodes BOM requirements, calculates shortages, safety stock & EOQ.' },
  { name: 'Procurement Agent', icon: Briefcase, desc: 'Scores vendor quotes by price, lead time & rating while enforcing deadlines and drafting POs.' },
  { name: 'Transport Agent', icon: Truck, desc: 'Selects the cheapest suitable vehicle, computes trips & freight cost, and plans ETAs.' },
  { name: 'Finance Agent', icon: Landmark, desc: 'Monitors Net-30 payables exposure and flags >15% price spikes, Z-score outliers & duplicate POs.' },
  { name: 'Operations Agent', icon: Factory, desc: 'Calculates completion dates & slack (ON_TRACK / AT_RISK / DELAYED) and surfaces bottlenecks.' },
  { name: 'Orchestrator Agent', icon: Bot, desc: 'Coordinates all 6 agents via LangGraph.js, routes risk approvals & writes executive summaries.' },
];

const CAPABILITY_TAGS = [
  'LangGraph.js',
  'Google Gemini AI',
  'BOM Explosion',
  'Weighted Supplier Scoring',
  'Z-Score Anomaly',
  'Socket.IO Live Sync',
  'RBAC Approvals',
];

const WORKFLOW_STEPS = [
  '1. Capture Order & Explode BOM',
  '2. Check Free Stock & Flag Shortages',
  '3. Compare Suppliers & Draft POs',
  '4. Allocate Fleet & Freight Plan',
  '5. Audit Finance Risk & Schedule Slack',
  '6. Route Human Approval & Update Live',
];

export function HomePage() {
  const { user } = useAuth();

  return (
    <div className="bg-[#eaecf0] text-slate-900 pb-16">
      {/* Crisp White Editorial Hero Band */}
      <section className="bg-white border-b border-slate-200/80">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 pt-14 pb-16 text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight leading-[1.14] text-slate-900">
            Autonomous Enterprise{' '}
            <span className="inline-flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-sky-100 text-[#1d75b8] align-middle mx-1">
              <Bot className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>{' '}
            <span className="text-[#1d75b8]">Automation</span>
            <br />
            <span className="text-slate-500 font-bold">for Connected</span>{' '}
            <span className="inline-flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-slate-900 text-white align-middle mx-1">
              <Workflow className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>{' '}
            <span className="text-[#1d75b8]">Operations</span>
            <br />
            <span>built on MERN &amp;</span>{' '}
            <span className="text-[#1d75b8]">LangGraph</span>
          </h1>

          <p className="mt-6 max-w-2xl mx-auto text-base sm:text-lg text-slate-500 leading-relaxed">
            At AgentOps, six specialized AI agents coordinate inventory, procurement, transportation, finance, and
            production in real time—replacing departmental silos with deterministic calculations, live audit logs, and
            human-controlled approvals.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={user ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-sm font-semibold bg-[#1d75b8] hover:bg-[#165e96] text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5"
            >
              <span>{user ? 'Open Dashboard' : 'Get Started'}</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
            <Link
              to="/architecture"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-sm font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 transition-all duration-200 hover:-translate-y-0.5"
            >
              <span>How AI Works</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Oversized Faded Header + Elevated Soft-Gray Content Card (matching reference screenshot) */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-10">
        <div
          aria-hidden="true"
          className="text-center text-5xl sm:text-7xl font-black tracking-tight text-slate-400/45 select-none -mb-5 sm:-mb-7"
        >
          What AgentOps does
        </div>

        <div className="relative z-10 bg-[#f4f5f7] border border-white/80 rounded-[28px] shadow-[0_14px_40px_rgba(15,23,42,0.06)] p-6 sm:p-10 space-y-10">
          <p className="text-center text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            End-to-end multi-agent automation, deterministic analytics, and human oversight — built to eliminate
            enterprise silos.
          </p>

          {/* Split Showcase Card (Text + Dual Pill Buttons on Left, Visual Preview + Capability Tags on Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Multi-Agent Orchestration
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Code does the numbers, the LLM only explains. When a customer order arrives, LangGraph.js orchestrates
                Inventory, Procurement, Transport, Finance, and Operations in sequence—catching shortages, anomalies, and
                schedule delays while keeping humans in control of high-risk approvals.
              </p>

              {/* Dual Pill Buttons matching reference layout */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={user ? '/dashboard' : '/login'}
                  className="group inline-flex items-center gap-3 pr-5 pl-2 py-2 rounded-full bg-white border border-slate-200 shadow-sm hover:shadow transition-all duration-200 hover:-translate-y-0.5"
                >
                  <span className="w-9 h-9 rounded-full bg-[#1d75b8] text-white flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                  <div className="text-left leading-tight">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Workspace</div>
                    <div className="text-xs font-bold text-slate-900">{user ? 'Open Dashboard' : 'Sign In Demo'}</div>
                  </div>
                </Link>

                <Link
                  to="/architecture"
                  className="group inline-flex items-center gap-3 pr-5 pl-2 py-2 rounded-full bg-slate-950 text-white shadow-sm hover:bg-slate-900 transition-all duration-200 hover:-translate-y-0.5"
                >
                  <span className="w-9 h-9 rounded-full bg-[#1d75b8] text-white flex items-center justify-center transition-transform duration-200 group-hover:translate-x-0.5">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                  <div className="text-left leading-tight">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Blueprint</div>
                    <div className="text-xs font-bold text-white">View Architecture</div>
                  </div>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              {/* Embedded Live Workflow Preview Card */}
              <div className="rounded-2xl bg-slate-950 text-white p-6 shadow-xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-sky-400">AgentOps · LangGraph Pipeline</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    6 Agents Active
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {WORKFLOW_STEPS.map((step) => (
                    <div
                      key={step}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Capability Pills matching reference screenshot */}
              <div className="flex flex-wrap gap-2 justify-center lg:justify-start">
                {CAPABILITY_TAGS.map((tag) => (
                  <span
                    key={tag}
                    className="px-3.5 py-1.5 rounded-full bg-slate-600 text-white text-xs font-medium shadow-xs"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 6 Specialized Agents White Cards inside the Soft-Gray Content Container */}
          <div className="pt-4 border-t border-slate-200/80 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900">Six Coordinated Enterprise Agents</h3>
              <span className="text-xs text-slate-500">MongoDB single source of truth · Real-time Socket.IO sync</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {AGENTS.map((ag) => {
                const Icon = ag.icon;
                return (
                  <div
                    key={ag.name}
                    className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1d75b8] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">{ag.name}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{ag.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
