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
  await queryInterface.addColumn("studio", "timezone", {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: "Europe/Berlin",
  });
}

export async function down(
  queryInterface: QueryInterface,
  sequelize: Sequelize
) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */
  await queryInterface.removeColumn("studio", "timezone");
}
