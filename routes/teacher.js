const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const db = require('../db/database');

function canAccessCourse(courseId, userId, role) {
  if (role === 'admin') return true;
  return !!db.prepare('SELECT id FROM courses WHERE id = ? AND teacher_id = ?').get(courseId, userId);
}

// Get teacher's assigned courses
router.get('/courses', (req, res) => {
  const courses = db.prepare(`
    SELECT c.*, d.name as department_name,
           COUNT(DISTINCT e.id) as enrolled_count,
           COUNT(DISTINCT s.id) as session_count
    FROM courses c
    LEFT JOIN departments d ON c.department_id = d.id
    LEFT JOIN enrollments e ON c.id = e.course_id
    LEFT JOIN sessions s ON c.id = s.course_id
    WHERE c.teacher_id = ?
    GROUP BY c.id ORDER BY c.name
  `).all(req.user.id);
  res.json(courses);
});

// Get students enrolled in a course
router.get('/courses/:id/students', (req, res) => {
  if (!canAccessCourse(req.params.id, req.user.id, req.user.role))
    return res.status(403).json({ error: 'Access denied' });
  res.json(db.prepare(`
    SELECT u.id, u.name, u.email, u.student_id
    FROM enrollments e JOIN users u ON e.student_id = u.id
    WHERE e.course_id = ? ORDER BY u.name
  `).all(req.params.id));
});

// Get sessions for a course
router.get('/courses/:id/sessions', (req, res) => {
  if (!canAccessCourse(req.params.id, req.user.id, req.user.role))
    return res.status(403).json({ error: 'Access denied' });
  res.json(db.prepare(`
    SELECT s.*, COUNT(a.id) as attendance_recorded
    FROM sessions s LEFT JOIN attendance a ON a.session_id = s.id
    WHERE s.course_id = ? GROUP BY s.id ORDER BY s.date DESC
  `).all(req.params.id));
});

// Create a new session
router.post('/sessions', (req, res) => {
  const { course_id, date, topic } = req.body;
  if (!course_id || !date) return res.status(400).json({ error: 'course_id and date are required' });
  if (!canAccessCourse(course_id, req.user.id, req.user.role))
    return res.status(403).json({ error: 'Access denied' });
  const result = db.prepare('INSERT INTO sessions (course_id, date, topic, created_by) VALUES (?, ?, ?, ?)')
    .run(course_id, date, topic || null, req.user.id);
  res.status(201).json({ id: result.lastInsertRowid, message: 'Session created' });
});

router.delete('/sessions/:id', (req, res) => {
  const session = db.prepare('SELECT s.*, c.teacher_id FROM sessions s JOIN courses c ON s.course_id=c.id WHERE s.id=?').get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (req.user.role !== 'admin' && session.teacher_id !== req.user.id)
    return res.status(403).json({ error: 'Access denied' });
  db.prepare('DELETE FROM sessions WHERE id = ?').run(req.params.id);
  res.json({ message: 'Session deleted' });
});

// Get attendance for a session (with all enrolled students)
router.get('/sessions/:id/attendance', (req, res) => {
  const session = db.prepare('SELECT s.*, c.teacher_id FROM sessions s JOIN courses c ON s.course_id=c.id WHERE s.id=?').get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (req.user.role !== 'admin' && session.teacher_id !== req.user.id)
    return res.status(403).json({ error: 'Access denied' });

  const attendance = db.prepare(`
    SELECT u.id as student_id, u.name, u.email, u.student_id as student_number,
           a.status, a.note, a.id as attendance_id
    FROM enrollments e
    JOIN users u ON e.student_id = u.id
    LEFT JOIN attendance a ON a.session_id = ? AND a.student_id = u.id
    WHERE e.course_id = ? ORDER BY u.name
  `).all(req.params.id, session.course_id);

  res.json({ session, attendance });
});

// Bulk mark/update attendance for a session
router.post('/sessions/:id/attendance', (req, res) => {
  const session = db.prepare('SELECT s.*, c.teacher_id FROM sessions s JOIN courses c ON s.course_id=c.id WHERE s.id=?').get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (req.user.role !== 'admin' && session.teacher_id !== req.user.id)
    return res.status(403).json({ error: 'Access denied' });

  const { attendance } = req.body;
  if (!Array.isArray(attendance)) return res.status(400).json({ error: 'attendance must be an array' });

  const upsert = db.prepare(`
    INSERT INTO attendance (session_id, student_id, status, note) VALUES (?, ?, ?, ?)
    ON CONFLICT(session_id, student_id) DO UPDATE SET status=excluded.status, note=excluded.note
  `);

  db.transaction((records) => {
    for (const r of records) {
      if (!['present', 'absent', 'late'].includes(r.status)) continue;
      upsert.run(req.params.id, r.student_id, r.status, r.note || null);
    }
  })(attendance);

  res.json({ message: 'Attendance saved successfully' });
});

// Attendance report for a course
router.get('/courses/:id/report', (req, res) => {
  if (!canAccessCourse(req.params.id, req.user.id, req.user.role))
    return res.status(403).json({ error: 'Access denied' });
  res.json(db.prepare(`
    SELECT u.id, u.name, u.student_id as student_number, u.email,
           COUNT(DISTINCT s.id) as total_sessions,
           SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
           SUM(CASE WHEN a.status='absent'  THEN 1 ELSE 0 END) as absent_count,
           SUM(CASE WHEN a.status='late'    THEN 1 ELSE 0 END) as late_count,
           ROUND(CAST(SUM(CASE WHEN a.status IN('present','late') THEN 1 ELSE 0 END) AS FLOAT)
             / NULLIF(COUNT(DISTINCT s.id), 0) * 100, 1) as attendance_rate
    FROM enrollments e
    JOIN users u ON e.student_id = u.id
    LEFT JOIN sessions s ON s.course_id = e.course_id
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = u.id
    WHERE e.course_id = ? GROUP BY u.id ORDER BY u.name
  `).all(req.params.id));
});

// Export course attendance report
router.get('/courses/:id/export', (req, res) => {
  if (!canAccessCourse(req.params.id, req.user.id, req.user.role))
    return res.status(403).json({ error: 'Access denied' });

  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(req.params.id);
  const report = db.prepare(`
    SELECT u.name as student_name, u.student_id as student_number, u.email,
           COUNT(DISTINCT s.id) as total_sessions,
           SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
           SUM(CASE WHEN a.status='absent'  THEN 1 ELSE 0 END) as absent_count,
           SUM(CASE WHEN a.status='late'    THEN 1 ELSE 0 END) as late_count,
           ROUND(CAST(SUM(CASE WHEN a.status IN('present','late') THEN 1 ELSE 0 END) AS FLOAT)
             / NULLIF(COUNT(DISTINCT s.id), 0) * 100, 1) as attendance_rate
    FROM enrollments e
    JOIN users u ON e.student_id = u.id
    LEFT JOIN sessions s ON s.course_id = e.course_id
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = u.id
    WHERE e.course_id = ? GROUP BY u.id ORDER BY u.name
  `).all(req.params.id);

  const { format } = req.query;

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${course.code}_attendance.csv`);
    const header = 'Student Name,Student ID,Email,Sessions,Present,Absent,Late,Attendance%\n';
    const rows = report.map(r =>
      `"${r.student_name}","${r.student_number||''}","${r.email}",${r.total_sessions},${r.present_count},${r.absent_count},${r.late_count},${r.attendance_rate||0}%`
    ).join('\n');
    return res.send(header + rows);
  }

  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=${course.code}_attendance.pdf`);
    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);

    doc.fontSize(18).text(`${course.name} (${course.code})`, { align: 'center' });
    doc.fontSize(11).text('Attendance Report', { align: 'center' });
    doc.fontSize(9).text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(1.5);

    const cols = [160, 70, 155, 55, 48, 48, 40, 64];
    const heads = ['Student Name','Student ID','Email','Sessions','Present','Absent','Late','Attend %'];
    let x = 50, y = doc.y;
    doc.rect(x, y, cols.reduce((a,b)=>a+b,0), 22).fill('#1a2035');
    doc.fillColor('white').fontSize(8.5);
    heads.forEach((h,i) => { doc.text(h, x+4, y+7, { width: cols[i]-8 }); x += cols[i]; });

    let rowY = y + 24;
    doc.fontSize(8.5);
    report.forEach((r, idx) => {
      if (rowY > 720) { doc.addPage(); rowY = 50; }
      if (idx % 2 === 0) doc.rect(50, rowY, cols.reduce((a,b)=>a+b,0), 20).fill('#f4f6fa');
      doc.fillColor('#222');
      x = 50;
      [r.student_name, r.student_number||'', r.email, r.total_sessions,
       r.present_count, r.absent_count, r.late_count].forEach((cell, i) => {
        doc.text(String(cell), x+4, rowY+6, { width: cols[i]-8 }); x += cols[i];
      });
      const rate = r.attendance_rate || 0;
      doc.fillColor(rate >= 75 ? '#27ae60' : rate >= 50 ? '#e67e22' : '#e74c3c')
         .text(`${rate}%`, x+4, rowY+6, { width: cols[7]-8 });
      rowY += 20;
    });
    doc.end();
    return;
  }

  res.status(400).json({ error: 'format must be csv or pdf' });
});

module.exports = router;
