import { AgentExecution, AgentActivityLog, Notification, Setting } from '../models/index.js';

const AGENT_ROSTER = [
  { name: 'ORCHESTRATOR', title: 'Orchestrator Agent', role: 'LangGraph Multi-Agent Coordinator & Summary Engine' },
  { name: 'INVENTORY', title: 'Inventory Agent', role: 'BOM Explosion, Free Stock Reservation & EOQ Forecasting' },
  { name: 'PROCUREMENT', title: 'Procurement Agent', role: 'Weighted Supplier Scoring, Deadlines & Draft POs' },
  { name: 'TRANSPORT', title: 'Transport Agent', role: 'Cheapest Vehicle Allocation, Freight & Route Optimization' },
  { name: 'FINANCE', title: 'Finance Agent', role: 'Exposure Caps, Duplicate PO & Z-Score Anomaly Detection' },
  { name: 'OPERATIONS', title: 'Operations Agent', role: 'Production Slack, Bottlenecks & Critical Path Tracking' },
];

export async function getAgentMonitoring(req, res, next) {
  try {
    const { orderIdCode, agentName, level, limit = 100 } = req.query;

    const logFilter = {};
    if (orderIdCode) logFilter.orderIdCode = new RegExp(orderIdCode, 'i');
    if (agentName) logFilter.agentName = agentName;
    if (level) logFilter.level = level;

    const [executions, logs] = await Promise.all([
      AgentExecution.find({}).sort({ startedAt: -1 }).limit(200).lean(),
      AgentActivityLog.find(logFilter).sort({ timestamp: -1 }).limit(Number(limit)).lean(),
    ]);

    const agents = AGENT_ROSTER.map((def) => {
      const agentExecs = executions.filter((e) => e.agentName === def.name);
      const latest = agentExecs[0] || null;
      const completedCount = agentExecs.filter((e) => e.status === 'COMPLETED').length;
      const failedCount = agentExecs.filter((e) => e.status === 'FAILED').length;
      const runningCount = agentExecs.filter((e) => e.status === 'RUNNING').length;
      const avgDurationMs = completedCount
        ? Math.round(
            agentExecs
              .filter((e) => e.status === 'COMPLETED')
              .reduce((acc, e) => acc + (e.durationMs || 0), 0) / completedCount
          )
        : 0;

      return {
        ...def,
        status: runningCount > 0 ? 'RUNNING' : latest?.status || 'IDLE',
        currentActivity: latest?.currentActivity || 'Standing by for next order',
        lastExecutionAt: latest?.completedAt || latest?.startedAt || null,
        lastDurationMs: latest?.durationMs || 0,
        avgDurationMs,
        tasksCompleted: completedCount,
        failedTasks: failedCount,
        lastOrderId: latest?.orderIdCode || null,
      };
    });

    res.json({ agents, executions: executions.slice(0, 30), logs });
  } catch (err) {
    next(err);
  }
}

export async function listNotifications(req, res, next) {
  try {
    const role = req.user.role;
    const notifications = await Notification.find({
      targetRole: { $in: ['ALL', role] },
    })
      .sort({ createdAt: -1 })
      .limit(25);
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    await Notification.updateOne({ _id: req.params.id }, { $set: { isRead: true } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function getSettings(req, res, next) {
  try {
    let settings = await Setting.findOne({ key: 'GLOBAL' });
    if (!settings) {
      settings = await Setting.create({ key: 'GLOBAL' });
    }
    res.json({ settings });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req, res, next) {
  try {
    const settings = await Setting.findOneAndUpdate(
      { key: 'GLOBAL' },
      { $set: req.validatedBody },
      { new: true, upsert: true }
    );
    res.json({ settings });
  } catch (err) {
    next(err);
  }
}
