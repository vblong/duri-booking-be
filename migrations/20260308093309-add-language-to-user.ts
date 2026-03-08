'use strict';

import { DataTypes, QueryInterface } from "sequelize";

/** @type {import('sequelize-cli').Migration} */

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  const table = await queryInterface.describeTable('user');
  if (!table['language']) {
    await queryInterface.addColumn('user', 'language', {
      type: DataTypes.CHAR(5),
      allowNull: false,
      defaultValue: 'de'
    });
  }
}

export async function down(queryInterface: QueryInterface) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */
  const table = await queryInterface.describeTable('user');
  if (table['language'])
    await queryInterface.removeColumn('user', 'language');
}
