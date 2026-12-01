# BillCraft

**A web app for freelancers to generate professional invoices and client contracts, downloadable as PDF or Word documents.**

---

## What is this?

BillCraft is a full-stack web application for freelancers and independent contractors who need to create, manage, and download professional invoices and service contracts without paying for a subscription tool. You fill in your details and your client's details, add line items, and get a polished, branded PDF or `.docx` file in seconds.

The app also keeps a client address book and a history of every document you've generated. Each record stores the original form data (client details, line items, amounts), so the document can be regenerated at any time. You can update a record's status or delete it from a central dashboard.

---

## Key Features

- **Invoice generator**: fill in billing details and line items, then download a formatted invoice as a PDF or Word document. Invoice numbers (`INV-0001`, `INV-0002`, …) are assigned automatically and never reused.
- **Contract builder**: create freelance service agreements with configurable payment terms, deposit percentage, IP transfer, late-fee and portfolio clauses, and a signature section.
- **Client address book**: save client contact info (name, email, phone, business, industry) and auto-fill it into new invoices.
- **Generation history**: a searchable log of every invoice and contract. The original form data is stored so files can be regenerated on demand, and each record has a status (Pending, Paid, Overdue, Active, …).
- **Accounts**: email/password sign-up and login, profile editing, password change, and permanent account deletion that also removes all of the account's clients and documents.
- **Works on any screen**: the layout adapts from desktop to phone (the sidebar becomes a slide-out menu), and the UI supports keyboard navigation, screen readers, and the OS "reduce motion" setting.
- **Server health awareness**: the frontend detects when the backend is offline and shows a banner instead of failing silently.
- **Dark, branded documents**: generated PDFs use a consistent dark style with the BillCraft wordmark, and long invoices break cleanly across pages.

---

## Tech Stack

| Layer          | Technology                                                    |
|----------------|---------------------------------------------------------------|
| **Frontend**   | React 19, React Router v7, Tailwind CSS v3, Vite 7            |
| **Backend**    | Node.js 20.19+, Express 5                                     |
| **Database**   | MongoDB (via Mongoose 9)                                      |
| **Auth**       | JSON Web Tokens (JWT), bcrypt password hashing                |
| **PDF gen.**   | PDFKit (streamed directly to the browser response)            |
| **Word gen.**  | docx (generates `.docx` buffers)                              |
| **Deployment** | Frontend on Vercel; backend on any Node host (e.g. Render)    |

---

## How It Works

1. **Sign up / log in**: create an account with name, email, and password. A JWT is issued and stored in the browser.
2. **Add clients**: add clients to the address book (name, email, company, phone, industry).
3. **Generate an invoice**: open the Invoice Generator, optionally pick a saved client to fill in "Bill To", add line items with rates and quantities, set a due date and tax rate, and download a PDF or Word file.
4. **Build a contract**: open the Contract Builder, fill in the project scope, payment terms and deposit percentage, toggle the legal clauses, and download the contract.
5. **Track history**: every downloaded document is saved as a "generation". View them on the Dashboard and My Generations pages, update a status (e.g. mark an invoice as Paid), or delete old records.
6. **Manage your account**: on the Profile page, update your name, business name and phone, change your email or password, or delete the account. Changing the email or deleting the account asks for your current password.

---

## API Overview

All endpoints are prefixed with `/api`. Routes marked **[Auth]** expect an `Authorization: Bearer <token>` header.

| Route | Purpose |
|---|---|
| `POST /api/auth/register` | Create an account |
| `POST /api/auth/login` | Log in and receive a JWT |
| `GET /api/auth/me` [Auth] | Fetch the logged-in user |
| `PATCH /api/auth/profile` [Auth] | Update name, phone or business name; changing `email` also requires `currentPassword` |
| `PATCH /api/auth/password` [Auth] | Change password (`currentPassword`, `newPassword`); returns a new token and signs out other sessions |
| `DELETE /api/auth/account` [Auth] | Permanently delete the account and all its data (requires `currentPassword`) |
| `GET / POST / PUT / DELETE /api/clients` [Auth] | Client address book |
| `GET / POST / PATCH / DELETE /api/generations` [Auth] | Document history; `PATCH /:id/status` updates the status on its own |
| `POST /api/invoices/download` | Generate an invoice PDF |
| `POST /api/invoices/word` | Generate an invoice `.docx` |
| `POST /api/contracts/download` | Generate a contract PDF |
| `POST /api/contracts/word` | Generate a contract `.docx` |
| `GET /health` | Backend status and database connection state |

> **Document generation routes** need no login: anyone who POSTs a valid payload gets a document back. Saving it to the user's history is a separate authenticated call that the frontend makes after a successful download. These routes accept at most 100 line items per request and reject malformed fields with `400`.

---

## Security

- **Passwords** are hashed with bcrypt (cost 12). Passwords must be 8–72 bytes; bcrypt ignores anything after 72 bytes, so longer ones are rejected.
- **Sessions** are JWTs valid for 7 days. The server checks each token against the account on every request, so changing your password or deleting your account immediately invalidates older tokens.
- **Re-authentication**: changing the account email or deleting the account requires the current password.
- **Rate limits**:
  - login and registration: 10 requests per 15 minutes per IP
  - current-password checks (password change, email change, account deletion): 5 per 15 minutes per account
  - document generation: 20 requests per minute per IP
- **Data isolation**: every client and document query is scoped to the logged-in user.
- **Input validation**: request fields are type- and length-checked before they reach the database or the document renderers.
- **Headers**: the frontend is served with a Content-Security-Policy, clickjacking protection (`frame-ancestors 'none'`), `nosniff`, and a Referrer-Policy (see `vercel.json`). The API sends `nosniff` and hides `X-Powered-By`.
- **CORS**: in production the API only accepts browser requests from the origins listed in `ALLOWED_ORIGINS`.

---

## Architecture

The frontend (React SPA) and backend (Express REST API) are separate applications. The frontend is deployed to Vercel as a static site; the backend runs as a standalone Node.js server and connects to MongoDB on startup. They talk only over HTTP. All application state (users, clients, generations) lives in MongoDB; the browser stores just the JWT and a sidebar preference in `localStorage`. A single React Context (`AppContext`) caches the current session's data, fetching from the backend on login and staying in sync after each change.

```
Browser (React SPA on Vercel)
        │  HTTPS requests (JWT in Authorization header)
        ▼
Express API server (Node.js)
        │  Mongoose ODM
        ▼
MongoDB (Atlas or self-hosted)
```

### Project structure

```
BillCraft/
├── backend/
│   ├── .env.example          # copy to .env
│   └── src/
│       ├── server.js         # app setup, CORS, rate limits, startup checks
│       ├── middleware/       # JWT auth
│       ├── models/           # User, Client, Generation
│       ├── routes/           # auth, clients, generations, PDF + Word documents
│       └── utils/            # DB error mapping, document input validation
├── frontend/
│   ├── .env.example          # copy to .env
│   └── src/
│       ├── pages/            # one component per screen
│       ├── components/       # sidebar, route guard, server banner
│       ├── context/          # AppContext (session state)
│       ├── hooks/            # useDialog (accessible modals)
│       └── services/api.js   # all backend calls
└── vercel.json               # frontend build + security headers
```

---

## Setup Instructions

### Prerequisites

- Node.js **20.19 or newer** (required by Mongoose 9 and Vite 7)
- A MongoDB connection string (local instance or MongoDB Atlas)

### 1. Clone the repository

```bash
git clone https://github.com/MerLin027/BillCraft.git
cd BillCraft
```

### 2. Configure and start the backend

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:

```env
MONGO_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/billcraft
JWT_SECRET=<long random value>
PORT=4000
NODE_ENV=development
ALLOWED_ORIGINS=http://localhost:5173
```

Generate a strong `JWT_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The server refuses to start if `MONGO_URI` or `JWT_SECRET` is missing. Then install and run:

```bash
npm install
npm run dev
```

The backend starts at `http://localhost:4000`.

### 3. Configure and start the frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

`frontend/.env` contains `VITE_API_URL=http://localhost:4000`. Vite builds `VITE_*` values into the public JavaScript bundle, so never put secrets in this file.

The frontend starts at `http://localhost:5173`.

> `.env` files are git-ignored everywhere in the repo; only the `.env.example` templates are committed.

---

## Deployment

**Frontend (Vercel)**: `vercel.json` already sets the build (`npm ci && npm run build` in `frontend/`), SPA routing and security headers. In the Vercel project settings, set:

- `VITE_API_URL`: the public HTTPS URL of your backend. If unset, the build falls back to `http://localhost:4000`.

**Backend (e.g. Render)**: start command `npm start` in `backend/`, with these environment variables:

- `MONGO_URI`, `JWT_SECRET`
- `NODE_ENV=production`: enables strict CORS and proxy-aware rate limiting
- `ALLOWED_ORIGINS`: your frontend URL(s), comma-separated, e.g. `https://billcraft.vercel.app`
- `TRUST_PROXY` (optional): the number of proxy hops in front of the API. Defaults to `1` in production, which is correct for Render.

---

## Future Improvements

1. **Email delivery**: there is no way to send an invoice or contract to a client from the app. Adding a delivery step (e.g. via Resend or SendGrid) would complete the workflow without manual downloading and attaching.
2. **Google OAuth**: the User model has a `provider` field and the frontend has a placeholder `loginWithGoogle` function, but the feature isn't implemented yet. It would remove password management for new users.
3. **Password reset**: there is no "forgot password" flow yet; the link on the login page is a placeholder.
4. **Automated tests**: the project has no test suite. API integration tests (against a throwaway MongoDB) and component tests would protect the auth and document flows.
5. **Pagination and quotas**: client and document lists are returned in full; server-side pagination and per-account limits would help as accounts grow.

---

## License

This project is licensed under the [MIT License](LICENSE).
