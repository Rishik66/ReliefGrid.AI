import React from 'react';
import { AlertTriangle, Calendar, MapPin, RefreshCw, Users } from 'lucide-react';
import type { Incident } from '../types/reliefgrid';
import { StatusBadge } from './StatusBadge';

interface IncidentHeaderProps {
  incidents: Incident[];
  activeIncident: Incident;
  onSelectIncident: (id: string) => void;
  onTriggerScenario: () => void;
  onSimulateEmergency: () => void;
}

export const IncidentHeader: React.FC<IncidentHeaderProps> = ({
  incidents,
  activeIncident,
  onSelectIncident,
  onTriggerScenario,
  onSimulateEmergency,
}) => {
  const statusTone =
    activeIncident.status === 'Active - Escalating'
      ? 'danger'
      : activeIncident.status === 'Active - Stabilizing'
        ? 'warn'
        : 'info';

  const friendlyStatus =
    activeIncident.status === 'Active - Escalating'
      ? 'Urgent'
      : activeIncident.status === 'Active - Stabilizing'
        ? 'Getting Better'
        : 'Watching';

  return (
    <section className="incident-header" aria-label="Current Emergency">
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="incident-title-row">
          <h1 className="incident-title">{activeIncident.name}</h1>
          <StatusBadge label={friendlyStatus} tone={statusTone} />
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
            {activeIncident.affectedPopulation.toLocaleString()} people in area
          </span>
        </div>
      </div>

      <div className="incident-controls">
        {incidents.length > 1 && (
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            <span>Area:</span>
            <select
              className="select select-sm"
              aria-label="Choose emergency area"
              value={activeIncident.id}
              onChange={(e) => onSelectIncident(e.target.value)}
            >
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onTriggerScenario}
          title="Check roads, supplies, and trucks for new delivery suggestions"
        >
          <RefreshCw size={13} aria-hidden="true" />
          Check for Updates
        </button>

        <button
          type="button"
          className="btn btn-danger-outline btn-sm"
          onClick={onSimulateEmergency}
          title="Simulate an urgent road closure, blocked route, and AI emergency reroute"
        >
          <AlertTriangle size={13} aria-hidden="true" />
          Simulate Emergency
        </button>
      </div>
    </section>
  );
};
