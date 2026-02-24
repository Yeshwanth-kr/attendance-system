import { Router } from 'express';
import { Employee, AttendanceLog } from '../models/index.js';
import {
  directionEventName,
  displayRoom,
  normalizeTerminalId,
  resolveDirection,
  terminalRoom
} from '../utils/terminal.js';

const router = Router();

function isExpired(expiryDate) {
  const today = new Date();
  const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const employeeExpiry = new Date(expiryDate);
  return employeeExpiry < todayOnly;
}

function emitAccessDenied(req, { barcode, terminalId, reason }) {
  const io = req.app.locals.io;
  if (!io || !terminalId) {
    return;
  }

  const payload = {
    status: 'DENIED',
    barcode_id: String(barcode || '').trim(),
    terminalId,
    reason,
    timestamp: new Date()
  };

  io.to(displayRoom(terminalId)).emit('access-denied', payload);
  io.to(terminalRoom(terminalId)).emit('access-denied', payload);
  io.to('admin').emit('denied-event', payload);
}

router.post('/', async (req, res) => {
  const { barcode, terminalId } = req.body || {};

  if (!barcode || !terminalId) {
    return res.status(400).json({ error: 'barcode and terminalId are required' });
  }

  const direction = resolveDirection(terminalId);
  const normalizedTerminal = normalizeTerminalId(terminalId);

  if (!direction || !normalizedTerminal) {
    return res.status(400).json({ error: 'terminalId must map to IN or OUT' });
  }

  try {
    const employee = await Employee.findOne({ where: { barcode_id: String(barcode).trim() } });

    if (!employee) {
      emitAccessDenied(req, {
        barcode,
        terminalId: normalizedTerminal,
        reason: 'Invalid barcode'
      });
      return res.status(404).json({ error: 'Employee not found for barcode' });
    }

    if (!employee.is_active) {
      emitAccessDenied(req, {
        barcode,
        terminalId: normalizedTerminal,
        reason: 'Card is inactive'
      });
      return res.status(403).json({ error: 'Employee card is inactive' });
    }

    if (isExpired(employee.expiry_date)) {
      emitAccessDenied(req, {
        barcode,
        terminalId: normalizedTerminal,
        reason: 'Card is expired'
      });
      return res.status(403).json({ error: 'Employee card is expired' });
    }

    const log = await AttendanceLog.create({
      barcode_id: employee.barcode_id,
      direction,
      timestamp: new Date()
    });

    const payload = {
      id: log.id,
      barcode_id: log.barcode_id,
      direction: log.direction,
      timestamp: log.timestamp,
      terminalId: normalizedTerminal,
      employee: {
        id: employee.id,
        name: employee.name,
        department: employee.department,
        designation: employee.designation,
        firm_name: employee.firm_name,
        start_date: employee.start_date,
        police_verification_validity: employee.police_verification_validity,
        expiry_date: employee.expiry_date,
        photo_url: employee.photo_url
      }
    };

    const io = req.app.locals.io;
    if (io) {
      io.to(displayRoom(normalizedTerminal)).emit(directionEventName(direction), payload);
      io.to(terminalRoom(normalizedTerminal)).emit('scan-event', payload);
      io.to('admin').emit('log-event', payload);
    }

    res.status(201).json({ data: payload });
  } catch (error) {
    res.status(500).json({ error: 'Failed to process scan' });
  }
});

export default router;
