"use strict";

import { UUID } from "sequelize";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn("booking", "enabled", {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  });
  await queryInterface.addColumn("booking", "bookingTypeId", {
    type: UUID,
    allowNull: false,
  });
  await queryInterface.addConstraint("booking", {
    fields: ["bookingTypeId"],
    type: "foreign key",
    name: "fk_booking_bookingTypeId",
    references: {
      table: "booking_type",
      field: "id",
    },
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
}

export async function down(queryInterface, Sequelize) {
  await queryInterface.removeColumn("booking", "enabled");
  await queryInterface.removeColumn("booking", "bookingTypeId");
  await queryInterface.removeConstraint("booking", "fk_booking_bookingTypeId");
}
