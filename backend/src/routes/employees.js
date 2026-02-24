import { Router } from 'express';
import { Op } from 'sequelize';
import { requireAdminAuth } from '../middleware/adminAuth.js';
import { Employee } from '../models/index.js';

const router = Router();
router.use(requireAdminAuth);

function normalizeEmployeePayload(payload = {}) {
  const normalizedAadhar = String(payload.aadhar_number || '').replace(/\s+/g, '');

  return {
    barcode_id: String(payload.barcode_id || '').trim(),
    name: String(payload.name || '').trim(),
    department: String(payload.department || '').trim(),
    aadhar_number: normalizedAadhar,
    designation: String(payload.designation || '').trim(),
    firm_name: String(payload.firm_name || '').trim(),
    start_date: String(payload.start_date || '').trim(),
    police_verification_validity: String(payload.police_verification_validity || '').trim(),
    photo_url: String(payload.photo_url || '').trim() || null,
    expiry_date: String(payload.expiry_date || '').trim(),
    is_active: typeof payload.is_active === 'boolean' ? payload.is_active : true
  };
}

function isValidPhotoUrl(value) {
  if (!value) {
    return true;
  }

  if (value.startsWith('data:image/')) {
    return true;
  }

  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function validateEmployeePayload(payload) {
  const errors = [];

  if (!payload.barcode_id) {
    errors.push('barcode_id is required');
  }

  if (!payload.name) {
    errors.push('name is required');
  }

  if (!payload.department) {
    errors.push('department is required');
  }

  if (!payload.aadhar_number) {
    errors.push('aadhar_number is required');
  } else if (!/^\d{12}$/.test(payload.aadhar_number)) {
    errors.push('aadhar_number must be exactly 12 digits');
  }

  if (!payload.designation) {
    errors.push('designation is required');
  }

  if (!payload.firm_name) {
    errors.push('firm_name is required');
  }

  if (!payload.start_date || Number.isNaN(Date.parse(payload.start_date))) {
    errors.push('start_date must be a valid date (YYYY-MM-DD)');
  }

  if (
    !payload.police_verification_validity ||
    Number.isNaN(Date.parse(payload.police_verification_validity))
  ) {
    errors.push('police_verification_validity must be a valid date (YYYY-MM-DD)');
  }

  if (!payload.expiry_date || Number.isNaN(Date.parse(payload.expiry_date))) {
    errors.push('expiry_date must be a valid date (YYYY-MM-DD)');
  }

  if (!isValidPhotoUrl(payload.photo_url)) {
    errors.push('photo_url must be a valid http(s) URL or data:image URL');
  }

  return errors;
}

router.get('/', async (req, res) => {
  try {
    const employees = await Employee.findAll({
      order: [['name', 'ASC']]
    });
    res.json({ data: employees });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

router.get('/barcode/:barcodeId', async (req, res) => {
  try {
    const employee = await Employee.findOne({
      where: { barcode_id: req.params.barcodeId }
    });

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json({ data: employee });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json({ data: employee });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

router.post('/', async (req, res) => {
  const payload = normalizeEmployeePayload(req.body);
  const errors = validateEmployeePayload(payload);

  if (errors.length) {
    return res.status(400).json({ error: 'Validation failed', details: errors });
  }

  try {
    const existing = await Employee.findOne({
      where: {
        barcode_id: {
          [Op.eq]: payload.barcode_id
        }
      }
    });

    if (existing) {
      return res.status(409).json({ error: 'barcode_id must be unique' });
    }

    const employee = await Employee.create(payload);
    res.status(201).json({ data: employee });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create employee' });
  }
});

router.put('/:id', async (req, res) => {
  const payload = normalizeEmployeePayload(req.body);
  const errors = validateEmployeePayload(payload);

  if (errors.length) {
    return res.status(400).json({ error: 'Validation failed', details: errors });
  }

  try {
    const employee = await Employee.findByPk(req.params.id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const duplicate = await Employee.findOne({
      where: {
        barcode_id: payload.barcode_id,
        id: {
          [Op.ne]: employee.id
        }
      }
    });

    if (duplicate) {
      return res.status(409).json({ error: 'barcode_id must be unique' });
    }

    await employee.update(payload);
    res.json({ data: employee });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update employee' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    await employee.destroy();
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete employee' });
  }
});

export default router;
