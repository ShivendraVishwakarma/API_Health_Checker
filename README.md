# API_Health_Checker

API_Health_Checker is a web app for monitoring public HTTP and HTTPS endpoints. Users can register, sign in, add endpoints, view check history, and receive email alerts for confirmed outages and recoveries.

## Features

- React 19 frontend served and built with Vite.
- Express 5 backend running on Node.js.
- MongoDB and Mongoose store users, monitored endpoints, and check results.
- Passwords are hashed with bcrypt. Login issues a one-hour JWT used to protect dashboard and monitoring routes.
- Users can add, edit, pause, resume, and delete up to 50 monitored endpoints each.
- Check intervals are one minute by default, with five-minute, fifteen-minute, and hourly options.
- New endpoints are checked immediately. Active endpoints are checked again on their selected schedule.
- HTTP and HTTPS requests have a ten-second timeout. Local and private network addresses are blocked to reduce server-side request forgery risk.
- Two consecutive failures trigger an outage email when alerts are enabled. A recovery email is sent when a later check succeeds.
- Check history is kept for up to 30 days. The dashboard can compare all monitored APIs or show one API as a line, bar, or area graph. It also shows check-based uptime and current status.

## Current limitations

- The scheduler runs inside the backend process. Run one backend instance so checks are not duplicated. A multi-instance production setup needs a dedicated worker or shared job lock.
- Gmail credentials are needed for registration and monitoring emails. The rest of the app can run without email configured, but email delivery will fail.
- JWTs are currently stored in browser `sessionStorage`. Review safer token handling before a public production launch.
- Automated backend tests cover HTTP app behavior and URL safety. Live Atlas and Gmail integration tests still need configured services.

## Requirements

- Node.js 20.19 or newer and npm.
- MongoDB 5 or newer, locally or in MongoDB Atlas.
- Gmail account and App Password for email delivery.

## Setup on Windows PowerShell

Open two PowerShell windows in the project folder.

### 1. Configure and start the backend

```powershell
cd .\backend
npm.cmd install
Copy-Item .env.example .env
```

Edit `backend\.env` and set `MONGO_URI` to your MongoDB connection string. Set `JWT_SECRET` to a private random value with at least 32 characters. To create one locally, run:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

For email delivery, fill in `EMAIL_USER`, `EMAIL_PASS`, and `ADMIN_EMAIL`. `EMAIL_PASS` should be a Gmail App Password. Keep `.env` private and out of Git.

Start the backend from the `backend` folder:

```powershell
npm.cmd run dev
```

The backend listens on port `5000` by default. It waits for MongoDB before accepting requests.

### 2. Configure and start the frontend

In the second PowerShell window:

```powershell
cd .\frontend
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

Open the URL printed by Vite, usually `http://localhost:5173`. The frontend API address defaults to `http://localhost:5000` and can be changed with `VITE_API_BASE_URL` in `frontend\.env`.

If using Atlas, allow your current public IP in Atlas Network Access. The MongoDB database user also needs permission to read and write the database named in `MONGO_URI`.

## API routes

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/` | Backend status |
| `GET` | `/health` | Basic health response |
| `POST` | `/api/auth/register` | Register a user |
| `POST` | `/api/auth/login` | Log in and receive a JWT |
| `GET` | `/api/auth/dashboard` | Get the signed-in user profile |
| `GET` | `/api/monitors` | List the signed-in user's APIs |
| `GET` | `/api/monitors/summary` | Get status totals, 24-hour check-based uptime, and average response time |
| `POST` | `/api/monitors` | Add and immediately check an API |
| `PATCH` | `/api/monitors/:id` | Edit, pause, resume, or change alerts for an owned API |
| `DELETE` | `/api/monitors/:id` | Delete an owned API and its history |
| `GET` | `/api/monitors/history?period=24h` | Compare all owned APIs over `24h`, `7d`, or `30d` |
| `GET` | `/api/monitors/:id/history?period=24h` | Get history for `24h`, `7d`, or `30d` |
| `GET` | `/test-email` | Optional development email check |

Protected requests use this header:

```text
Authorization: Bearer <token>
```

The backend enables `/test-email` only when `NODE_ENV=development` and `ENABLE_TEST_EMAIL=true`.

## Available commands

From `backend`:

```powershell
npm.cmd run dev
npm.cmd start
npm.cmd test
```

From `frontend`:

```powershell
npm.cmd run dev
npm.cmd run build
npm.cmd run lint
npm.cmd run preview
```

## Project structure

```text
API_Health_Checker/
  backend/
    config/       MongoDB and email configuration
    middleware/   JWT authentication
    models/       User, monitored API, and check history schemas
    routes/       Authentication and monitoring API routes
    services/     Endpoint checks and scheduler
    app.js        Express app, safe to load in tests
    server.js     Configuration, database connection, and startup
  frontend/
    src/
      components/ Shared interface components
      lib/        Frontend API request helper
      pages/      Login, registration, and dashboard screens
```

## Next work

Before a public production launch, move scheduling into a worker that coordinates across backend instances, improve token storage, configure production email delivery, add full database-backed integration tests, and deploy the frontend and backend with production environment variables. Then verify account creation, monitoring, alerts, and history in the deployed environment.
