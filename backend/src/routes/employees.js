import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import { Op } from 'sequelize';
import { requireAdminAuth } from '../middleware/adminAuth.js';
import { Employee } from '../models/index.js';

const router = Router();
router.use(requireAdminAuth);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');
const employeeUploadsDir = path.join(backendRoot, 'uploads', 'employees');
const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;

const mimeToExtension = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

function buildPhotoFileName(barcodeId, extension) {
  const sanitizedBarcode = String(barcodeId || 'unknown')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'unknown';
  const now = new Date();
  const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(
    2,
    '0'
  )}${String(now.getSeconds()).padStart(2, '0')}`;
  const randomSuffix = crypto.randomBytes(3).toString('hex');

  return `emp_${sanitizedBarcode}_${dateStamp}_${randomSuffix}.${extension}`;
}

function normalizeEmployeePayload(payload = {}) {
  const normalizedAadhar = String(payload.aadhar_number || '').replace(/\s+/g, '');

  return {
    barcode_id: String(payload.barcode_id || '').trim(),
    name: String(payload.name || '').trim(),
    department: String(payload.department || '').trim(),
    aadhar_number: normalizedAadhar,
    designation: String(payload.designation || '').trim(),
    contact_number: String(payload.contact_number || '').trim(),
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

  if (!payload.contact_number) {
    errors.push('contact_number is required');
  } else if (!/^\d{10,15}$/.test(payload.contact_number)) {
    errors.push('contact_number must be 10 to 15 digits');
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

router.post('/upload-photo', async (req, res) => {
  const barcodeId = String(req.body?.barcode_id || '').trim();
  const mimeType = String(req.body?.mime_type || '').trim().toLowerCase();
  const originalFileName = String(req.body?.file_name || '').trim();
  const fileData = String(req.body?.file_data || '').trim();

  if (!barcodeId) {
    return res.status(400).json({ error: 'barcode_id is required for photo upload' });
  }

  if (!originalFileName) {
    return res.status(400).json({ error: 'file_name is required' });
  }

  if (!fileData) {
    return res.status(400).json({ error: 'file_data is required' });
  }

  const extension = mimeToExtension[mimeType];
  if (!extension) {
    return res.status(400).json({ error: 'Only JPG, PNG, and WEBP images are allowed' });
  }

  let buffer;
  try {
    buffer = Buffer.from(fileData, 'base64');
  } catch {
    return res.status(400).json({ error: 'Invalid base64 file_data' });
  }

  if (!buffer || !buffer.length) {
    return res.status(400).json({ error: 'Uploaded image content is empty' });
  }

  if (buffer.length > MAX_PHOTO_SIZE_BYTES) {
    return res.status(413).json({ error: 'Image exceeds maximum size of 5MB' });
  }

  try {
    await fs.mkdir(employeeUploadsDir, { recursive: true });

    const fileName = buildPhotoFileName(barcodeId, extension);
    const filePath = path.join(employeeUploadsDir, fileName);
    await fs.writeFile(filePath, buffer);

    const photoUrl = `${req.protocol}://${req.get('host')}/uploads/employees/${fileName}`;
    res.status(201).json({
      data: {
        photo_url: photoUrl,
        file_name: fileName
      }
    });
  } catch {
    res.status(500).json({ error: 'Failed to save uploaded photo' });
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
