# Hosting BriefReady

The Docker image builds the landing page and runs it with the existing workspace and FastAPI API on one origin. It listens on the platform's `PORT` and includes the repository's design references for PDF export.

## Keep drafts on a single host

From the repository root run `docker compose up --build -d`. Compose binds [port 5180](http://127.0.0.1:5180/) to loopback, checks `/healthz` and mounts the named `drafts` volume at `/data`. Use `docker compose ps` to check the service. The volume holds the SQLite database, its journal and uploaded references. Keep the same Compose project name and avoid removing the volume.

Use a fresh browser profile for the first test. Create a synthetic draft, save a reply, then run `docker compose up -d --force-recreate`. Reopen the same address with the same browser profile and check the answer and revision. A separate browser profile should open a blank workspace. Stop with `docker compose down` to retain the volume. Keep a separate backup for host or volume loss.

The local Python demo and Compose use separate databases. Switching servers on the same host can replace the session cookie. A disk preserves stored data, while access still requires the original unexpired cookie. For another single-host deployment, mount persistent storage at `/data`, set `BRIEFREADY_DB=/data/briefready.sqlite3`, and omit `BRIEFREADY_TEMPORARY_STORAGE` after verifying persistence. Keep one replica.

## Render

Connect the private BriefReady GitHub repository to Render and create a Blueprint using the root `render.yaml`. The Blueprint runs the Dockerfile as one Free web service, checks `/healthz`, and uses Render's HTTPS origin for secure sessions. Free hosting can sleep when idle, and its local SQLite data and uploaded references are cleared when the service sleeps, restarts, or redeploys. A persistent disk requires a paid service. [Render Free limitations](https://render.com/docs/free)

The included free Blueprint sets `BRIEFREADY_TEMPORARY_STORAGE=1`. This displays an export reminder. Download the PDF before leaving. Changing the warning alone provides no storage. Existing deployments need a new build and the appropriate host settings to pick up these changes.

## Railway

Create a single service from the `Dockerfile`. Attach a persistent volume at `/data` before inviting judges. The service starts with a separate SQLite database at `/data/briefready.sqlite3`. Set the health check to `/healthz` and generate a Railway public domain. Keep one replica with this SQLite storage model.

Railway supplies `RAILWAY_PUBLIC_DOMAIN`. BriefReady uses it for same-origin checks and secure cookies. If hosting behind an HTTPS proxy on another platform, set `BRIEFREADY_PUBLIC_ORIGIN` to the exact public origin. Leave AI credentials unset to use the local analysis available in the workspace. Keep private drafts, uploads, database files, and local environment files out of the deployment archive.

Open the public HTTPS landing page, select **Enter workspace**, and create a synthetic request. Refresh to confirm the draft resumes, then download a PDF from **Export**. Use [the judging guide](JUDGING.md) for the full walkthrough.

Railway's Free services can sleep when idle or pause after the included usage is exhausted. Check your plan and available usage before judging. [Railway Free plan](https://docs.railway.com/pricing/free-plan)

## Temporary public demo

For a short judging session, a Cloudflare Quick Tunnel can expose a separate loopback instance over HTTPS. Use a fresh demo database, set the exact tunnel origin through `BRIEFREADY_PUBLIC_ORIGIN`, and keep both the application and tunnel running. The public address changes when the tunnel restarts. Keep the normal local workspace on its own port and database. [Quick Tunnel documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
