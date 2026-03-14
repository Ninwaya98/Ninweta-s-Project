// State
let allStudents = [], allTeachers = [], allDepts = [], allCourses = [];
let currentEnrollCourseId = null;

const userModal   = new bootstrap.Modal(document.getElementById('userModal'));
const deptModal   = new bootstrap.Modal(document.getElementById('deptModal'));
const courseModal = new bootstrap.Modal(document.getElementById('courseModal'));
const enrollModal = new bootstrap.Modal(document.getElementById('enrollModal'));

// ─── Init ─────────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth('admin');
  if (!user) return;
  document.getElementById('sidebar-user').textContent = user.name;
  document.getElementById('topbar-user').textContent = user.name;

  // Sidebar navigation
  document.querySelectorAll('.sidebar-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const section = link.dataset.section;
      document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
      link.classList.add('active');
      document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
      document.getElementById('section-' + section).classList.add('active');
      document.getElementById('topbar-title').textContent = link.textContent.trim();
      loadSection(section);
    });
  });

  // Search boxes
  document.getElementById('student-search').addEventListener('input', function () {
    filterTable('students-tbody', this.value);
  });
  document.getElementById('teacher-search').addEventListener('input', function () {
    filterTable('teachers-tbody', this.value);
  });
  document.getElementById('course-search').addEventListener('input', function () {
    filterTable('courses-tbody', this.value);
  });
  document.getElementById('enroll-search').addEventListener('input', function () {
    renderEnrollStudentList(this.value);
  });

  loadSection('dashboard');
});

function loadSection(name) {
  if (name === 'dashboard')   loadDashboard();
  if (name === 'students')    loadStudents();
  if (name === 'teachers')    loadTeachers();
  if (name === 'departments') loadDepts();
  if (name === 'courses')     loadCourses();
  if (name === 'reports')     loadReportFilters();
}

function filterTable(tbodyId, query) {
  const q = query.toLowerCase();
  document.querySelectorAll(`#${tbodyId} tr`).forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
async function loadDashboard() {
  try {
    const d = await apiFetch('/api/admin/dashboard');
    document.getElementById('stat-students').textContent    = d.totalStudents;
    document.getElementById('stat-teachers').textContent    = d.totalTeachers;
    document.getElementById('stat-courses').textContent     = d.totalCourses;
    document.getElementById('stat-depts').textContent       = d.totalDepts;
    document.getElementById('stat-sessions').textContent    = d.todaySessions;
    document.getElementById('stat-enrollments').textContent = d.totalEnrollments;
  } catch (err) { showToast(err.message, 'error'); }
}

// ─── Students ─────────────────────────────────────────────────────────────────
async function loadStudents() {
  try {
    allStudents = await apiFetch('/api/admin/users?role=student');
    renderStudents();
  } catch (err) { showToast(err.message, 'error'); }
}

function renderStudents() {
  const tbody = document.getElementById('students-tbody');
  if (!allStudents.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">No students found</td></tr>';
    return;
  }
  tbody.innerHTML = allStudents.map(s => `
    <tr>
      <td><strong>${escapeHtml(s.name)}</strong></td>
      <td><span class="badge bg-secondary">${escapeHtml(s.student_id||'—')}</span></td>
      <td>${escapeHtml(s.email)}</td>
      <td>${escapeHtml(s.department_name||'—')}</td>
      <td>${escapeHtml(s.phone||'—')}</td>
      <td>
        <button class="btn btn-sm btn-outline-primary me-1" onclick="openUserModal('student', ${s.id})">
          <i class="fas fa-edit"></i>
        </button>
        <button class="btn btn-sm btn-outline-warning me-1" title="Make Teacher" onclick="changeRole(${s.id}, 'teacher', '${escapeHtml(s.name)}')">
          <i class="fas fa-chalkboard-teacher"></i>
        </button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteUser(${s.id}, '${escapeHtml(s.name)}')">
          <i class="fas fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
}

// ─── Teachers ─────────────────────────────────────────────────────────────────
async function loadTeachers() {
  try {
    allTeachers = await apiFetch('/api/admin/users?role=teacher');
    renderTeachers();
  } catch (err) { showToast(err.message, 'error'); }
}

function renderTeachers() {
  const tbody = document.getElementById('teachers-tbody');
  if (!allTeachers.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No teachers found</td></tr>';
    return;
  }
  tbody.innerHTML = allTeachers.map(t => `
    <tr>
      <td><strong>${escapeHtml(t.name)}</strong></td>
      <td>${escapeHtml(t.email)}</td>
      <td>${escapeHtml(t.department_name||'—')}</td>
      <td>${escapeHtml(t.phone||'—')}</td>
      <td>
        <button class="btn btn-sm btn-outline-primary me-1" onclick="openUserModal('teacher', ${t.id})">
          <i class="fas fa-edit"></i>
        </button>
        <button class="btn btn-sm btn-outline-warning me-1" title="Make Student" onclick="changeRole(${t.id}, 'student', '${escapeHtml(t.name)}')">
          <i class="fas fa-user-graduate"></i>
        </button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteUser(${t.id}, '${escapeHtml(t.name)}')">
          <i class="fas fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
}

// ─── Departments ──────────────────────────────────────────────────────────────
async function loadDepts() {
  try {
    allDepts = await apiFetch('/api/admin/departments');
    renderDepts();
  } catch (err) { showToast(err.message, 'error'); }
}

function renderDepts() {
  const tbody = document.getElementById('depts-tbody');
  if (!allDepts.length) {
    tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-4">No departments found</td></tr>';
    return;
  }
  tbody.innerHTML = allDepts.map(d => `
    <tr>
      <td><strong>${escapeHtml(d.name)}</strong></td>
      <td><span class="badge bg-primary">${escapeHtml(d.code)}</span></td>
      <td>
        <button class="btn btn-sm btn-outline-primary me-1" onclick="openDeptModal(${d.id})">
          <i class="fas fa-edit"></i>
        </button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteDept(${d.id}, '${escapeHtml(d.name)}')">
          <i class="fas fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
}

// ─── Courses ──────────────────────────────────────────────────────────────────
async function loadCourses() {
  try {
    allCourses = await apiFetch('/api/admin/courses');
    renderCourses();
  } catch (err) { showToast(err.message, 'error'); }
}

function renderCourses() {
  const tbody = document.getElementById('courses-tbody');
  if (!allCourses.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">No courses found</td></tr>';
    return;
  }
  tbody.innerHTML = allCourses.map(c => `
    <tr>
      <td><strong>${escapeHtml(c.name)}</strong></td>
      <td><span class="badge bg-primary">${escapeHtml(c.code)}</span></td>
      <td>${escapeHtml(c.department_name||'—')}</td>
      <td>${escapeHtml(c.teacher_name||'—')}</td>
      <td><span class="badge bg-secondary">${c.credits}</span></td>
      <td>
        <button class="btn btn-sm btn-outline-info me-1" onclick="openEnrollModal(${c.id}, '${escapeHtml(c.name)}')">
          <i class="fas fa-users"></i> ${c.enrolled_count}
        </button>
      </td>
      <td>
        <button class="btn btn-sm btn-outline-primary me-1" onclick="openCourseModal(${c.id})">
          <i class="fas fa-edit"></i>
        </button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteCourse(${c.id}, '${escapeHtml(c.name)}')">
          <i class="fas fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
}

// ─── User Modal ───────────────────────────────────────────────────────────────
async function openUserModal(role, userId = null) {
  if (!allDepts.length) allDepts = await apiFetch('/api/admin/departments');
  document.getElementById('user-id').value = userId || '';
  document.getElementById('user-role-type').value = role;
  document.getElementById('user-name').value = '';
  document.getElementById('user-email').value = '';
  document.getElementById('user-password').value = '';
  document.getElementById('user-student-id').value = '';
  document.getElementById('user-phone').value = '';

  document.getElementById('student-id-field').style.display = role === 'student' ? '' : 'none';
  document.getElementById('userModalTitle').textContent = (userId ? 'Edit' : 'Add') + ' ' + (role === 'student' ? 'Student' : 'Teacher');
  document.getElementById('pw-label').textContent = userId ? 'New Password (leave blank to keep)' : 'Password *';
  document.getElementById('pw-hint').textContent = userId ? 'Leave blank to keep current password' : '';

  const deptSel = document.getElementById('user-dept');
  deptSel.innerHTML = '<option value="">Select Department</option>' +
    allDepts.map(d => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');

  if (userId) {
    const list = role === 'student' ? allStudents : allTeachers;
    const u = list.find(x => x.id === userId);
    if (u) {
      document.getElementById('user-name').value = u.name;
      document.getElementById('user-email').value = u.email;
      document.getElementById('user-student-id').value = u.student_id || '';
      document.getElementById('user-phone').value = u.phone || '';
      deptSel.value = u.department_id || '';
    }
  }
  userModal.show();
}

async function saveUser() {
  const id = document.getElementById('user-id').value;
  const role = document.getElementById('user-role-type').value;
  const body = {
    name: document.getElementById('user-name').value.trim(),
    email: document.getElementById('user-email').value.trim(),
    password: document.getElementById('user-password').value,
    role,
    student_id: document.getElementById('user-student-id').value.trim() || null,
    phone: document.getElementById('user-phone').value.trim() || null,
    department_id: document.getElementById('user-dept').value || null,
  };
  if (!body.name || !body.email) return showToast('Name and email are required', 'error');
  if (!id && !body.password) return showToast('Password is required for new users', 'error');
  if (!body.password) delete body.password;

  try {
    if (id) {
      await apiFetch(`/api/admin/users/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      showToast('User updated successfully');
    } else {
      await apiFetch('/api/admin/users', { method: 'POST', body: JSON.stringify(body) });
      showToast('User created successfully');
    }
    userModal.hide();
    if (role === 'student') loadStudents();
    else loadTeachers();
  } catch (err) { showToast(err.message, 'error'); }
}

async function changeRole(id, newRole, name) {
  const label = newRole === 'teacher' ? 'Teacher' : 'Student';
  if (!confirm(`Change "${name}" to ${label}?`)) return;
  try {
    await apiFetch(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ role: newRole }),
    });
    showToast(`${name} is now a ${label}`, 'success');
    loadStudents(); loadTeachers();
  } catch (err) { showToast(err.message, 'error'); }
}

async function deleteUser(id, name) {
  if (!confirm(`Delete "${name}"? This will also remove all their attendance records.`)) return;
  try {
    await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
    showToast('User deleted');
    loadStudents(); loadTeachers();
  } catch (err) { showToast(err.message, 'error'); }
}

// ─── Dept Modal ───────────────────────────────────────────────────────────────
function openDeptModal(id = null) {
  document.getElementById('dept-id').value = id || '';
  document.getElementById('deptModalTitle').textContent = id ? 'Edit Department' : 'Add Department';
  document.getElementById('dept-name').value = '';
  document.getElementById('dept-code').value = '';
  if (id) {
    const d = allDepts.find(x => x.id === id);
    if (d) { document.getElementById('dept-name').value = d.name; document.getElementById('dept-code').value = d.code; }
  }
  deptModal.show();
}

async function saveDept() {
  const id = document.getElementById('dept-id').value;
  const body = {
    name: document.getElementById('dept-name').value.trim(),
    code: document.getElementById('dept-code').value.trim(),
  };
  if (!body.name || !body.code) return showToast('Name and code are required', 'error');
  try {
    if (id) {
      await apiFetch(`/api/admin/departments/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      showToast('Department updated');
    } else {
      await apiFetch('/api/admin/departments', { method: 'POST', body: JSON.stringify(body) });
      showToast('Department created');
    }
    deptModal.hide();
    loadDepts();
  } catch (err) { showToast(err.message, 'error'); }
}

async function deleteDept(id, name) {
  if (!confirm(`Delete department "${name}"?`)) return;
  try {
    await apiFetch(`/api/admin/departments/${id}`, { method: 'DELETE' });
    showToast('Department deleted');
    loadDepts();
  } catch (err) { showToast(err.message, 'error'); }
}

// ─── Course Modal ─────────────────────────────────────────────────────────────
async function openCourseModal(id = null) {
  if (!allDepts.length) allDepts = await apiFetch('/api/admin/departments');
  if (!allTeachers.length) allTeachers = await apiFetch('/api/admin/users?role=teacher');

  document.getElementById('course-id').value = id || '';
  document.getElementById('courseModalTitle').textContent = id ? 'Edit Course' : 'Add Course';
  document.getElementById('course-name').value = '';
  document.getElementById('course-code').value = '';
  document.getElementById('course-credits').value = '3';
  document.getElementById('course-semester').value = '';
  document.getElementById('course-year').value = '';

  const deptSel = document.getElementById('course-dept');
  deptSel.innerHTML = '<option value="">No Department</option>' +
    allDepts.map(d => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');

  const teacherSel = document.getElementById('course-teacher');
  teacherSel.innerHTML = '<option value="">No Teacher</option>' +
    allTeachers.map(t => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');

  if (id) {
    const c = allCourses.find(x => x.id === id);
    if (c) {
      document.getElementById('course-name').value = c.name;
      document.getElementById('course-code').value = c.code;
      document.getElementById('course-credits').value = c.credits;
      document.getElementById('course-semester').value = c.semester || '';
      document.getElementById('course-year').value = c.year || '';
      deptSel.value = c.department_id || '';
      teacherSel.value = c.teacher_id || '';
    }
  }
  courseModal.show();
}

async function saveCourse() {
  const id = document.getElementById('course-id').value;
  const body = {
    name: document.getElementById('course-name').value.trim(),
    code: document.getElementById('course-code').value.trim(),
    department_id: document.getElementById('course-dept').value || null,
    teacher_id: document.getElementById('course-teacher').value || null,
    credits: parseInt(document.getElementById('course-credits').value) || 3,
    semester: document.getElementById('course-semester').value || null,
    year: parseInt(document.getElementById('course-year').value) || null,
  };
  if (!body.name || !body.code) return showToast('Name and code are required', 'error');
  try {
    if (id) {
      await apiFetch(`/api/admin/courses/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      showToast('Course updated');
    } else {
      await apiFetch('/api/admin/courses', { method: 'POST', body: JSON.stringify(body) });
      showToast('Course created');
    }
    courseModal.hide();
    loadCourses();
  } catch (err) { showToast(err.message, 'error'); }
}

async function deleteCourse(id, name) {
  if (!confirm(`Delete course "${name}"? All sessions and attendance will be removed.`)) return;
  try {
    await apiFetch(`/api/admin/courses/${id}`, { method: 'DELETE' });
    showToast('Course deleted');
    loadCourses();
  } catch (err) { showToast(err.message, 'error'); }
}

// ─── Enroll Modal ─────────────────────────────────────────────────────────────
async function openEnrollModal(courseId, courseName) {
  currentEnrollCourseId = courseId;
  document.getElementById('enrollModalTitle').textContent = `Enrollments — ${courseName}`;
  if (!allStudents.length) allStudents = await apiFetch('/api/admin/users?role=student');
  await refreshEnrollModal();
  enrollModal.show();
}

async function refreshEnrollModal() {
  const enrolled = await apiFetch(`/api/admin/courses/${currentEnrollCourseId}/students`);
  const enrolledIds = new Set(enrolled.map(s => s.id));

  const enrolledDiv = document.getElementById('enrolled-list');
  enrolledDiv.innerHTML = enrolled.length ? enrolled.map(s => `
    <div class="d-flex justify-content-between align-items-center py-1 border-bottom">
      <div>
        <div class="fw-semibold small">${escapeHtml(s.name)}</div>
        <div class="text-muted" style="font-size:.75rem">${escapeHtml(s.student_id||s.email)}</div>
      </div>
      <button class="btn btn-sm btn-outline-danger" onclick="unenrollStudent(${s.enrollment_id})">
        <i class="fas fa-times"></i>
      </button>
    </div>
  `).join('') : '<div class="text-muted text-center py-3">No students enrolled</div>';

  renderEnrollStudentList('', enrolledIds);
}

function renderEnrollStudentList(query = '', enrolledIds = null) {
  const search = query.toLowerCase();
  const available = allStudents.filter(s => {
    if (enrolledIds && enrolledIds.has(s.id)) return false;
    if (search && !s.name.toLowerCase().includes(search) && !s.email.toLowerCase().includes(search)) return false;
    return true;
  });
  const div = document.getElementById('enroll-student-list');
  div.innerHTML = available.length ? available.map(s => `
    <div class="d-flex justify-content-between align-items-center py-1 border-bottom">
      <div>
        <div class="fw-semibold small">${escapeHtml(s.name)}</div>
        <div class="text-muted" style="font-size:.75rem">${escapeHtml(s.student_id||s.email)}</div>
      </div>
      <button class="btn btn-sm btn-outline-success" onclick="enrollStudent(${s.id})">
        <i class="fas fa-plus"></i>
      </button>
    </div>
  `).join('') : '<div class="text-muted text-center py-3">No students available</div>';
}

async function enrollStudent(studentId) {
  try {
    await apiFetch('/api/admin/enrollments', {
      method: 'POST',
      body: JSON.stringify({ student_id: studentId, course_id: currentEnrollCourseId }),
    });
    showToast('Student enrolled');
    await refreshEnrollModal();
    loadCourses();
  } catch (err) { showToast(err.message, 'error'); }
}

async function unenrollStudent(enrollmentId) {
  if (!confirm('Remove this student from the course?')) return;
  try {
    await apiFetch(`/api/admin/enrollments/${enrollmentId}`, { method: 'DELETE' });
    showToast('Student unenrolled');
    await refreshEnrollModal();
    loadCourses();
  } catch (err) { showToast(err.message, 'error'); }
}

// ─── Reports ──────────────────────────────────────────────────────────────────
async function loadReportFilters() {
  if (!allCourses.length) allCourses = await apiFetch('/api/admin/courses');
  if (!allDepts.length) allDepts = await apiFetch('/api/admin/departments');

  const courseSel = document.getElementById('report-course-filter');
  courseSel.innerHTML = '<option value="">All Courses</option>' +
    allCourses.map(c => `<option value="${c.id}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('');

  const deptSel = document.getElementById('report-dept-filter');
  deptSel.innerHTML = '<option value="">All Departments</option>' +
    allDepts.map(d => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');

  loadReports();
}

async function loadReports() {
  const courseId = document.getElementById('report-course-filter').value;
  const deptId = document.getElementById('report-dept-filter').value;
  let url = '/api/admin/reports?';
  if (courseId) url += `course_id=${courseId}&`;
  if (deptId) url += `department_id=${deptId}`;

  try {
    const data = await apiFetch(url);
    const tbody = document.getElementById('reports-tbody');
    if (!data.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4">No data found</td></tr>';
      return;
    }
    tbody.innerHTML = data.map(r => {
      const rate = r.attendance_rate || 0;
      return `
        <tr>
          <td><strong>${escapeHtml(r.name)}</strong></td>
          <td>${escapeHtml(r.student_id||'—')}</td>
          <td><span class="badge bg-primary">${escapeHtml(r.course_code)}</span> ${escapeHtml(r.course_name)}</td>
          <td>${r.total_sessions}</td>
          <td><span class="text-success fw-semibold">${r.present_count}</span></td>
          <td><span class="text-danger fw-semibold">${r.absent_count}</span></td>
          <td><span class="text-warning fw-semibold">${r.late_count}</span></td>
          <td>
            <span class="${rateClass(rate)}">${rate}%</span>
            ${rateProgress(rate)}
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) { showToast(err.message, 'error'); }
}

async function exportReport(format) {
  const courseId = document.getElementById('report-course-filter').value;
  let url = `/api/admin/reports/export?format=${format}`;
  if (courseId) url += `&course_id=${courseId}`;
  try {
    const res = await apiFetch(url);
    if (format === 'csv') {
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv' });
      downloadBlob(blob, 'attendance_report.csv');
    } else {
      const blob = await res.blob();
      downloadBlob(blob, 'attendance_report.pdf');
    }
  } catch (err) { showToast(err.message, 'error'); }
}

function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
