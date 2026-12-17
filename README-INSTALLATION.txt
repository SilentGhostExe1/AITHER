AITHER — OWNER / ADMIN FULL ACCESS PATCH
Version: 1.0

FILES TO REPLACE
- app.js                  -> project root
- models.js               -> project root (official model selector)
- api/chat.js             -> api/chat.js
- api/models.js           -> api/models.js
- api/subscription.js     -> api/subscription.js

WHAT THIS PATCH CHANGES
- OWNER and ADMIN are granted full model/feature entitlements by the server.
- The role is read from Supabase Auth app_metadata.role only.
- The subscription GET endpoint returns role and fullAccess for the UI.
- The frontend selector unlocks paid models only after that authenticated
  endpoint confirms OWNER or ADMIN.
- Commercial plan records remain unchanged (both accounts can remain FREE).
- Regular USER accounts continue to follow their FREE/PRO/ULTRA plan.

IMPORTANT
- This patch does not alter Supabase roles or plan rows. Confirm that
  hello.aithergroup@gmail.com has app_metadata.role=OWNER and
  hifreighn@gmail.com has app_metadata.role=ADMIN.
- After deployment, sign out and sign back in, then hard-refresh the app.
- Video generation calls /api/video. The current /api/video source was not
  present in the available project files, so this patch does NOT certify or
  change authorization inside that separate endpoint. The NEXORA OMNI V1.LITE
  selector and chat-model access are unlocked, but video generation must be
  checked separately in api/video.js before claiming full video access.
- No files were pushed to GitHub and no Vercel deployment was triggered.
