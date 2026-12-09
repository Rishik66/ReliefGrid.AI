export type BadgeTone = 'safe' | 'ok' | 'warn' | 'danger' | 'info' | 'neutral';

export function toneForSeverity(severity: string): BadgeTone {
  if (severity === 'critical') return 'danger';
  if (severity === 'high' || severity === 'medium') return 'warn';
  return 'info';
}

export function toneForDeliveryStatus(status: string): BadgeTone {
  switch (status) {
    case 'Delivered':
    case 'Ready':
      return 'safe';
    case 'In Transit':
    case 'Planned':
      return 'info';
    case 'Awaiting Approval':
    case 'Unassigned':
      return 'warn';
    case 'Delayed':
    case 'Cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function toneForOrderStatus(status: string): BadgeTone {
  switch (status) {
    case 'Delivered':
    case 'Reserved':
      return 'safe';
    case 'Dispatched':
      return 'info';
    case 'Awaiting Approval':
    case 'Draft':
      return 'warn';
    case 'Cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function toneForFeedStatus(status: string, isStale: boolean): BadgeTone {
  if (status === 'unavailable') return 'danger';
  if (status === 'delayed' || isStale) return 'warn';
  return 'safe';
}
