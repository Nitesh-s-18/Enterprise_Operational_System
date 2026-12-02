import { AgentExecution, AgentActivityLog, Notification } from '../models/index.js';
import { emitSyncEvent } from './socketService.js';

export async function startAgentExecution({ order, orderIdCode, agentName, currentActivity, inputSummary = {} }) {
  const executionId = `EXEC-${agentName.slice(0, 4)}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const execution = await AgentExecution.create({
    executionId,
    order: order?._id || order || null,
    orderIdCode: orderIdCode || 'SYSTEM',
    agentName,
    status: 'RUNNING',
    currentActivity,
    startedAt: new Date(),
    inputSummary,
  });
  emitSyncEvent('agent:started', {
    executionId,
    agentName,
    orderIdCode: orderIdCode || 'SYSTEM',
    currentActivity,
  });
  return execution;
}

export async function completeAgentExecution(execution, { currentActivity, outputSummary = {} }) {
  const completedAt = new Date();
  const durationMs = Math.max(1, completedAt.getTime() - execution.startedAt.getTime());
  execution.status = 'COMPLETED';
  execution.currentActivity = currentActivity;
  execution.completedAt = completedAt;
  execution.durationMs = durationMs;
  execution.outputSummary = outputSummary;
  await execution.save();

  emitSyncEvent('agent:completed', {
    executionId: execution.executionId,
    agentName: execution.agentName,
    orderIdCode: execution.orderIdCode,
    currentActivity,
    durationMs,
  });
  return execution;
}

export async function failAgentExecution(execution, error) {
  const completedAt = new Date();
  const durationMs = Math.max(1, completedAt.getTime() - execution.startedAt.getTime());
  execution.status = 'FAILED';
  execution.currentActivity = `Failed: ${error.message}`;
  execution.completedAt = completedAt;
  execution.durationMs = durationMs;
  execution.errorMessage = error.message;
  await execution.save();

  emitSyncEvent('agent:failed', {
    executionId: execution.executionId,
    agentName: execution.agentName,
    orderIdCode: execution.orderIdCode,
    error: error.message,
    durationMs,
  });
  return execution;
}

export async function logAgentActivity({
  order = null,
  orderIdCode = 'SYSTEM',
  executionId = null,
  agentName,
  action,
  level = 'INFO',
  detail,
  durationMs = 0,
  metadata = {},
}) {
  return AgentActivityLog.create({
    timestamp: new Date(),
    order: order?._id || order || null,
    orderIdCode,
    executionId,
    agentName,
    action,
    level,
    detail,
    durationMs,
    metadata,
  });
}

export async function createNotification({ title, message, type = 'INFO', targetRole = 'ALL', orderIdCode = '', link = '/' }) {
  const doc = await Notification.create({
    title,
    message,
    type,
    targetRole,
    orderIdCode,
    link,
  });
  const roles = targetRole && targetRole !== 'ALL' ? [targetRole, 'ADMIN'] : null;
  emitSyncEvent('notification:created', { notification: doc }, { roles });
  return doc;
}
