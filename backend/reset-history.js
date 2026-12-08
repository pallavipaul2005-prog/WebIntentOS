
const Database = require("better-sqlite3");

const db = new Database("webintentos.db");

try {
  const result = db.prepare("DELETE FROM action_history").run();

  try {
    db.prepare(
      "DELETE FROM sqlite_sequence WHERE name = 'action_history'"
    ).run();
  } catch (error) {
    // Sequence table may not exist if AUTOINCREMENT is not used.
  }

  console.log("Workflow history reset successfully!");
  console.log(`Deleted ${result.changes} history records.`);
} catch (error) {
  console.error("Could not reset history:", error.message);
} finally {
  db.close();
}
