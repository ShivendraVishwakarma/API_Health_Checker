import { useCallback, useEffect, useMemo, useState } from "react";
import Brand from "../components/Brand";
import Footer from "../components/Footer";
import ThemeToggle from "../components/ThemeToggle";
import { apiRequest } from "../lib/api";
import "./Dashboard.css";

const emptyForm = { name: "", url: "", intervalSeconds: "60", alertsEnabled: true };

const formatTime = (value) => {
    if (!value) return "Not checked yet";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
};

const formatResponse = (value) => value === null || value === undefined ? "—" : `${value} ms`;

function StatusBadge({ status, isActive }) {
    if (!isActive) return <span className="api-status is-paused">Paused</span>;
    if (status === "up") return <span className="api-status is-up">Operational</span>;
    if (status === "down") return <span className="api-status is-down">Unavailable</span>;
    return <span className="api-status is-pending">Waiting for check</span>;
}

function ResponseChart({ series, graphType }) {
    const width = 760;
    const height = 190;
    const padding = 18;
    const colorForSeries = (index) => `hsl(${(index * 137.508 + 164) % 360} 58% 46%)`;
    const buckets = [...new Set(series.flatMap((item) => item.results.map((result) => new Date(result.checkedAt).getTime())))].sort((a, b) => a - b);
    const bucketIndexes = new Map(buckets.map((time, index) => [time, index]));
    const responseValues = series.flatMap((item) => item.results)
        .filter((result) => result.status === "up" && result.responseTimeMs !== null)
        .map((result) => result.responseTimeMs);
    const maxValue = Math.max(100, ...responseValues) * 1.15;
    const baseline = height - padding;
    const pointSpacing = buckets.length > 1 ? (width - padding * 2) / (buckets.length - 1) : width - padding * 2;
    const barWidth = Math.max(1, (pointSpacing / Math.max(series.length, 1)) * 0.76);

    if (!responseValues.length && !series.some((item) => item.results.length)) {
        return <div className="history-empty">No checks have been recorded for this period yet.</div>;
    }

    const getX = (result) => {
        const index = bucketIndexes.get(new Date(result.checkedAt).getTime()) ?? 0;
        return buckets.length <= 1 ? width / 2 : padding + index * pointSpacing;
    };
    const getY = (result) => result.status === "up" && result.responseTimeMs !== null
        ? baseline - (result.responseTimeMs / maxValue) * (height - padding * 2)
        : baseline;

    return (
        <div className="history-chart-wrap">
            <svg className="history-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Response time comparison for ${series.map((item) => item.name).join(", ")}. Red marks show failed checks.`}>
                {[0, 1, 2, 3].map((line) => {
                    const y = padding + line * ((height - padding * 2) / 3);
                    return <line key={line} x1={padding} x2={width - padding} y1={y} y2={y} className="history-grid-line" />;
                })}
                {series.map((item, seriesIndex) => {
                    const color = colorForSeries(seriesIndex);
                    const points = item.results.map((result) => ({ x: getX(result), y: getY(result), result }));
                    const linePoints = points.filter(({ result }) => result.status === "up" && result.responseTimeMs !== null)
                        .map(({ x, y }) => `${x},${y}`).join(" ");
                    const areaPoints = `${padding},${baseline} ${points.map(({ x, y }) => `${x},${y}`).join(" ")} ${width - padding},${baseline}`;
                    return (
                        <g key={item.id}>
                            {graphType === "area" && points.length > 0 && <polygon points={areaPoints} className="history-response-area" style={{ fill: color }} />}
                            {graphType === "bar" && points.map(({ x, y, result }, index) => {
                                const groupWidth = barWidth * series.length;
                                const barX = x - groupWidth / 2 + seriesIndex * barWidth;
                                return <rect key={`${result.checkedAt}-${index}`} x={barX} y={result.status === "down" ? baseline - 8 : y} width={barWidth} height={result.status === "down" ? 8 : Math.max(3, baseline - y)} rx={Math.min(2, barWidth / 2)} className={result.status === "down" ? "history-bar is-failure" : "history-bar"} style={result.status === "up" ? { fill: color } : undefined} />;
                            })}
                            {graphType !== "bar" && linePoints && <polyline points={linePoints} className="history-response-line" style={{ stroke: color }} />}
                            {graphType !== "bar" && points.map(({ x, y, result }, index) => (
                                <circle key={`${result.checkedAt}-${index}`} cx={x} cy={y} r={result.status === "down" ? 4 : 2.5} className={result.status === "down" ? "history-point is-failure" : "history-point"} style={result.status === "up" ? { fill: color } : undefined} />
                            ))}
                        </g>
                    );
                })}
            </svg>
            <div className="history-chart-legend">
                {series.map((item, index) => <span key={item.id}><i className="legend-api" style={{ backgroundColor: colorForSeries(index) }} />{item.name}</span>)}
                <span><i className="legend-failure" /> Failed check</span>
            </div>
        </div>
    );
}

function Dashboard() {
    const [user, setUser] = useState(null);
    const [pageLoading, setPageLoading] = useState(true);
    const [pageError, setPageError] = useState("");
    const [notice, setNotice] = useState("");
    const [apis, setApis] = useState([]);
    const [summary, setSummary] = useState({ total: 0, healthy: 0, down: 0, uptime24h: null, averageResponseTimeMs: null });
    const [form, setForm] = useState(emptyForm);
    const [submitting, setSubmitting] = useState(false);
    const [busyApiId, setBusyApiId] = useState("");
    const [editingId, setEditingId] = useState("");
    const [editForm, setEditForm] = useState({ name: "", url: "" });
    const [selectedMonitorId, setSelectedMonitorId] = useState("all");
    const [historyPeriod, setHistoryPeriod] = useState("24h");
    const [graphType, setGraphType] = useState(() => {
        const savedType = localStorage.getItem("api-health-checker-graph-type");
        return ["line", "bar", "area"].includes(savedType) ? savedType : "line";
    });
    const [historyResults, setHistoryResults] = useState([]);
    const [historySeries, setHistorySeries] = useState([]);
    const [historySummary, setHistorySummary] = useState(null);
    const [historyLoadedKey, setHistoryLoadedKey] = useState("");
    const [historyRefreshTick, setHistoryRefreshTick] = useState(0);
    const userInitials = user?.name?.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "U";

    const loadMonitoring = useCallback(async () => {
        const [apiData, summaryData] = await Promise.all([
            apiRequest("/api/monitors"),
            apiRequest("/api/monitors/summary")
        ]);
        setApis(apiData.apis || []);
        setSummary(summaryData);
        const availableApis = apiData.apis || [];
        setSelectedMonitorId((currentId) => currentId === "all" && availableApis.length
            ? "all"
            : availableApis.some((api) => api.id === currentId)
                ? currentId
                : availableApis.length ? "all" : "");
    }, []);

    useEffect(() => {
        const load = async () => {
            if (!sessionStorage.getItem("token")) {
                window.location.href = "/";
                return;
            }
            try {
                const data = await apiRequest("/api/auth/dashboard");
                setUser(data.user);
                await loadMonitoring();
            } catch (error) {
                if (error.status === 401) {
                    sessionStorage.clear();
                    window.location.href = "/";
                    return;
                }
                setPageError(error.message || "Unable to load the dashboard.");
            } finally {
                setPageLoading(false);
            }
        };
        void load();
    }, [loadMonitoring]);

    useEffect(() => {
        if (!selectedMonitorId) {
            return undefined;
        }
        let cancelled = false;
        const requestKey = `${selectedMonitorId}:${historyPeriod}`;
        const historyUrl = selectedMonitorId === "all"
            ? `/api/monitors/history?period=${historyPeriod}`
            : `/api/monitors/${selectedMonitorId}/history?period=${historyPeriod}`;
        apiRequest(historyUrl)
            .then((data) => {
                if (!cancelled) {
                    setHistoryResults(data.results || []);
                    setHistorySeries(data.series || []);
                    setHistorySummary(data.summary || null);
                    setHistoryLoadedKey(requestKey);
                }
            })
            .catch((error) => {
                if (!cancelled) {
                    setHistoryResults([]);
                    setHistorySeries([]);
                    setHistorySummary(null);
                    setHistoryLoadedKey(requestKey);
                    setNotice(error.message || "Could not load history.");
                }
            });
        return () => { cancelled = true; };
    }, [selectedMonitorId, historyPeriod, historyRefreshTick]);

    useEffect(() => {
        const timer = window.setInterval(() => {
            void loadMonitoring().catch(() => {});
            setHistoryRefreshTick((value) => value + 1);
        }, 30000);
        return () => window.clearInterval(timer);
    }, [loadMonitoring]);

    const selectedApi = useMemo(() => apis.find((api) => api.id === selectedMonitorId), [apis, selectedMonitorId]);
    const chartSeries = selectedMonitorId === "all"
        ? historySeries
        : selectedApi ? [{ id: selectedApi.id, name: selectedApi.name, results: historyResults }] : [];
    const historyLoading = Boolean(selectedMonitorId) && historyLoadedKey !== `${selectedMonitorId}:${historyPeriod}`;
    const historyUptime = historySummary?.uptime;
    const historyTitle = selectedMonitorId === "all" ? "All monitored APIs" : selectedApi?.name || "Select an API";

    const handleGraphTypeChange = (value) => {
        setGraphType(value);
        localStorage.setItem("api-health-checker-graph-type", value);
    };

    const handleCreate = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setNotice("");
        try {
            const data = await apiRequest("/api/monitors", { method: "POST", body: form });
            setForm(emptyForm);
            setSelectedMonitorId(data.api.id);
            setNotice("API added and its first check is complete.");
            await loadMonitoring();
        } catch (error) {
            setNotice(error.message || "Could not add this API.");
        } finally {
            setSubmitting(false);
        }
    };

    const updateApi = async (api, updates, successMessage) => {
        setBusyApiId(api.id);
        setNotice("");
        try {
            await apiRequest(`/api/monitors/${api.id}`, { method: "PATCH", body: updates });
            setNotice(successMessage);
            setEditingId("");
            await loadMonitoring();
        } catch (error) {
            setNotice(error.message || "Could not update this API.");
        } finally {
            setBusyApiId("");
        }
    };

    const handleDelete = async (api) => {
        if (!window.confirm(`Delete ${api.name} and its saved check history?`)) return;
        setBusyApiId(api.id);
        setNotice("");
        try {
            await apiRequest(`/api/monitors/${api.id}`, { method: "DELETE" });
            setNotice(`${api.name} was deleted.`);
            await loadMonitoring();
        } catch (error) {
            setNotice(error.message || "Could not delete this API.");
        } finally {
            setBusyApiId("");
        }
    };

    const handleLogout = () => {
        sessionStorage.clear();
        window.location.href = "/";
    };

    if (pageLoading) return <div className="dashboard-loading">Loading your dashboard…</div>;
    if (pageError) {
        return <div className="dashboard-loading dashboard-load-error"><p>{pageError}</p><button onClick={() => window.location.reload()}>Try again</button></div>;
    }

    return (
        <div className="dashboard-container">
            <header className="dashboard-navbar">
                <div className="dashboard-navbar-inner">
                    <a className="dashboard-brand" href="/"><Brand variant="dashboard" /></a>
                    <div className="dashboard-header-actions">
                        <ThemeToggle placement="compact" />
                        <div className="dashboard-account">
                            <div className="user-profile">
                                <span className="user-avatar" aria-hidden="true">{userInitials}</span>
                                <span className="user-profile-details"><span className="user-name" title={user?.name}>{user?.name}</span></span>
                            </div>
                            <button onClick={handleLogout}>Log out</button>
                        </div>
                    </div>
                </div>
            </header>

            <main className="dashboard-main">
                <div className="dashboard-heading">
                    <div>
                        <p className="dashboard-eyebrow">OVERVIEW</p>
                        <h1>API monitoring</h1>
                        <p className="dashboard-description">Add public endpoints and follow their availability and response times.</p>
                    </div>
                    <span className="live-label">Live checks</span>
                </div>

                {notice && <p className="dashboard-notice" role="status">{notice}</p>}

                <section className="dashboard-stats" aria-label="API summary">
                    <article className="stat-card"><span className="stat-label">Total APIs</span><strong>{summary.total}</strong></article>
                    <article className="stat-card"><span className="stat-label">Healthy</span><strong className="stat-good">{summary.healthy}</strong></article>
                    <article className="stat-card"><span className="stat-label">Down</span><strong className="stat-bad">{summary.down}</strong></article>
                    <article className="stat-card"><span className="stat-label">Uptime, last 24 hours</span><strong>{summary.uptime24h === null ? "—" : `${summary.uptime24h}%`}</strong></article>
                </section>

                <section className="monitor-form-panel">
                    <div className="section-heading">
                        <div><h2>Add an API</h2><p>The first check runs as soon as you save it.</p></div>
                    </div>
                    <form className="monitor-form" onSubmit={handleCreate}>
                        <label>API name<input value={form.name} maxLength="80" required onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Public status endpoint" /></label>
                        <label>Endpoint URL<input value={form.url} type="url" maxLength="2048" required onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://example.com/health" /></label>
                        <label>Check interval
                            <select value={form.intervalSeconds} onChange={(event) => setForm({ ...form, intervalSeconds: event.target.value })}>
                                <option value="60">Every minute</option><option value="300">Every 5 minutes</option><option value="900">Every 15 minutes</option><option value="3600">Every hour</option>
                            </select>
                        </label>
                        <label className="monitor-checkbox"><input type="checkbox" checked={form.alertsEnabled} onChange={(event) => setForm({ ...form, alertsEnabled: event.target.checked })} /> Email me after an outage is confirmed</label>
                        <button className="primary-action" disabled={submitting}>{submitting ? "Checking endpoint…" : "Add API"}</button>
                    </form>
                    <p className="form-hint">For safety, only public HTTP and HTTPS endpoints can be monitored. Local and private network addresses are blocked.</p>
                </section>

                <section className="api-list monitor-list" aria-labelledby="api-list-title">
                    <div className="api-list-heading"><div><h2 id="api-list-title">Your monitored APIs</h2><p>Checks run at the interval selected for each API.</p></div></div>
                    {!apis.length ? (
                        <div className="monitor-empty"><strong>No APIs added yet</strong><span>Add a public health endpoint above to begin monitoring.</span></div>
                    ) : (
                        <div className="monitor-card-list">
                            {apis.map((api) => (
                                <article className={`monitor-card${selectedMonitorId === api.id ? " is-selected" : ""}`} key={api.id}>
                                    {editingId === api.id ? (
                                            <form className="monitor-edit-form" onSubmit={(event) => { event.preventDefault(); void updateApi(api, { ...editForm, intervalSeconds: Number(editForm.intervalSeconds) }, "API details updated."); }}>
                                            <label>Name<input value={editForm.name} maxLength="80" required onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} /></label>
                                            <label>URL<input type="url" value={editForm.url} maxLength="2048" required onChange={(event) => setEditForm({ ...editForm, url: event.target.value })} /></label>
                                                <label>Check interval<select value={editForm.intervalSeconds} onChange={(event) => setEditForm({ ...editForm, intervalSeconds: event.target.value })}><option value="60">Every minute</option><option value="300">Every 5 minutes</option><option value="900">Every 15 minutes</option><option value="3600">Every hour</option></select></label>
                                            <div className="monitor-actions"><button className="small-action is-primary" disabled={busyApiId === api.id}>Save</button><button type="button" className="small-action" onClick={() => setEditingId("")}>Cancel</button></div>
                                        </form>
                                    ) : (
                                        <>
                                            <div className="monitor-card-main">
                                                <div className="monitor-title-row"><h3>{api.name}</h3><StatusBadge status={api.status} isActive={api.isActive} /></div>
                                                <a className="monitor-url" href={api.url} target="_blank" rel="noreferrer">{api.url}</a>
                                                {api.status === "down" && api.lastError && <p className="monitor-error">{api.lastError}</p>}
                                                <div className="monitor-meta"><span>Response <strong>{formatResponse(api.responseTimeMs)}</strong></span><span>Checked <strong>{formatTime(api.lastCheckedAt)}</strong></span><span>Every <strong>{api.intervalSeconds / 60} min</strong></span></div>
                                            </div>
                                            <div className="monitor-actions">
                                                <button className="small-action" disabled={busyApiId === api.id} onClick={() => { setEditingId(api.id); setEditForm({ name: api.name, url: api.url, intervalSeconds: String(api.intervalSeconds) }); }}>Edit</button>
                                                <button className="small-action" disabled={busyApiId === api.id} onClick={() => void updateApi(api, { isActive: !api.isActive }, api.isActive ? "Monitoring paused." : "Monitoring resumed.")}>{api.isActive ? "Pause" : "Resume"}</button>
                                                <button className="small-action" disabled={busyApiId === api.id} onClick={() => void updateApi(api, { alertsEnabled: !api.alertsEnabled }, api.alertsEnabled ? "Email alerts disabled." : "Email alerts enabled.")}>{api.alertsEnabled ? "Alerts on" : "Alerts off"}</button>
                                                <button className="small-action is-danger" disabled={busyApiId === api.id} onClick={() => void handleDelete(api)}>Delete</button>
                                                <button className="small-action is-primary" onClick={() => setSelectedMonitorId(api.id)}>History</button>
                                            </div>
                                        </>
                                    )}
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                <section className="history-panel" aria-labelledby="history-heading">
                    <div className="section-heading history-heading">
                        <div><h2 id="history-heading">Response history</h2><p>{selectedMonitorId ? historyTitle : "Add an API to view check history."}</p></div>
                        <div className="history-controls">
                            <label className="history-period">APIs
                                <select value={selectedMonitorId} onChange={(event) => setSelectedMonitorId(event.target.value)} disabled={!apis.length}>
                                    <option value="all">All APIs</option>
                                    {apis.map((api) => <option key={api.id} value={api.id}>{api.name}</option>)}
                                </select>
                            </label>
                            <label className="history-period">Time range
                                <select value={historyPeriod} onChange={(event) => setHistoryPeriod(event.target.value)} disabled={!selectedMonitorId}>
                                    <option value="24h">24 hours</option><option value="7d">7 days</option><option value="30d">30 days</option>
                                </select>
                            </label>
                            <label className="history-period">Graph type
                                <select value={graphType} onChange={(event) => handleGraphTypeChange(event.target.value)} disabled={!selectedMonitorId}>
                                    <option value="line">Line</option><option value="bar">Bar</option><option value="area">Area</option>
                                </select>
                            </label>
                        </div>
                    </div>
                    {historyLoading ? <div className="history-empty">Loading check history…</div> : selectedMonitorId ? (
                        <>
                            <div className="history-summary"><span>Uptime in this range <strong>{historyUptime === null ? "—" : `${historyUptime}%`}</strong></span><span>Saved checks <strong>{historySummary?.total || 0}</strong></span></div>
                            <ResponseChart series={chartSeries} graphType={graphType} />
                        </>
                    ) : <div className="history-empty">Your check results will appear here.</div>}
                </section>
            </main>
            <Footer />
        </div>
    );
}

export default Dashboard;
