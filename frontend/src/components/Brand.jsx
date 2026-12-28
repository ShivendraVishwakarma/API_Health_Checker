import "./Brand.css";

function Brand({ variant = "auth" }) {
    const tagline = variant === "auth"
        ? "MONITOR · MEASURE · STAY ONLINE"
        : "API UPTIME MONITORING";

    return (
        <span className={`brand-lockup brand-lockup--${variant}`}>
            <span className="brand-symbol" aria-hidden="true">
                <svg viewBox="0 0 32 32" fill="none">
                    <path
                        d="M4 16h6l3-8 6 16 3-8h6"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            </span>
            <span className="brand-copy">
                <span className="brand-name">
                    <span className="brand-name-highlight">API</span> Health Checker
                </span>
                <span className="brand-tagline">{tagline}</span>
            </span>
        </span>
    );
}

export default Brand;
