import { useCallback, useEffect, useState } from "react";
import { apiFetch, formatMoney } from "../../lib/api";
import {
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Edit2,
  IndianRupee,
  KeyRound,
  Printer,
  Trash2,
  Users,
  X,
} from "lucide-react";

const ROLE_LABELS = {
  restaurant_admin: "Restaurant Admin",
  hotel_manager: "Hotel Manager",
  manager: "Manager",
  waiter: "Waiter",
  kitchen_staff: "Kitchen Staff",
};

const SUB_TABS = [
  { id: "directory", label: "Staff Directory", icon: Users },
  { id: "tasks", label: "Assign Tasks", icon: ClipboardList },
  { id: "attendance", label: "Attendance", icon: CalendarCheck },
  { id: "salaries", label: "Salaries", icon: IndianRupee },
];

export function StaffTab({ staff, currency = "INR", hotel, onReload, notify }) {
  const [subTab, setSubTab] = useState("directory");

  // Directory state
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    monthlySalaryRupees: "",
    password: "",
    role: "kitchen_staff",
  });
  const [editing, setEditing] = useState(null);

  // Tasks state
  const [tasks, setTasks] = useState([]);
  const [taskForm, setTaskForm] = useState({
    staffId: "",
    title: "",
    description: "",
    priority: "medium",
    dueDate: "",
  });

  // Attendance state
  const todayIso = new Date().toISOString().slice(0, 10);
  const [attDate, setAttDate] = useState(todayIso);
  const [attendance, setAttendance] = useState([]);

  // Salaries state
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [salaryMonth, setSalaryMonth] = useState(currentMonth);
  const [salaries, setSalaries] = useState([]);
  const [salaryAdjust, setSalaryAdjust] = useState({ bonusRupees: "0", deductionRupees: "0", notes: "" });
  const [payslip, setPayslip] = useState(null);

  const loadTasks = useCallback(async () => {
    const { ok, data } = await apiFetch("/api/manager/staff/tasks");
    if (ok) setTasks(data.tasks || []);
  }, []);

  const loadAttendance = useCallback(async () => {
    const { ok, data } = await apiFetch(`/api/manager/staff/attendance?date=${encodeURIComponent(attDate)}`);
    if (ok) setAttendance(data.records || []);
  }, [attDate]);

  const loadSalaries = useCallback(async () => {
    const { ok, data } = await apiFetch(`/api/manager/staff/salaries?month=${encodeURIComponent(salaryMonth)}`);
    if (ok) setSalaries(data.salaries || []);
  }, [salaryMonth]);

  useEffect(() => {
    if (subTab === "tasks") loadTasks();
    if (subTab === "attendance") loadAttendance();
    if (subTab === "salaries") loadSalaries();
  }, [subTab, loadTasks, loadAttendance, loadSalaries]);

  // Directory actions
  async function addStaff(e) {
    e.preventDefault();
    const { ok, data } = await apiFetch("/api/manager/staff", {
      method: "POST",
      body: JSON.stringify({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        monthlySalaryPaise: Math.max(0, Math.round(Number(form.monthlySalaryRupees || 0) * 100)),
        password: form.password,
        role: form.role,
      }),
    });
    if (!ok) notify(data.error || "Could not create staff");
    else {
      setForm({
        fullName: "",
        email: "",
        phone: "",
        monthlySalaryRupees: "",
        password: "",
        role: "kitchen_staff",
      });
      notify("Staff member added.");
      onReload();
    }
  }

  async function saveEdit(e) {
    e.preventDefault();
    const { ok, data } = await apiFetch(`/api/manager/staff/${editing.id}`, {
      method: "PUT",
      body: JSON.stringify({
        fullName: editing.fullName,
        role: editing.role,
        phone: editing.phone || "",
        monthlySalaryPaise: Math.max(0, Math.round(Number(editing.monthlySalaryRupees || 0) * 100)),
        isActive: editing.isActive,
        newPassword: editing.newPassword || "",
      }),
    });
    if (!ok) notify(data.error || "Update failed");
    else {
      setEditing(null);
      notify("Staff member updated.");
      onReload();
    }
  }

  async function toggleActive(member) {
    const { ok, data } = await apiFetch(`/api/manager/staff/${member.id}`, {
      method: "PUT",
      body: JSON.stringify({ isActive: !member.isActive }),
    });
    if (!ok) notify(data.error);
    else onReload();
  }

  async function removeStaff(id) {
    if (!window.confirm("Remove this staff account?")) return;
    const { ok, data } = await apiFetch(`/api/manager/staff/${id}`, { method: "DELETE" });
    if (!ok) notify(data.error);
    else onReload();
  }

  // Task actions
  async function assignTask(e) {
    e.preventDefault();
    if (!taskForm.staffId) {
      notify("Please select a staff member.");
      return;
    }
    const { ok, data } = await apiFetch("/api/manager/staff/tasks", {
      method: "POST",
      body: JSON.stringify({
        ...taskForm,
        dueDate: taskForm.dueDate || null,
      }),
    });
    if (!ok) notify(data.error || "Could not assign task");
    else {
      setTaskForm({ staffId: "", title: "", description: "", priority: "medium", dueDate: "" });
      notify("Task assigned.");
      loadTasks();
    }
  }

  async function updateTaskStatus(taskId, status) {
    const { ok, data } = await apiFetch(`/api/manager/staff/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    if (!ok) notify(data.error || "Failed to update task");
    else loadTasks();
  }

  async function deleteTask(taskId) {
    await apiFetch(`/api/manager/staff/tasks/${taskId}`, { method: "DELETE" });
    loadTasks();
  }

  // Attendance actions
  async function markAttendance(staffId, status) {
    const { ok, data } = await apiFetch("/api/manager/staff/attendance", {
      method: "POST",
      body: JSON.stringify({ staffId, date: attDate, status }),
    });
    if (!ok) notify(data.error || "Could not mark attendance");
    else {
      notify(`Marked ${status.replace("_", " ")} for ${attDate}`);
      loadAttendance();
    }
  }

  // Salary actions
  async function generateSalaries(staffId) {
    const { ok, data } = await apiFetch("/api/manager/staff/salaries/generate", {
      method: "POST",
      body: JSON.stringify({
        staffId: staffId || undefined,
        month: salaryMonth,
        bonusPaise: Math.max(0, Math.round(Number(salaryAdjust.bonusRupees || 0) * 100)),
        deductionPaise: Math.max(0, Math.round(Number(salaryAdjust.deductionRupees || 0) * 100)),
        notes: salaryAdjust.notes,
      }),
    });
    if (!ok) notify(data.error || "Could not generate salary");
    else {
      notify(`Salary generated for ${salaryMonth}.`);
      loadSalaries();
    }
  }

  async function markSalaryPaid(salaryId) {
    const { ok, data } = await apiFetch(`/api/manager/staff/salaries/${salaryId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "paid" }),
    });
    if (!ok) notify(data.error || "Could not mark paid");
    else {
      notify("Salary marked as paid.");
      loadSalaries();
    }
  }

  const attendanceMap = new Map(attendance.map((r) => [String(r.staffId), r.status]));
  const presentCount = attendance.filter((r) => r.status === "present").length;
  const absentCount = attendance.filter((r) => r.status === "absent").length;

  return (
    <div className="space-y-5">
      {/* Staff Sub-navigation */}
      <div className="no-print flex gap-2 overflow-x-auto pb-1">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition ${
                active
                  ? "bg-[#171412] text-[#F6F1E7] border-[#171412]"
                  : "bg-white text-[#171412]/75 border-[#171412]/15 hover:bg-[#EFE8DA]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. STAFF DIRECTORY */}
      {subTab === "directory" && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <form onSubmit={addStaff} className="md:col-span-5 rounded-xl bg-white border border-[#171412]/15 p-5 space-y-3 h-fit">
            <h3 className="font-bold">Add Staff Account</h3>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Full Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Rohan Sharma"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  placeholder="kitchen@spice.in"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Phone</label>
                <input
                  type="tel"
                  placeholder="9800000000"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Monthly Salary (₹)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="15000"
                  value={form.monthlySalaryRupees}
                  onChange={(e) => setForm({ ...form, monthlySalaryRupees: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Password (min 8)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Role &amp; Access Level</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              >
                <option value="kitchen_staff">Kitchen Staff (Kitchen Screen &amp; Order Status)</option>
                <option value="waiter">Waiter (Table Sessions &amp; Counter Payments)</option>
                <option value="manager">Manager (Full Menu, Tables, Reports)</option>
                <option value="restaurant_admin">Restaurant Admin (Full Access + Payment Keys)</option>
              </select>
            </div>
            <button className="w-full rounded-lg bg-[#C8432B] py-2.5 text-sm font-semibold text-white">
              Create Staff Account
            </button>
          </form>

          <div className="md:col-span-7 space-y-3">
            {staff.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-[#171412]/15 p-4">
                <div>
                  <p className="font-semibold text-sm">{m.fullName}</p>
                  <p className="text-xs text-[#171412]/60">
                    {m.email} • {ROLE_LABELS[m.role] || m.role}
                    {m.phone ? ` • ${m.phone}` : ""}
                  </p>
                  <p className="text-xs font-mono-num text-[#B08D57] font-semibold mt-0.5">
                    Salary: {formatMoney(m.monthlySalaryPaise || 0, currency)} / month
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleActive(m)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      m.isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {m.isActive ? "Active" : "Inactive"}
                  </button>
                  <button
                    onClick={() =>
                      setEditing({
                        ...m,
                        monthlySalaryRupees: String(Math.round((m.monthlySalaryPaise || 0) / 100)),
                        newPassword: "",
                      })
                    }
                    className="rounded-lg border p-1.5 text-xs"
                    title="Edit / Reset Password"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => removeStaff(m.id)}
                    className="rounded-lg border p-1.5 text-xs text-[#C8432B]"
                    title="Remove Staff"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. ASSIGN TASKS */}
      {subTab === "tasks" && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <form onSubmit={assignTask} className="md:col-span-5 rounded-xl bg-white border border-[#171412]/15 p-5 space-y-3 h-fit">
            <h3 className="font-bold">Assign Task to Staff</h3>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Staff Member</label>
              <select
                required
                value={taskForm.staffId}
                onChange={(e) => setTaskForm({ ...taskForm, staffId: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
              >
                <option value="">Select staff member...</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({ROLE_LABELS[m.role] || m.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Task Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Restock cold drinks & clean Table 04"
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Instructions</label>
              <textarea
                rows={2}
                placeholder="Optional details..."
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Priority</label>
                <select
                  value={taskForm.priority}
                  onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Due Date</label>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button className="w-full rounded-lg bg-[#C8432B] py-2.5 text-sm font-semibold text-white">
              Assign Task
            </button>
          </form>

          <div className="md:col-span-7 space-y-3">
            {tasks.length === 0 ? (
              <div className="rounded-xl bg-white border border-[#171412]/15 p-8 text-center text-sm text-[#171412]/55">
                No tasks assigned yet.
              </div>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="rounded-xl bg-white border border-[#171412]/15 p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm">{t.title}</p>
                      <p className="text-xs text-[#171412]/60">
                        Assigned to: <strong>{t.staffName}</strong> • Priority:{" "}
                        <span className="uppercase font-semibold">{t.priority}</span>
                        {t.dueDate ? ` • Due ${new Date(t.dueDate).toLocaleDateString()}` : ""}
                      </p>
                      {t.description && <p className="text-xs text-[#171412]/75 mt-1">{t.description}</p>}
                    </div>
                    <button
                      onClick={() => deleteTask(t.id)}
                      className="rounded-lg border p-1.5 text-xs text-[#C8432B]"
                      title="Delete task"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {["pending", "in_progress", "completed"].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateTaskStatus(t.id, st)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize ${
                          t.status === st
                            ? st === "completed"
                              ? "bg-emerald-600 text-white"
                              : "bg-[#171412] text-white"
                            : "border border-[#171412]/20 text-[#171412]/70"
                        }`}
                      >
                        {st.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. ATTENDANCE (PRESENCE / ABSENCE) */}
      {subTab === "attendance" && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white border border-[#171412]/15 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#171412]/70">
                Attendance Date
              </label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-lg border px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="rounded-full bg-emerald-50 text-emerald-700 px-3 py-1">
                Present: {presentCount}
              </span>
              <span className="rounded-full bg-rose-50 text-rose-700 px-3 py-1">
                Absent: {absentCount}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {staff.map((m) => {
              const current = attendanceMap.get(String(m.id));
              return (
                <div
                  key={m.id}
                  className="rounded-xl bg-white border border-[#171412]/15 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm">{m.fullName}</p>
                    <p className="text-xs text-[#171412]/60">{ROLE_LABELS[m.role] || m.role}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: "present", label: "Present", activeCls: "bg-emerald-600 text-white" },
                      { id: "half_day", label: "Half Day", activeCls: "bg-[#B08D57] text-white" },
                      { id: "leave", label: "Leave", activeCls: "bg-blue-600 text-white" },
                      { id: "absent", label: "Absent", activeCls: "bg-[#C8432B] text-white" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => markAttendance(m.id, opt.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                          current === opt.id
                            ? `${opt.activeCls} border-transparent`
                            : "border-[#171412]/20 text-[#171412]/75 hover:bg-[#EFE8DA]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. SALARIES & PAYSLIPS */}
      {subTab === "salaries" && (
        <div className="space-y-5">
          <div className="no-print rounded-xl bg-white border border-[#171412]/15 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">Generate Monthly Salaries</h3>
                <p className="text-xs text-[#171412]/60">
                  Automatically prorates base salary using recorded Attendance (Present, Half Day, Absent) for the selected month.
                </p>
              </div>
              <input
                type="month"
                value={salaryMonth}
                onChange={(e) => setSalaryMonth(e.target.value)}
                className="rounded-lg border px-3 py-1.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Bonus (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={salaryAdjust.bonusRupees}
                  onChange={(e) => setSalaryAdjust({ ...salaryAdjust, bonusRupees: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Extra Deduction (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={salaryAdjust.deductionRupees}
                  onChange={(e) => setSalaryAdjust({ ...salaryAdjust, deductionRupees: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Optional payslip note"
                  value={salaryAdjust.notes}
                  onChange={(e) => setSalaryAdjust({ ...salaryAdjust, notes: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => generateSalaries()}
              className="rounded-lg bg-[#C8432B] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Generate Salaries for All Staff ({salaryMonth})
            </button>
          </div>

          <div className="space-y-3">
            {salaries.length === 0 ? (
              <div className="rounded-xl bg-white border border-[#171412]/15 p-8 text-center text-sm text-[#171412]/55">
                No salaries generated for {salaryMonth} yet. Set staff monthly salaries in Directory and click Generate.
              </div>
            ) : (
              salaries.map((sal) => (
                <div
                  key={sal.id}
                  className="rounded-xl bg-white border border-[#171412]/15 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm">{sal.staffName}</p>
                    <p className="text-xs text-[#171412]/60">
                      {sal.month} • Base: {formatMoney(sal.baseSalaryPaise, currency)} • P:{sal.presentDays} HD:{sal.halfDays} A:{sal.absentDays} L:{sal.leaveDays}
                    </p>
                    <p className="font-mono-num text-sm font-bold text-[#171412] mt-1">
                      Net Pay: {formatMoney(sal.netPayPaise, currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase ${
                        sal.status === "paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {sal.status}
                    </span>
                    {sal.status !== "paid" && (
                      <button
                        type="button"
                        onClick={() => markSalaryPaid(sal.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPayslip(sal)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#171412]/20 px-3 py-1.5 text-xs font-semibold"
                    >
                      <Printer className="h-3.5 w-3.5" /> Payslip
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveEdit} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
            <h3 className="font-bold">Edit Staff Member</h3>
            <input
              type="text"
              required
              value={editing.fullName}
              onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <input
              type="tel"
              placeholder="Phone"
              value={editing.phone || ""}
              onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">Monthly Salary (₹)</label>
              <input
                type="number"
                min={0}
                value={editing.monthlySalaryRupees}
                onChange={(e) => setEditing({ ...editing, monthlySalaryRupees: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <select
              value={editing.role}
              onChange={(e) => setEditing({ ...editing, role: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm bg-white"
            >
              <option value="kitchen_staff">Kitchen Staff</option>
              <option value="waiter">Waiter</option>
              <option value="manager">Manager</option>
              <option value="restaurant_admin">Restaurant Admin</option>
            </select>
            <div className="flex items-center gap-2 border rounded-lg px-3 py-2">
              <KeyRound className="h-4 w-4 text-[#171412]/50" />
              <input
                type="password"
                minLength={8}
                placeholder="New password (optional)"
                value={editing.newPassword}
                onChange={(e) => setEditing({ ...editing, newPassword: e.target.value })}
                className="flex-1 text-sm outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 rounded-lg bg-[#C8432B] py-2 text-xs font-semibold text-white">
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border px-4 py-2 text-xs"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Salary Payslip Modal */}
      {payslip && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="no-print flex items-center justify-between border-b pb-3">
              <h3 className="font-bold">Salary Payslip</h3>
              <button onClick={() => setPayslip(null)}><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="text-center border-b pb-3">
                <h4 className="font-editorial text-xl font-bold">{hotel?.name || "Restaurant"}</h4>
                <p className="text-xs text-[#171412]/65">Salary Slip • {payslip.month}</p>
              </div>
              <div className="text-xs space-y-1">
                <p><strong>Employee:</strong> {payslip.staffName}</p>
                <p><strong>Role:</strong> {ROLE_LABELS[payslip.staffRole] || payslip.staffRole}</p>
                <p><strong>Attendance:</strong> Present {payslip.presentDays}, Half Day {payslip.halfDays}, Absent {payslip.absentDays}, Leave {payslip.leaveDays} (of {payslip.workingDays} days)</p>
              </div>
              <div className="border-t border-b py-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>Base Monthly Salary</span>
                  <span className="font-mono-num">{formatMoney(payslip.baseSalaryPaise, currency)}</span>
                </div>
                {payslip.bonusPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Bonus</span>
                    <span className="font-mono-num">+{formatMoney(payslip.bonusPaise, currency)}</span>
                  </div>
                )}
                {payslip.deductionPaise > 0 && (
                  <div className="flex justify-between text-[#C8432B]">
                    <span>Deductions</span>
                    <span className="font-mono-num">-{formatMoney(payslip.deductionPaise, currency)}</span>
                  </div>
                )}
              </div>
              <div className="flex justify-between font-bold text-base">
                <span>Net Payable</span>
                <span className="font-mono-num">{formatMoney(payslip.netPayPaise, currency)}</span>
              </div>
              <p className="text-xs text-[#171412]/60">
                Status: {payslip.status.toUpperCase()}
                {payslip.paidAt ? ` on ${new Date(payslip.paidAt).toLocaleDateString()}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#171412] py-2.5 text-xs font-semibold text-white"
            >
              <Printer className="h-4 w-4" /> Print / Save PDF Payslip
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
