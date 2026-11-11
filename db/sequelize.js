import Sequelize from "sequelize";
import { Umzug, SequelizeStorage } from "umzug";
import { pathToFileURL } from "url";

export const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    dialect: "mysql",
    timezone: "+00:00",
  },
);

export async function syncDB() {
  await sequelize.sync();
}

const umzug = new Umzug({
  migrations: {
    glob: "./dist/migrations/*.js",
    resolve: ({ name, path, context }) => ({
      name,
      up: async () => {
        const migration = await import(pathToFileURL(path).href);
        return migration.up(context, Sequelize);
      },
      down: async () => {
        const migration = await import(pathToFileURL(path).href);
        return migration.down(context, Sequelize);
      },
    }),
  },
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize }),
  logger: console,
});

export async function runMigrations() {
  try {
    await sequelize.authenticate();
    console.log("Database connected.");

    const migrations = await umzug.up();
    console.log(
      "Migrations run:",
      migrations.map((m) => m.name),
    );
    return true;
  } catch (err) {
    console.error("Migration error:", err);
    throw new Error("Migration failed");
  }
}
