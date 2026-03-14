let myCourses = [];
let selectedCourseId = null;

window.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth('student');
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
      if (section === 'courses') loadCoursesSection();
    });
  });

  loadOverview();
});

async function loadOverview() {
  try {
    const [courses, summary] = await Promise.all([
      apiFetch('/api/student/courses'),
      apiFetch('/api/student/summary'),
    ]);
    myCourses = courses;

    document.getElementById('stat-courses').textContent  = summary.total_courses || 0;
    document.getElementById('stat-sessions').textContent = summary.total_sessions || 0;
    document.getElementById('stat-present').textContent  = summary.total_present || 0;
    document.getElementById('stat-absent').textContent   = summary.total_absent || 0;

    const container = document.getElementById('overview-courses');
    if (!courses.length) {
      container.innerHTML = '<div class="text-center text-muted py-4">You are not enrolled in any courses yet.</div>';
      return;
    }
    container.innerHTML = courses.map(c => {
      const rate = c.attendance_rate || 0;
      const color = rate >= 75 ? '#27ae60' : rate >= 50 ? '#e67e22' : '#e74c3c';
      return `
        <div class="d-flex align-items-center gap-3 p-2 border-bottom">
          <div style="min-width:140px">
            <div class="fw-semibold small">${escapeHtml(c.name)}</div>
            <div class="text-muted" style="font-size:.75rem">${escapeHtml(c.code)} · ${escapeHtml(c.teacher_name||'No teacher')}</div>
          </div>
          <div class="flex-grow-1">
            <div class="progress" style="height:10px;">
              <div class="progress-bar" style="width:${rate}%;background:${color}"></div>
            </div>
          </div>
          <div style="min-width:90px;text-align:right">
            <span style="color:${color};font-weight:600">${rate}%</span>
            <div class="text-muted" style="font-size:.72rem">${c.present_count||0}P · ${c.absent_count||0}A · ${c.late_count||0}L</div>
          </div>
          ${rate < 75 ? '<span class="badge bg-danger ms-2" title="Below 75%!"><i class="fas fa-exclamation-triangle"></i></span>' : ''}
        </div>
      `;
    }).join('');
  } catch (err) { showToast(err.message, 'error'); }
}

async function loadCoursesSection() {
  if (!myCourses.length) myCourses = await apiFetch('/api/student/courses');
  const list = document.getElementById('course-list');
  list.innerHTML = myCourses.map(c => {
    const rate = c.attendance_rate || 0;
    const color = rate >= 75 ? '#27ae60' : rate >= 50 ? '#e67e22' : '#e74c3c';
    return `
      <a href="#" class="sidebar-link ${selectedCourseId === c.id ? 'active' : ''}"
         onclick="selectCourse(${c.id}); return false;" style="border-radius:8px;margin-bottom:2px;">
        <i class="fas fa-book"></i>
        <div class="flex-grow-1">
          <div>${escapeHtml(c.name)}</div>
          <div style="font-size:.7rem;opacity:.6">${escapeHtml(c.code)}</div>
        </div>
        <span style="color:${color};font-weight:600;font-size:.8rem">${rate}%</span>
      </a>
    `;
  }).join('') || '<div class="text-muted text-center py-3 small">No courses</div>';
}

async function selectCourse(courseId) {
  selectedCourseId = courseId;
  loadCoursesSection(); // re-render active state
  try {
    const sessions = await apiFetch(`/api/student/courses/${courseId}/attendance`);
    const course = myCourses.find(c => c.id === courseId);
    const rate = course?.attendance_rate || 0;
    const color = rate >= 75 ? '#27ae60' : rate >= 50 ? '#e67e22' : '#e74c3c';

    const header = document.querySelector('#session-detail-card .card-header span');
    header.innerHTML = `<i class="fas fa-calendar me-2"></i>${escapeHtml(course?.name||'')} — Session Attendance`;

    if (!sessions.length) {
      document.getElementById('session-detail-body').innerHTML =
        '<div class="p-4 text-center text-muted">No sessions recorded yet.</div>';
      return;
    }

    document.getElementById('session-detail-body').innerHTML = `
      <div class="p-3 border-bottom d-flex gap-4">
        <div class="text-center">
          <div style="font-size:2rem;font-weight:700;color:${color}">${rate}%</div>
          <div class="text-muted small">Attendance Rate</div>
        </div>
        <div class="d-flex gap-3 align-items-center">
          <div class="text-center"><div class="fw-bold text-success">${course?.present_count||0}</div><div class="text-muted small">Present</div></div>
          <div class="text-center"><div class="fw-bold text-danger">${course?.absent_count||0}</div><div class="text-muted small">Absent</div></div>
          <div class="text-center"><div class="fw-bold text-warning">${course?.late_count||0}</div><div class="text-muted small">Late</div></div>
          <div class="text-center"><div class="fw-bold">${course?.total_sessions||0}</div><div class="text-muted small">Total</div></div>
        </div>
      </div>
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead class="table-light">
            <tr><th>Date</th><th>Topic</th><th>Status</th><th>Note</th></tr>
          </thead>
          <tbody>
            ${sessions.map(s => {
              const badgeMap = {
                present: 'badge-present', absent: 'badge-absent',
                late: 'badge-late', unmarked: 'badge-unmarked'
              };
              return `
                <tr>
                  <td>${escapeHtml(s.date)}</td>
                  <td class="text-muted">${escapeHtml(s.topic||'—')}</td>
                  <td><span class="badge ${badgeMap[s.status]||'badge-unmarked'}">${s.status}</span></td>
                  <td class="text-muted small">${escapeHtml(s.note||'')}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) { showToast(err.message, 'error'); }
}
