const express = require('express');
const path = require('path');
const { authenticate, authorize } = require('./middleware/auth');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'), { etag: false, maxAge: 0 }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', authenticate, authorize('admin'), require('./routes/admin'));
app.use('/api/teacher', authenticate, authorize('admin', 'teacher'), require('./routes/teacher'));
app.use('/api/student', authenticate, require('./routes/student'));

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('\n========================================');
  console.log('  University Attendance System');
  console.log(`  http://localhost:${PORT}`);
  console.log('========================================');
  console.log('  Default admin login:');
  console.log('  Email:    admin@university.edu');
  console.log('  Password: admin123');
  console.log('========================================\n');
});
