import dotenv from "dotenv";
import { Sequelize } from "sequelize";

dotenv.config();

const dbTimezone = process.env.DB_TIMEZONE || "+05:30";

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    dialect: "mysql",
    logging: process.env.DB_LOGGING === "true" ? console.log : false,
    timezone: dbTimezone,
    dialectOptions: {
      timezone: dbTimezone,
    },
    define: {
      freezeTableName: true,
      timestamps: false,
    },
  },
);

export default sequelize;
