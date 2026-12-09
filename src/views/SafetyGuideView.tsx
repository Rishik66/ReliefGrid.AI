import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { SAFETY_GUIDES, type DisasterId } from '../data/safetyGuides';
import type { NavSection } from '../types/reliefgrid';
import { StatusBadge } from '../components/StatusBadge';

interface SafetyGuideViewProps {
  selectedDisaster: DisasterId;
  onSelectDisaster: (id: DisasterId) => void;
  onNavigate: (view: NavSection) => void;
  onLogStep?: (action: string, details: string, record?: string, toast?: string) => void;
}

const CHECKED_STORAGE_KEY = 'reliefgrid.safety.checked.v1';

export const SafetyGuideView: React.FC<SafetyGuideViewProps> = ({
  selectedDisaster,
  onSelectDisaster,
  onNavigate,
  onLogStep,
}) => {
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(CHECKED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKED_STORAGE_KEY, JSON.stringify(checkedSteps));
    } catch {
      // ignore storage errors
    }
  }, [checkedSteps]);

  const guide =
    SAFETY_GUIDES.find((g) => g.id === selectedDisaster) ?? SAFETY_GUIDES[0];

  const toggleStep = (key: string) => {
    const nextDone = !checkedSteps[key];
    setCheckedSteps((prev) => ({ ...prev, [key]: nextDone }));
    if (nextDone) {
      onLogStep?.(
        `Completed safety step (${guide.shortLabel})`,
        `Checked off step ${Number(key.split('-').pop() ?? 0) + 1} for ${guide.name}.`,
        guide.shortLabel,
        `Saved "${guide.shortLabel}" safety step progress locally.`,
      );
    }
  };

  const completedCount = guide.doNow.filter(
    (_, idx) => checkedSteps[`${guide.id}-${idx}`],
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Pick Disaster Type */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <ShieldCheck size={17} />
              Disaster Safety Instructions
            </h2>
            <div className="card-subtitle">
              Choose the emergency happening in your area to follow simple step-by-step safety instructions (works offline too)
            </div>
          </div>
          <StatusBadge label="Works Offline" tone="safe" />
        </div>
        <div className="card-body">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {SAFETY_GUIDES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${
                  item.id === guide.id ? 'btn-primary' : ''
                }`}
                onClick={() => onSelectDisaster(item.id)}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Disaster Summary */}
      <div className="banner banner-info">
        <div>
          <strong style={{ fontSize: 15 }}>{guide.name}:</strong> {guide.summary}
        </div>
        <span className="badge safe tabular">
          {completedCount} of {guide.doNow.length} steps done
        </span>
      </div>

      {/* Do Now + Avoid Grid */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <CheckCircle2 size={16} color="var(--safe-fg)" />
              What to Do Right Now
            </h3>
            <div className="card-subtitle">Check off each step as you complete it</div>
          </div>
          <div className="card-body">
            <div className="stack-list">
              {guide.doNow.map((step, idx) => {
                const key = `${guide.id}-${idx}`;
                const done = Boolean(checkedSteps[key]);
                return (
                  <label
                    key={key}
                    className="list-item-card clickable"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: 10,
                      background: done ? 'var(--safe-bg)' : undefined,
                      borderColor: done ? 'var(--safe-border)' : undefined,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleStep(key)}
                      style={{ marginTop: 3 }}
                    />
                    <span
                      style={{
                        fontSize: 13.5,
                        textDecoration: done ? 'line-through' : 'none',
                        color: done ? 'var(--text-muted)' : 'var(--text-primary)',
                      }}
                    >
                      <strong>Step {idx + 1}:</strong> {step}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <AlertTriangle size={16} color="var(--danger-fg)" />
                What NOT to Do
              </h3>
            </div>
            <div className="card-body">
              <div className="stack-list">
                {guide.doNotDo.map((warn, idx) => (
                  <div key={idx} className="list-item-card urgent">
                    <span style={{ fontSize: 13.5 }}>{warn}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Package size={16} color="var(--accent)" />
                Important Supplies to Have Ready
              </h3>
            </div>
            <div className="card-body">
              <ul style={{ margin: '0 0 12px 18px', padding: 0, display: 'grid', gap: 6 }}>
                {guide.suppliesNeeded.map((s, idx) => (
                  <li key={idx} style={{ fontSize: 13.5 }}>
                    {s}
                  </li>
                ))}
              </ul>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('deliveries')}
                >
                  <Truck size={13} /> Request Supplies
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigate('offline-maps')}
                >
                  <Download size={13} /> Open Offline Maps
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
