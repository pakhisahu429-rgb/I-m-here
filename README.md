# I'm Here — starter project

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set strong, different `KHUSHBOO_PASSWORD`, `ADMIN_PASSWORD`, and `SESSION_SECRET` values.
4. Add your OpenAI API key to `OPENAI_API_KEY`.
5. Run `npm install`, then `npm start`.
6. Open http://localhost:3000

## Included in this first starter
- Mobile/desktop responsive interface
- Password-only login with separate user/admin roles
- Password hashing, login rate limiting, HTTP-only session cookie
- AI chat endpoint using the OpenAI Responses API
- Admin password-change endpoint
- January 3 birthday screen with rotating sample wishes
- No camera, microphone, contacts, location or notification permissions

## Not finished yet
This is a starter scaffold, not a deployed production app. Before public launch, add HTTPS, a persistent session store, CSRF protection, robust server-side birthday wish rotation, full 365+ wishes, image generation endpoint, study uploads/vision, persistent chat history, admin content editor, backups and deployment. Never share `.env`; never put API keys in browser code. The default session store is development-only.


## Ask a question with a photo
The chat now supports manual photo selection for textbook questions, homework, handwritten notes and diagrams. Select **Ask with a photo**, optionally type a question, then press send. Supported formats: JPG, PNG, WEBP and GIF; maximum 5 MB. The app does not request camera or gallery-wide permissions; the user chooses a file through the device's normal file picker. The photo is sent to the server and then to the configured OpenAI model when the user presses send. Configure a vision-capable model in `OPENAI_MODEL` (the example uses `gpt-4.1`). Keep the API key on the server; never put it in frontend files.
