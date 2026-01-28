"use strict";

import { QueryInterface, Sequelize } from "sequelize";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, sequelize: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.removeIndex("studio", "email");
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
  await queryInterface.addIndex("studio", ["email"], {
    unique: true,
    name: "email_UNIQUE",
  });
}
