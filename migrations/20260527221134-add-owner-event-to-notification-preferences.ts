"use strict";

import { DataTypes, QueryInterface, Sequelize } from "sequelize";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, s: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.changeColumn("notification_preferences", "event", {
    type: DataTypes.ENUM(
      "booking.new",
      "booking.new.owner",
      "booking.rescheduled",
      "booking.rescheduled.owner",
      "booking.cancelled",
      "booking.cancelled.owner",
      "booking.changed",
    ),
    allowNull: false,
  });
}

export async function down(q: QueryInterface, s: Sequelize) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */
  await q.changeColumn("notification_preferences", "event", {
    type: DataTypes.ENUM(
      "booking.new",
      "booking.rescheduled",
      "booking.cancelled",
      "booking.changed",
    ),
    allowNull: false,
  });
}
