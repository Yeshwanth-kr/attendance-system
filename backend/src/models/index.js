import Employee from './Employee.js';
import AttendanceLog from './AttendanceLog.js';

Employee.hasMany(AttendanceLog, {
  foreignKey: 'barcode_id',
  sourceKey: 'barcode_id',
  constraints: false,
  as: 'logs'
});

AttendanceLog.belongsTo(Employee, {
  foreignKey: 'barcode_id',
  targetKey: 'barcode_id',
  constraints: false,
  as: 'employee'
});

export { Employee, AttendanceLog };
