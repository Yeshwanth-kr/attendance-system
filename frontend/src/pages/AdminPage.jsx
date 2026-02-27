import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearAdminSession, getAdminToken } from '../lib/adminAuth.js';
import { api } from '../lib/api.js';
import { formatDate, formatDateTime } from '../lib/date.js';
import { createSocket } from '../lib/socket.js';

const initialForm = {
  barcode_id: '',
  name: '',
  department: '',
  aadhar_number: '',
  designation: '',
  contact_number: '',
  firm_name: '',
  start_date: '',
  police_verification_validity: '',
  photo_url: '',
  expiry_date: '',
  is_active: true
};

const initialEmployeeFilters = {
  name: '',
  firmName: 'all',
  department: 'all',
  designation: 'all',
  status: 'all',
  expiryValidity: 'all',
  policeValidity: 'all'
};

const initialLogFilters = {
  barcode: '',
  fromDate: '',
  toDate: ''
};

const LOG_LIMIT = 500;

function toDayStart(dateInput) {
  const parsed = new Date(dateInput);
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function parseDateBoundary(dateValue, endOfDay = false) {
  if (!dateValue) {
    return null;
  }

  const parsed = new Date(`${dateValue}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

function doesLogMatchFilters(log, filters) {
  const barcodeQuery = String(filters.barcode || '')
    .trim()
    .toLowerCase();
  const barcodeValue = String(log?.barcode_id || '').toLowerCase();

  if (barcodeQuery && !barcodeValue.includes(barcodeQuery)) {
    return false;
  }

  const logTime = new Date(log?.timestamp);
  if (Number.isNaN(logTime.getTime())) {
    return false;
  }

  const fromBoundary = parseDateBoundary(filters.fromDate);
  if (fromBoundary && logTime < fromBoundary) {
    return false;
  }

  const toBoundary = parseDateBoundary(filters.toDate, true);
  if (toBoundary && logTime > toBoundary) {
    return false;
  }

  return true;
}

function getValidityBucket(dateValue) {
  if (!dateValue) {
    return 'unknown';
  }

  const today = toDayStart(new Date());
  const targetDate = toDayStart(dateValue);
  const thirtyDaysAhead = new Date(today);
  thirtyDaysAhead.setDate(today.getDate() + 30);

  if (targetDate < today) {
    return 'expired';
  }

  if (targetDate <= thirtyDaysAhead) {
    return 'expiring-soon';
  }

  return 'valid';
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const base64Content = raw.includes(',') ? raw.split(',')[1] : raw;
      if (!base64Content) {
        reject(new Error('Invalid file content'));
        return;
      }
      resolve(base64Content);
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file'));
    reader.readAsDataURL(file);
  });
}

function AdminPage() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [logs, setLogs] = useState([]);
  const [summaryStats, setSummaryStats] = useState({
    presentCount: 0,
    totalEmployees: 0,
    activeEmployees: 0,
    todayAttendanceCount: 0
  });
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [logsError, setLogsError] = useState('');
  const [selectedPhotoFile, setSelectedPhotoFile] = useState(null);
  const [photoInputKey, setPhotoInputKey] = useState(0);
  const [employeeFilters, setEmployeeFilters] = useState(initialEmployeeFilters);
  const [logFilters, setLogFilters] = useState(initialLogFilters);
  const [logsLoading, setLogsLoading] = useState(true);
  const logFiltersRef = useRef(initialLogFilters);
  const addEmployeePanelRef = useRef(null);
  const [employeesPanelHeight, setEmployeesPanelHeight] = useState(0);

  const sortedLogs = useMemo(
    () => [...logs].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    [logs]
  );

  function redirectToLogin() {
    clearAdminSession();
    navigate('/admin/login', { replace: true });
  }

  const firmOptions = useMemo(
    () =>
      [...new Set(employees.map((employee) => employee.firm_name).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [employees]
  );

  const departmentOptions = useMemo(
    () =>
      [...new Set(employees.map((employee) => employee.department).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [employees]
  );

  const designationOptions = useMemo(
    () =>
      [...new Set(employees.map((employee) => employee.designation).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [employees]
  );

  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      const matchesName = employee.name
        .toLowerCase()
        .includes(employeeFilters.name.trim().toLowerCase());
      const matchesFirm =
        employeeFilters.firmName === 'all' || employee.firm_name === employeeFilters.firmName;
      const matchesDepartment =
        employeeFilters.department === 'all' || employee.department === employeeFilters.department;
      const matchesDesignation =
        employeeFilters.designation === 'all' || employee.designation === employeeFilters.designation;
      const matchesStatus =
        employeeFilters.status === 'all' ||
        (employeeFilters.status === 'active' ? employee.is_active : !employee.is_active);
      const matchesExpiryValidity =
        employeeFilters.expiryValidity === 'all' ||
        getValidityBucket(employee.expiry_date) === employeeFilters.expiryValidity;
      const matchesPoliceValidity =
        employeeFilters.policeValidity === 'all' ||
        getValidityBucket(employee.police_verification_validity) === employeeFilters.policeValidity;

      return (
        matchesName &&
        matchesFirm &&
        matchesDepartment &&
        matchesDesignation &&
        matchesStatus &&
        matchesExpiryValidity &&
        matchesPoliceValidity
      );
    });
  }, [employeeFilters, employees]);

  async function loadInitialData() {
    setLoading(true);
    setError('');

    try {
      const [employeesData, statsData] = await Promise.all([
        api.listEmployees(),
        api.getSummaryStats()
      ]);
      setEmployees(employeesData || []);
      setSummaryStats({
        presentCount: statsData?.presentCount || 0,
        totalEmployees: statsData?.totalEmployees || 0,
        activeEmployees: statsData?.activeEmployees || 0,
        todayAttendanceCount: statsData?.todayAttendanceCount || 0
      });
    } catch (fetchError) {
      if (fetchError?.status === 401) {
        redirectToLogin();
        return;
      }
      setError(fetchError.message);
    } finally {
      setLoading(false);
    }
  }

  async function refreshSummaryStats() {
    try {
      const statsData = await api.getSummaryStats();
      setSummaryStats({
        presentCount: statsData?.presentCount || 0,
        totalEmployees: statsData?.totalEmployees || 0,
        activeEmployees: statsData?.activeEmployees || 0,
        todayAttendanceCount: statsData?.todayAttendanceCount || 0
      });
    } catch (fetchError) {
      if (fetchError?.status === 401) {
        redirectToLogin();
      }
      // Keep prior summary on transient stats errors.
    }
  }

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    logFiltersRef.current = logFilters;
  }, [logFilters]);

  useEffect(() => {
    const fromBoundary = parseDateBoundary(logFilters.fromDate);
    const toBoundary = parseDateBoundary(logFilters.toDate, true);

    if (fromBoundary && toBoundary && fromBoundary > toBoundary) {
      setLogs([]);
      setLogsLoading(false);
      setLogsError('From date cannot be later than To date.');
      return;
    }

    let cancelled = false;
    setLogsLoading(true);
    setLogsError('');

    api
      .getLogs({
        limit: LOG_LIMIT,
        barcode: logFilters.barcode,
        fromDate: logFilters.fromDate,
        toDate: logFilters.toDate
      })
      .then((logsData) => {
        if (cancelled) {
          return;
        }
        setLogs(logsData || []);
      })
      .catch((fetchError) => {
        if (cancelled) {
          return;
        }
        if (fetchError?.status === 401) {
          redirectToLogin();
          return;
        }
        setLogs([]);
        setLogsError(fetchError.message);
      })
      .finally(() => {
        if (!cancelled) {
          setLogsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [logFilters]);

  useEffect(() => {
    const socket = createSocket({
      query: {
        role: 'admin',
        adminToken: getAdminToken()
      }
    });
    socket.connect();

    socket.on('log-event', (eventPayload) => {
      setLogs((prev) => {
        if (!doesLogMatchFilters(eventPayload, logFiltersRef.current)) {
          return prev;
        }

        return [eventPayload, ...prev].slice(0, LOG_LIMIT);
      });
      refreshSummaryStats();
    });

    socket.on('auth-error', () => {
      redirectToLogin();
    });

    return () => {
      socket.disconnect();
    };
  }, [navigate]);

  useLayoutEffect(() => {
    const panelNode = addEmployeePanelRef.current;
    if (!panelNode) {
      return undefined;
    }

    const syncPanelHeight = () => {
      const nextHeight = Math.round(panelNode.getBoundingClientRect().height);
      setEmployeesPanelHeight((previousHeight) =>
        previousHeight === nextHeight ? previousHeight : nextHeight
      );
    };

    syncPanelHeight();
    window.addEventListener('resize', syncPanelHeight);

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        window.removeEventListener('resize', syncPanelHeight);
      };
    }

    const resizeObserver = new ResizeObserver(syncPanelHeight);
    resizeObserver.observe(panelNode);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', syncPanelHeight);
    };
  }, []);

  function resetForm() {
    setForm(initialForm);
    setSelectedPhotoFile(null);
    setPhotoInputKey((prev) => prev + 1);
    setEditingId(null);
  }

  function handleInputChange(event) {
    const { name, value, type, checked } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  }

  function handleFilterChange(event) {
    const { name, value } = event.target;
    setEmployeeFilters((prev) => ({
      ...prev,
      [name]: value
    }));
  }

  function resetEmployeeFilters() {
    setEmployeeFilters(initialEmployeeFilters);
  }

  function handleLogFilterChange(event) {
    const { name, value } = event.target;
    setLogFilters((prev) => ({
      ...prev,
      [name]: value
    }));
  }

  function resetLogFilters() {
    setLogFilters(initialLogFilters);
  }

  function handleLogout() {
    redirectToLogin();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      const payload = { ...form };

      if (selectedPhotoFile) {
        const fileData = await readFileAsBase64(selectedPhotoFile);
        const uploadResult = await api.uploadEmployeePhoto({
          barcode_id: form.barcode_id,
          file_name: selectedPhotoFile.name,
          mime_type: selectedPhotoFile.type,
          file_data: fileData
        });
        payload.photo_url = uploadResult?.photo_url || '';
      }

      if (editingId) {
        await api.updateEmployee(editingId, payload);
      } else {
        await api.createEmployee(payload);
      }

      const employeesData = await api.listEmployees();
      setEmployees(employeesData || []);
      refreshSummaryStats();
      resetForm();
    } catch (submitError) {
      if (submitError?.status === 401) {
        redirectToLogin();
        return;
      }
      setError(submitError.message);
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(employee) {
    setEditingId(employee.id);
    setForm({
      barcode_id: employee.barcode_id,
      name: employee.name,
      department: employee.department,
      aadhar_number: employee.aadhar_number || '',
      designation: employee.designation || '',
      contact_number: employee.contact_number || '',
      firm_name: employee.firm_name || '',
      start_date: employee.start_date || '',
      police_verification_validity: employee.police_verification_validity || '',
      photo_url: employee.photo_url || '',
      expiry_date: employee.expiry_date,
      is_active: employee.is_active
    });
    setSelectedPhotoFile(null);
    setPhotoInputKey((prev) => prev + 1);
  }

  async function handleDelete(employeeId) {
    const shouldDelete = window.confirm('Delete this employee?');
    if (!shouldDelete) {
      return;
    }

    setError('');
    try {
      await api.deleteEmployee(employeeId);
      const employeesData = await api.listEmployees();
      setEmployees(employeesData || []);
      refreshSummaryStats();
    } catch (deleteError) {
      if (deleteError?.status === 401) {
        redirectToLogin();
        return;
      }
      setError(deleteError.message);
    }
  }

  return (
    <div className="admin-shell">
      <header className="topbar">
        <div>
          <img src="/dss-logo.webp" alt="" height={65}/>
        </div>
        {/* <div>
          <h1>Marine Dockyard(SVP)</h1>
          <p>Admin management portal with real-time gate activity.</p>
        </div> */}
        <div className="stats-grid">
          <div className="stat-card">
            <span>Present (latest scan state)</span>
            <strong>{summaryStats.presentCount}</strong>
          </div>
          <div className="stat-card">
            <span>Total Employees</span>
            <strong>{summaryStats.totalEmployees}</strong>
          </div>
          <div className="stat-card">
            <span>Total Active Employees</span>
            <strong>{summaryStats.activeEmployees}</strong>
          </div>
          <div className="stat-card">
            <span>Today Attendance</span>
            <strong>{summaryStats.todayAttendanceCount}</strong>
          </div>
        </div>
        <div>
          <button type="button" className="danger" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      {error ? <div className="error-banner">{error}</div> : null}

      <section className="grid-layout">
        <article className="panel employee-form-panel" ref={addEmployeePanelRef}>
          <h2>{editingId ? 'Edit Employee' : 'Add Employee'}</h2>
          <form onSubmit={handleSubmit} className="employee-form">
            <label>
              Barcode ID
              <input
                name="barcode_id"
                value={form.barcode_id}
                onChange={handleInputChange}
                placeholder="EMP001"
                required
              />
            </label>

            <label>
              Name
              <input name="name" value={form.name} onChange={handleInputChange} required />
            </label>

            <label>
              Firm Name
              <input
                name="firm_name"
                value={form.firm_name}
                onChange={handleInputChange}
                placeholder="ABC Marine Services"
                required
              />
            </label>

            <label>
              Upload Photo
              <input
                key={photoInputKey}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={(event) => {
                  const nextFile = event.target.files?.[0] || null;
                  setSelectedPhotoFile(nextFile);
                }}
              />
            </label>
            <p className="photo-upload-hint">
              {selectedPhotoFile
                ? `Selected file: ${selectedPhotoFile.name}`
                : form.photo_url
                  ? 'Existing photo will be kept unless you choose a new file.'
                  : 'Supported formats: JPG, PNG, WEBP (max 5MB).'}
            </p>
            {form.photo_url ? (
              <img src={form.photo_url} alt="Employee preview" className="employee-photo-preview" />
            ) : null}

            <label>
              Adhaar Number
              <input
                name="aadhar_number"
                value={form.aadhar_number}
                onChange={handleInputChange}
                placeholder="123412341234"
                inputMode="numeric"
                pattern="[0-9]{12}"
                maxLength={12}
                required
              />
            </label>

            <label>
              Contact Number
              <input
                name="contact_number"
                value={form.contact_number}
                onChange={handleInputChange}
                placeholder="9876543210"
                inputMode="numeric"
                pattern="[0-9]{10,15}"
                maxLength={15}
                required
              />
            </label>

            <label>
              Department
              <input
                name="department"
                value={form.department}
                onChange={handleInputChange}
                required
              />
            </label>

            <label>
              Designation
              <input
                name="designation"
                value={form.designation}
                onChange={handleInputChange}
                placeholder="Technician"
                required
              />
            </label>

            <label>
              Police Verification Validity
              <input
                type="date"
                name="police_verification_validity"
                value={form.police_verification_validity}
                onChange={handleInputChange}
                required
              />
            </label>

            <label>
              Start Date
              <input
                type="date"
                name="start_date"
                value={form.start_date}
                onChange={handleInputChange}
                required
              />
            </label>

            <label>
              Expiry Date
              <input
                type="date"
                name="expiry_date"
                value={form.expiry_date}
                onChange={handleInputChange}
                required
              />
            </label>

            <label className="checkbox-line">
              <input
                type="checkbox"
                name="is_active"
                checked={form.is_active}
                onChange={handleInputChange}
              />
              Active Card
            </label>

            <div className="form-actions">
              <button disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update' : 'Create'}</button>
              {editingId ? (
                <button type="button" onClick={resetForm} className="secondary">
                  Cancel
                </button>
              ) : null}
            </div>
          </form>
        </article>

        <article
          className="panel table-panel"
          style={employeesPanelHeight ? { height: `${employeesPanelHeight}px` } : undefined}
        >
          <h2>Employees</h2>
          <div className="employee-search-row">
            <label>
              Search Name
              <input
                type="search"
                name="name"
                value={employeeFilters.name}
                onChange={handleFilterChange}
                placeholder="Type employee name..."
              />
            </label>
          </div>

          <div className="employee-filter-grid">
            <label>
              Firm Name
              <select name="firmName" value={employeeFilters.firmName} onChange={handleFilterChange}>
                <option value="all">All Firms</option>
                {firmOptions.map((firmName) => (
                  <option key={firmName} value={firmName}>
                    {firmName}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Department
              <select name="department" value={employeeFilters.department} onChange={handleFilterChange}>
                <option value="all">All Departments</option>
                {departmentOptions.map((department) => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Card Status
              <select name="status" value={employeeFilters.status} onChange={handleFilterChange}>
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>

            <label>
              Card Validity
              <select
                name="expiryValidity"
                value={employeeFilters.expiryValidity}
                onChange={handleFilterChange}
              >
                <option value="all">All</option>
                <option value="valid">Valid</option>
                <option value="expiring-soon">Expiring In 30 Days</option>
                <option value="expired">Expired</option>
              </select>
            </label>

            <label>
              Police Validity
              <select
                name="policeValidity"
                value={employeeFilters.policeValidity}
                onChange={handleFilterChange}
              >
                <option value="all">All</option>
                <option value="valid">Valid</option>
                <option value="expiring-soon">Expiring In 30 Days</option>
                <option value="expired">Expired</option>
              </select>
            </label>
          </div>

          <div className="employee-filter-meta">
            <p>
              Showing {filteredEmployees.length} of {employees.length} employees
            </p>
            <button type="button" className="secondary" onClick={resetEmployeeFilters}>
              Clear Filters
            </button>
          </div>

          <div className="employees-table-scroll">
            {loading ? (
              <p>Loading employees...</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Barcode</th>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Firm</th>
                    <th>Start Date</th>
                    <th>Police Verification</th>
                    <th>Expiry</th>
                    <th>Status</th>
                    <th className="sticky-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan="10">
                        {employees.length === 0
                          ? 'No employees found.'
                          : 'No employees match current search/filter criteria.'}
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((employee) => (
                      <tr key={employee.id}>
                        <td>{employee.barcode_id}</td>
                        <td>{employee.name}</td>
                        <td>{employee.department}</td>
                        <td>{employee.firm_name || '-'}</td>
                        <td>{formatDate(employee.start_date)}</td>
                        <td>{formatDate(employee.police_verification_validity)}</td>
                        <td>{formatDate(employee.expiry_date)}</td>
                        <td>{employee.is_active ? 'Active' : 'Inactive'}</td>
                        <td className="action-buttons sticky-actions">
                          <button type="button" onClick={() => handleEdit(employee)} className="secondary">
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(employee.id)}
                            className="danger"
                          >
                            Delete
                          </button>
                          <a
                            href={`/admin/id-card/${encodeURIComponent(employee.barcode_id)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="id-link"
                          >
                            ID Card
                          </a>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </article>
      </section>

      <section className="panel logs-panel">
        <h2>Live Attendance Logs</h2>
        <div className="logs-filter-grid">
          <label>
            Search Barcode
            <input
              type="search"
              name="barcode"
              value={logFilters.barcode}
              onChange={handleLogFilterChange}
              placeholder="Type barcode..."
            />
          </label>

          <label>
            From Date
            <input
              type="date"
              name="fromDate"
              value={logFilters.fromDate}
              onChange={handleLogFilterChange}
              max={logFilters.toDate || undefined}
            />
          </label>

          <label>
            To Date
            <input
              type="date"
              name="toDate"
              value={logFilters.toDate}
              onChange={handleLogFilterChange}
              min={logFilters.fromDate || undefined}
            />
          </label>

          <button type="button" className="secondary" onClick={resetLogFilters}>
            Clear Log Filters
          </button>
        </div>
        {logsError ? <div className="error-banner">{logsError}</div> : null}
        <p className="logs-filter-meta">Showing {sortedLogs.length} logs</p>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Direction</th>
              <th>Barcode</th>
              <th>Name</th>
              <th>Department</th>
            </tr>
          </thead>
          <tbody>
            {logsLoading ? (
              <tr>
                <td colSpan="5">Loading logs...</td>
              </tr>
            ) : sortedLogs.length === 0 ? (
              <tr>
                <td colSpan="5">
                  {logFilters.barcode || logFilters.fromDate || logFilters.toDate
                    ? 'No logs match the selected filters.'
                    : 'No scan activity yet.'}
                </td>
              </tr>
            ) : (
              sortedLogs.map((log) => (
                <tr key={`${log.id}-${log.timestamp}`}>
                  <td>{formatDateTime(log.timestamp)}</td>
                  <td>
                    <span className={`badge ${log.direction === 'IN' ? 'in' : 'out'}`}>{log.direction}</span>
                  </td>
                  <td>{log.barcode_id}</td>
                  <td>{log.employee?.name || '-'}</td>
                  <td>{log.employee?.department || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default AdminPage;
