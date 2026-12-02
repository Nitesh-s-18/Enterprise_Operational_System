/**
 * Pure risk tier & approval routing logic:
 * - < ₹20,000: AUTO_APPROVED (LOW)
 * - ₹20,000 to < ₹60,000: MANAGER (MEDIUM)
 * - >= ₹60,000: DIRECTOR (HIGH)
 * - Finance flag raises the tier! (LOW->MEDIUM/MANAGER, MEDIUM->HIGH/DIRECTOR, HIGH->CRITICAL/DIRECTOR)
 */
export function determineApprovalTier({ amount, financeFlagged = false, settings = {} }) {
  const autoCap = settings.autoApproveThreshold ?? 20000;
  const dirCap = settings.directorApproveThreshold ?? 60000;

  let riskLevel = 'LOW';
  let requiredRole = 'AUTO';

  if (amount >= dirCap) {
    riskLevel = 'HIGH';
    requiredRole = 'DIRECTOR';
  } else if (amount >= autoCap) {
    riskLevel = 'MEDIUM';
    requiredRole = 'MANAGER';
  }

  if (financeFlagged) {
    if (riskLevel === 'LOW') {
      riskLevel = 'MEDIUM';
      requiredRole = 'MANAGER';
    } else if (riskLevel === 'MEDIUM') {
      riskLevel = 'HIGH';
      requiredRole = 'DIRECTOR';
    } else if (riskLevel === 'HIGH') {
      riskLevel = 'CRITICAL';
      requiredRole = 'DIRECTOR';
    }
  }

  return { riskLevel, requiredRole };
}
