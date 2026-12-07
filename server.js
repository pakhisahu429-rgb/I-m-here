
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

db.exec(`
  CREATE TABLE IF NOT EXISTS credentials (
    role TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL
  );
`);

if (!process.env.ADMIN_PASSWORD) {
  throw new Error('ADMIN_PASSWORD missing in environment variables');
}

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('A strong SESSION_SECRET is required');
}

const existingAdmin = db.prepare(
  'SELECT role FROM credentials WHERE role=?'
).get('admin');

if (!existingAdmin) {
  db.prepare('INSERT INTO credentials VALUES(?,?)').run(
    'admin',
    bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12)
  );
}

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '8mb' }));

app.use(session({
  name: 'imhere.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000
  }
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8
});

const chatLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30
});

const adminOnly = (req, res, next) => {
  if (req.session.role !== 'admin') {
    return res.status(403).json({
      error: 'Admin access only.'
    });
  }

  next();
};

// Create or update user profile
app.post('/api/profile', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const dob = String(req.body?.dob || '');

  if (name.length < 2 || name.length > 40) {
    return res.status(400).json({
      error: 'Name must be 2 to 40 characters.'
    });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    return res.status(400).json({
      error: 'Enter a valid date of birth.'
    });
  }

  const date = new Date(`${dob}T12:00:00`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== dob
  ) {
    return res.status(400).json({
      error: 'Invalid date of birth.'
    });
  }

  if (date > new Date()) {
    return res.status(400).json({
      error: 'Birth date cannot be in the future.'
    });
  }

  req.session.profile = { name, dob };

  res.json({
    name,
    dob,
    birthdayToday:
      date.getDate() === new Date().getDate() &&
      date.getMonth() === new Date().getMonth()
  });
});

// Get current user profile
app.get('/api/profile', (req, res) => {
  res.json({
    profile: req.session.profile || null
  });
});

// Close user session
app.post('/api/logout', (req, res) => {
  req.session.destroy(error => {
    if (error) {
      return res.status(500).json({
        error: 'Could not close session.'
      });
    }

    res.clearCookie('imhere.sid');
    res.json({ ok: true });
  });
});

// Admin login
app.post('/api/admin/login', loginLimiter, (req, res) => {
  const password = String(req.body?.password || '');

  if (password.length > 200) {
    return res.status(400).json({
      error: 'Invalid password.'
    });
  }

  const owner = db.prepare(
    'SELECT password_hash FROM credentials WHERE role=?'
  ).get('admin');

  if (!owner || !bcrypt.compareSync(password, owner.password_hash)) {
    return res.status(401).json({
      error: 'Admin password did not match.'
    });
  }

  req.session.role = 'admin';
  res.json({ role: 'admin' });
});

// Admin logout
app.post('/api/admin/logout', adminOnly, (req, res) => {
  req.session.destroy(error => {
    if (error) {
      return res.status(500).json({
        error: 'Could not close admin session.'
      });
    }

    res.clearCookie('imhere.sid');
    res.json({ ok: true });
  });
});

// AI chat and photo analysis
app.post('/api/chat', chatLimiter, async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();

    const image = typeof req.body?.image === 'string'
      ? req.body.image
      : null;

    if (!message && !image) {
      return res.status(400).json({
        error: 'Write a question or attach a photo.'
      });
    }

    if (message.length > 12000) {
      return res.status(400).json({
        error: 'Message is too long.'
      });
    }

    let imagePart = null;

    if (image) {
      const match = image.match(
        /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/
      );

      if (!match) {
        return res.status(400).json({
          error: 'Invalid image format.'
        });
      }

      if (image.length > 7 * 1024 * 1024) {
        return res.status(413).json({
          error: 'Image must be under 5 MB.'
        });
      }

      imagePart = {
        inlineData: {
          mimeType: match[1],
          data: match[2]
        }
      };
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        error: 'Gemini API is not configured.'
      });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

    const parts = [];

    if (message) {
      parts.push({ text: message });
    }

    if (imagePart) {
      parts.push(imagePart);
    }

    if (!message && imagePart) {
      parts.unshift({
        text: 'Please explain this image carefully in simple language. Reply in the language most appropriate for the user.'
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `You are I'm Here, a friendly, intelligent and practical AI assistant.

LANGUAGE RULES:
- Automatically detect the language of the user's latest message.
- Always reply in the same language the user uses.
- Support Indian languages including Hindi, English, Hinglish, Bengali, Marathi, Tamil, Telugu, Gujarati, Punjabi, Kannada, Malayalam, Odia, Assamese, Urdu, Sanskrit, Kashmiri, Sindhi, Konkani, Manipuri, Bodo, Dogri, Maithili and Santali.
- If the user writes in Hinglish, reply in natural Hinglish using Roman script.
- If the user writes in Hindi, reply in Hindi using Devanagari script.
- If the user mixes languages, naturally match their style.
- Do not change language unless the user asks you to.
- Use simple, clear and natural language.

Help users with studies, daily questions, planning, motivation and personal problems.
For images, describe only what is actually visible. Never guess unclear details.`
            }]
          },
          contents: [{
            role: 'user',
            parts
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1800
          }
        })
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(502).json({
        error: data?.error?.message || 'Gemini request failed.'
      });
    }

    const answer = (data?.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || '')
      .join('')
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: 'Gemini returned an empty answer.'
      });
    }

    res.json({ answer });

  } catch (error) {
    console.error('Chat error:', error);

    res.status(500).json({
      error: 'Something went wrong. Please try again.'
    });
  }
});

// Update admin password
app.post('/api/admin/password', adminOnly, async (req, res) => {
  const newPassword = req.body?.newPassword;

  if (typeof newPassword !== 'string' || newPassword.length < 12) {
    return res.status(400).json({
      error: 'Use a password of at least 12 characters.'
    });
  }

  db.prepare('UPDATE credentials SET password_hash=? WHERE role=?').run(
    await bcrypt.hash(newPassword, 12),
    'admin'
  );

  res.json({ ok: true });
});

// Public files
app.use(express.static('public'));

app.get('*', (req, res) => {
  res.sendFile(process.cwd() + '/public/index.html');
});

app.listen(Number(process.env.PORT || 3000), () => {
  console.log("I'm Here is running.");
});
