
import { useEffect, useState } from "react";
import Brand from "../components/Brand";
import Footer from "../components/Footer";
import ThemeToggle from "../components/ThemeToggle";
import "./Dashboard.css";

function Dashboard() {
    const [user, setUser] = useState(null);
    const [message, setMessage] = useState("Loading...");
    const userInitials = user?.name
        ?.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0))
        .join("")
        .toUpperCase() || "U";

    useEffect(() => {
        const fetchDashboard = async () => {
            try {
                const token = sessionStorage.getItem("token");

                if (!token) {
                    window.location.href = "/";
                    return;
                }

                const response = await fetch(
                    "http://localhost:5000/api/auth/dashboard",
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    sessionStorage.clear();
                    window.location.href = "/";
                    return;
                }

                setUser(data.user);
                setMessage("");
            } catch (error) {
                console.error("Dashboard error:", error);
                setMessage("Unable to connect to server.");
            }
        };

        fetchDashboard();
    }, []);

    const handleLogout = () => {
        sessionStorage.clear();
        window.location.href = "/";
    };

    if (message) {
        return <div className="dashboard-loading">{message}</div>;
    }

    return (
        <div className="dashboard-container">
            <header className="dashboard-navbar">
                <div className="dashboard-navbar-inner">
                    <a className="dashboard-brand" href="/">
                        <Brand variant="dashboard" />
                    </a>
                    <div className="dashboard-header-actions">
                        <ThemeToggle placement="compact" />
                        <div className="dashboard-account">
                            <div className="user-profile">
                                <span className="user-avatar" aria-hidden="true">
                                    {userInitials}
                                </span>
                                <span className="user-profile-details">
                                    <span className="user-name" title={user?.name}>
                                        {user?.name}
                                    </span>
                                </span>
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
                        <h1>API status</h1>
                        <p className="dashboard-description">
                            A simple view of the APIs you want to keep an eye on.
                        </p>
                    </div>
                    <span className="sample-label">Sample data</span>
                </div>

                <p className="sample-notice">
                    Preview only — continuous API checks are not connected yet.
                </p>

                <section className="dashboard-stats" aria-label="API summary">
                    <article className="stat-card">
                        <span className="stat-label">Total APIs</span>
                        <strong>3</strong>
                    </article>
                    <article className="stat-card">
                        <span className="stat-label">Healthy</span>
                        <strong className="stat-good">2</strong>
                    </article>
                    <article className="stat-card">
                        <span className="stat-label">Down</span>
                        <strong className="stat-bad">1</strong>
                    </article>
                    <article className="stat-card">
                        <span className="stat-label">Average response</span>
                        <strong>180 <small>ms</small></strong>
                    </article>
                </section>

                <section className="api-list" aria-labelledby="api-list-title">
                    <div className="api-list-heading">
                        <div>
                            <h2 id="api-list-title">Monitored APIs</h2>
                            <p>Example endpoints and their latest check</p>
                        </div>
                    </div>
                    <div className="api-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>API</th>
                                    <th>Status</th>
                                    <th>Response time</th>
                                    <th>Last checked</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td>
                                        <strong>Users API</strong>
                                        <span>api.example.com/users</span>
                                    </td>
                                    <td><span className="api-status is-up">Operational</span></td>
                                    <td>142 ms</td>
                                    <td>Just now</td>
                                </tr>
                                <tr>
                                    <td>
                                        <strong>Payments API</strong>
                                        <span>api.example.com/payments</span>
                                    </td>
                                    <td><span className="api-status is-down">Unavailable</span></td>
                                    <td>Timeout</td>
                                    <td>1 min ago</td>
                                </tr>
                                <tr>
                                    <td>
                                        <strong>Auth API</strong>
                                        <span>api.example.com/auth/health</span>
                                    </td>
                                    <td><span className="api-status is-up">Operational</span></td>
                                    <td>218 ms</td>
                                    <td>1 min ago</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>
            </main>
            <Footer />
        </div>
    );
}

export default Dashboard;
