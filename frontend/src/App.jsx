
import { useState } from "react";
import "./App.css";
import Brand from "./components/Brand";
import Footer from "./components/Footer";
import ThemeToggle from "./components/ThemeToggle";
import Dashboard from "./pages/Dashboard";
import Register from "./pages/Register";

function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(
    !!sessionStorage.getItem("token")
  );
  const [showRegister, setShowRegister] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoginError("");

    try {
      const response = await fetch(
        "http://localhost:5000/api/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ email, password })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setLoginError(data.message || "Login failed");
        return;
      }

      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("user", JSON.stringify(data.user));

      setIsLoggedIn(true);

    } catch (error) {
      console.error("Login error:", error);
      setLoginError("Unable to connect to the server.");
    }
  };

  if (isLoggedIn) {
    return <Dashboard />;
  }

  if (showRegister) {
    return (
      <Register
        onBackToLogin={() => setShowRegister(false)}
      />
    );
  }

  return (
    <div className="app-container">
      <ThemeToggle placement="floating" />
      <div className="login-card">
        <Brand />
        <h1>Welcome Back</h1>

        <p className="subtitle">
          Login to your account
        </p>

        {loginError && (
          <p className="login-error" role="alert">
            {loginError}
          </p>
        )}

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label>Email Address</label>

            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>

            <input
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>

          <button type="submit">
            Login
          </button>
        </form>

        <p className="register-text">
          Don't have an account?{" "}
          <a
            href="#"
            onClick={(event) => {
              event.preventDefault();
              setShowRegister(true);
            }}
          >
            Register
          </a>
        </p>
      </div>
      <Footer variant="auth" />
    </div>
  );
}

export default App;
