import React from 'react';
import { Calendar, MapPin, Play, Users } from 'lucide-react';
import type { DataFeed, Incident } from '../types/reliefgrid';
import { isFeedStale } from '../engine/coordinationEngine';
import { StatusBadge, toneForFeedStatus } from './StatusBadge';

interface IncidentHeaderProps {
  incidents: Incident[];
  activeIncident: Incident;
  feeds: DataFeed[];
  onSelectIncident: (id: string) => void;
  onTriggerScenario: () => void;
}

export const IncidentHeader: React.FC<IncidentHeaderProps> = ({
  incidents,
  activeIncident,
  feeds,
  onSelectIncident,
  onTriggerScenario,
}) => {
  const statusTone =
    activeIncident.status === 'Active - Escalating'
      ? 'danger'
      : activeIncident.status === 'Active - Stabilizing'
        ? 'warn'
        : 'info';

  return (
    <section className="incident-header" aria-label="Active Incident Summary">
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="incident-title-row">
          <h1 className="incident-title">{activeIncident.name}</h1>
          <StatusBadge label={activeIncident.status} tone={statusTone} />
          <StatusBadge label="DEMO SCENARIO" tone="warn" withIcon={false} />
        </div>
        <div className="incident-meta-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <MapPin size={13} aria-hidden="true" />
            {activeIncident.region}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Calendar size={13} aria-hidden="true" />
            {activeIncident.activePeriodLabel}
          </span>
          <span
            className="tabular"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <Users size={13} aria-hidden="true" />
            {activeIncident.affectedPopulation.toLocaleString()} est. affected
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {feeds.map((feed) => {
            const stale = isFeedStale(feed);
            return (
              <span
                key={feed.id}
                title={`${feed.sourceLabel} · Adapter: ${feed.adapterName} · ${feed.note}`}
              >
                <StatusBadge
                  label={`${feed.name}: ${feed.status}${stale ? ` (${feed.lastUpdatedMinutesAgo}m STALE)` : ` (${feed.lastUpdatedMinutesAgo}m)`}`}
                  tone={toneForFeedStatus(feed.status, stale)}
                />
              </span>
            );
          })}
        </div>
      </div>

      <div className="incident-controls">
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
          <span>Incident:</span>
          <select
            className="select select-sm"
            aria-label="Select active demo incident"
            value={activeIncident.id}
            onChange={(e) => onSelectIncident(e.target.value)}
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.name} ({inc.code})
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onTriggerScenario}
          title="Simulate an incoming hazard/supply update through the 6-agent deterministic loop"
        >
          <Play size={13} aria-hidden="true" />
          Simulate Update Cycle
        </button>
      </div>
    </section>
  );
};
