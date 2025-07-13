"use strict";

/** @type {import('sequelize-cli').Migration} */
export async function up(queryInterface, Sequelize) {
  // Remove old columns
  await queryInterface.removeColumn("studio", "openingTime");
  await queryInterface.removeColumn("studio", "closingTime");
  
  // Add new day-specific columns
  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  
  for (const day of days) {
    await queryInterface.addColumn("studio", `${day}OpeningTime`, {
      type: Sequelize.TIME,
      allowNull: false,
      defaultValue: "10:00:00",
    });
    
    await queryInterface.addColumn("studio", `${day}ClosingTime`, {
      type: Sequelize.TIME,
      allowNull: false,
      defaultValue: "18:00:00",
    });
  }
}

export async function down(queryInterface, Sequelize) {
  // Remove new day-specific columns
  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  
  for (const day of days) {
    await queryInterface.removeColumn("studio", `${day}OpeningTime`);
    await queryInterface.removeColumn("studio", `${day}ClosingTime`);
  }
  
  // Add back old columns
  await queryInterface.addColumn("studio", "openingTime", {
    type: Sequelize.TIME,
    allowNull: false,
    defaultValue: "10:00:00",
  });
  
  await queryInterface.addColumn("studio", "closingTime", {
    type: Sequelize.TIME,
    allowNull: false,
    defaultValue: "18:00:00",
  });
} 