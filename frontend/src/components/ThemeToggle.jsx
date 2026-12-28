import { useState } from "react";
import "./ThemeToggle.css";

function ThemeToggle({ placement = "floating" }) {
    const [isDark, setIsDark] = useState(
        document.documentElement.dataset.theme === "dark"
    );

    const toggleTheme = () => {
        const nextIsDark = !isDark;
        const theme = nextIsDark ? "dark" : "light";

        document.documentElement.dataset.theme = theme;
        localStorage.setItem("api-health-checker-theme", theme);
        setIsDark(nextIsDark);
    };

    return (
        <button
            className={`theme-toggle theme-toggle--${placement}`}
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-label="Dark mode"
            title={isDark ? "Turn off dark mode" : "Turn on dark mode"}
            onClick={toggleTheme}
        >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                {isDark ? (
                    <path
                        d="M20.2 15.2A8.2 8.2 0 0 1 8.8 3.8 8.4 8.4 0 1 0 20.2 15.2Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                ) : (
                    <>
                        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
                        <path
                            d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                        />
                    </>
                )}
            </svg>
            <span className="theme-toggle-label">Dark mode</span>
            <span className="theme-switch-track" aria-hidden="true">
                <span className="theme-switch-thumb" />
            </span>
        </button>
    );
}

export default ThemeToggle;
