import { useMemo, useState } from 'react';
import { AlertOctagon, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { IncidentHeader } from './components/IncidentHeader';
import { useReliefStore } from './state/useReliefStore';
import { getStockStatus, isFeedStale } from './engine/coordinationEngine';
import { OverviewView } from './views/OverviewView';
import { LiveMapView } from './views/LiveMapView';
import { SuppliesView } from './views/SuppliesView';
import { DeliveriesView } from './views/DeliveriesView';
import { AgentsView } from './views/AgentsView';
import { ActivityLogView } from './views/ActivityLogView';
import { SettingsView } from './views/SettingsView';
import type { OperationalAlert } from './types/reliefgrid';

export function App() {
  const {
    state,
    activeView,
    focusedRecordId,
    setFocusedRecordId,
    isLoadingView,
    toasts,
    supabaseStatus,
    dismissToast,
    navigateTo,
    setActiveIncident,
    setOperatorRole,
    acknowledgeAlert,
    triggerDemoScenario,
    refreshDemoFeeds,
    decideRecommendation,
    createDraftOrder,
    updateOrderStatus,
    createDeliveryRequest,
    assignVehicleToDelivery,
    updateDeliveryStatus,
    updateAutonomyPolicy,
    updateNotificationPrefs,
    toggleSimulatedError,
    resetToDemoBaseline,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncNowToCloud,
  } = useReliefStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeIncident = useMemo(
    () =>
      state.incidents.find((i) => i.id === state.activeIncidentId) ?? state.incidents[0],
    [state.incidents, state.activeIncidentId],
  );

  const incId = activeIncident.id;

  const incData = useMemo(() => {
    const feeds = state.feeds.filter((f) => f.incidentId === incId);
    const hazards = state.hazardZones.filter((h) => h.incidentId === incId);
    const roads = state.roads.filter((r) => r.incidentId === incId);
    const locations = state.locations.filter((l) => l.incidentId === incId);
    const suppliers = state.suppliers.filter((s) => s.incidentId === incId);
    const inventory = state.inventory.filter((i) => i.incidentId === incId);
    const orders = state.orders.filter((o) => o.incidentId === incId);
    const vehicles = state.vehicles.filter((v) => v.incidentId === incId);
    const deliveries = state.deliveries.filter((d) => d.incidentId === incId);
    const alerts = state.alerts.filter((a) => a.incidentId === incId);
    const recommendations = state.recommendations.filter((r) => r.incidentId === incId);
    const agentEvents = state.agentEvents.filter((e) => e.incidentId === incId);
    const activityLog = state.activityLog.filter((l) => l.incidentId === incId);

    const pendingRecs = recommendations.filter((r) => r.status === 'Pending Review').length;
    const unassignedOrDelayed = deliveries.filter(
      (d) =>
        d.status === 'Unassigned' ||
        d.status === 'Delayed' ||
        d.status === 'Awaiting Approval',
    ).length;
    const lowStockCount = inventory.filter((item) => {
      const sup = suppliers.find((s) => s.id === item.supplierId);
      const st = getStockStatus(item, sup);
      return st === 'Low Stock' || st === 'Unavailable';
    }).length;
    const staleFeedCount = feeds.filter(isFeedStale).length;

    return {
      feeds,
      hazards,
      roads,
      locations,
      suppliers,
      inventory,
      orders,
      vehicles,
      deliveries,
      alerts,
      recommendations,
      agentEvents,
      activityLog,
      pendingRecs,
      unassignedOrDelayed,
      lowStockCount,
      staleFeedCount,
    };
  }, [state, incId]);

  const handleInspectAlert = (alert: OperationalAlert) => {
    acknowledgeAlert(alert.id);
    navigateTo(alert.targetView, alert.targetRecordId);
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeView={activeView}
        onNavigate={(v) => navigateTo(v)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pendingRecommendationsCount={incData.pendingRecs}
        unassignedOrDelayedCount={incData.unassignedOrDelayed}
        lowStockCount={incData.lowStockCount}
      />

      <div className="main-area">
        <TopBar
          incident={activeIncident}
          lastSyncLabel={state.lastSyncLabel}
          operator={state.operator}
          alerts={incData.alerts}
          staleFeedCount={incData.staleFeedCount}
          supabaseStatus={supabaseStatus}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefreshFeeds={refreshDemoFeeds}
          onChangeRole={setOperatorRole}
          onResetDemo={resetToDemoBaseline}
          onInspectAlert={handleInspectAlert}
          onOpenSettings={(v) => navigateTo(v)}
        />

        <IncidentHeader
          incidents={state.incidents}
          activeIncident={activeIncident}
          feeds={incData.feeds}
          onSelectIncident={setActiveIncident}
          onTriggerScenario={triggerDemoScenario}
        />

        <main className="workspace-body" aria-live="polite">
          {state.simulateErrorBanner && (
            <div className="banner banner-danger" role="alert">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <AlertOctagon size={16} />
                <span>
                  <strong>Simulated Feed Error Preview:</strong> Upstream weather webhook returned HTTP 503 (simulated). Cached demo data remains visible with reduced confidence.
                </span>
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => toggleSimulatedError(false)}
              >
                Dismiss
              </button>
            </div>
          )}

          {isLoadingView ? (
            <div className="card">
              <div className="card-body" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading incident operational picture...
              </div>
            </div>
          ) : (
            <>
              {activeView === 'overview' && (
                <OverviewView
                  incident={activeIncident}
                  lastSyncLabel={state.lastSyncLabel}
                  feeds={incData.feeds}
                  hazards={incData.hazards}
                  roads={incData.roads}
                  locations={incData.locations}
                  suppliers={incData.suppliers}
                  inventory={incData.inventory}
                  orders={incData.orders}
                  vehicles={incData.vehicles}
                  deliveries={incData.deliveries}
                  alerts={incData.alerts}
                  recommendations={incData.recommendations}
                  activityLog={incData.activityLog}
                  onNavigate={navigateTo}
                  onInspectAlert={handleInspectAlert}
                  onDecideRecommendation={(id, dec) => decideRecommendation(id, dec)}
                />
              )}

              {activeView === 'map' && (
                <LiveMapView
                  incident={activeIncident}
                  lastSyncLabel={state.lastSyncLabel}
                  feeds={incData.feeds}
                  hazards={incData.hazards}
                  roads={incData.roads}
                  locations={incData.locations}
                  suppliers={incData.suppliers}
                  inventory={incData.inventory}
                  vehicles={incData.vehicles}
                  deliveries={incData.deliveries}
                  orders={incData.orders}
                  onNavigate={navigateTo}
                />
              )}

              {activeView === 'supplies' && (
                <SuppliesView
                  suppliers={incData.suppliers}
                  inventory={incData.inventory}
                  orders={incData.orders}
                  deliveries={incData.deliveries}
                  locations={incData.locations}
                  feeds={incData.feeds}
                  focusedRecordId={focusedRecordId}
                  onClearFocus={() => setFocusedRecordId(null)}
                  onCreateOrder={createDraftOrder}
                  onUpdateOrderStatus={updateOrderStatus}
                />
              )}

              {activeView === 'deliveries' && (
                <DeliveriesView
                  deliveries={incData.deliveries}
                  vehicles={incData.vehicles}
                  suppliers={incData.suppliers}
                  inventory={incData.inventory}
                  locations={incData.locations}
                  agents={state.agents}
                  focusedRecordId={focusedRecordId}
                  onClearFocus={() => setFocusedRecordId(null)}
                  onCreateRequest={createDeliveryRequest}
                  onAssignVehicle={assignVehicleToDelivery}
                  onUpdateStatus={updateDeliveryStatus}
                />
              )}

              {activeView === 'agents' && (
                <AgentsView
                  agents={state.agents}
                  recommendations={incData.recommendations}
                  agentEvents={incData.agentEvents}
                  suppliers={incData.suppliers}
                  vehicles={incData.vehicles}
                  autonomyPolicy={state.autonomyPolicy}
                  focusedRecordId={focusedRecordId}
                  onClearFocus={() => setFocusedRecordId(null)}
                  onTriggerScenario={triggerDemoScenario}
                  onDecideRecommendation={decideRecommendation}
                  onNavigate={navigateTo}
                />
              )}

              {activeView === 'activity' && (
                <ActivityLogView
                  entries={incData.activityLog}
                  agents={state.agents}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  incident={activeIncident}
                  feeds={incData.feeds}
                  autonomyPolicy={state.autonomyPolicy}
                  notificationPrefs={state.notificationPrefs}
                  integrations={state.integrations}
                  simulateErrorBanner={state.simulateErrorBanner}
                  supabaseStatus={supabaseStatus}
                  onUpdateAutonomy={updateAutonomyPolicy}
                  onUpdateNotifications={updateNotificationPrefs}
                  onToggleErrorBanner={toggleSimulatedError}
                  onRefreshFeeds={refreshDemoFeeds}
                  onResetDemo={resetToDemoBaseline}
                  onSignInCloud={signInCloud}
                  onSignUpCloud={signUpCloud}
                  onSignOutCloud={signOutCloud}
                  onSyncNowCloud={syncNowToCloud}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Toast Feedback */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast ${toast.tone}`}>
              <span>{toast.text}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  padding: 2,
                }}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
