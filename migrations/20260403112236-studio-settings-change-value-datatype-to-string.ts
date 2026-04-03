'use strict';

import { DataTypes, QueryInterface, Sequelize } from "sequelize";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, sequelize: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.changeColumn('studio_setting', 'value', {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: ""
  })
}

export async function down(queryInterface: QueryInterface, sequelize: Sequelize) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */
  await queryInterface.changeColumn('studio_setting', 'value', {
    type: DataTypes.JSON, // rollback (optional)
    allowNull: false,
    defaultValue: {}
  });
}
