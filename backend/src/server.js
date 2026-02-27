import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs/promises';
import http from 'http';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { fileURLToPath } from 'url';
import sequelize from './config/database.js';
import adminAuthRouter from './routes/adminAuth.js';
import employeesRouter from './routes/employees.js';
import scanRouter from './routes/scan.js';
import statsRouter from './routes/stats.js';
import eventsRouter from './routes/events.js';
import { isAdminTokenValid } from './utils/adminAuth.js';
import { displayRoom, normalizeTerminalId, terminalRoom } from './utils/terminal.js';

dotenv.config();

const PORT = Number(process.env.PORT || 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || '10mb';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const uploadsRoot = path.join(backendRoot, 'uploads');

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST']
  }
});

app.locals.io = io;

app.use(
  cors({
    origin: CORS_ORIGIN
  })
);
app.use(express.json({ limit: JSON_BODY_LIMIT }));
app.use('/uploads', express.static(uploadsRoot));

app.get('/api/health', (req, res) => {
  res.json({ data: { status: 'ok' } });
});

app.use('/api/admin-auth', adminAuthRouter);
app.use('/api/employees', employeesRouter);
app.use('/api/scan', scanRouter);
app.use('/api/stats', statsRouter);
app.use('/api/events', eventsRouter);

io.on('connection', (socket) => {
  const role = String(socket.handshake.query.role || '').toLowerCase();
  const terminalId = normalizeTerminalId(socket.handshake.query.terminalId);
  const adminToken = String(
    socket.handshake.auth?.token || socket.handshake.query.adminToken || ''
  );

  if (role === 'admin') {
    if (isAdminTokenValid(adminToken)) {
      socket.join('admin');
    } else {
      socket.emit('auth-error', { error: 'Unauthorized admin socket connection' });
      socket.disconnect(true);
      return;
    }
  }

  if (terminalId) {
    socket.join(displayRoom(terminalId));
    socket.join(terminalRoom(terminalId));
  }

  socket.on('subscribe', (payload = {}) => {
    const nextTerminal = normalizeTerminalId(payload.terminalId);
    if (nextTerminal) {
      socket.join(displayRoom(nextTerminal));
      socket.join(terminalRoom(nextTerminal));
    }

    if (payload.role === 'admin' && isAdminTokenValid(payload.adminToken)) {
      socket.join('admin');
    }
  });
});

async function ensureEmployeeColumns() {
  const columnStatements = [
    'ADD COLUMN photo_url VARCHAR(1024) NULL',
    'ADD COLUMN aadhar_number VARCHAR(20) NULL',
    'ADD COLUMN designation VARCHAR(200) NULL',
    'ADD COLUMN contact_number VARCHAR(20) NULL',
    'ADD COLUMN firm_name VARCHAR(200) NULL',
    'ADD COLUMN start_date DATE NULL',
    'ADD COLUMN police_verification_validity DATE NULL'
  ];

  for (const statement of columnStatements) {
    try {
      await sequelize.query(`ALTER TABLE employees ${statement}`);
    } catch (error) {
      const isDuplicateColumn =
        error?.original?.code === 'ER_DUP_FIELDNAME' ||
        String(error?.message || '').includes('Duplicate column name');
      const isMissingTable =
        error?.original?.code === 'ER_NO_SUCH_TABLE' ||
        String(error?.message || '').includes("doesn't exist");

      if (!isDuplicateColumn && !isMissingTable) {
        throw error;
      }
    }
  }
}

async function ensureUploadFolders() {
  await fs.mkdir(path.join(uploadsRoot, 'employees'), { recursive: true });
}

async function start() {
  try {
    await sequelize.authenticate();
    await ensureEmployeeColumns();
    await ensureUploadFolders();
    await sequelize.sync();

    server.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  } catch (error) {
    console.error('Unable to start server:', error.message);
    process.exit(1);
  }
}

start();
