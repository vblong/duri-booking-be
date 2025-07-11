"use strict";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface, Sequelize) {
  await queryInterface.removeConstraint(
    "booking_service",
    "booking_service_ibfk_2"
  );
}

export async function down(queryInterface, Sequelize) {
  await queryInterface.addConstraint("booking_service", {
    fields: ["serviceId"],
    type: "foreign key",
    name: "booking_service_serviceId_fkey", // must match original if you want reversibility
    references: {
      table: "service",
      field: "id",
    },
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
}
