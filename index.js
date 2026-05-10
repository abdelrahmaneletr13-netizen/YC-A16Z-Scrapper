import "dotenv/config";
import { openDatabase } from "./src/db/database.js";

function main() {
  const db = openDatabase();
  db.prepare("SELECT 1 AS ok").get();
  console.log("Database ready. Add scrapers, enrichment, and sender wiring here.");
  db.close();
}

main();
