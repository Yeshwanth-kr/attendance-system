import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const AttendanceLog = sequelize.define(
  'attendance_logs',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },
    barcode_id: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    direction: {
      type: DataTypes.ENUM('IN', 'OUT'),
      allowNull: false
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  },
  {
    tableName: 'attendance_logs',
    indexes: [
      { fields: ['barcode_id'] },
      { fields: ['timestamp'] },
      { fields: ['direction'] }
    ]
  }
);

export default AttendanceLog;
