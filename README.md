# API_Health_Checker

A web application with a React frontend and an Express/MongoDB backend. Users can create an account, sign in, and open a protected dashboard. The dashboard currently displays sample API health data; automatic or continuous API monitoring is not implemented yet.

## What the project does

- Registers users and stores their accounts in MongoDB.
- Hashes passwords before saving them.
- Authenticates users and issues a JSON Web Token (JWT).
- Protects the dashboard API with JWT verification.
- Sends registration emails through Gmail using Nodemailer, when email credentials are configured.
- Shows a dashboard preview with example API status information.

## How it works

1. The React app sends registration or login requests to the Express API.
2. The API validates the input and uses Mongoose to read or save user records in MongoDB.
3. During registration, the backend hashes the password and attempts to send welcome and administrator emails.
4. On successful login, the backend returns a JWT. The frontend keeps the token in browser `sessionStorage`.
5. When the dashboard loads, the frontend sends the token to the protected endpoint. The backend verifies it and returns the user's profile.
6. Logging out clears the session data in the browser.

The dashboard's API totals, statuses, and response times are currently static example data, not results from real API checks.

## Project structure

```text
API_Health_Checker/
├── backend/
│   ├── config/       # MongoDB connection and email setup
│   ├── middleware/   # JWT authentication middleware
│   ├── models/       # Mongoose schemas
│   ├── routes/       # Authentication endpoints
│   └── server.js     # Express app and server startup
└── frontend/
    └── src/
        ├── components/
        └── pages/    # Registration and dashboard screens
```

## Requirements

- Node.js and npm
- A MongoDB database, local or hosted (for example, MongoDB Atlas)
- Gmail credentials if you want registration emails to be sent

## Setup

### 1. Configure the backend

Open a terminal in `backend` and install dependencies:

```powershell
cd .\backend
npm install
```

Create `backend/.env` with the following values:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/api_health_checker
JWT_SECRET=replace_with_a_long_random_secret
EMAIL_USER=your_gmail_address
EMAIL_PASS=your_gmail_app_password
ADMIN_EMAIL=admin_email_for_registration_notifications
NODE_ENV=development
ENABLE_TEST_EMAIL=false
```

Use your MongoDB connection string for `MONGO_URI`. For Gmail, use an app password where required. Email delivery depends on valid email configuration. Keep `.env` private and never commit real credentials.

### 2. Configure and run the frontend

Open a second terminal in `frontend`:

```powershell
cd .\frontend
npm install
npm run dev
```

Vite normally serves the app at `http://localhost:5173`.

### 3. Start the backend

In the first terminal, from `backend`, run:

```powershell
node .\server.js
```

The backend listens on port `5000` by default and starts only after it connects to MongoDB. The frontend's development origin is configured as `http://localhost:5173`.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/` | Confirms the backend is responding |
| `GET` | `/health` | Basic backend health response |
| `GET` | `/api/auth/test` | Confirms authentication routes are responding |
| `POST` | `/api/auth/register` | Validates and registers a user |
| `POST` | `/api/auth/login` | Checks credentials and returns a JWT |
| `GET` | `/api/auth/dashboard` | Returns the signed-in user's profile; requires a bearer token |
| `GET` | `/test-email` | Optional development email test; enabled only when `NODE_ENV=development` and `ENABLE_TEST_EMAIL=true` |

For the protected dashboard endpoint, send the login token in the request header:

```text
Authorization: Bearer <token>
```

## Available scripts

In `frontend`:

```powershell
npm run dev
npm run build
npm run lint
npm run preview
```

The backend does not currently define start, development, or test scripts in its `package.json`; start it with `node .\server.js`.

## Current scope

Account registration, login, and the protected user dashboard flow are implemented. The API monitoring dashboard is a UI preview only: it does not yet check endpoints, save monitored APIs, or display live monitoring results.

## Planned development roadmap

The following features are planned for future development. They are not implemented yet unless noted otherwise.

1. **Real API monitoring:** Let signed-in users add an API by name, URL, and check interval. Check each endpoint and record its status, response time, and check time.
2. **Persistent monitoring data:** Store monitored APIs and check results in MongoDB. Scope every API and result to its owner, and replace the dashboard's sample values with live data.
3. **Dashboard history and controls:** Show current status, recent failures, uptime over a selected period, and response-time history. Support editing, pausing, and deleting monitored APIs, with clear loading, empty, and error states.
4. **Failure and recovery alerts:** Use Nodemailer to notify API owners when an endpoint goes down or recovers. Avoid repeated alerts during one ongoing outage and allow users to choose notifications.
5. **Reliability and security:** Validate API URLs and check intervals, protect every monitoring route with JWT authentication and owner checks, limit request rates and sizes, keep secrets in environment variables, and add useful logging.
6. **Testing and deployment:** Add checks for registration, login, access control, monitoring, and alerts. Deploy the frontend, backend, and database with production configuration, then verify the full user flow.

### Suggested implementation order

First milestone: **add an API, check it on a schedule, save the result, and show its real status**. Then add uptime calculations and historical graphs, followed by failure and recovery alerts. Automatic monitoring every minute is a planned interval; scheduling should be designed so checks do not pile up as usage grows.

### Current authentication status

JWT login and protection for the existing dashboard endpoint are implemented. JWT protection and ownership checks must also cover all future API-management and monitoring endpoints. Token expiry and safer token storage should be reviewed before production deployment.
