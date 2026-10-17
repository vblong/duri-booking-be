"use strict";

import { DataTypes, QueryInterface, Sequelize } from "sequelize";

export async function up(q: QueryInterface, s: Sequelize) {
  await q.removeColumn("studio_role", "isSystem");
}

export async function down(q: QueryInterface, s: Sequelize) {
  await q.addColumn("studio_role", "isSystem", {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });
}
