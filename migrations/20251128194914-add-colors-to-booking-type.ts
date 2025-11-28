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
  await queryInterface.addColumn("booking_type", "border_color", {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: "#3d3d3d",
  });
  await queryInterface.addColumn("booking_type", "background_color", {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: "#949494",
  });
  await queryInterface.addColumn("booking_type", "font_color", {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: "#f7f7f7",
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
  await queryInterface.removeColumn("booking_type", "border_color");
  await queryInterface.removeColumn("booking_type", "background_color");
  await queryInterface.removeColumn("booking_type", "font_color");
}
