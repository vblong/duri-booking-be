"use strict";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn("studio", "openingTime", {
    type: Sequelize.TIME,
    allowNull: false,
    defaultValue: "10:00:00",
  });
  
  await queryInterface.addColumn("studio", "closingTime", {
    type: Sequelize.TIME,
    allowNull: false,
    defaultValue: "18:00:00",
  });
}

export async function down(queryInterface, Sequelize) {
  await queryInterface.removeColumn("studio", "openingTime");
  await queryInterface.removeColumn("studio", "closingTime");
} 