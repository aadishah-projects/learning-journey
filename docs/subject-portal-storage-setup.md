# Subject portal file storage setup

The subject portal works for links, YouTube videos and local guest files without Cloudflare credentials. Signed-in cross-device file uploads need the private R2 bucket and server credentials below.

## Cloudflare R2

1. Create one **private** R2 Standard bucket for study files. Leave public bucket access disabled.
2. Create an R2 S3 API token scoped to this bucket with object read/write permissions. Add its access key and secret to the server environment only.
3. Configure bucket CORS for the production site and local development origin. Allow browser `PUT` and `GET` requests and the `Content-Type` header. Example:

```json
[
  {
    "AllowedOrigins": [
      "https://your-site.example",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Set the following values in `.env.local` for development and in the hosting provider's server environment for deployment:

```text
R2_ACCOUNT_ID=
R2_BUCKET_NAME=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=
```

Use a Firebase service account for the same project as client authentication. The private key value must retain its line breaks; in environment dashboards, use the platform's multiline secret field where available. Keep these variables server-only and do not prefix them with `NEXT_PUBLIC_`.

5. Use Node.js 24.x locally and in deployment. The current Firebase JS SDK declares Node 24.12 or newer; the `package.json` engine selects Node 24 on Vercel. Deploy on a runtime that executes Next.js route handlers. Add both the production origin and `http://localhost:3000` to CORS. Check that the production environment has the same server-only variables.

## Upload behavior

- Maximum file size: 50 MB per file.
- Accepted types: any non-empty file up to 50 MB. PDF, PPTX, Markdown/text, common code files, images, audio and video have in-portal previews; other formats remain downloadable.
- Files selected in guest mode are stored in that browser's IndexedDB and are not available on other devices.
- Signed-in files upload directly to the private bucket using a 10-minute signed upload URL. Opening a file uses an owner-checked, 5-minute signed read URL.
- The API returns a clear setup error until Firebase Admin and R2 environment values are present.

## Firebase Admin runtime compatibility

`firebase-admin` currently brings in `jwks-rsa`, whose CommonJS entry point calls `require("jose")`. `jose` 6 is ESM-only, which caused the Vercel Node function to crash before the storage route could return JSON. `package.json` pins the nested `firebase-admin → jwks-rsa → jose` dependency to `jose` 5.10.0, which provides a CommonJS export. Keep this override until the upstream dependency chain fixes the mismatch; verify it with `npm ls firebase-admin jwks-rsa jose` when upgrading.

Cloudflare's published R2 free allowance currently covers 10 GB-month of Standard storage, 1 million Class A operations and 10 million Class B operations monthly, with no egress charge. Recheck [R2 pricing](https://developers.cloudflare.com/r2/pricing/) before deployment and keep usage alerts enabled.
