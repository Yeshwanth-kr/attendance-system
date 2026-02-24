import { Router } from 'express';
import { Op } from 'sequelize';
import { requireAdminAuth } from '../middleware/adminAuth.js';
import { AttendanceLog, Employee } from '../models/index.js';

const router = Router();

function parseDateBoundary(dateValue, endOfDay = false) {
  if (!dateValue) {
    return null;
  }

  const isoDateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoDateOnlyPattern.test(String(dateValue))) {
    return null;
  }

  const parsed = new Date(
    `${dateValue}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`
  );

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

function serializeLog(log) {
  return {
    id: log.id,
    barcode_id: log.barcode_id,
    direction: log.direction,
    timestamp: log.timestamp,
    terminalId: log.direction === 'IN' ? 'in' : 'out',
    employee: log.employee
      ? {
          id: log.employee.id,
          name: log.employee.name,
          department: log.employee.department,
          designation: log.employee.designation,
          firm_name: log.employee.firm_name,
          start_date: log.employee.start_date,
          police_verification_validity: log.employee.police_verification_validity,
          expiry_date: log.employee.expiry_date,
          photo_url: log.employee.photo_url
        }
      : null
  };
}

router.get('/logs', requireAdminAuth, async (req, res) => {
  const requestedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 500) : 100;
  const barcode = String(req.query.barcode || '').trim();
  const fromDate = String(req.query.fromDate || '').trim();
  const toDate = String(req.query.toDate || '').trim();
  const fromTimestamp = parseDateBoundary(fromDate);
  const toTimestamp = parseDateBoundary(toDate, true);

  if (fromDate && !fromTimestamp) {
    return res.status(400).json({ error: 'fromDate must be in YYYY-MM-DD format' });
  }

  if (toDate && !toTimestamp) {
    return res.status(400).json({ error: 'toDate must be in YYYY-MM-DD format' });
  }

  if (fromTimestamp && toTimestamp && fromTimestamp > toTimestamp) {
    return res.status(400).json({ error: 'fromDate cannot be later than toDate' });
  }

  const where = {};
  if (barcode) {
    where.barcode_id = {
      [Op.like]: `%${barcode}%`
    };
  }

  if (fromTimestamp || toTimestamp) {
    where.timestamp = {};
    if (fromTimestamp) {
      where.timestamp[Op.gte] = fromTimestamp;
    }
    if (toTimestamp) {
      where.timestamp[Op.lte] = toTimestamp;
    }
  }

  try {
    const logs = await AttendanceLog.findAll({
      where,
      order: [
        ['timestamp', 'DESC'],
        ['id', 'DESC']
      ],
      limit,
      include: [
        {
          model: Employee,
          as: 'employee',
          attributes: [
            'id',
            'name',
            'department',
            'designation',
            'firm_name',
            'start_date',
            'police_verification_validity',
            'expiry_date',
            'photo_url'
          ],
          required: false
        }
      ]
    });

    const enrichedLogs = logs.map((item) => serializeLog(item));
    res.json({ data: enrichedLogs });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
});

router.get('/last/:direction', async (req, res) => {
  const direction = String(req.params.direction || '').toUpperCase();

  if (!['IN', 'OUT'].includes(direction)) {
    return res.status(400).json({ error: 'direction must be IN or OUT' });
  }

  try {
    const log = await AttendanceLog.findOne({
      where: { direction },
      order: [
        ['timestamp', 'DESC'],
        ['id', 'DESC']
      ],
      include: [
        {
          model: Employee,
          as: 'employee',
          attributes: [
            'id',
            'name',
            'department',
            'designation',
            'firm_name',
            'start_date',
            'police_verification_validity',
            'expiry_date',
            'photo_url'
          ],
          required: false
        }
      ]
    });

    if (!log) {
      return res.json({ data: null });
    }

    const payload = serializeLog(log);
    res.json({ data: payload });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch last event' });
  }
});

export default router;
