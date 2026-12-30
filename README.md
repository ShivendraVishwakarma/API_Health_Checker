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

## Deploy to Render and Vercel

The backend runs on Render and the frontend is built on Vercel. Deploy the backend first, then use its public URL in the frontend setting.

### 1. Deploy the backend on Render

1. Push the project to GitHub. In Render, choose **New → Web Service** and connect this repository.
2. Set **Root Directory** to `backend`, **Build Command** to `npm install`, and **Start Command** to `npm start`.
3. Add these environment variables in Render. Keep secret values in Render, not in Git:

   | Variable | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `MONGO_URI` | Your MongoDB Atlas connection string |
   | `JWT_SECRET` | A new random secret of at least 32 characters |
   | `FRONTEND_ORIGIN` | Your Vercel site URL; add this after creating the Vercel project |
   | `EMAIL_USER` | Gmail address used to send notifications (optional) |
   | `EMAIL_PASS` | Gmail App Password (optional) |
   | `ADMIN_EMAIL` | Address for admin notifications (optional) |
   | `ENABLE_TEST_EMAIL` | `false` |

4. Set the Render health check path to `/health` and deploy. Copy the service URL, such as `https://your-service.onrender.com`.
5. In MongoDB Atlas Network Access, allow the outbound IP addresses listed for your Render service. Do not use `0.0.0.0/0` as a permanent production rule.

This app runs scheduled checks inside the backend process. Use one always-on Render instance so it does not sleep and scheduled checks continue to run. Multiple backend instances can create duplicate checks. Render's free web services sleep when idle, and free services cannot send SMTP through Gmail's standard ports; use an appropriate paid service if you need continuous monitoring or Gmail alerts.

### 2. Deploy the frontend on Vercel

1. In Vercel, import the same GitHub repository.
2. Set **Root Directory** to `frontend`. Vercel should detect Vite; the build command is `npm run build` and the output directory is `dist`.
3. Add the environment variable `VITE_API_BASE_URL` with the Render service URL from step 1, without a trailing slash. Example: `https://your-service.onrender.com`.
4. Deploy and copy the Vercel site URL, such as `https://your-project.vercel.app`.

### 3. Connect and verify both services

1. In Render, set `FRONTEND_ORIGIN` to the exact Vercel site URL (including `https://`, with no trailing slash), then redeploy or restart the service.
2. Open the Render URL plus `/health`. It should return a healthy response.
3. Open the Vercel site, register a test account, add a public API endpoint, and confirm its status and history update.
4. If email alerts are needed, add a Gmail App Password in Render and verify registration and alert emails. Never use your normal Gmail password.

If you change `VITE_API_BASE_URL` in Vercel, redeploy the frontend because Vite embeds that value during the build.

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
