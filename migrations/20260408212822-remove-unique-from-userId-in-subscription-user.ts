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
  // 1. Remove foreign key constraint
  await queryInterface.removeConstraint(
    "subscription_user",
    "subscription_user_ibfk_1", // <-- adjust to your FK name
  );

  await queryInterface.removeIndex("subscription_user", "userId");
  // 3. Re-add foreign key (without unique)
  await queryInterface.addConstraint("subscription_user", {
    fields: ["userId"],
    type: "foreign key",
    name: "subscription_user_userId_fk", // new name
    references: {
      table: "user",
      field: "id",
    },
    onUpdate: "CASCADE",
    onDelete: "CASCADE",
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
  // rollback

  await queryInterface.removeConstraint(
    "subscription_user",
    "subscription_user_userId_fk",
  );

  await queryInterface.addIndex("subscription_user", ["userId"], {
    unique: true,
    name: "userId",
  });

  await queryInterface.addConstraint("subscription_user", {
    fields: ["userId"],
    type: "foreign key",
    name: "subscription_user_ibfk_1",
    references: {
      table: "user",
      field: "id",
    },
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  });
}
