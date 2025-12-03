"use strict";

import { DataTypes, QueryInterface, Sequelize } from "sequelize";

// Id column is already existed without a default value. This migration add a default value to it

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, Sequelize: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.changeColumn("user", "id", {
    type: DataTypes.CHAR(36),
    allowNull: false,
    defaultValue: DataTypes.UUIDV4,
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
  await queryInterface.changeColumn("user", "id", {
    type: DataTypes.CHAR(36),
    allowNull: false,
    defaultValue: null,
  });
}
