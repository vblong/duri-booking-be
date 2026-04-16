"use strict";

import { DataTypes, QueryInterface, Sequelize } from "sequelize";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, sequelize: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.addColumn("booking", "cancellationReason", {
    type: DataTypes.ENUM(
      "price",
      "schedule_conflict",
      "found_alternative",
      "no_longer_needed",
      "other",
    ),
    allowNull: true,
  });
  await queryInterface.addColumn("booking", "cancellationNote", {
    type: DataTypes.TEXT,
    allowNull: true,
  });
}

export async function down(
  queryInterface: QueryInterface,
  sequelize: Sequelize,
) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */

  await queryInterface.removeColumn("booking", "cancellationReason");
  await queryInterface.removeColumn("booking", "cancellationNote");
}
