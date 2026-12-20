# Live avatar proxy

This service runs on Google Cloud Run, not Vercel. It keeps Google authentication
server-side, forwards the live conversation, and reads the private knowledge bucket.
`/knowledge` is protected by `KNOWLEDGE_SECRET`; `/live` checks allowed origins.

No biography files, service-account JSON keys or secrets belong in this folder.
The service uses its assigned Cloud Run identity to access Vertex AI and Storage.

## Update the existing service

First find the existing service's project ID and region in the Cloud Run console.
Then, with gcloud installed and signed in:

```sh
export PROJECT_ID="your-existing-project-id"
export REGION="your-existing-service-region"
bash avatar-proxy/deploy.sh
```

The deployment script checks that the service already exists and deploys only its code.
It does not upload starter knowledge, rotate secrets or reset environment variables.
Review any proposed Cloud Run configuration changes before approving them.

Do not use the earlier bootstrap script for routine updates: it uploaded starter files.

## Automatic deploys (Cloud Build trigger)

`avatar-proxy/cloudbuild.yaml` builds `avatar-proxy/Dockerfile`, pushes it to Artifact
Registry (`cloud-run-source-deploy`), verifies the existing `mateus-avatar` service,
and updates its image without touching env vars, secrets, or knowledge files.

To enable automatic deploys on push to `main`:
1. Connect this GitHub repository in **Cloud Build → Repositories** (2nd gen).
2. Create a trigger on branch `^main$` with **Included files filter** `avatar-proxy/**`
   (optional **Ignored files filter**: `avatar-proxy/README.md`) and Cloud Build
   configuration file `avatar-proxy/cloudbuild.yaml`.
3. Ensure the Cloud Build service account has `roles/run.developer`,
   `roles/iam.serviceAccountUser`, `roles/artifactregistry.writer`, and
   `roles/logging.logWriter`.

## Configuration already stored on Cloud Run

`GOOGLE_CLOUD_PROJECT`, `LIVE_LOCATION`, `KNOWLEDGE_BUCKET`,
`KNOWLEDGE_SECRET`, `ALLOWED_ORIGINS`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`,
and optionally avatar/voice and limit settings (limits can only be lowered, see below).

## Limits and security

Each session ends after 5 minutes. Limits: 2 sessions at once, 20 per UTC day for the whole
site, 2 per day per IP (`MAX_CONCURRENT`, `MAX_SESSIONS_PER_DAY`, `MAX_PER_IP_PER_DAY`,
`SESSION_SECONDS` can only lower these). The counters live in the same Upstash Redis store as the
site's chat limits (`limits.js`), so they hold across instances and restarts. Live sessions are a
sorted set with an expiry time, so a crashed instance can't leave a slot taken forever. Without
the Redis variables, or if Redis is down, it falls back to per-instance memory counters.
Origin checking alone is not authentication and non-browser clients can spoof it.

Cloud Run and Google model usage incur charges independently of Vercel.
Use appropriate quotas and budget alerts; alerts alone do not stop spending.
