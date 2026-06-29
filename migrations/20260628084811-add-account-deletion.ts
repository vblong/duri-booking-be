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
  await queryInterface.addColumn("user", "deleted_at", {
    type: DataTypes.DATE,
    allowNull: true,
  });

  await queryInterface.addColumn("user", "deletion_reason", {
    type: DataTypes.STRING(255),
    allowNull: true,
  });
}

export async function down(q: QueryInterface, s: Sequelize) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */
  await q.removeColumn("user", "deletion_reason");
  await q.removeColumn("user", "deleted_at");
}
