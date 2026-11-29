# Aman Shoe Store ImageKit Upload Worker

This isolated worker is prepared on a separate branch. It does not modify Build54 or the Android app.

## Required GitHub Actions repository secrets

Add these under Settings -> Secrets and variables -> Actions -> New repository secret:

- CLOUDFLARE_API_TOKEN: Cloudflare API token with permission to edit/deploy Workers.
- CLOUDFLARE_ACCOUNT_ID: Cloudflare account ID.
- IMAGEKIT_PRIVATE_KEY: ImageKit private API key. Never commit this key to source files.

The Firebase project and admin UID are non-secret Worker variables configured once in Cloudflare:
- FIREBASE_PROJECT_ID = aman-shoe-store
- ADMIN_UID = SZXfcVdK2Le2g5jqbhtiNNfuGTI3

After secrets are added, run the GitHub Actions workflow "Deploy Aman Shoe Store Image Upload Worker".
The worker verifies the Firebase admin ID token, then uploads the image to ImageKit. Only the configured admin UID can upload.

Endpoint: POST multipart/form-data with field "file" and header "Authorization: Bearer FIREBASE_ID_TOKEN".
Success response contains url, fileId and name.

IMPORTANT: This deploys the upload service only. Build54 currently stores compressed image data in Firestore; app-side integration is a separate change and is intentionally not made here.
