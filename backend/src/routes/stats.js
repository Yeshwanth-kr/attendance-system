import { Router } from 'express';
import { Op } from 'sequelize';
import sequelize from '../config/database.js';
import { requireAdminAuth } from '../middleware/adminAuth.js';
import { Employee } from '../models/index.js';

const router = Router();
router.use(requireAdminAuth);
const INDIA_TIMEZONE = 'Asia/Kolkata';

const indiaDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: INDIA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

function getIndiaDateString(date = new Date()) {
  const parts = indiaDateFormatter.formatToParts(date);
  const values = {};

  for (const part of parts) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day') {
      values[part.type] = part.value;
    }
  }

  return `${values.year}-${values.month}-${values.day}`;
}

function getIndiaDayBoundaries() {
  const today = getIndiaDateString();
  const [year, month, day] = today.split('-').map(Number);
  const nextDayUtc = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDay = nextDayUtc.toISOString().slice(0, 10);

  return {
    dayStart: `${today} 00:00:00`,
    nextDayStart: `${nextDay} 00:00:00`
  };
}

async function fetchPresentCount() {
  const query = `
    SELECT COUNT(*) AS presentCount
    FROM attendance_logs al
    WHERE al.id = (
      SELECT al2.id
      FROM attendance_logs al2
      WHERE al2.barcode_id = al.barcode_id
      ORDER BY al2.timestamp DESC, al2.id DESC
      LIMIT 1
    )
    AND al.direction = 'IN'
  `;

  const [results] = await sequelize.query(query);
  return Number(results?.[0]?.presentCount || 0);
}

router.get('/present', async (req, res) => {
  try {
    const presentCount = await fetchPresentCount();

    res.json({ data: { presentCount } });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch present stats' });
  }
});

router.get('/summary', async (req, res) => {
  try {
    const todayIndia = getIndiaDateString();
    const { dayStart, nextDayStart } = getIndiaDayBoundaries();

    const [presentCount, totalEmployees, activeEmployees, todayAttendanceRows] = await Promise.all([
      fetchPresentCount(),
      Employee.count(),
      Employee.count({
        where: {
          is_active: true,
          expiry_date: {
            [Op.gte]: todayIndia
          }
        }
      }),
      sequelize.query(
        `
          SELECT COUNT(DISTINCT attendee.barcode_id) AS todayAttendanceCount
          FROM (
            SELECT al.barcode_id
            FROM attendance_logs al
            WHERE al.timestamp >= :dayStart
              AND al.timestamp < :nextDayStart

            UNION

            SELECT al.barcode_id
            FROM attendance_logs al
            WHERE al.timestamp < :dayStart
              AND al.direction = 'IN'
              AND al.id = (
                SELECT al2.id
                FROM attendance_logs al2
                WHERE al2.barcode_id = al.barcode_id
                  AND al2.timestamp < :dayStart
                ORDER BY al2.timestamp DESC, al2.id DESC
                LIMIT 1
              )
          ) AS attendee
        `,
        {
          replacements: {
            dayStart,
            nextDayStart
          }
        }
      )
    ]);
    const todayAttendanceCount = Number(todayAttendanceRows?.[0]?.[0]?.todayAttendanceCount || 0);

    res.json({
      data: {
        presentCount,
        totalEmployees,
        activeEmployees,
        todayAttendanceCount
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch summary stats' });
  }
});

export default router;
