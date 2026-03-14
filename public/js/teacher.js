let myCourses = [];
let selectedCourseId = null;
let selectedSessionId = null;
let currentAttendance = [];

window.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth('teacher');
  if (!user) return;
  document.getElementById('sidebar-user').textContent = user.name;
  document.getElementById('topbar-user').textContent = user.name;

  document.querySelectorAll('.sidebar-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const section = link.dataset.section;
      document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
      link.classList.add('active');
      document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
      document.getElementById('section-' + section).classList.add('active');
      document.getElementById('topbar-title').textContent = link.textContent.trim();
      if (section === 'courses') loadMyCourses();
      if (section === 'mark')    loadMarkSection();
      if (section === 'reports') loadReportSection();
    });
  });

  // Set today's date as default
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('session-date').value = today;

  loadMyCourses();
});

// ─── My Courses ───────────────────────────────────────────────────────────────
async function loadMyCourses() {
  try {
    myCourses = await apiFetch('/api/teacher/courses');
    const grid = document.getElementById('courses-grid');
    if (!myCourses.length) {
      grid.innerHTML = '<div class="col-12"><div class="content-card p-5 text-center text-muted"><i class="fas fa-book fa-3x mb-3 opacity-25"></i><div>No courses assigned to you yet.</div></div></div>';
      return;
    }
    grid.innerHTML = myCourses.map(c => `
      <div class="col-md-6 col-lg-4">
        <div class="content-card h-100">
          <div class="p-3">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <span class="badge bg-primary">${escapeHtml(c.code)}</span>
              <span class="badge bg-secondary">${c.credits} credits</span>
            </div>
            <h6 class="fw-bold">${escapeHtml(c.name)}</h6>
            <div class="text-muted small mb-3">${escapeHtml(c.department_name||'No department')}</div>
            <div class="row text-center g-2">
              <div class="col-6">
                <div class="fw-bold text-primary">${c.enrolled_count}</div>
                <div class="text-muted" style="font-size:.75rem">Students</div>
              </div>
              <div class="col-6">
                <div class="fw-bold text-success">${c.session_count}</div>
                <div class="text-muted" style="font-size:.75rem">Sessions</div>
              </div>
            </div>
            ${c.semester ? `<div class="text-muted small mt-2">${c.semester} ${c.year||''}</div>` : ''}
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) { showToast(err.message, 'error'); }
}

// ─── Mark Attendance ──────────────────────────────────────────────────────────
async function loadMarkSection() {
  if (!myCourses.length) myCourses = await apiFetch('/api/teacher/courses');
  const list = document.getElementById('mark-course-list');
  list.innerHTML = myCourses.map(c => `
    <a href="#" class="sidebar-link ${selectedCourseId === c.id ? 'active' : ''}"
       onclick="selectCourse(${c.id}); return false;" style="border-radius:8px;margin-bottom:2px;">
      <i class="fas fa-book"></i>
      <div>
        <div>${escapeHtml(c.name)}</div>
        <div style="font-size:.7rem;opacity:.6">${escapeHtml(c.code)} · ${c.enrolled_count} students</div>
      </div>
    </a>
  `).join('');
}

async function selectCourse(courseId) {
  selectedCourseId = courseId;
  selectedSessionId = null;
  document.getElementById('sessions-panel').style.display = '';
  loadMarkSection(); // refresh active state
  await loadSessions();
  document.getElementById('attendance-body').innerHTML = '<div class="p-4 text-center text-muted"><i class="fas fa-calendar-check fa-2x mb-3 opacity-25"></i><div>Select a session to view or mark attendance</div></div>';
}

async function loadSessions() {
  try {
    const sessions = await apiFetch(`/api/teacher/courses/${selectedCourseId}/sessions`);
    const list = document.getElementById('sessions-list');
    list.innerHTML = sessions.length ? sessions.map(s => `
      <div class="d-flex justify-content-between align-items-center p-2 rounded mb-1 ${selectedSessionId === s.id ? 'bg-primary text-white' : 'border'}"
           style="cursor:pointer" onclick="selectSession(${s.id})">
        <div>
          <div class="fw-semibold small">${escapeHtml(s.date)}</div>
          ${s.topic ? `<div class="opacity-75" style="font-size:.72rem">${escapeHtml(s.topic)}</div>` : ''}
        </div>
        <div class="d-flex align-items-center gap-1">
          <span class="badge ${selectedSessionId === s.id ? 'bg-light text-dark' : 'bg-secondary'}" style="font-size:.7rem">${s.attendance_recorded} marked</span>
          <button class="btn btn-sm btn-outline-danger" style="padding:2px 6px;font-size:.7rem"
                  onclick="deleteSession(event, ${s.id})"><i class="fas fa-trash"></i></button>
        </div>
      </div>
    `).join('') : '<div class="text-muted text-center py-3 small">No sessions yet</div>';
  } catch (err) { showToast(err.message, 'error'); }
}

async function selectSession(sessionId) {
  selectedSessionId = sessionId;
  await loadSessions(); // re-render with active state
  await loadAttendanceForm(sessionId);
}

async function loadAttendanceForm(sessionId) {
  try {
    const { session, attendance } = await apiFetch(`/api/teacher/sessions/${sessionId}/attendance`);
    currentAttendance = attendance.map(a => ({ ...a }));

    document.getElementById('attendance-header').innerHTML = `
      <span><i class="fas fa-clipboard-check me-2"></i>${escapeHtml(session.date)}${session.topic ? ' — ' + escapeHtml(session.topic) : ''}</span>
      <button class="btn btn-success btn-sm" onclick="saveAttendance(${sessionId})">
        <i class="fas fa-save me-1"></i>Save
      </button>
    `;

    if (!attendance.length) {
      document.getElementById('attendance-body').innerHTML = '<div class="p-4 text-center text-muted">No students enrolled in this course.</div>';
      return;
    }

    // Quick mark all buttons
    document.getElementById('attendance-body').innerHTML = `
      <div class="p-3 border-bottom d-flex align-items-center gap-2 flex-wrap">
        <span class="text-muted small me-2">Mark all:</span>
        <button class="btn btn-sm btn-success" onclick="markAll('present')">Present</button>
        <button class="btn btn-sm btn-danger" onclick="markAll('absent')">Absent</button>
        <button class="btn btn-sm btn-warning" onclick="markAll('late')">Late</button>
        <span class="ms-auto text-muted small" id="attendance-summary"></span>
      </div>
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead class="table-light">
            <tr><th>Student</th><th>ID</th><th class="text-center">P</th><th class="text-center">A</th><th class="text-center">L</th><th>Note</th></tr>
          </thead>
          <tbody id="attendance-rows">
            ${attendance.map((a, idx) => `
              <tr>
                <td><strong>${escapeHtml(a.name)}</strong></td>
                <td class="text-muted small">${escapeHtml(a.student_number||'')}</td>
                <td class="text-center">
                  <button class="btn-attend ${a.status === 'present' ? 'active-present' : ''}"
                          onclick="setStatus(${idx}, 'present')" title="Present">P</button>
                </td>
                <td class="text-center">
                  <button class="btn-attend ${a.status === 'absent' ? 'active-absent' : ''}"
                          onclick="setStatus(${idx}, 'absent')" title="Absent">A</button>
                </td>
                <td class="text-center">
                  <button class="btn-attend ${a.status === 'late' ? 'active-late' : ''}"
                          onclick="setStatus(${idx}, 'late')" title="Late">L</button>
                </td>
                <td>
                  <input type="text" class="form-control form-control-sm" placeholder="Optional note"
                         value="${escapeHtml(a.note||'')}"
                         oninput="setNote(${idx}, this.value)" style="min-width:120px" />
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    updateSummary();
  } catch (err) { showToast(err.message, 'error'); }
}

function setStatus(idx, status) {
  currentAttendance[idx].status = status;
  // Update button styles
  const rows = document.querySelectorAll('#attendance-rows tr');
  const row = rows[idx];
  row.querySelectorAll('.btn-attend').forEach(btn => {
    btn.classList.remove('active-present', 'active-absent', 'active-late');
  });
  row.querySelectorAll('.btn-attend')[['present','absent','late'].indexOf(status)].classList.add('active-' + status);
  updateSummary();
}

function setNote(idx, value) {
  currentAttendance[idx].note = value;
}

function markAll(status) {
  currentAttendance.forEach((_, idx) => setStatus(idx, status));
}

function updateSummary() {
  const present = currentAttendance.filter(a => a.status === 'present').length;
  const absent  = currentAttendance.filter(a => a.status === 'absent').length;
  const late    = currentAttendance.filter(a => a.status === 'late').length;
  const unmarked = currentAttendance.filter(a => !a.status).length;
  const el = document.getElementById('attendance-summary');
  if (el) el.innerHTML = `
    <span class="text-success me-2"><b>${present}</b> present</span>
    <span class="text-danger me-2"><b>${absent}</b> absent</span>
    <span class="text-warning me-2"><b>${late}</b> late</span>
    ${unmarked ? `<span class="text-muted"><b>${unmarked}</b> unmarked</span>` : ''}
  `;
}

async function saveAttendance(sessionId) {
  const unmarked = currentAttendance.filter(a => !a.status);
  if (unmarked.length) {
    if (!confirm(`${unmarked.length} student(s) are unmarked. Save anyway? (they'll be skipped)`)) return;
  }
  try {
    await apiFetch(`/api/teacher/sessions/${sessionId}/attendance`, {
      method: 'POST',
      body: JSON.stringify({ attendance: currentAttendance.filter(a => a.status) }),
    });
    showToast('Attendance saved successfully!');
    loadSessions();
  } catch (err) { showToast(err.message, 'error'); }
}

function openNewSessionForm() {
  document.getElementById('new-session-form').classList.toggle('d-none');
}
function closeNewSessionForm() {
  document.getElementById('new-session-form').classList.add('d-none');
}

async function createSession() {
  const date = document.getElementById('session-date').value;
  const topic = document.getElementById('session-topic').value.trim();
  if (!date) return showToast('Date is required', 'error');
  try {
    const res = await apiFetch('/api/teacher/sessions', {
      method: 'POST',
      body: JSON.stringify({ course_id: selectedCourseId, date, topic }),
    });
    showToast('Session created');
    closeNewSessionForm();
    document.getElementById('session-topic').value = '';
    await loadSessions();
    selectSession(res.id);
  } catch (err) { showToast(err.message, 'error'); }
}

async function deleteSession(e, sessionId) {
  e.stopPropagation();
  if (!confirm('Delete this session and all its attendance records?')) return;
  try {
    await apiFetch(`/api/teacher/sessions/${sessionId}`, { method: 'DELETE' });
    showToast('Session deleted');
    if (selectedSessionId === sessionId) {
      selectedSessionId = null;
      document.getElementById('attendance-body').innerHTML = '<div class="p-4 text-center text-muted">Select a session</div>';
      document.getElementById('attendance-header').innerHTML = '<span><i class="fas fa-clipboard-check me-2"></i>Attendance</span>';
    }
    loadSessions();
  } catch (err) { showToast(err.message, 'error'); }
}

// ─── Reports ──────────────────────────────────────────────────────────────────
async function loadReportSection() {
  if (!myCourses.length) myCourses = await apiFetch('/api/teacher/courses');
  const sel = document.getElementById('report-course-select');
  sel.innerHTML = '<option value="">Select a course</option>' +
    myCourses.map(c => `<option value="${c.id}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('');
}

async function loadCourseReport() {
  const courseId = document.getElementById('report-course-select').value;
  if (!courseId) return showToast('Please select a course', 'warning');
  try {
    const data = await apiFetch(`/api/teacher/courses/${courseId}/report`);
    document.getElementById('export-csv-btn').disabled = false;
    document.getElementById('export-pdf-btn').disabled = false;
    const tbody = document.getElementById('report-tbody');
    if (!data.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">No data found</td></tr>';
      return;
    }
    tbody.innerHTML = data.map(r => {
      const rate = r.attendance_rate || 0;
      return `
        <tr>
          <td><strong>${escapeHtml(r.name)}</strong></td>
          <td class="text-muted">${escapeHtml(r.student_number||'—')}</td>
          <td>${r.total_sessions}</td>
          <td class="text-success fw-semibold">${r.present_count}</td>
          <td class="text-danger fw-semibold">${r.absent_count}</td>
          <td class="text-warning fw-semibold">${r.late_count}</td>
          <td>
            <span class="${rateClass(rate)}">${rate}%</span>
            ${rateProgress(rate)}
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) { showToast(err.message, 'error'); }
}

async function exportCourseReport(format) {
  const courseId = document.getElementById('report-course-select').value;
  if (!courseId) return showToast('Please select a course first', 'warning');
  try {
    const res = await apiFetch(`/api/teacher/courses/${courseId}/export?format=${format}`);
    const course = myCourses.find(c => c.id == courseId);
    const name = (course?.code || 'course') + '_attendance.' + format;
    const blob = format === 'csv' ? new Blob([await res.text()], { type: 'text/csv' }) : await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (err) { showToast(err.message, 'error'); }
}
