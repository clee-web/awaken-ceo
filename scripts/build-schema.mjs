import fs from "node:fs";

/**
 * Production hosts (Render, Heroku) cannot use the SQLite dev schema. This
 * generates a Postgres copy of prisma/schema.prisma at build time so there
 * is a single source of truth for the data model.
 */
const source = fs.readFileSync("prisma/schema.prisma", "utf8");
if (!source.includes('provider = "sqlite"')) {
  console.error("Expected a sqlite datasource provider in prisma/schema.prisma.");
  process.exit(1);
}
fs.mkdirSync(".build", { recursive: true });
fs.writeFileSync(".build/schema.prisma", source.replace('provider = "sqlite"', 'provider = "postgresql"'));
console.log("Wrote .build/schema.prisma (provider = postgresql)");
