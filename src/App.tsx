import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { IncidentHeader } from './components/IncidentHeader';
import { useReliefStore } from './state/useReliefStore';
import { getStockStatus } from './engine/coordinationEngine';
import { listOfflineMaps } from './services/offlineMapStorage';
import { OverviewView } from './views/OverviewView';
import { LiveMapView } from './views/LiveMapView';
import { OfflineMapsView } from './views/OfflineMapsView';
import { SafetyGuideView } from './views/SafetyGuideView';
import { SuppliesView } from './views/SuppliesView';
import { DeliveriesView } from './views/DeliveriesView';
import { AgentsView } from './views/AgentsView';
import { ActivityLogView } from './views/ActivityLogView';
import { SettingsView } from './views/SettingsView';
import type { DisasterId } from './data/safetyGuides';
import type { OperationalAlert } from './types/reliefgrid';

export function App() {
  const {
    state,
    activeView,
    focusedRecordId,
    setFocusedRecordId,
    isLoadingView,
    toasts,
    offlineMode,
    queuedSyncCount,
    crisisBanner,
    supabaseStatus,
    dismissToast,
    navigateTo,
    setActiveIncident,
    setOperatorRole,
    acknowledgeAlert,
    triggerDemoScenario,
    simulateEmergencyEvent,
    dismissCrisisBanner,
    toggleOfflineMode,
    logAuditEvent,
    decideRecommendation,
    createDraftOrder,
    updateOrderStatus,
    createDeliveryRequest,
    assignVehicleToDelivery,
    updateDeliveryStatus,
    updateAutonomyPolicy,
    updateNotificationPrefs,
    resetToDemoBaseline,
    clearWorkspaceData,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncNowToCloud,
  } = useReliefStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [offlineMapsCount, setOfflineMapsCount] = useState(0);
  const [selectedDisaster, setSelectedDisaster] = useState<DisasterId>(() => {
    try {
      const saved = window.localStorage.getItem('reliefgrid.disaster.type.v1') as DisasterId | null;
      return saved || 'flood';
    } catch {
      return 'flood';
    }
  });

  const handleSelectDisaster = (id: DisasterId, openGuide = false) => {
    setSelectedDisaster(id);
    try {
      window.localStorage.setItem('reliefgrid.disaster.type.v1', id);
    } catch {
      // ignore storage errors
    }
    if (openGuide) {
      navigateTo('safety-guide');
    }
  };

  useEffect(() => {
    void listOfflineMaps()
      .then((maps) => setOfflineMapsCount(maps.length))
      .catch(() => {});
  }, []);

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
        offlineMapsCount={offlineMapsCount}
        selectedDisaster={selectedDisaster}
        onSelectDisaster={(id) => handleSelectDisaster(id, false)}
        onSelectDisasterAndOpenGuide={(id) => handleSelectDisaster(id, true)}
      />

      <div className="main-area">
        <TopBar
          incident={activeIncident}
          operator={state.operator}
          alerts={incData.alerts}
          supabaseStatus={supabaseStatus}
          offlineMode={offlineMode}
          queuedSyncCount={queuedSyncCount}
          onToggleOfflineMode={toggleOfflineMode}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onChangeRole={setOperatorRole}
          onInspectAlert={handleInspectAlert}
          onOpenSettings={(v) => navigateTo(v)}
        />

        <IncidentHeader
          incidents={state.incidents}
          activeIncident={activeIncident}
          onSelectIncident={setActiveIncident}
          onTriggerScenario={triggerDemoScenario}
          onSimulateEmergency={simulateEmergencyEvent}
        />

        {crisisBanner && (
          <div
            className="banner banner-danger"
            role="alert"
            style={{ margin: '12px 20px 0', borderRadius: 6 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={16} />
              <strong>{crisisBanner}</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigateTo('agents')}
              >
                Open AI Assistant
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={dismissCrisisBanner}
                aria-label="Dismiss crisis alert"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="workspace-body" aria-live="polite">
          {isLoadingView ? (
            <div className="card">
              <div className="card-body" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading...
              </div>
            </div>
          ) : (
            <>
              {activeView === 'overview' && (
                <OverviewView
                  incident={activeIncident}
                  lastSyncLabel={state.lastSyncLabel}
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
                  hazards={incData.hazards}
                  roads={incData.roads}
                  locations={incData.locations}
                  suppliers={incData.suppliers}
                  inventory={incData.inventory}
                  vehicles={incData.vehicles}
                  deliveries={incData.deliveries}
                  orders={incData.orders}
                  offlineMode={offlineMode}
                  onRerouteDelivery={(deliveryId) => {
                    const matchingRec = incData.recommendations.find(
                      (r) =>
                        r.status === 'Pending Review' &&
                        r.proposedAction.type === 'reroute-delivery' &&
                        r.proposedAction.deliveryId === deliveryId,
                    );
                    if (matchingRec) {
                      decideRecommendation(matchingRec.id, 'accept');
                    } else {
                      updateDeliveryStatus(deliveryId, 'In Transit');
                    }
                  }}
                  onNavigate={navigateTo}
                />
              )}

              {activeView === 'offline-maps' && (
                <OfflineMapsView
                  onCountChange={setOfflineMapsCount}
                  offlineMode={offlineMode}
                  onToggleOfflineMode={toggleOfflineMode}
                  onLogAction={logAuditEvent}
                />
              )}

              {activeView === 'safety-guide' && (
                <SafetyGuideView
                  selectedDisaster={selectedDisaster}
                  onSelectDisaster={(id) => handleSelectDisaster(id, false)}
                  onNavigate={(v) => navigateTo(v)}
                  onLogStep={logAuditEvent}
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
                  incident={activeIncident}
                  hazards={incData.hazards}
                  roads={incData.roads}
                  suppliers={incData.suppliers}
                  inventory={incData.inventory}
                  orders={incData.orders}
                  vehicles={incData.vehicles}
                  deliveries={incData.deliveries}
                  locations={incData.locations}
                  recommendations={incData.recommendations}
                  focusedRecordId={focusedRecordId}
                  onClearFocus={() => setFocusedRecordId(null)}
                  onTriggerScenario={triggerDemoScenario}
                  onDecideRecommendation={decideRecommendation}
                  onAssignVehicle={assignVehicleToDelivery}
                  onRerouteDelivery={(deliveryId) => {
                    const matchingRec = incData.recommendations.find(
                      (r) =>
                        r.status === 'Pending Review' &&
                        r.proposedAction.type === 'reroute-delivery' &&
                        r.proposedAction.deliveryId === deliveryId,
                    );
                    if (matchingRec) {
                      decideRecommendation(matchingRec.id, 'accept');
                    } else {
                      updateDeliveryStatus(deliveryId, 'In Transit');
                    }
                  }}
                  onUpdateDeliveryStatus={updateDeliveryStatus}
                  onCreateOrder={createDraftOrder}
                  onUpdateOrderStatus={updateOrderStatus}
                  onCreateRequest={createDeliveryRequest}
                  onOpenSafetyGuide={(id) => handleSelectDisaster(id, true)}
                  onNavigate={navigateTo}
                  offlineMode={offlineMode}
                />
              )}

              {activeView === 'activity' && (
                <ActivityLogView entries={incData.activityLog} />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  incident={activeIncident}
                  autonomyPolicy={state.autonomyPolicy}
                  notificationPrefs={state.notificationPrefs}
                  supabaseStatus={supabaseStatus}
                  onUpdateAutonomy={updateAutonomyPolicy}
                  onUpdateNotifications={updateNotificationPrefs}
                  onResetDemo={resetToDemoBaseline}
                  onClearData={clearWorkspaceData}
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
