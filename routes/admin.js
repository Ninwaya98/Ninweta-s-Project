const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const PDFDocument = require('pdfkit');
const db = require('../db/database');

// ─── DASHBOARD ───────────────────────────────────────────────────────────────
router.get('/dashboard', (req, res) => {
  res.json({
    totalStudents: db.prepare("SELECT COUNT(*) as c FROM users WHERE role='student'").get().c,
    totalTeachers: db.prepare("SELECT COUNT(*) as c FROM users WHERE role='teacher'").get().c,
    totalCourses:  db.prepare('SELECT COUNT(*) as c FROM courses').get().c,
    totalDepts:    db.prepare('SELECT COUNT(*) as c FROM departments').get().c,
    todaySessions: db.prepare("SELECT COUNT(*) as c FROM sessions WHERE date=date('now')").get().c,
    totalEnrollments: db.prepare('SELECT COUNT(*) as c FROM enrollments').get().c,
  });
});

// ─── USERS ───────────────────────────────────────────────────────────────────
router.get('/users', (req, res) => {
  const { role } = req.query;
  let query = `
    SELECT u.id, u.name, u.email, u.role, u.student_id, u.phone, u.created_at,
           d.name as department_name
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
  `;
  const params = [];
  if (role) { query += ' WHERE u.role = ?'; params.push(role); }
  else { query += " WHERE u.role != 'admin'"; }
  query += ' ORDER BY u.name';
  res.json(db.prepare(query).all(...params));
});

router.post('/users', (req, res) => {
  const { name, email, password, role, student_id, phone, department_id } = req.body;
  if (!name || !email || !password || !role) return res.status(400).json({ error: 'Name, email, password, and role are required' });
  if (!['student', 'teacher', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    const result = db.prepare(`
      INSERT INTO users (name, email, password, role, student_id, phone, department_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(name, email.toLowerCase().trim(), hash, role, student_id || null, phone || null, department_id || null);
    res.status(201).json({ id: result.lastInsertRowid, message: 'User created successfully' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Email or student ID already exists' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/users/:id', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { name, email, password, role, student_id, phone, department_id } = req.body;
  const newPassword = password ? bcrypt.hashSync(password, 10) : user.password;
  try {
    db.prepare(`
      UPDATE users SET name=?, email=?, password=?, role=?, student_id=?, phone=?, department_id=? WHERE id=?
    `).run(
      name || user.name,
      (email || user.email).toLowerCase().trim(),
      newPassword,
      role || user.role,
      student_id !== undefined ? student_id || null : user.student_id,
      phone !== undefined ? phone || null : user.phone,
      department_id !== undefined ? department_id || null : user.department_id,
      req.params.id
    );
    res.json({ message: 'User updated successfully' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Email or student ID already exists' });
    res.status(500).json({ error: err.message });
  }
});

router.delete('/users/:id', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.role === 'admin') return res.status(403).json({ error: 'Cannot delete admin users' });
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ message: 'User deleted successfully' });
});

// ─── DEPARTMENTS ─────────────────────────────────────────────────────────────
router.get('/departments', (req, res) => {
  res.json(db.prepare('SELECT * FROM departments ORDER BY name').all());
});

router.post('/departments', (req, res) => {
  const { name, code } = req.body;
  if (!name || !code) return res.status(400).json({ error: 'Name and code are required' });
  try {
    const result = db.prepare('INSERT INTO departments (name, code) VALUES (?, ?)').run(name, code.toUpperCase());
    res.status(201).json({ id: result.lastInsertRowid, message: 'Department created' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Department code already exists' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/departments/:id', (req, res) => {
  const dept = db.prepare('SELECT * FROM departments WHERE id = ?').get(req.params.id);
  if (!dept) return res.status(404).json({ error: 'Department not found' });
  const { name, code } = req.body;
  try {
    db.prepare('UPDATE departments SET name=?, code=? WHERE id=?')
      .run(name || dept.name, (code || dept.code).toUpperCase(), req.params.id);
    res.json({ message: 'Department updated' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Department code already exists' });
    res.status(500).json({ error: err.message });
  }
});

router.delete('/departments/:id', (req, res) => {
  if (!db.prepare('SELECT id FROM departments WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'Department not found' });
  db.prepare('DELETE FROM departments WHERE id = ?').run(req.params.id);
  res.json({ message: 'Department deleted' });
});

// ─── COURSES ─────────────────────────────────────────────────────────────────
router.get('/courses', (req, res) => {
  res.json(db.prepare(`
    SELECT c.*, d.name as department_name, d.code as department_code,
           u.name as teacher_name, COUNT(DISTINCT e.id) as enrolled_count
    FROM courses c
    LEFT JOIN departments d ON c.department_id = d.id
    LEFT JOIN users u ON c.teacher_id = u.id
    LEFT JOIN enrollments e ON c.id = e.course_id
    GROUP BY c.id ORDER BY c.name
  `).all());
});

router.post('/courses', (req, res) => {
  const { name, code, department_id, teacher_id, credits, semester, year } = req.body;
  if (!name || !code) return res.status(400).json({ error: 'Name and code are required' });
  try {
    const result = db.prepare(`
      INSERT INTO courses (name, code, department_id, teacher_id, credits, semester, year)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(name, code.toUpperCase(), department_id || null, teacher_id || null, credits || 3, semester || null, year || null);
    res.status(201).json({ id: result.lastInsertRowid, message: 'Course created' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Course code already exists' });
    res.status(500).json({ error: err.message });
  }
});

router.put('/courses/:id', (req, res) => {
  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  const { name, code, department_id, teacher_id, credits, semester, year } = req.body;
  try {
    db.prepare(`
      UPDATE courses SET name=?, code=?, department_id=?, teacher_id=?, credits=?, semester=?, year=? WHERE id=?
    `).run(
      name || course.name,
      (code || course.code).toUpperCase(),
      department_id !== undefined ? department_id || null : course.department_id,
      teacher_id !== undefined ? teacher_id || null : course.teacher_id,
      credits || course.credits,
      semester !== undefined ? semester || null : course.semester,
      year !== undefined ? year || null : course.year,
      req.params.id
    );
    res.json({ message: 'Course updated' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Course code already exists' });
    res.status(500).json({ error: err.message });
  }
});

router.delete('/courses/:id', (req, res) => {
  if (!db.prepare('SELECT id FROM courses WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'Course not found' });
  db.prepare('DELETE FROM courses WHERE id = ?').run(req.params.id);
  res.json({ message: 'Course deleted' });
});

// ─── ENROLLMENTS ─────────────────────────────────────────────────────────────
router.get('/courses/:id/students', (req, res) => {
  res.json(db.prepare(`
    SELECT u.id, u.name, u.email, u.student_id, e.id as enrollment_id
    FROM enrollments e JOIN users u ON e.student_id = u.id
    WHERE e.course_id = ? ORDER BY u.name
  `).all(req.params.id));
});

router.post('/enrollments', (req, res) => {
  const { student_id, course_id } = req.body;
  if (!student_id || !course_id) return res.status(400).json({ error: 'student_id and course_id required' });
  try {
    const result = db.prepare('INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)').run(student_id, course_id);
    res.status(201).json({ id: result.lastInsertRowid, message: 'Student enrolled' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Student already enrolled in this course' });
    res.status(500).json({ error: err.message });
  }
});

router.delete('/enrollments/:id', (req, res) => {
  if (!db.prepare('SELECT id FROM enrollments WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'Enrollment not found' });
  db.prepare('DELETE FROM enrollments WHERE id = ?').run(req.params.id);
  res.json({ message: 'Student unenrolled' });
});

// ─── REPORTS ─────────────────────────────────────────────────────────────────
router.get('/reports', (req, res) => {
  const { course_id, department_id } = req.query;
  const filters = [];
  const params = [];
  if (course_id) { filters.push('c.id = ?'); params.push(course_id); }
  if (department_id) { filters.push('c.department_id = ?'); params.push(department_id); }
  const where = filters.length ? 'AND ' + filters.join(' AND ') : '';

  res.json(db.prepare(`
    SELECT u.id, u.name, u.email, u.student_id,
           c.id as course_id, c.name as course_name, c.code as course_code,
           COUNT(DISTINCT s.id) as total_sessions,
           SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
           SUM(CASE WHEN a.status='absent'  THEN 1 ELSE 0 END) as absent_count,
           SUM(CASE WHEN a.status='late'    THEN 1 ELSE 0 END) as late_count,
           ROUND(CAST(SUM(CASE WHEN a.status IN('present','late') THEN 1 ELSE 0 END) AS FLOAT)
             / NULLIF(COUNT(DISTINCT s.id), 0) * 100, 1) as attendance_rate
    FROM enrollments e
    JOIN users u ON e.student_id = u.id
    JOIN courses c ON e.course_id = c.id
    LEFT JOIN sessions s ON s.course_id = c.id
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = u.id
    WHERE 1=1 ${where}
    GROUP BY u.id, c.id ORDER BY c.name, u.name
  `).all(...params));
});

router.get('/reports/export', (req, res) => {
  const { format, course_id } = req.query;
  const params = course_id ? [course_id] : [];
  const where = course_id ? 'WHERE c.id = ?' : '';

  const report = db.prepare(`
    SELECT u.name as student_name, u.student_id, u.email,
           c.name as course_name, c.code as course_code,
           COUNT(DISTINCT s.id) as total_sessions,
           SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
           SUM(CASE WHEN a.status='absent'  THEN 1 ELSE 0 END) as absent_count,
           SUM(CASE WHEN a.status='late'    THEN 1 ELSE 0 END) as late_count,
           ROUND(CAST(SUM(CASE WHEN a.status IN('present','late') THEN 1 ELSE 0 END) AS FLOAT)
             / NULLIF(COUNT(DISTINCT s.id), 0) * 100, 1) as attendance_rate
    FROM enrollments e
    JOIN users u ON e.student_id = u.id
    JOIN courses c ON e.course_id = c.id
    LEFT JOIN sessions s ON s.course_id = c.id
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = u.id
    ${where} GROUP BY u.id, c.id ORDER BY c.name, u.name
  `).all(...params);

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=attendance_report.csv');
    const header = 'Student Name,Student ID,Email,Course,Code,Sessions,Present,Absent,Late,Attendance%\n';
    const rows = report.map(r =>
      `"${r.student_name}","${r.student_id||''}","${r.email}","${r.course_name}","${r.course_code}",${r.total_sessions},${r.present_count},${r.absent_count},${r.late_count},${r.attendance_rate||0}%`
    ).join('\n');
    return res.send(header + rows);
  }

  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=attendance_report.pdf');
    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape' });
    doc.pipe(res);
    doc.fontSize(16).text('University Attendance Report', { align: 'center' });
    doc.fontSize(9).text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(1);

    const cols = [115, 65, 125, 115, 48, 50, 44, 44, 40, 55];
    const heads = ['Student Name','Student ID','Email','Course','Code','Sessions','Present','Absent','Late','Attend %'];
    let x = 30, y = doc.y;
    doc.rect(x, y, cols.reduce((a,b)=>a+b,0), 20).fill('#1a2035');
    doc.fillColor('white').fontSize(8);
    heads.forEach((h,i) => { doc.text(h, x+3, y+6, { width: cols[i]-6 }); x += cols[i]; });

    let rowY = y + 22;
    doc.fontSize(7.5);
    report.forEach((r, idx) => {
      if (rowY > 520) { doc.addPage({ size:'A4', layout:'landscape' }); rowY = 30; }
      if (idx % 2 === 0) doc.rect(30, rowY, cols.reduce((a,b)=>a+b,0), 18).fill('#f4f6fa');
      doc.fillColor('#222');
      x = 30;
      const row = [r.student_name, r.student_id||'', r.email, r.course_name, r.course_code,
                   r.total_sessions, r.present_count, r.absent_count, r.late_count];
      row.forEach((cell, i) => { doc.text(String(cell), x+3, rowY+5, { width: cols[i]-6 }); x += cols[i]; });
      const rate = r.attendance_rate || 0;
      doc.fillColor(rate >= 75 ? '#27ae60' : rate >= 50 ? '#e67e22' : '#e74c3c')
         .text(`${rate}%`, x+3, rowY+5, { width: cols[9]-6 });
      rowY += 18;
    });
    doc.end();
    return;
  }

  res.status(400).json({ error: 'format must be csv or pdf' });
});

module.exports = router;
