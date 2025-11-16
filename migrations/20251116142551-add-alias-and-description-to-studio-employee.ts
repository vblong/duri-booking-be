"use strict";

import { DataTypes, QueryInterface, Sequelize } from "sequelize";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, Sequelize: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.addColumn("studio_employee", "alias", {
    type: DataTypes.STRING,
    allowNull: true,
  });
  await queryInterface.addColumn("studio_employee", "description", {
    type: DataTypes.TEXT,
    allowNull: true,
  });
}

export async function down(
  queryInterface: QueryInterface,
  Sequelize: Sequelize
) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */
  await queryInterface.removeColumn("studio_employee", "alias");
  await queryInterface.removeColumn("studio_employee", "description");
}
