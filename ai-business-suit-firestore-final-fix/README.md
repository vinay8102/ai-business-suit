# AI Business Suit — Complete Working HTML/CSS/JS + Firebase App

This is a complete runnable web application for VS Code Live Server.

## Included

- Premium animated `index.html`
- Working `login.html` and `register.html`
- Protected `dashboard.html`
- Firebase Email/Password Auth
- Google Login support
- Firestore CRUD operations
- CRM: leads and customers
- HRMS: employees and leave requests
- PMS: projects and tasks with Kanban
- Billing: invoices and subscription UI
- Analytics: KPI cards, Chart.js charts, reports
- AI Agent page with local smart fallback
- Secure OpenAI backend examples:
  - `functions/local-server.js` for local development
  - `functions/index.js` for Firebase Functions deployment
- Firestore security rules

## Run the frontend in VS Code Live Server

1. Open this folder in VS Code.
2. Right-click `index.html`.
3. Click **Open with Live Server**.
4. Open `register.html`, create an account, then use the dashboard.

## Firebase Console setup required

Open Firebase Console for project `ai-business-suite-5cd0b`.

### Authentication

Go to **Authentication → Sign-in method** and enable:

- Email/Password
- Google (optional)

Go to **Authentication → Settings → Authorized domains** and add:

- `localhost`
- `127.0.0.1`
- your final domain

### Firestore

Create Firestore database, then publish the rules from `firestore.rules`.

If Firestore rules are not set, the app will still use local browser storage fallback, but cloud sync will not work.

## Add data operations

Inside the dashboard:

- Click **Seed Sample Data** to fill demo records.
- Open CRM, HRMS, PMS or Billing.
- Use **Add**, **Edit**, **Delete**, **Search**, **Export CSV**.
- Analytics can generate downloadable report snapshots.

## Real OpenAI API — local development

Your OpenAI key must not be placed in frontend files.

1. Open terminal:

```bash
cd functions
npm install
copy .env.example .env
```

2. Edit `functions/.env` and add a NEW OpenAI key:

```env
OPENAI_API_KEY=sk-proj-your-new-safe-key
OPENAI_MODEL=gpt-4o-mini
PORT=8787
```

3. Start backend:

```bash
npm start
```

4. In dashboard → Settings, keep AI Backend URL as:

```text
http://localhost:8787/api/ai
```

Now the AI Agent page will call the real OpenAI API through your local backend.

## Real OpenAI API — Firebase Functions deployment

1. Install Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
```

2. Set project:

```bash
firebase use ai-business-suite-5cd0b
```

3. Set the secret:

```bash
firebase functions:secrets:set OPENAI_API_KEY
```

4. Deploy:

```bash
firebase deploy --only functions,hosting,firestore:rules
```

5. In dashboard → Settings, set AI Backend URL to your deployed function endpoint or `/api/ai` if using Firebase Hosting rewrite.

## Important security note

If you pasted an OpenAI key anywhere public, revoke it and create a new one. This project does not hardcode OpenAI keys in frontend JavaScript.
