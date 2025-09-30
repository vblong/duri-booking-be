"use strict";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface, Sequelize) {
  /**
   * Add altering commands here.
   *
   * Example:
   * await queryInterface.createTable('users', { id: Sequelize.INTEGER });
   */
  await queryInterface.addColumn("studio_employee", "role", {
    type: Sequelize.ENUM("owner", "manager", "employee", "observer"),
    allowNull: false,
    defaultValue: "employee",
  });
}

export async function down(queryInterface, Sequelize) {
  /**
   * Add reverting commands here.
   *
   * Example:
   * await queryInterface.dropTable('users');
   */
  await queryInterface.removeColumn("studio_employee", "role");

  // Drop ENUM type (important for Postgres)
  if (queryInterface.sequelize.options.dialect === "postgres") {
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_studio_employee_role";'
    );
  }
}
