import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';

const app = express();
const db = new Database('im-here.db');
db.pragma('journal_mode=WAL');
db.exec(`CREATE TABLE IF NOT EXISTS credentials(role TEXT PRIMARY KEY,password_hash TEXT NOT NULL); CREATE TABLE IF NOT EXISTS birthday_logins(id INTEGER PRIMARY KEY,created_at TEXT NOT NULL);`);

for (const [role, key] of [['user','KHUSHBOO_PASSWORD'],['admin','ADMIN_PASSWORD']]) {
  if (!db.prepare('SELECT role FROM credentials WHERE role=?').get(role)) {
    if (!process.env[key]) throw new Error(key + ' missing in .env');
    db.prepare('INSERT INTO credentials VALUES(?,?)').run(role, bcrypt.hashSync(process.env[key], 12));
  }
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '8mb' }));
app.use(session({
  name: 'imhere.sid',
  secret: process.env.SESSION_SECRET || 'change-this-before-launch',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use('/api/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8 }));

const auth = (req, res, next) => req.session.role ? next() : res.status(401).json({ error: 'Please sign in again.' });
const admin = (req, res, next) => req.session.role === 'admin' ? next() : res.status(403).json({ error: 'Admin access only.' });

app.post('/api/login', (req, res) => {
  const password = String(req.body?.password || '');
  if (password.length > 200) return res.status(400).json({ error: 'Invalid password.' });
  const user = db.prepare('SELECT password_hash FROM credentials WHERE role=?').get('user');
  const owner = db.prepare('SELECT password_hash FROM credentials WHERE role=?').get('admin');
  const role = bcrypt.compareSync(password, user.password_hash) ? 'user' : bcrypt.compareSync(password, owner.password_hash) ? 'admin' : null;
  if (!role) return res.status(401).json({ error: 'Password did not match.' });
  req.session.role = role;
  const now = new Date();
  const birthday = now.getMonth() === 0 && now.getDate() === 3;
  if (role === 'user' && birthday) db.prepare('INSERT INTO birthday_logins(created_at) VALUES(?)').run(now.toISOString());
  res.json({ role, birthdayMode: birthday });
});

app.post('/api/logout', auth, (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.post('/api/chat', auth, async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    const image = typeof req.body?.image === 'string' ? req.body.image : null;
    if (!message && !image) return res.status(400).json({ error: 'Write a question or attach a photo.' });
    if (message.length > 12000) return res.status(400).json({ error: 'Write a message up to 12,000 characters.' });

    let imagePart = null;
    if (image) {
      const match = image.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return res.status(400).json({ error: 'Please upload a valid JPG, PNG, WEBP or GIF image.' });
      if (image.length > 7 * 1024 * 1024) return res.status(413).json({ error: 'Image is too large. Please choose an image under 5 MB.' });
      imagePart = { inlineData: { mimeType: match[1], data: match[2] } };
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(503).json({ error: 'Gemini is not configured yet. Add GEMINI_API_KEY in the server .env file.' });
    const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
    const parts = [];
    if (message) parts.push({ text: message });
    if (imagePart) parts.push(imagePart);
    if (!message && imagePart) parts.unshift({ text: 'Please read this photo and solve or explain the question step by step in simple language. Only use what is visible; say when anything is unclear.' });

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "You are I'm Here, a kind and practical study and life assistant. Explain clearly in the user's language, be honest about uncertainty, support independence, and never encourage isolation or dependence. For high-stakes issues, recommend qualified human help. When a photo is attached, carefully read only what is visible; mention if text or handwriting is unclear, never guess missing details, and explain school questions step by step in simple language." }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 1800 }
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerMessage = data?.error?.message || `Gemini API returned HTTP ${response.status}.`;
      return res.status(response.status >= 500 ? 502 : 400).json({ error: `Gemini error: ${providerMessage}` });
    }
    const answer = (data?.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('').trim();
    if (!answer) return res.status(502).json({ error: 'Gemini returned an empty answer. Please try again.' });
    res.json({ answer });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Gemini request failed.' });
  }
});

app.post('/api/admin/password', auth, admin, async (req, res) => {
  const { role, newPassword } = req.body || {};
  if (!['user','admin'].includes(role) || typeof newPassword !== 'string' || newPassword.length < 10) return res.status(400).json({ error: 'Use a password of at least 10 characters.' });
  db.prepare('UPDATE credentials SET password_hash=? WHERE role=?').run(await bcrypt.hash(newPassword, 12), role);
  res.json({ ok: true });
});

app.use(express.static('public'));
app.get('*', (req, res) => res.sendFile(process.cwd() + '/public/index.html'));
app.listen(Number(process.env.PORT || 3000), () => console.log("I'm Here is running."));
