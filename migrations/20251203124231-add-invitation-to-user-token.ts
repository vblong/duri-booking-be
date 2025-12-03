"use strict";

import { QueryInterface, Sequelize } from "sequelize";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface: QueryInterface, Sequelize: Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.sequelize.query(`
      ALTER TABLE user_token 
      MODIFY COLUMN type 
      ENUM('password_reset','email_verification','api_access', 'refresh_token', 'studio_member_invitation')
      NOT NULL;
    `);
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
  await queryInterface.sequelize.query(`
      ALTER TABLE user_token 
      MODIFY COLUMN type 
      ENUM('password_reset','email_verification','api_access', 'refresh_token')
      NOT NULL;
    `);
}
