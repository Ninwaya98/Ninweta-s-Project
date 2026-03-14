const express = require('express');
const router = express.Router();
const db = require('../db/database');

// Get student's enrolled courses with attendance stats
router.get('/courses', (req, res) => {
  res.json(db.prepare(`
    SELECT c.id, c.name, c.code, c.credits, c.semester, c.year,
           d.name as department_name, u.name as teacher_name,
           COUNT(DISTINCT s.id) as total_sessions,
           SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
           SUM(CASE WHEN a.status='absent'  THEN 1 ELSE 0 END) as absent_count,
           SUM(CASE WHEN a.status='late'    THEN 1 ELSE 0 END) as late_count,
           ROUND(CAST(SUM(CASE WHEN a.status IN('present','late') THEN 1 ELSE 0 END) AS FLOAT)
             / NULLIF(COUNT(DISTINCT s.id), 0) * 100, 1) as attendance_rate
    FROM enrollments e
    JOIN courses c ON e.course_id = c.id
    LEFT JOIN departments d ON c.department_id = d.id
    LEFT JOIN users u ON c.teacher_id = u.id
    LEFT JOIN sessions s ON s.course_id = c.id
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = ?
    WHERE e.student_id = ?
    GROUP BY c.id ORDER BY c.name
  `).all(req.user.id, req.user.id));
});

// Get session-by-session attendance for a specific course
router.get('/courses/:id/attendance', (req, res) => {
  const enrolled = db.prepare('SELECT id FROM enrollments WHERE student_id=? AND course_id=?')
    .get(req.user.id, req.params.id);
  if (!enrolled) return res.status(403).json({ error: 'Not enrolled in this course' });

  res.json(db.prepare(`
    SELECT s.id, s.date, s.topic, COALESCE(a.status, 'unmarked') as status, a.note
    FROM sessions s
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = ?
    WHERE s.course_id = ? ORDER BY s.date DESC
  `).all(req.user.id, req.params.id));
});

// Overall attendance summary
router.get('/summary', (req, res) => {
  res.json(db.prepare(`
    SELECT
      COUNT(DISTINCT e.course_id) as total_courses,
      COUNT(DISTINCT s.id) as total_sessions,
      SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as total_present,
      SUM(CASE WHEN a.status='absent'  THEN 1 ELSE 0 END) as total_absent,
      SUM(CASE WHEN a.status='late'    THEN 1 ELSE 0 END) as total_late
    FROM enrollments e
    LEFT JOIN sessions s ON s.course_id = e.course_id
    LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = e.student_id
    WHERE e.student_id = ?
  `).get(req.user.id));
});

module.exports = router;
