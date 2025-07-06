"use strict";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn("booking", "bookingEndTime", {
    type: Sequelize.DATE,
  });
}

export async function down(queryInterface, Sequelize) {
  await queryInterface.removeColumn("booking", "bookingEndTime");
}
