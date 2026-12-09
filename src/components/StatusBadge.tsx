import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';
import type { BadgeTone } from './statusTones';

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
