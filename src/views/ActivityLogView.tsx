import React, { useMemo, useState } from 'react';
import { Activity, Search } from 'lucide-react';
import type { ActivityLogEntry, AgentProfile } from '../types/reliefgrid';
import { EmptyPanel, StatusBadge, toneForSeverity } from '../components/StatusBadge';

interface ActivityLogViewProps {
  entries: ActivityLogEntry[];
  agents: AgentProfile[];
}

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({
  entries,
  agents,
}) => {
  const [search, setSearch] = useState('');
  const [agentFilter, setAgentFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [timeFilter, setTimeFilter] = useState('ALL');

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (agentFilter === 'operator' && e.actorType !== 'operator') return false;
      if (
        agentFilter !== 'ALL' &&
        agentFilter !== 'operator' &&
        e.agentId !== agentFilter
      ) {
        return false;
      }
      if (severityFilter !== 'ALL' && e.severity !== severityFilter) return false;
      if (outcomeFilter !== 'ALL' && e.outcome !== outcomeFilter) return false;
      if (timeFilter === '09:30+' && e.timestampLabel < '09:30') return false;
      if (timeFilter === '09:00-09:29' && (e.timestampLabel < '09:00' || e.timestampLabel >= '09:30')) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          e.actor.toLowerCase().includes(q) ||
          e.affectedRecord.toLowerCase().includes(q) ||
          e.action.toLowerCase().includes(q) ||
          e.details.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [entries, agentFilter, severityFilter, outcomeFilter, timeFilter, search]);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Activity size={16} />
            Operational Audit &amp; Activity Log ({filtered.length})
          </h2>
          <div className="card-subtitle">
            Complete trail of simulated agent findings, approvals, edits, and rejected actions
          </div>
        </div>

        <div className="filter-bar">
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 9, top: 9, color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              className="input input-sm"
              style={{ paddingLeft: 28, width: 185 }}
              placeholder="Search actor, record..."
              aria-label="Search activity log"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select select-sm"
            aria-label="Filter by agent or operator"
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
          >
            <option value="ALL">All Actors</option>
            <option value="operator">Human Operators</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            className="select select-sm"
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
          >
            <option value="ALL">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            className="select select-sm"
            aria-label="Filter by outcome status"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
          >
            <option value="ALL">All Outcomes</option>
            <option value="Accepted">Accepted</option>
            <option value="Completed">Completed</option>
            <option value="Pending Approval">Pending Approval</option>
            <option value="Flagged">Flagged</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            className="select select-sm"
            aria-label="Filter by time window"
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value)}
          >
            <option value="ALL">All Times</option>
            <option value="09:30+">09:30 UTC &amp; Later</option>
            <option value="09:00-09:29">09:00–09:29 UTC</option>
          </select>
        </div>
      </div>

      <div className="table-wrap">
        {filtered.length === 0 ? (
          <div style={{ padding: 16 }}>
            <EmptyPanel
              title="No matching audit entries"
              description="Adjust filters to view historical agent findings and operator decisions."
            />
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Severity</th>
                <th>Affected Record</th>
                <th>Action &amp; Rationale</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => (
                <tr key={entry.id}>
                  <td className="tabular" style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                    {entry.timestampLabel}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{entry.actor}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                      {entry.actorType}
                    </div>
                  </td>
                  <td>
                    <StatusBadge
                      label={entry.severity.toUpperCase()}
                      tone={toneForSeverity(entry.severity)}
                    />
                  </td>
                  <td className="mono">{entry.affectedRecord}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{entry.action}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {entry.details}
                    </div>
                  </td>
                  <td>
                    <StatusBadge
                      label={entry.outcome}
                      tone={
                        entry.outcome === 'Accepted' || entry.outcome === 'Completed'
                          ? 'safe'
                          : entry.outcome === 'Rejected'
                            ? 'danger'
                            : 'warn'
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
