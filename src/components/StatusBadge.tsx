import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';

export type BadgeTone = 'safe' | 'ok' | 'warn' | 'danger' | 'info' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  withIcon?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
  withIcon = true,
}) => {
  const icon = (() => {
    if (!withIcon) return null;
    switch (tone) {
      case 'safe':
      case 'ok':
        return <CheckCircle2 size={12} aria-hidden="true" />;
      case 'warn':
        return <AlertTriangle size={12} aria-hidden="true" />;
      case 'danger':
        return <AlertOctagon size={12} aria-hidden="true" />;
      case 'info':
        return <Info size={12} aria-hidden="true" />;
      default:
        return <Clock size={12} aria-hidden="true" />;
    }
  })();

  return (
    <span className={`badge ${tone}`}>
      {icon}
      <span>{label}</span>
    </span>
  );
};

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

export const EmptyPanel: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="empty-state" role="status">
    <div style={{ display: 'inline-flex', marginBottom: 6, color: 'var(--text-muted)' }}>
      <XCircle size={20} aria-hidden="true" />
    </div>
    <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{title}</div>
    <div style={{ fontSize: 13, marginBottom: action ? 12 : 0 }}>{description}</div>
    {action}
  </div>
);
