"use strict";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface, Sequelize) {
  await queryInterface.changeColumn("booking", "bookingEndTime", {
    type: "TIMESTAMP",
  });
}

export async function down(queryInterface, Sequelize) {}
