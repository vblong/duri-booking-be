import { DataTypes } from "sequelize";

export function defineStudio(sequelize) {
  return sequelize.define(
    "Studio",
    {
      id: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
      },
      name: { type: DataTypes.STRING, allowNull: false },
      description: { type: DataTypes.TEXT },
      street: { type: DataTypes.STRING },
      streetNumber: { type: DataTypes.STRING },
      postalCode: { type: DataTypes.STRING },
      email: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false,
      },
      phone: { type: DataTypes.STRING, allowNull: false },
      image: { type: DataTypes.TEXT },
      city: { type: DataTypes.STRING },
      openingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: {
          isTimeFormat(value) {
            if (value) {
              const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/;
              if (!timeRegex.test(value)) {
                throw new Error('openingTime must be in format HH:MM:SS');
              }
              const [hours, minutes, seconds] = value.split(':').map(Number);
              if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
                throw new Error('openingTime must be between 00:00:00 and 23:59:59');
              }
            }
          }
        }
      },
      closingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: {
          isTimeFormat(value) {
            if (value) {
              const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/;
              if (!timeRegex.test(value)) {
                throw new Error('closingTime must be in format HH:MM:SS');
              }
              const [hours, minutes, seconds] = value.split(':').map(Number);
              if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
                throw new Error('closingTime must be between 00:00:00 and 23:59:59');
              }
            }
          }
        }
      },
      createdAt: { type: DataTypes.DATE },
      updatedAt: { type: DataTypes.DATE },
      createdBy: { type: DataTypes.CHAR(36), allowNull: false },
    },
    {
      tableName: "studio",
      timestamps: true,
      updatedAt: "updatedAt",
      createdAt: "createdAt",
    }
  );
}
