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
