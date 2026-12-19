# Deployment: Vercel + Cloudflare R2

This app is a server-rendered Next.js application with API routes. It is not a static export. Vercel is already linked to this repository, and the project currently uses Node.js 24. Cloudflare R2 stores private study files; it does not need to host the app.

## Current project state

- Vercel project: `learning-journey-website`
- Production URL: `https://learning-journey-website-mu.vercel.app`
- Firebase browser configuration, Gemini key and YouTube key are already configured in Vercel.
- R2 account ID and bucket name are configured for Vercel Production and Development.
- R2 access key pair and Firebase Admin service-account credentials are configured for Vercel Production.
- The Firebase authorized domain and R2 CORS policy have been configured for the production URL and localhost.
- Push commits to the connected GitHub `main` branch to trigger a production deployment. Local uncommitted files are not deployed.

## 1. Keep the R2 bucket private

In Cloudflare R2, leave public access disabled. Create an S3 API token restricted to this bucket with object read and write permissions. Copy the account ID, bucket name, access key ID and secret access key. The secret access key is shown only when created; keep it in a password manager.

These server-only variables are already configured in Vercel Production (and the non-secret account ID/bucket name also in Development):

```text
R2_ACCOUNT_ID
R2_BUCKET_NAME
R2_ACCESS_KEY_ID
R2_SECRET_ACCESS_KEY
```

Do not use the `NEXT_PUBLIC_` prefix for any of them.

## 2. Add Firebase Admin credentials

The app already has Firebase's browser configuration in Vercel. The upload and download API routes also use a service account for the same Firebase project (`learning-journey-b8ab3`). The API checks the signed-in user's Firestore resource record before issuing file URLs and removes that record when a file is deleted, so the service account needs the corresponding Firestore data access. These server-only variables are configured in Vercel Production:

```text
FIREBASE_ADMIN_PROJECT_ID
FIREBASE_ADMIN_CLIENT_EMAIL
FIREBASE_ADMIN_PRIVATE_KEY
```

Use the project ID `learning-journey-b8ab3`. Paste the service-account private key into Vercel's secret field, preserving its newlines. Never commit the JSON key or paste its private key into chat.

In Firebase Console → Authentication → Settings → Authorized domains, make sure `learning-journey-website-mu.vercel.app` is listed so Google sign-in accepts the deployed origin.

## 3. Set bucket CORS

In the R2 bucket's **Settings → CORS Policy**, allow the production origin and local development. The production origin is `https://learning-journey-website-mu.vercel.app`:

```json
[
  {
    "AllowedOrigins": [
      "https://learning-journey-website-mu.vercel.app",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

If a custom domain is used later, add its exact `https://` origin here and to Firebase Authentication's authorized domains. Preview deployment URLs need their own allowed origins if browser uploads are tested from those deployments.

## 4. Deploy and check

Once changes have been reviewed and pushed to the connected GitHub branch, Vercel builds and deploys the app. After deployment:

1. Open the production URL and sign in with Google.
2. Open a subject portal, upload a small PDF, then open and delete it.
3. Confirm the object's contents are in the private R2 bucket.
4. Confirm sign-in redirect works from the production domain.

If an upload route reports incomplete server configuration, check the Vercel Production environment variables and redeploy after changing them. Browser CORS failures usually mean the site's exact origin or a required method/header is missing from the R2 policy.

For local development, put the same server-only values in the ignored `.env.local` file. See [the subject portal storage setup](docs/subject-portal-storage-setup.md) for file-size and upload details.
