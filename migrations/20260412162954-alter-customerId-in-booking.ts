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
  await queryInterface.removeColumn("booking", "customerId");

  await queryInterface.addColumn("booking", "customerId", {
    type: DataTypes.BIGINT,
    allowNull: true,
    references: {
      model: "customer",
      key: "id",
    },
    onUpdate: "CASCADE",
    onDelete: "SET NULL",
  });

  await queryInterface.addIndex("booking", ["customerId"], {
    name: "idx_booking_customer_id",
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
  // rollback: remove FK + column
  await queryInterface.removeColumn("booking", "customerId");

  await queryInterface.addColumn("booking", "customerId", {
    type: DataTypes.CHAR(36),
    allowNull: true,
  });
}
