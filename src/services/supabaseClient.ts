import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { ActivityLogEntry, Incident, ReliefGridState } from '../types/reliefgrid';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

export interface SupabaseSyncStatus {
  configured: boolean;
  connected: boolean;
  projectUrl: string | null;
  userEmail: string | null;
  userId: string | null;
  lastCloudSync: string | null;
  error: string | null;
}

export async function fetchDemoIncidentsFromSupabase(): Promise<{
  incidents: Incident[] | null;
  error: string | null;
}> {
  if (!supabase) {
    return { incidents: null, error: 'Supabase env vars not configured.' };
  }

  const { data, error } = await supabase
    .from('demo_incidents')
    .select(
      'id, code, name, status, region, started_at, active_period_label, summary, affected_population, command_lead, is_demo',
    )
    .order('id', { ascending: true });

  if (error) {
    return { incidents: null, error: error.message };
  }

  const mapped: Incident[] = (data ?? []).map((row) => ({
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    status: row.status as Incident['status'],
    region: String(row.region),
    startedAt: String(row.started_at),
    activePeriodLabel: String(row.active_period_label),
    summary: String(row.summary),
    affectedPopulation: Number(row.affected_population),
    commandLead: String(row.command_lead),
    isDemo: true,
  }));

  return { incidents: mapped, error: null };
}

export async function getCurrentSupabaseUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function loadCloudWorkspace(userId: string): Promise<{
  state: ReliefGridState | null;
  error: string | null;
}> {
  if (!supabase) return { state: null, error: null };

  const { data, error } = await supabase
    .from('workspace_snapshots')
    .select('state_json')
    .eq('owner_id', userId)
    .maybeSingle();

  if (error) {
    return { state: null, error: error.message };
  }
  if (!data?.state_json) {
    return { state: null, error: null };
  }
  return { state: data.state_json as ReliefGridState, error: null };
}

export async function saveCloudWorkspace(
  userId: string,
  state: ReliefGridState,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };

  const { error } = await supabase.from('workspace_snapshots').upsert(
    {
      owner_id: userId,
      active_incident_id: state.activeIncidentId,
      scenario_step: state.scenarioStep,
      state_json: state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'owner_id' },
  );

  return { error: error ? error.message : null };
}

export async function syncActivityEntriesToCloud(
  userId: string,
  entries: ActivityLogEntry[],
): Promise<{ error: string | null }> {
  if (!supabase || entries.length === 0) return { error: null };

  const rows = entries.slice(0, 25).map((e) => ({
    owner_id: userId,
    incident_id: e.incidentId,
    client_entry_id: e.id,
    timestamp_label: e.timestampLabel,
    actor: e.actor,
    actor_type: e.actorType,
    severity: e.severity,
    affected_record: e.affectedRecord,
    action: e.action,
    outcome: e.outcome,
    details: e.details,
  }));

  const { error } = await supabase
    .from('activity_log_entries')
    .upsert(rows, { onConflict: 'owner_id,client_entry_id' });

  return { error: error ? error.message : null };
}

export async function signInSupabaseEmail(
  email: string,
  password: string,
): Promise<{ user: User | null; error: string | null }> {
  if (!supabase) return { user: null, error: 'Supabase not configured.' };
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { user: data.user ?? null, error: error ? error.message : null };
}

export async function signUpSupabaseEmail(
  email: string,
  password: string,
): Promise<{ user: User | null; needsConfirmation: boolean; error: string | null }> {
  if (!supabase) {
    return { user: null, needsConfirmation: false, error: 'Supabase not configured.' };
  }
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    return { user: null, needsConfirmation: false, error: error.message };
  }
  const needsConfirmation = Boolean(data.user && !data.session);
  return { user: data.user ?? null, needsConfirmation, error: null };
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}
