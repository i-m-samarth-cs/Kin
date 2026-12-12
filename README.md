# Kin

Kin is a web app for families who share care. Create an account, start a family space, and invite relatives with a one-time code. Kin uses live Meko MCP calls for saved conversations, confirmed updates, and source retrieval. Use synthetic records with this prototype.

## Run locally

Use Node.js 24. Copy `.env.example` to `.env`, then set `MEKO_KEY_FILE` to the path of an API key file outside this repository and `MEKO_DATAPACK_ID` to the existing setup datapack. Kin uses that datapack for provisioning and creates a separate shared datapack for every new family.

```powershell
npm start
```

Open <http://127.0.0.1:3040>.

## Try the family flow

1. Sign up and create a family space.
2. Open **Family members** and create a one-time invite code. Share it with one person.
3. Open another browser profile, create a second account, and join with the code.
4. As the first member, type a synthetic update and press **Send**. Select **Save update** when prompted.
5. As the second member, ask about the update. Open **View sources** for the saved update and **Search details** for Meko IDs and scores.

For the existing synthetic Rao example, set `KIN_ENABLE_DEMO=1` locally and open `/demo`. The demo route is disabled in production. Registered users have separate logins, and the server resolves the family datapack from membership. The Meko service credential stays on the server. Saved chats can trigger Meko's automatic extraction independently of Kin's explicit **Save update** flow.

## Deploy for a synthetic pilot

### GitHub and Vercel

1. Create an empty GitHub repository named `kin`. From this folder, run `git remote add origin <your-repository-url>`, then `git push -u origin main` after committing the source. Keep `.env`, SQLite files, and your Meko key file out of the repository.
2. Create a Turso database for Kin’s accounts. Kin initializes the tables on first use. Local accounts stay in your local SQLite file unless you migrate it deliberately. Meko continues to store conversations and care context.
3. In Vercel choose **Add New → Project**, import the GitHub repository, and use Node.js 24. The included Vercel configuration serves the site and API from a Node.js function.
4. Configure the following Environment Variables before deploying.

| Variable | Value |
| --- | --- |
| `MEKO_API_KEY` | The Meko API key value, entered in Vercel |
| `MEKO_DATAPACK_ID` | The setup datapack ID from your Meko workspace |
| `TURSO_DATABASE_URL` | Your Turso database URL |
| `TURSO_AUTH_TOKEN` | A Turso auth token with database write access |
| `KIN_SIGNING_SECRET` | A stable random secret. Generate with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` |

5. Deploy, then open the HTTPS URL and test a synthetic signup, family creation, one-time invite, and saved update from two browsers. Use the same signing secret across function instances so another instance can accept a pending **Save update** prompt.

Vercel uses Turso for accounts, sessions, and invitations because function filesystems are ephemeral. On a persistent Node.js host, local SQLite remains supported with a writable `KIN_DB_PATH`. That setup uses one app instance, HTTPS, and a reverse proxy with ingress limits.

See [Architecture](docs/ARCHITECTURE.md) for the full design and [Demo outline](docs/DEMO.md) for the target submission video. The current release uses rule-based routing and source excerpts. Email verification, account recovery, private member notes, document upload, structured SQL, conflicts, versioned digests, and the benchmark remain pending. The Terms and Privacy pages are drafts for review.
