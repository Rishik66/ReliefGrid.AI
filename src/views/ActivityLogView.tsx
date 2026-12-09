import React, { useMemo, useState } from 'react';
import { Activity, Search } from 'lucide-react';
import type { ActivityLogEntry } from '../types/reliefgrid';
import { EmptyPanel, StatusBadge } from '../components/StatusBadge';

interface ActivityLogViewProps {
  entries: ActivityLogEntry[];
}

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({ entries }) => {
  const [search, setSearch] = useState('');
  const [actorFilter, setActorFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (actorFilter === 'operator' && e.actorType !== 'operator') return false;
      if (actorFilter === 'agent' && e.actorType !== 'agent') return false;
      if (outcomeFilter !== 'ALL' && e.outcome !== outcomeFilter) return false;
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
  }, [entries, actorFilter, outcomeFilter, search]);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Activity size={16} />
            History ({filtered.length})
          </h2>
          <div className="card-subtitle">
            Everything approved, skipped, or updated by your team and helpers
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
              style={{ paddingLeft: 28, width: 195 }}
              placeholder="Search history..."
              aria-label="Search history"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select select-sm"
            aria-label="Filter by who did it"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
          >
            <option value="ALL">Everyone</option>
            <option value="operator">Team Members</option>
            <option value="agent">ReliefGrid AI</option>
          </select>

          <select
            className="select select-sm"
            aria-label="Filter by result"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
          >
            <option value="ALL">All Results</option>
            <option value="Accepted">Approved</option>
            <option value="Completed">Done</option>
            <option value="Pending Approval">Waiting</option>
            <option value="Rejected">Skipped</option>
          </select>
        </div>
      </div>

      <div className="table-wrap">
        {filtered.length === 0 ? (
          <div style={{ padding: 16 }}>
            <EmptyPanel
              title="No history yet"
              description="Try clearing the search box or approve a delivery."
            />
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Who</th>
                <th scope="col">What Happened</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => (
                <tr key={entry.id}>
                  <td className="tabular" style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                    {entry.timestampLabel}
                  </td>
                  <td style={{ fontWeight: 600 }}>
                    {entry.actorType === 'agent' ? 'ReliefGrid AI' : entry.actor}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{entry.action}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {entry.details}
                    </div>
                  </td>
                  <td>
                    <StatusBadge
                      label={
                        entry.outcome === 'Accepted'
                          ? 'Approved'
                          : entry.outcome === 'Completed'
                            ? 'Done'
                            : entry.outcome === 'Rejected'
                              ? 'Skipped'
                              : 'Waiting'
                      }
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
