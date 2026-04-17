"use strict";

import { DataTypes, QueryInterface, Sequelize } from "sequelize";
import { CustomerTagType } from "../src/modules/customers/customer-tag/customer-tag.model.js";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, sequelize: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.addColumn("customer_tag", "type", {
    type: DataTypes.ENUM(...Object.values(CustomerTagType)),
    defaultValue: CustomerTagType.CUSTOM,
    allowNull: false,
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
  await queryInterface.removeColumn("customer_tag", "type");
}
