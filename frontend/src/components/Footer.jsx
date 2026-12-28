import "./Footer.css";

const currentYear = new Date().getFullYear();

function Footer({ variant = "dashboard" }) {
    return (
        <footer className={`site-footer site-footer--${variant}`}>
            <span>© {currentYear} <strong>API_Health_Checker</strong></span>
            <span className="footer-divider" aria-hidden="true">·</span>
            <span>Monitor your APIs with confidence</span>
        </footer>
    );
}

export default Footer;
