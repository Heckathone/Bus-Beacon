import { useEffect, useMemo, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { Activity, ArrowRight, BusFront, CircleUserRound, ClipboardList, Eye, EyeOff, LockKeyhole, LogOut, MapPin, ShieldCheck, Users, Sun, Moon } from 'lucide-react';
import './access-portal.css';
import { AdminFleetMap } from './AdminFleetMap';

const API = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
type Role = 'passenger' | 'driver' | 'admin';
type User = { id: number; username: string; role: Role; display_name: string; bus_id?: string; bus_number?: string; vehicle_id?: string };
type DemoAccount = { username: string; password?: string; busNumber?: string };
type FleetBus = { id: number; bus_id: string; vehicle_id: string; bus_number: string; driver_username: string; driver_name: string; is_active: number };
type FleetInventoryBus = { bus_id: string; vehicle_id: string; bus_number: string; route_name: string; operator: string; vehicle_reg?: string | null; driver_user_id?: number | null; driver_username?: string | null; driver_name?: string | null; is_active?: number | null };
type Dashboard = { passengers: number; drivers: number; admins: number; activeTrips: number; pausedTrips: number; buses: number; routes: number; stations: number; wbtcRegisterRoutes?: number; journeyReadyRoutes?: number; fleet: FleetBus[]; driversList: FleetBus[]; activity: Array<{ id: number; action: string; entity_type: string; entity_id: string; created_at: string; username: string | null }> };
type Trip = { id: number; status: string; started_at: string; bus_id: string } | null;
type WbtcRoute = { registerEntry: number; routeNumber: string; origin: string; destination: string; recordStatus: string; operatingStatus: string; routeActivationStatus: string; publishedStoppagesTranscription: string };
type WbtcCatalog = { registerEntryCount: number; routes: WbtcRoute[] };

async function api<T>(path: string, token?: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail ?? `Request failed (${response.status})`);
  return data as T;
}

export function AccessPortal({ onPassengerContinue, theme, onToggleTheme }: { onPassengerContinue: (user: User, token: string) => void; theme: 'light' | 'dark'; onToggleTheme: (event: ReactMouseEvent<HTMLButtonElement>) => void }) {
  const [role, setRole] = useState<Role>('passenger');
  const [username, setUsername] = useState('passenger_demo');
  const [password, setPassword] = useState('Passenger@123');
  const [showPassword, setShowPassword] = useState(false);
  const [token, setToken] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [demo, setDemo] = useState<{ passenger: DemoAccount; admin: DemoAccount; drivers: DemoAccount[] } | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [allBuses, setAllBuses] = useState<FleetInventoryBus[]>([]);
  const [wbtcCatalog, setWbtcCatalog] = useState<WbtcCatalog | null>(null);
  const [routeQuery, setRouteQuery] = useState('');
  const [driverInfo, setDriverInfo] = useState<{ bus: Record<string, unknown> | null; trip: Trip; gpsMode: string } | null>(null);
  const [trip, setTrip] = useState<Trip>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<'ready' | 'boarding' | 'verified' | 'leaving' | 'rejected'>('ready');
  const [badCredentials, setBadCredentials] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  useEffect(() => { void api<typeof demo>('/api/auth/demo-accounts').then(setDemo).catch(() => setDemo(null)); }, []);
  useEffect(() => {
    if (!token || !user) return;
    if (user.role === 'admin') { void api<Dashboard>('/api/admin/dashboard', token).then(setDashboard).catch((e: Error) => setError(e.message)); void api<{ buses: FleetInventoryBus[] }>('/api/admin/buses', token).then((data) => setAllBuses(data.buses)).catch((e: Error) => setError(e.message)); void api<WbtcCatalog>('/api/catalog/wbtc').then(setWbtcCatalog).catch((e: Error) => setError(e.message)); }
    if (user.role === 'driver') void api<typeof driverInfo>('/api/driver/me', token).then((data) => { setDriverInfo(data); setTrip(data?.trip ?? null); }).catch((e: Error) => setError(e.message));
  }, [token, user]);

  const activeDemo = useMemo(() => role === 'passenger' ? demo?.passenger : role === 'admin' ? demo?.admin : (demo?.drivers.find((account) => account.username === username) ?? demo?.drivers[0]), [demo, role, username]);
  const clearRejection = () => { setError(''); setBadCredentials(false); setPhase('ready'); };
  const chooseRole = (next: Role) => {
    setRole(next); clearRejection();
    const account = next === 'passenger' ? demo?.passenger : next === 'admin' ? demo?.admin : demo?.drivers[0];
    setUsername(account?.username ?? (next === 'driver' ? 'driver_ac1' : next === 'admin' ? 'admin_demo' : 'passenger_demo'));
    setPassword(account?.password ?? '');
  };
  const login = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setBadCredentials(false); setPhase('boarding');
    const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
    try {
      const [result] = await Promise.all([api<{ access_token: string; user: User }>('/api/auth/login', undefined, { method: 'POST', body: JSON.stringify({ username, password }) }), wait(600)]);
      if (result.user.role !== role) throw new Error('That account belongs to another portal. Switch tabs.');
      sessionStorage.setItem('busbeacon_token', result.access_token);
      setPhase('verified'); await wait(500);
      setPhase('leaving'); await wait(360);
      setToken(result.access_token); setUser(result.user);
      if (result.user.role === 'passenger') onPassengerContinue(result.user, result.access_token);
    } catch (e) {
      const offline = e instanceof TypeError;
      setBadCredentials(!offline); setPhase('rejected');
      setError(offline ? "Can't reach the Bus Beacon API. Check that it's running." : e instanceof Error ? e.message : 'Unable to sign in.');
    } finally { setBusy(false); }
  };

const googleLogin = async (credential: string) => {

  if (busy || role !== 'passenger') return;

  setBusy(true);
  setError('');
  setBadCredentials(false);
  setPhase('boarding');

  const wait = (ms: number) =>
    new Promise((resolve) => window.setTimeout(resolve, ms));

  try {

    const [result] = await Promise.all([
      api<{ access_token: string; user: User }>(
        '/api/auth/google',
        undefined,
        {
          method: 'POST',
          body: JSON.stringify({
            credential
          })
        }
      ),
      wait(600)
    ]);

    if (result.user.role !== 'passenger') {
      throw new Error(
        'This account cannot access the passenger portal.'
      );
    }

    sessionStorage.setItem(
      'busbeacon_token',
      result.access_token
    );

    setPhase('verified');
    await wait(500);

    setPhase('leaving');
    await wait(360);

    setToken(result.access_token);
    setUser(result.user);

    onPassengerContinue(
      result.user,
      result.access_token
    );

  } catch (e) {

    setBadCredentials(e instanceof TypeError);
    setPhase('rejected');

    setError(
      e instanceof TypeError
        ? "Can't reach the Bus Beacon API. Check that it's running."
        : e instanceof Error
          ? e.message
          : 'Google login failed.'
    );

  } finally {

    setBusy(false);

  }
};
  const logout = () => { if (!window.confirm('Sign out of Bus Beacon? Your account and saved data will not be deleted.')) return; setToken(''); setUser(null); clearRejection(); setDashboard(null); setDriverInfo(null); setTrip(null); sessionStorage.removeItem('busbeacon_token'); setPassword(''); };
  const toggleDriver = async (driver: FleetBus) => {
    try { await api(`/api/admin/drivers/${driver.id}/active?active=${driver.is_active ? 'false' : 'true'}`, token, { method: 'POST' }); const updated = await api<Dashboard>('/api/admin/dashboard', token); setDashboard(updated); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update driver account.'); }
  };
  const tripAction = async (action: 'start' | 'pause' | 'resume' | 'end') => {
    setBusy(true); setError('');
    try { const result = await api<{ trip: Trip }>(`/api/driver/trip/${action}`, token, { method: 'POST' }); setTrip(result.trip); }
    catch (e) { setError(e instanceof Error ? e.message : 'Trip update failed.'); }
    finally { setBusy(false); }
  };


  const hasActiveTrip = trip?.status === 'in_progress' || trip?.status === 'paused';

  if (user?.role === 'driver' && token) return <div className="access-portal driver-focus-portal"><div className="portal-shell portal-dashboard driver-focus-shell"><header className="portal-header"><a className="portal-brand"><BusFront /> BUS BEACON</a><span className="portal-role">DRIVER PORTAL</span><button className="portal-logout" onClick={logout}><LogOut size={16}/> Sign out</button></header><section className="driver-focus-heading"><span className="portal-eyebrow">DRIVER OPERATIONS</span><h1>{user.bus_number ?? 'Assigned bus'}</h1><p>{String(driverInfo?.bus?.name ?? 'Assigned route loading')}</p><div className="driver-focus-meta"><span>Vehicle ID: <b>{user.vehicle_id ?? user.bus_id ?? '—'}</b></span><span className={`trip-pill ${trip?.status ?? 'idle'}`}>{trip?.status === 'in_progress' ? 'Journey in progress' : trip?.status === 'paused' ? 'Journey paused' : trip?.status === 'completed' ? 'Journey ended' : 'Journey not started'}</span></div></section><section className="driver-focus-actions" aria-label="Journey controls"><button className="driver-start-button" disabled={busy || !driverInfo || hasActiveTrip} onClick={() => void tripAction('start')}>{busy && !hasActiveTrip ? 'Starting…' : 'Start Journey'}</button><button className="driver-end-button" disabled={busy || !driverInfo || !hasActiveTrip} onClick={() => void tripAction('end')}>{busy && trip ? 'Ending…' : 'End Journey'}</button></section>{error && <p className="portal-error" role="alert">{error}</p>}<p className="driver-focus-note">Use these controls only when safely stopped. GPS status: {driverInfo?.gpsMode ?? 'connecting'}.</p></div></div>;

  if (user?.role === 'admin' && token) return <div className="access-portal"><div className="portal-shell portal-dashboard"><header className="portal-header"><a className="portal-brand"><ShieldCheck/> BUS BEACON</a><span className="portal-role">ADMIN CONTROL</span><button className="portal-logout" onClick={logout}><LogOut size={16}/> Sign out</button></header><section className="portal-welcome"><div><span className="portal-eyebrow">FLEET OPERATIONS</span><h1>Administrator console</h1><p>Overview of the current Bus Beacon catalogue and driver accounts.</p></div><span className="admin-secure"><LockKeyhole size={15}/> Restricted access</span></section>{dashboard ? <><div className="portal-stat-grid admin-stats"><article><BusFront/><small>Mapped buses</small><strong>{dashboard.buses}</strong></article><article><MapPin/><small>WBTC register routes</small><strong>{dashboard.wbtcRegisterRoutes ?? 107}</strong></article><article><Activity/><small>Journey-ready routes</small><strong>{dashboard.journeyReadyRoutes ?? 110}</strong></article><article><MapPin/><small>Stations</small><strong>{dashboard.stations}</strong></article><article><Users/><small>Drivers</small><strong>{dashboard.drivers}</strong></article><article><CircleUserRound/><small>Passengers</small><strong>{dashboard.passengers}</strong></article><article><Activity/><small>Active trips</small><strong>{dashboard.activeTrips}</strong></article></div><AdminFleetMap token={token}/><section className="portal-card"><div className="portal-card-heading"><div><span className="portal-eyebrow">FLEET DIRECTORY</span><h2>Bus & driver accounts</h2></div><span className="portal-muted">{allBuses.length} registered buses</span></div><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>Bus</th><th>Vehicle ID</th><th>Route</th><th>Driver account</th><th>Account</th><th>Access</th></tr></thead><tbody>{allBuses.map((bus) => <tr key={bus.bus_id}><td><b>{bus.bus_number}</b><small>{bus.bus_id}</small></td><td><b>{bus.vehicle_id}</b></td><td>{bus.route_name || '—'}<small>{bus.operator || 'Operator not listed'}</small></td><td>{bus.driver_name ?? 'Not assigned'}{bus.driver_username && <small>{bus.driver_username}</small>}</td><td>{bus.driver_user_id == null ? <span className="account-state disabled">No account</span> : <span className={`account-state ${bus.is_active ? 'enabled' : 'disabled'}`}>{bus.is_active ? 'Enabled' : 'Disabled'}</span>}</td><td>{bus.driver_user_id != null && <button className="driver-toggle" onClick={() => void toggleDriver({ id: bus.driver_user_id!, bus_id: bus.bus_id, vehicle_id: bus.vehicle_id, bus_number: bus.bus_number, driver_username: bus.driver_username ?? '', driver_name: bus.driver_name ?? '', is_active: bus.is_active ?? 0 })}>{bus.is_active ? 'Disable' : 'Enable'}</button>}</td></tr>)}</tbody></table></div><p className="portal-muted">Every catalogued bus has a persistent vehicle ID. Driver accounts are provisioned separately; administrators can enable or disable assigned driver accounts from this table.</p></section><section className="portal-card"><div className="portal-card-heading"><div><span className="portal-eyebrow">MASTER ROUTE REGISTER</span><h2>All WBTC routes</h2></div><span className="portal-muted">{wbtcCatalog?.registerEntryCount ?? 107} register entries</span></div><p className="portal-muted">All 107 WBTC register routes are connected to passenger journey search, alongside three separate PDF variants. Road geometry is requested on demand; original register transcription visual QA remains pending.</p><input className="route-catalog-search" value={routeQuery} onChange={(e) => setRouteQuery(e.target.value)} placeholder="Search route number, origin or destination…" aria-label="Search WBTC routes"/><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>#</th><th>Route</th><th>Origin → Destination</th><th>Readiness</th></tr></thead><tbody>{(wbtcCatalog?.routes ?? []).filter((r) => `${r.routeNumber} ${r.origin} ${r.destination}`.toLowerCase().includes(routeQuery.toLowerCase())).map((r) => <tr key={r.registerEntry}><td>{r.registerEntry}</td><td><b>{r.routeNumber}</b></td><td>{r.origin} → {r.destination}<small>{r.publishedStoppagesTranscription}</small></td><td><span className={`account-state ${r.routeActivationStatus === 'active' ? 'enabled' : 'disabled'}`}>{r.routeActivationStatus === 'active' ? 'Journey ready' : 'Pending verification'}</span></td></tr>)}</tbody></table></div></section><section className="portal-card"><div className="portal-card-heading"><div><span className="portal-eyebrow">AUDIT TRAIL</span><h2>Recent activity</h2></div><ClipboardList/></div>{dashboard.activity.length ? dashboard.activity.map((item) => <div className="audit-row" key={item.id}><span>{item.action.replaceAll('_', ' ')}</span><small>{item.username ?? 'System'} · {new Date(item.created_at + 'Z').toLocaleString()}</small></div>) : <p className="portal-muted">No administrative actions recorded yet.</p>}</section></> : <div className="portal-card">Loading administrator data…</div>}{error && <p className="portal-error">{error}</p>}</div></div>;

  const driverDemo = demo?.drivers.find((d) => d.username === username) ?? demo?.drivers[0];
  const demoRows: Array<[Role, DemoAccount]> = [
    ['passenger', demo?.passenger ?? { username: 'passenger_demo' }],
    ['driver', driverDemo ?? { username: 'driver_ac1' }],
    ['admin', demo?.admin ?? { username: 'admin_demo' }],
  ];
  const useAccount = (next: Role, account: DemoAccount) => { setRole(next); setUsername(account.username); setPassword(account.password ?? ''); clearRejection(); };
  const status = phase === 'rejected' ? 'Signal rejected' : phase === 'ready' ? 'Ready' : 'Verifying session';

  return (
    <div className="bb-access" data-theme={theme}>
      <div className="bb-shell">
        <section className="bb-overview">
          <p className="bb-badge"><i /><b>BUS BEACON</b><span>· Kolkata Transit Intelligence</span></p>
          <h1>Move through Kolkata, <em>with live clarity.</em></h1>
          <p className="bb-lede">Bus Beacon connects commuters, drivers and fleet operators through real-time simulated GPS telemetry, station-aware route discovery and arrival tracking.</p>
          <div className="bb-corridor">
            <div className="bb-corridor-head"><span>Live corridor telemetry</span><b>Simulated GPS</b></div>
            <div className="bb-rail" aria-hidden="true"><i /><i /><i /><span className="bb-beacon" /></div>
            <div className="bb-stops"><span>Howrah</span><span>Park Street</span><span>Jadavpur</span></div>
          </div>
          <ul className="bb-roles">
            <li><b>Commuters</b>Station-aware pickup &amp; live ETAs</li>
            <li><b>Drivers</b>Active route &amp; journey controls</li>
            <li><b>Admins</b>City-wide fleet &amp; route oversight</li>
          </ul>
        </section>

        <section className={`bb-card is-${phase}${badCredentials ? ' is-bad' : ''}`}>
          <div className="bb-progress" aria-hidden="true"><i /></div>
          <header className="bb-card-head">
            <div><span>City network access</span><h2>Sign in to continue</h2></div>
            <div className="bb-card-head-actions"><button className="bb-theme-toggle" type="button" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} aria-pressed={theme === 'dark'} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}<span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span></button><p className="bb-status" role="status"><i />{status}</p></div>
          </header>
          <div className="bb-tabs" role="group" aria-label="Account type">
            {(['passenger', 'driver', 'admin'] as const).map((r) => <button key={r} type="button" aria-pressed={role === r} disabled={busy} onClick={() => chooseRole(r)}>{r[0].toUpperCase() + r.slice(1)}</button>)}
          </div>
          <form onSubmit={(e) => void login(e)}>
            <label htmlFor="bb-user">Username</label>
            <input id="bb-user" autoComplete="username" value={username} disabled={busy} required onChange={(e) => { setUsername(e.target.value); clearRejection(); }} />
            <div className="bb-label-row">
              <label htmlFor="bb-pass">Password</label>
              <button type="button" className="bb-link" disabled={busy || !activeDemo?.password} onClick={() => activeDemo && useAccount(role, activeDemo)}>Fill demo credentials</button>
            </div>
            <div className="bb-password">
  <input
    id="bb-pass"
    type={showPassword ? 'text' : 'password'}
    autoComplete="current-password"
    value={password}
    disabled={busy}
    required
    aria-invalid={badCredentials}
    aria-describedby="bb-error"
    onChange={(e) => {
      setPassword(e.target.value);
      clearRejection();
    }}
  />
  <button
    type="button"
    className="bb-password-toggle"
    onClick={() => setShowPassword((prev) => !prev)}
    aria-label={showPassword ? 'Hide password' : 'Show password'}
  >
    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
  </button>
</div>
            <p id="bb-error" className="bb-error" role="alert">{error}</p>
            <button className="bb-submit" disabled={busy}>
              {phase === 'boarding' ? 'Boarding network...' : phase === 'verified' || phase === 'leaving' ? 'Access verified' : <>Sign in as {role} <ArrowRight size={17} /></>}
            </button>
          </form>
                    {role === 'passenger' && (
            <div className="bb-google-login">

              <div className="bb-divider">
                <span>OR</span>
              </div>

              <GoogleLogin
                onSuccess={(response) => {
                  if (response.credential) {
                    void googleLogin(response.credential);
                  } else {
                    setError(
                      'Google did not return an ID token.'
                    );
                  }
                }}

                onError={() => {
                  setPhase('rejected');
                  setError(
                    'Google Sign-In was unsuccessful.'
                  );
                }}

                theme="outline"
                size="large"
                shape="rectangular"
                text="continue_with"
                width="320"
              />

            </div>
          )}
          <footer>
            <button type="button" className="bb-link" aria-expanded={showDemo} aria-controls="bb-drawer" onClick={() => setShowDemo((v) => !v)}>{showDemo ? 'Hide' : 'Show'} demo access credentials</button>
            <span>Bus Beacon API</span>
          </footer>
          {showDemo && <div id="bb-drawer" className="bb-drawer">
            {demoRows.map(([r, account]) => <button key={r} type="button" disabled={busy || !account.password} onClick={() => useAccount(r, account)}><code>{account.username}</code><span>{account.password ?? 'unavailable'}</span></button>)}
            {role === 'driver' && demo?.drivers && <select aria-label="Choose demo bus account" disabled={busy} value={username} onChange={(e) => { const d = demo.drivers.find((x) => x.username === e.target.value); if (d) useAccount('driver', d); }}>{demo.drivers.map((d) => <option key={d.username} value={d.username}>{d.busNumber} · {d.username}</option>)}</select>}
          </div>}
        </section>
      </div>
    </div>
  );
}
