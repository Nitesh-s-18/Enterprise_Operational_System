import { useEffect, useState } from 'react';
import { Users, Plus } from 'lucide-react';
import { api } from '../../components/api.js';
import { Modal } from '../../components/Modal.jsx';

export function UsersPage() {
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: 'Password123!', role: 'MANAGER', departmentCode: 'OPS' });
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const [uRes, dRes] = await Promise.all([api.get('/auth/users'), api.get('/auth/departments')]);
      setUsers(uRes.data.users || []);
      setDepartments(dRes.data.departments || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Admin access required to manage users');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const createUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/auth/users', form);
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create user');
    }
  };

  const changeRole = async (id, role) => {
    try {
      await api.patch(`/auth/users/${id}`, { role });
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Role update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">User & Department Management</h1>
          <p className="text-sm text-slate-500">Manage enterprise roles (ADMIN, MANAGER, DIRECTOR, VIEWER) and department budgets</p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Employee
        </button>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-lg">{error}</div>}

      {/* Departments */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {departments.map((d) => (
          <div key={d._id} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-mono font-bold text-indigo-700">{d.code} · {d.costCenter}</div>
            <div className="text-sm font-semibold text-slate-900 mt-1">{d.name}</div>
            <div className="text-xs text-slate-600 mt-2">
              Spent ₹{d.spentToDate.toLocaleString('en-IN')} / ₹{d.annualBudget.toLocaleString('en-IN')}
            </div>
          </div>
        ))}
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">Enterprise Directory</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{u.email}</td>
                  <td className="px-4 py-3 text-xs">{u.department?.name || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{u.title}</td>
                  <td className="px-4 py-3">
                    <select
                      value={u.role}
                      onChange={(e) => changeRole(u._id, e.target.value)}
                      className="text-xs font-semibold border border-slate-300 rounded px-2 py-1 bg-white"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="MANAGER">MANAGER</option>
                      <option value="DIRECTOR">DIRECTOR</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Enterprise User">
        <form onSubmit={createUser} className="space-y-3">
          <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          <input required type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          <div className="grid grid-cols-2 gap-3">
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
              <option value="MANAGER">MANAGER</option>
              <option value="DIRECTOR">DIRECTOR</option>
              <option value="VIEWER">VIEWER</option>
              <option value="ADMIN">ADMIN</option>
            </select>
            <select value={form.departmentCode} onChange={(e) => setForm({ ...form, departmentCode: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
              {departments.map((d) => (
                <option key={d.code} value={d.code}>{d.code}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm text-slate-600 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg">Create User</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
