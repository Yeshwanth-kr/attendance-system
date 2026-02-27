# Attendance System

Dual-display employee attendance system with an admin management portal.

## Stack

- Backend: Node.js, Express, Sequelize, MySQL, Socket.io
- Frontend: React (Vite, JavaScript only), Socket.io-client

## Project Structure

- `backend/`: API server, DB models, Socket.io events, scanner mock script
- `frontend/`: Admin UI, IN display, OUT display, printable ID card route

## Setup

1. Create MySQL database:

```sql
CREATE DATABASE attendance_system;
```

2. Configure backend env:

```bash
cp backend/.env.example backend/.env
```

Set admin password in `backend/.env`:

```env
ADMIN_PASSWORD=your_strong_password
```

3. Configure frontend env:

```bash
cp frontend/.env.example frontend/.env
```

Set organization name for ID card text in `frontend/.env`:

```env
VITE_ORGANIZATION_NAME=NSRY PORT BLAIR
```

4. Install dependencies:

```bash
cd backend && npm install
cd ../frontend && npm install
```

## Run

Backend:

```bash
npm run dev:backend
```

Frontend:

```bash
npm run dev:frontend
```

Open routes:

- Admin: `http://localhost:5173/admin`
- Admin Login: `http://localhost:5173/admin/login`
- Entry Display: `http://localhost:5173/display/in`
- Exit Display: `http://localhost:5173/display/out`

## Database Tables

Tables are auto-created by Sequelize on backend startup:

- `employees`: `id`, `barcode_id`, `name`, `department`, `aadhar_number`, `designation`, `firm_name`, `start_date`, `police_verification_validity`, `photo_url`, `expiry_date`, `is_active`
- `attendance_logs`: `id`, `barcode_id`, `direction`, `timestamp`

## API Endpoints

### Scan

- `POST /api/scan`
- Body: `{ "barcode": "EMP001", "terminalId": "in" }`
- `terminalId` accepted values map to IN/OUT (`in`, `entry`, `out`, `exit`, etc.)

### Employees (CRUD)

- `GET /api/employees`
- `GET /api/employees/:id`
- `GET /api/employees/barcode/:barcodeId`
- `POST /api/employees/upload-photo`
- `POST /api/employees`
- `PUT /api/employees/:id`
- `DELETE /api/employees/:id`
- Employee payload supports optional `photo_url` (HTTP/HTTPS URL or `data:image/...` URL)
- Employee payload requires `aadhar_number`, `designation`, `firm_name`, `start_date`, and `police_verification_validity`
- Requires admin bearer token
- Uploaded photos are stored in `backend/uploads/employees/` with naming format:
  - `emp_<barcode>_<YYYYMMDD_HHMMSS>_<random>.ext`

### Stats

- `GET /api/stats/present`
- `GET /api/stats/summary`
- Returns unique employees whose latest scan direction is `IN`
- Requires admin bearer token

### Events/Logs

- `GET /api/events/logs?limit=100`
- `GET /api/events/last/:direction` where `direction` is `IN` or `OUT`
- `/api/events/logs` requires admin bearer token
- `/api/events/last/:direction` remains public for display terminals

### Admin Auth

- `POST /api/admin-auth/login` with `{ "password": "..." }`
- `GET /api/admin-auth/verify` (bearer token required)

## Socket.io Events

- Admin (`role=admin` + `adminToken`): receives `log-event`
- IN display terminal: receives `in-event`
- OUT display terminal: receives `out-event`
- IN/OUT displays: receive `access-denied` for invalid/inactive/expired card scans

## Frontend Views

- `/admin`: Employee CRUD (including photo upload), live logs, present/total stats, name search, and multi-field employee filters
- `/display/in`: Large-text entry display showing persistent last IN event with employee profile details and photo
- `/display/out`: Large-text exit display showing persistent last OUT event with employee profile details and photo
- `/admin/id-card/:barcodeId`: Printable employee ID card (Marine Dockyard(SVP)) with employee photo, barcode, and profile details

## Mock Hardware Scanner Script

Run interactive scanner simulator:

```bash
npm run mock:scan
```

Usage in prompt:

- `<barcode> <in|out>`
- `demo` (sends sample scans)
- `exit`

Example:

```text
scanner> EMP001 in
scanner> EMP001 out
scanner> demo
```
