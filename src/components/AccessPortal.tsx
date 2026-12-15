import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Activity, BusFront, CircleUserRound, ClipboardList, LockKeyhole, LogOut, MapPin, ShieldCheck, Users } from 'lucide-react';
import './access-portal.css';
import { AdminFleetMap } from './AdminFleetMap';

const API = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
type Role = 'passenger' | 'driver' | 'admin';
type User = { id: number; username: string; role: Role; display_name: string; bus_id?: string; bus_number?: string };
type DemoAccount = { username: string; password?: string; busNumber?: string };
type FleetBus = { id: number; bus_id: string; bus_number: string; driver_username: string; driver_name: string; is_active: number };
type Dashboard = { passengers: number; drivers: number; admins: number; activeTrips: number; pausedTrips: number; buses: number; routes: number; stations: number; fleet: FleetBus[]; driversList: FleetBus[]; activity: Array<{ id: number; action: string; entity_type: string; entity_id: string; created_at: string; username: string | null }> };
type Trip = { id: number; status: string; started_at: string; bus_id: string } | null;
type WbtcRoute = { registerEntry: number; routeNumber: string; origin: string; destination: string; recordStatus: string; operatingStatus: string; routeActivationStatus: string; publishedStoppagesTranscription: string };
type WbtcCatalog = { registerEntryCount: number; routes: WbtcRoute[] };

async function api<T>(path: string, token?: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail ?? `Request failed (${response.status})`);
  return data as T;
}

export function AccessPortal({ onPassengerContinue }: { onPassengerContinue: (user: User, token: string) => void }) {
  const [role, setRole] = useState<Role>('passenger');
  const [username, setUsername] = useState('passenger_demo');
  const [password, setPassword] = useState('Passenger@123');
  const [token, setToken] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [demo, setDemo] = useState<{ passenger: DemoAccount; admin: DemoAccount; drivers: DemoAccount[] } | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [wbtcCatalog, setWbtcCatalog] = useState<WbtcCatalog | null>(null);
  const [routeQuery, setRouteQuery] = useState('');
  const [driverInfo, setDriverInfo] = useState<{ bus: Record<string, unknown> | null; trip: Trip; gpsMode: string } | null>(null);
  const [trip, setTrip] = useState<Trip>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  useEffect(() => { void api<typeof demo>('/api/auth/demo-accounts').then(setDemo).catch(() => setDemo(null)); }, []);
  useEffect(() => {
    if (!token || !user) return;
    if (user.role === 'admin') { void api<Dashboard>('/api/admin/dashboard', token).then(setDashboard).catch((e: Error) => setError(e.message)); void api<WbtcCatalog>('/api/catalog/wbtc').then(setWbtcCatalog).catch((e: Error) => setError(e.message)); }
    if (user.role === 'driver') void api<typeof driverInfo>('/api/driver/me', token).then((data) => { setDriverInfo(data); setTrip(data.trip); }).catch((e: Error) => setError(e.message));
  }, [token, user]);

  const activeDemo = useMemo(() => role === 'passenger' ? demo?.passenger : role === 'admin' ? demo?.admin : (demo?.drivers.find((account) => account.username === username) ?? demo?.drivers[0]), [demo, role, username]);
  const chooseRole = (next: Role) => {
    setRole(next); setError('');
    const account = next === 'passenger' ? demo?.passenger : next === 'admin' ? demo?.admin : demo?.drivers[0];
    setUsername(account?.username ?? (next === 'driver' ? 'driver_ac1' : next === 'admin' ? 'admin_demo' : 'passenger_demo'));
    setPassword(account?.password ?? '');
  };
  const login = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api<{ access_token: string; user: User }>('/api/auth/login', undefined, { method: 'POST', body: JSON.stringify({ username, password }) });
      if (result.user.role !== role) throw new Error('This account belongs to a different portal. Choose the matching login type.');
      setToken(result.access_token); setUser(result.user); sessionStorage.setItem('busbeacon_token', result.access_token);
      if (result.user.role === 'passenger') onPassengerContinue(result.user, result.access_token);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to sign in.'); }
    finally { setBusy(false); }
  };
  const logout = () => { setToken(''); setUser(null); setDashboard(null); setDriverInfo(null); setTrip(null); sessionStorage.removeItem('busbeacon_token'); setPassword(''); };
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


  if (user?.role === 'driver' && token) return <div className="access-portal"><div className="portal-shell portal-dashboard"><header className="portal-header"><a className="portal-brand"><BusFront /> BUS BEACON</a><span className="portal-role">DRIVER PORTAL</span><button className="portal-logout" onClick={logout}><LogOut size={16}/> Sign out</button></header><section className="portal-welcome"><div><span className="portal-eyebrow">DRIVER OPERATIONS</span><h1>Good day, {user.display_name.split('·')[0]}</h1><p>Your assigned vehicle and trip controls.</p></div><div className="portal-live"><i/> Simulated GPS {driverInfo?.gpsMode ?? 'connected'}</div></section><div className="portal-stat-grid"><article><BusFront/><small>Assigned bus</small><strong>{user.bus_number ?? '—'}</strong></article><article><MapPin/><small>Assigned route</small><strong>{String(driverInfo?.bus?.name ?? 'Route details loading')}</strong></article><article><Activity/><small>Trip status</small><strong>{trip?.status?.replace('_', ' ') ?? 'Not started'}</strong></article></div><section className="portal-card"><div className="portal-card-heading"><div><span className="portal-eyebrow">TRIP CONTROL</span><h2>Manage your trip</h2></div><span className={`trip-pill ${trip?.status ?? 'idle'}`}>{trip?.status ?? 'not started'}</span></div><p>Trip actions are linked to your account's assigned bus. You cannot select or control another vehicle.</p><div className="trip-actions">{!trip && <button disabled={busy} onClick={() => void tripAction('start')}>Start trip</button>}{trip?.status === 'in_progress' && <button disabled={busy} onClick={() => void tripAction('pause')}>Pause trip</button>}{trip?.status === 'paused' && <button disabled={busy} onClick={() => void tripAction('resume')}>Resume trip</button>}{trip && <button className="secondary" disabled={busy} onClick={() => void tripAction('end')}>End trip</button>}</div>{error && <p className="portal-error">{error}</p>}</section><section className="portal-card"><span className="portal-eyebrow">ASSIGNMENT</span><h2>{String(driverInfo?.bus?.name ?? 'Your route')}</h2><p>Bus account: <b>{user.username}</b> · Vehicle ID: <b>{user.bus_id}</b></p><p className="portal-muted">The existing city GPS simulation continues to provide map positions. Trip controls record your operational trip state.</p></section></div></div>;

  if (user?.role === 'admin' && token) return <div className="access-portal"><div className="portal-shell portal-dashboard"><header className="portal-header"><a className="portal-brand"><ShieldCheck/> BUS BEACON</a><span className="portal-role">ADMIN CONTROL</span><button className="portal-logout" onClick={logout}><LogOut size={16}/> Sign out</button></header><section className="portal-welcome"><div><span className="portal-eyebrow">FLEET OPERATIONS</span><h1>Administrator console</h1><p>Overview of the current Bus Beacon catalogue and driver accounts.</p></div><span className="admin-secure"><LockKeyhole size={15}/> Restricted access</span></section>{dashboard ? <><div className="portal-stat-grid admin-stats"><article><BusFront/><small>Mapped buses</small><strong>{dashboard.buses}</strong></article><article><MapPin/><small>WBTC register routes</small><strong>{dashboard.wbtcRegisterRoutes ?? 107}</strong></article><article><Activity/><small>Journey-ready routes</small><strong>{dashboard.journeyReadyRoutes ?? 110}</strong></article><article><MapPin/><small>Stations</small><strong>{dashboard.stations}</strong></article><article><Users/><small>Drivers</small><strong>{dashboard.drivers}</strong></article><article><CircleUserRound/><small>Passengers</small><strong>{dashboard.passengers}</strong></article><article><Activity/><small>Active trips</small><strong>{dashboard.activeTrips}</strong></article></div><AdminFleetMap token={token}/><section className="portal-card"><div className="portal-card-heading"><div><span className="portal-eyebrow">FLEET DIRECTORY</span><h2>Bus & driver accounts</h2></div><span className="portal-muted">{dashboard.fleet.length} assigned</span></div><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>Bus</th><th>Driver account</th><th>Account</th><th>Access</th></tr></thead><tbody>{dashboard.fleet.map((bus) => <tr key={bus.bus_id}><td><b>{bus.bus_number}</b><small>{bus.bus_id}</small></td><td>{bus.driver_name}<small>{bus.driver_username}</small></td><td><span className={`account-state ${bus.is_active ? 'enabled' : 'disabled'}`}>{bus.is_active ? 'Enabled' : 'Disabled'}</span></td><td><button className="driver-toggle" onClick={() => void toggleDriver(bus)}>{bus.is_active ? 'Disable' : 'Enable'}</button></td></tr>)}</tbody></table></div><p className="portal-muted">Driver accounts are attached to explicitly provisioned bus records, not automatically created for every route. Administrators can enable or disable each driver account from this table.</p></section><section className="portal-card"><div className="portal-card-heading"><div><span className="portal-eyebrow">MASTER ROUTE REGISTER</span><h2>All WBTC routes</h2></div><span className="portal-muted">{wbtcCatalog?.registerEntryCount ?? 107} register entries</span></div><p className="portal-muted">All 107 WBTC register routes are connected to passenger journey search, alongside three separate PDF variants. Road geometry is requested on demand; original register transcription visual QA remains pending.</p><input className="route-catalog-search" value={routeQuery} onChange={(e) => setRouteQuery(e.target.value)} placeholder="Search route number, origin or destination…" aria-label="Search WBTC routes"/><div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>#</th><th>Route</th><th>Origin → Destination</th><th>Readiness</th></tr></thead><tbody>{(wbtcCatalog?.routes ?? []).filter((r) => `${r.routeNumber} ${r.origin} ${r.destination}`.toLowerCase().includes(routeQuery.toLowerCase())).map((r) => <tr key={r.registerEntry}><td>{r.registerEntry}</td><td><b>{r.routeNumber}</b></td><td>{r.origin} → {r.destination}<small>{r.publishedStoppagesTranscription}</small></td><td><span className={`account-state ${r.routeActivationStatus === 'active' ? 'enabled' : 'disabled'}`}>{r.routeActivationStatus === 'active' ? 'Journey ready' : 'Pending verification'}</span></td></tr>)}</tbody></table></div></section><section className="portal-card"><div className="portal-card-heading"><div><span className="portal-eyebrow">AUDIT TRAIL</span><h2>Recent activity</h2></div><ClipboardList/></div>{dashboard.activity.length ? dashboard.activity.map((item) => <div className="audit-row" key={item.id}><span>{item.action.replaceAll('_', ' ')}</span><small>{item.username ?? 'System'} · {new Date(item.created_at + 'Z').toLocaleString()}</small></div>) : <p className="portal-muted">No administrative actions recorded yet.</p>}</section></> : <div className="portal-card">Loading administrator data…</div>}{error && <p className="portal-error">{error}</p>}</div></div>;

  return <div className="access-portal"><div className="portal-shell"><div className="portal-brand-row"><a className="portal-brand"><BusFront/> BUS BEACON</a><span className="portal-brand-caption">KOLKATA TRANSIT · LIVE NETWORK</span></div><div className="portal-login-layout"><section className="portal-intro"><span className="portal-eyebrow">SMART TRANSIT PLATFORM</span><h1>Move through the city, <em>with confidence.</em></h1><p>Live bus discovery, driver operations and fleet oversight in one connected platform.</p><div className="portal-intro-points"><span><MapPin/> Station-aware bus discovery</span><span><Activity/> Live simulated GPS network</span><span><ShieldCheck/> Secure role-based access</span></div><div className="portal-map-art"><div className="map-art-line line-a"/><div className="map-art-line line-b"/><div className="map-art-line line-c"/><i className="map-art-pin pin-a"/><i className="map-art-pin pin-b"/><i className="map-art-pin pin-c"/><div className="map-art-bus"><BusFront/></div></div></section><section className="portal-login-card"><span className="portal-eyebrow">WELCOME TO BUS BEACON</span><h2>Sign in to continue</h2><p>Choose how you want to access the platform.</p><div className="role-tabs"><button className={role === 'passenger' ? 'active' : ''} onClick={() => chooseRole('passenger')}><CircleUserRound/>Passenger</button><button className={role === 'driver' ? 'active' : ''} onClick={() => chooseRole('driver')}><BusFront/>Driver</button><button className={role === 'admin' ? 'active' : ''} onClick={() => chooseRole('admin')}><ShieldCheck/>Admin</button></div><form onSubmit={(e) => void login(e)}><label>Username<input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter username" required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" required/></label>{error && <div className="portal-error">{error}</div>}<button className="portal-submit" disabled={busy}>{busy ? 'Signing in…' : `Sign in as ${role}`}</button></form><button className="demo-toggle" onClick={() => setShowDemo((v) => !v)}>{showDemo ? 'Hide' : 'Show'} demo access credentials</button>{showDemo && <div className="demo-access"><b>{role[0].toUpperCase() + role.slice(1)} demo account</b>{activeDemo ? <><span>Username: <code>{activeDemo.username}</code></span>{activeDemo.password ? <span>Password: <code>{activeDemo.password}</code></span> : <span>Password: use the credentials provided by your administrator.</span>}</> : <span>Demo accounts are disabled or unavailable.</span>}{role === 'driver' && demo?.drivers && <select aria-label="Choose demo bus account" onChange={(e) => { const account = demo.drivers.find((d) => d.username === e.target.value); if (account) { setUsername(account.username); setPassword(account.password ?? ''); } }} value={username}>{demo.drivers.map((d) => <option key={d.username} value={d.username}>{d.busNumber} · {d.username}</option>)}</select>}</div>}<div className="portal-login-foot"><LockKeyhole size={14}/> Your access is verified by the Bus Beacon API.</div></section></div><footer className="portal-footer">BUS BEACON <span>·</span> Transit intelligence for Kolkata</footer></div></div>;
}
