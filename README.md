# AgentOps — Multi-Agent Enterprise Automation Platform (MERN)

AgentOps is an AI-powered multi-agent enterprise automation platform built strictly on the **MERN stack** (MongoDB, Express.js, React.js, Node.js), coordinating **six specialized AI/statistical agents** through a **LangGraph.js Orchestrator** with human-in-the-loop risk approvals.

> **Core Architecture Principle:** *"Code does the numbers, the LLM only explains."*  
> All inventory, supplier scoring, freight, anomaly detection, forecasting, and schedule slack math runs deterministically in JavaScript; Google Gemini (via LangChain.js) provides natural-language order parsing, supplier rationale, and executive management summaries with automatic deterministic rule-based fallbacks.

---

## 1. Technology Stack

- **Frontend:** React 19 (Vite), Tailwind CSS v4 (Glassmorphism UI with 3 live themes & role-tailored views), React Router DOM, Axios, Socket.IO Client, Recharts, Lucide React, React Hook Form
- **Backend:** Node.js, Express.js (ES Modules), Socket.IO (JWT-authenticated real-time rooms), Zod validation, Helmet, Morgan
- **Database:** MongoDB & Mongoose (with transaction support on replica sets and graceful fallback on standalone instances)
- **Multi-Agent & AI:** LangGraph.js (`@langchain/langgraph`), LangChain.js (`@langchain/google-genai`), Google Gemini API, custom JS statistical models (Moving Average / Exponential Smoothing + MAPE, Z-Score Anomaly Detection + Precision/Recall, Logistic Regression Delay Risk, Nearest-Neighbour Route Heuristic)
- **Auth & Security:** JWT, `bcryptjs`, backend & frontend Role-Based Access Control (`ADMIN`, `MANAGER`, `DIRECTOR`, `VIEWER`)
- **Deployment:** Docker & Docker Compose

### Project Structure
```text
├── backend/            # Express API, Socket.IO hub, 6 agents, LangGraph orchestrator, Mongoose models, Jest tests
├── frontend/           # React + Tailwind Glassmorphism UI, SocketContext, Recharts dashboards
├── docker-compose.yml  # Full-stack containerized setup with MongoDB replica set
├── .gitignore
└── README.md
```

---

## 2. Implemented Modules

1. **Storage & Inventory Agent:** Free stock (`onHand - reserved`), BOM explosion (`required = BOM * qty`), shortage detection, low-stock alerts, stock valuation, projected stock, days of cover, safety stock (`z * σ * √L`), reorder point, EOQ, ABC classification, demand forecasting with MAPE, and unusual stock-drop Z-score alerts.
2. **Customer Order Management:** Manual & Gemini natural-language order intake (`"ABC Technologies requires 500 laptops within 12 days."`), Zod validation, duplicate order blocking, BOM explosion preview, and strict status flow (`Received → Awaiting Approval → Materials Ordered → Ready for Production → In Production → Completed`).
3. **Procurement Agent:** Normalized weighted vendor scoring (`0.40 * price + 0.35 * lead + 0.25 * rating`), deadline enforcement (late vendors ranked last), landed cost, on-time rate, logistic regression delay risk prediction, draft PO creation, next-best vendor fallback on rejection, and Gemini explanations.
4. **Transport Agent:** Cheapest suitable vehicle selection (`trips = ceil(weight / capacity)`, `freightCost = distance * rate * trips`), capacity utilization %, vendor-ETA-driven scheduling, and nearest-neighbour route optimization.
5. **Finance Agent:** Net-30 payment scheduling, open payables exposure tracking, department budget checks, payables ageing (`0-30`, `31-60`, `60+` days), three-way match status, and anomaly rules (`>15%` above baseline, statistical price Z-score, duplicate POs, split POs, exposure cap).
6. **Operations Agent:** `Completion = latest ETA + production days`, `Slack = due date - completion`, risk classification (`ON_TRACK >= 2d`, `AT_RISK 0-1d`, `DELAYED < 0d`), blocker extraction, OTIF rate, and Gantt-style production task tracking.
7. **Orchestrator Agent (LangGraph.js):** Coordinates `Inventory → Procurement → Transport → Finance → Operations → ApprovalRouting & Summary` using shared workflow state, conflict resolution, duplicate orchestration blocking, and management summaries.
8. **Human Approval Workflow:** `< ₹20,000` Auto-Approved, `₹20,000–<₹60,000` Manager, `≥ ₹60,000` Director (Finance anomaly flags escalate risk tier & required role). Supports Approve, Reject (with next-best vendor proposal), and Request Modification.
9. **Dashboard & Agent Monitoring:** 11 live KPIs, 6 Recharts visualizations, live agent execution telemetry, and filterable audit logs.
10. **Reports & AI Evaluation:** Demand forecast MAPE benchmarks, anomaly Precision/Recall/F1, auto-approved vs escalated split, and agent latency metrics.
11. **User Management & Settings:** Admin user/department CRUD and configurable enterprise policy thresholds.

---

## 3. Environment Variables

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/agentops
JWT_SECRET=agentops-super-secret-jwt-key-change-in-production
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=your-google-gemini-api-key-optional
GEMINI_MODEL=gemini-2.0-flash
CORS_ORIGIN=http://localhost:5173
```
*(If `GEMINI_API_KEY` is omitted, all core operations, NL parsing, explanations, and summaries continue working via rule-based fallbacks.)*

### Frontend (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_URL=http://localhost:5000/api
```

---

## 4. Local Setup & Running

### Option A: Local Development
```bash
# 1. Install dependencies
cd backend && npm install
cd ../frontend && npm install

# 2. Seed synthetic enterprise data (requires MongoDB running on MONGODB_URI)
cd ../backend
npm run seed

# 3. Start Backend (http://localhost:5000)
npm run dev

# 4. In a new terminal, start Frontend (http://localhost:5173)
cd ../frontend
npm run dev
```

### Option B: Docker Compose (Full Stack + MongoDB Replica Set)
```bash
docker compose up --build
```
- Frontend UI: `http://localhost:3000`
- Backend API: `http://localhost:5000/api/health`
- MongoDB is initialized automatically with `--replSet rs0` and auto-seeded on first startup.

---

## 5. Demo Login Credentials

All seeded demo accounts use password: **`Password123!`**

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **ADMIN** | `admin@agentops.io` | Full access, Users/Departments, Settings, Approvals, Orders |
| **MANAGER** | `manager@agentops.io` | Create/Orchestrate orders, approve ₹20k–<₹60k POs, adjust stock |
| **DIRECTOR** | `director@agentops.io` | Approve ≥ ₹60k & Finance-flagged high-risk POs, executive monitoring |
| **VIEWER** | `viewer@agentops.io` | Read-only access across dashboards, monitoring, and reports |

---

## 6. Running Tests

Backend tests use `mongodb-memory-server`, Jest, and Supertest (no external MongoDB required):
```bash
cd backend
npm test
```

Frontend production build check:
```bash
cd frontend
npm run build
```

---

## 7. Problem Statement Alignment, AI Rationale, Limitations & Future Improvements

### Core Hackathon Deliverables
- **Centralised Dashboard (`/`):** Features an interactive **6-Step Illustrative Use Case Launcher** (enter or pick a plain-English customer order and watch all 6 agents coordinate in real time), high-signal KPIs, operational charts, and orchestrator insights.
- **Agent Activity Log (`/agents`):** Live execution metrics, latency, and filterable MongoDB audit trail of every agent action and error.
- **Human Approval Workflow (`/approvals`):** Policy-enforced approval gates (`< ₹20k` auto-approved, `₹20k–<₹60k` Manager, `≥ ₹60k` or Finance-flagged Director) with Approve, Reject (+ alternative vendor proposal), and Request Modification actions.
- **Architecture & AI View (`/architecture`):** Built-in visual documentation for judges explaining where deterministic code vs. AI/ML is used.

### Where & Why AI Is Used
| Area | Deterministic JS / Code | AI / Statistical Role (with Rule Fallback) |
| :--- | :--- | :--- |
| Order Intake | Zod validation, duplicate prevention, BOM explosion | Google Gemini extracts customer, product, qty, and deadline from plain English |
| Inventory | Available stock, shortages, safety stock, EOQ, ABC | Moving Average & Exponential Smoothing demand forecast (MAPE) + Z-score stock drops |
| Procurement | Weighted scoring (`0.40 Price + 0.35 Lead + 0.25 Rating`), deadline check | Gemini explains vendor selection trade-offs; Logistic Regression estimates vendor delay risk |
| Transport | `Trips = ceil(Weight / Capacity)`, `Freight = Distance × Rate × Trips` | Nearest-neighbour route optimization heuristic |
| Finance | Net-30 due dates, exposure cap, `>15%` price spike, duplicate/split PO checks | Statistical Z-score outlier detection with Precision/Recall evaluation |
| Operations & Orchestrator | `Completion = ETA + Prod Days`, `Slack = Due − Completion`, LangGraph.js state routing | Gemini synthesizes executive management summaries |

### Limitations & Future Improvements
- **Synthetic Data:** Seeded with 6 months of synthetic history and edge cases (stockouts, vendor delays, price spikes, duplicate POs, budget overruns) for reproducible evaluation.
- **Standalone MongoDB Fallback:** Multi-document ACID transactions engage automatically on replica-set MongoDB (`--replSet rs0` in `docker-compose.yml`), falling back cleanly to sequential operations on standalone local MongoDB.
- **Future Improvements:** Live ERP/SAP webhooks, automated email/Slack/WhatsApp approval notifications, and multi-warehouse inventory transfer routing.

---

## 8. Cloud Deployment (MongoDB Atlas + Render + Vercel / Netlify)

### Step 1: Database (MongoDB Atlas — Free M0 Cluster)
1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and allow network access (`0.0.0.0/0` for Render/Railway).
2. Copy your connection string (`mongodb+srv://<user>:<password>@cluster.mongodb.net/agentops`).

### Step 2: Backend + Socket.IO (Render Blueprint via `render.yaml`)
1. Push this repository to GitHub.
2. In [Render](https://render.com), click **New + → Blueprint** and select your GitHub repo (`render.yaml` is included in the root).
3. Set the prompted environment variables:
   - `MONGODB_URI`: Your MongoDB Atlas URI
   - `CORS_ORIGIN`: Your deployed frontend URL (e.g., `https://agentops.vercel.app`) — wildcard patterns like `https://*.vercel.app` are supported
   - `GEMINI_API_KEY`: *(optional)* Google Gemini API key
4. Deploy. On first boot, the backend connects to Atlas, seeds all demo users and enterprise data automatically (`AUTO_SEED=true`), and exposes `/api/health`.

### Step 3: Frontend (Vercel or Netlify)
1. Import the GitHub repository in **Vercel** (or **Netlify**) and set **Root Directory** to `frontend`.
2. Build settings:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add environment variable:
   - `VITE_API_URL`: `https://<your-render-backend>.onrender.com/api`
4. Deploy (`frontend/vercel.json` and `frontend/public/_redirects` handle client-side React Router paths automatically).


