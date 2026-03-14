const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/database');
const { SECRET, authenticate } = require('../middleware/auth');

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    SECRET,
    { expiresIn: '8h' }
  );

  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

const ALLOWED_DOMAIN = 'university.edu';

router.post('/signup', (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    console.log('SIGNUP ATTEMPT — received role:', role);
    if (!name || !email || !password) return res.status(400).json({ error: 'Name, email, and password are required' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const assignedRole = role === 'student' ? 'student' : 'teacher';
    console.log('SIGNUP — assigned role:', assignedRole);

    const normalizedEmail = email.toLowerCase().trim();
    const domain = normalizedEmail.split('@')[1];
    if (domain !== ALLOWED_DOMAIN) {
      return res.status(403).json({ error: `Sign-up is restricted to @${ALLOWED_DOMAIN} accounts` });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

    const hash = bcrypt.hashSync(password, 10);
    const result = db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)').run(name.trim(), normalizedEmail, hash, assignedRole);

    const token = jwt.sign(
      { id: result.lastInsertRowid, name: name.trim(), email: normalizedEmail, role: assignedRole },
      SECRET,
      { expiresIn: '8h' }
    );

    res.status(201).json({ token, user: { id: result.lastInsertRowid, name: name.trim(), email: normalizedEmail, role: assignedRole } });
  } catch (err) {
    console.error('Signup error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/me', authenticate, (req, res) => {
  const user = db.prepare('SELECT id, name, email, role, student_id, phone FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

module.exports = router;
