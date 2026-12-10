# Hosting BriefReady

The Docker image builds the landing page and runs it with the existing workspace and FastAPI API on one origin. It listens on the platform's `PORT` and includes the repository's design references for PDF export.

## Render

Connect the private BriefReady GitHub repository to Render and create a Blueprint using the root `render.yaml`. The Blueprint runs the Dockerfile as one Free web service, checks `/healthz`, and uses Render's HTTPS origin for secure sessions. Free hosting can sleep when idle, and its local SQLite data and uploaded references are cleared when the service sleeps, restarts, or redeploys. A persistent disk requires a paid service. [Render Free limitations](https://render.com/docs/free)

## Railway

Create a single service from the `Dockerfile`. Attach a persistent volume at `/data` before inviting judges. The service starts with a separate SQLite database at `/data/briefready.sqlite3`. Set the health check to `/healthz` and generate a Railway public domain. Keep one replica with this SQLite storage model.

Railway supplies `RAILWAY_PUBLIC_DOMAIN`. BriefReady uses it for same-origin checks and secure cookies. If hosting behind an HTTPS proxy on another platform, set `BRIEFREADY_PUBLIC_ORIGIN` to the exact public origin. Leave AI credentials unset to use the local analysis available in the workspace. Keep private drafts, uploads, database files, and local environment files out of the deployment archive.

Open the public HTTPS landing page, select **Enter workspace**, and create a synthetic request. Refresh to confirm the draft resumes, then download a PDF from **Handoff**. Use [the judging guide](JUDGING.md) for the full walkthrough.

Railway's Free services can sleep when idle or pause after the included usage is exhausted. Check your plan and available usage before judging. [Railway Free plan](https://docs.railway.com/pricing/free-plan)

## Temporary public demo

For a short judging session, a Cloudflare Quick Tunnel can expose a separate loopback instance over HTTPS. Use a fresh demo database, set the exact tunnel origin through `BRIEFREADY_PUBLIC_ORIGIN`, and keep both the application and tunnel running. The public address changes when the tunnel restarts. Keep the normal local workspace on its own port and database. [Quick Tunnel documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
