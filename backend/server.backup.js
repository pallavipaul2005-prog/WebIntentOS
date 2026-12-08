
const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
require("dotenv").config();

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// --------------------------------------------------
// DATABASE
// --------------------------------------------------

const db = new Database("webintentos.db");

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS action_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    intent TEXT NOT NULL,
    command TEXT NOT NULL,
    time TEXT NOT NULL,
    status TEXT NOT NULL
  )
`);

const columns = db.prepare("PRAGMA table_info(action_history)").all();

if (!columns.some(column => column.name === "details")) {
  db.exec("ALTER TABLE action_history ADD COLUMN details TEXT");
}

// --------------------------------------------------
// DEMO BUSINESS DATA
// --------------------------------------------------

const payments = [
  { id: 1, customer: "Rahul Sharma", amount: 2500, status: "Failed" },
  { id: 2, customer: "Priya Das", amount: 1800, status: "Failed" },
  { id: 3, customer: "Aman Verma", amount: 3200, status: "Successful" }
];

const products = [
  { id: 1, name: "Laptop", sales: 45, revenue: 2250000 },
  { id: 2, name: "Smartphone", sales: 80, revenue: 1600000 },
  { id: 3, name: "Headphones", sales: 60, revenue: 180000 }
];

// --------------------------------------------------
// DATABASE HELPERS
// --------------------------------------------------

const saveHistory = db.prepare(`
  INSERT INTO action_history
  (intent, command, time, status, details)
  VALUES (?, ?, ?, ?, ?)
`);

function recordHistory(command, result) {
  const time = new Date().toLocaleString("en-IN");

  // Save the COMPLETE result, not just selected fields.
  const saved = saveHistory.run(
    result.intent,
    command,
    time,
    result.status,
    JSON.stringify(result)
  );

  return {
    id: Number(saved.lastInsertRowid),
    intent: result.intent,
    command,
    time,
    status: result.status
  };
}

function parseDetails(value) {
  try {
    return JSON.parse(value || "{}");
  } catch (error) {
    return {};
  }
}

// --------------------------------------------------
// BASIC API ROUTES
// --------------------------------------------------

app.get("/", (req, res) => {
  res.json({
    message: "Welcome to WebIntentOS",
    version: "2.1",
    description: "Intent-Based Workflow Execution Engine"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "success",
    message: "Backend and SQLite database are running"
  });
});

app.get("/api/products", (req, res) => {
  res.json(products);
});

app.get("/api/payments", (req, res) => {
  res.json(payments);
});

// --------------------------------------------------
// ACTION HISTORY
// --------------------------------------------------

app.get("/api/history", (req, res) => {
  const history = db.prepare(`
    SELECT id, intent, command, time, status
    FROM action_history
    ORDER BY id DESC
  `).all();

  res.json(history);
});

// Retrieve one complete audit record.
app.get("/api/history/:id", (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      message: "Invalid history record ID."
    });
  }

  const item = db.prepare(`
    SELECT * FROM action_history WHERE id = ?
  `).get(id);

  if (!item) {
    return res.status(404).json({
      message: "History record not found."
    });
  }

  res.json({
    ...item,
    details: parseDetails(item.details)
  });
});

 // --------------------------------------------------
 // CLEAR ACTION HISTORY
 // --------------------------------------------------

app.delete("/api/history", (req, res) => {
  const { confirmation } = req.body || {};

  if (confirmation !== "CLEAR_HISTORY") {
    return res.status(400).json({
      success: false,
      message: "Confirmation required to clear history."
    });
  }

  try {
    const clearHistory = db.transaction(() => {
      const deleted = db.prepare(
        "DELETE FROM action_history"
      ).run();

      db.prepare(`
        DELETE FROM sqlite_sequence
        WHERE name = 'action_history'
      `).run();

      return deleted.changes;
    });

    const deletedCount = clearHistory();

    return res.json({
      success: true,
      message: "Action history cleared successfully.",
      deletedCount
    });

  } catch (error) {
    console.error("History reset error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not clear action history."
    });
  }
});

// --------------------------------------------------
// COMPLETED WORKFLOW HISTORY
// --------------------------------------------------

// Get all completed workflows with their saved results.
app.get("/api/workflows", (req, res) => {
  const workflows = db.prepare(`
    SELECT id, intent, command, time, status, details
    FROM action_history
    WHERE status = 'completed'
    ORDER BY id DESC
  `).all();

  const result = workflows.map(item => ({
    id: item.id,
    intent: item.intent,
    command: item.command,
    time: item.time,
    status: item.status,
    result: parseDetails(item.details)
  }));

  res.json(result);
});

// Get one completed workflow with its full execution result.
app.get("/api/workflows/:id", (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      message: "Invalid workflow ID."
    });
  }

  const item = db.prepare(`
    SELECT id, intent, command, time, status, details
    FROM action_history
    WHERE id = ? AND status = 'completed'
  `).get(id);

  if (!item) {
    return res.status(404).json({
      message: "Completed workflow not found."
    });
  }

  res.json({
    id: item.id,
    intent: item.intent,
    command: item.command,
    time: item.time,
    status: item.status,
    result: parseDetails(item.details)
  });
});

// --------------------------------------------------
// INTENT DETECTION
// --------------------------------------------------

function detectTasks(command) {
  const text = command.toLowerCase();

  return {
    failedPayments:
      /\b(failed|failure|unsuccessful)\b/.test(text) &&
      /\b(payment|payments|transaction|transactions)\b/.test(text),

    successfulPayments:
      /\b(successful|succeeded|success)\b/.test(text) &&
      /\b(payment|payments|transaction|transactions)\b/.test(text),

    allPayments:
      /\b(all|every|total)\b/.test(text) &&
      /\b(payment|payments|transaction|transactions)\b/.test(text),

    productAnalysis:
      /\b(product|products|sales|revenue|top products)\b/.test(text),

    report:
      /\b(report|business summary|business overview)\b/.test(text)
  };
}

// --------------------------------------------------
// WORKFLOW EXECUTION ENGINE
// --------------------------------------------------

function executeWorkflow(command) {
  const text = command.toLowerCase().trim();
  const beforeState = JSON.stringify({ payments, products });

  // Block unauthorized modifications.
  const restrictedWords = [
    "delete",
    "remove",
    "erase",
    "update",
    "modify",
    "change",
    "transfer",
    "refund"
  ];

  const restricted = restrictedWords.some(word =>
    new RegExp(`\\b${word}\\b`).test(text)
  );

  if (restricted) {
    const unchanged =
      beforeState === JSON.stringify({ payments, products });

    return {
      intent: "Permission Denied",
      status: "permission_denied",
      message:
        "This operation requires authorization. The requested modification was blocked.",
      workflow: [
        "Understand the requested operation",
        "Identify that the operation modifies business records",
        "Apply the permission policy",
        "Block the unauthorized operation",
        "Verify that business data remains unchanged"
      ],
      verified: unchanged,
      verificationMessage: unchanged
        ? "Verified: Business records remain unchanged."
        : "Warning: Business data changed unexpectedly.",
      data: [],
      executionDetails: {
        tasksDetected: ["restricted_operation"],
        executedSteps: 5,
        resultCount: 0,
        recovery: "Request access from an authorized administrator."
      }
    };
  }

  const tasks = detectTasks(text);
  const selectedTasks = Object.keys(tasks).filter(key => tasks[key]);

  // Ask for clarification when payment status is ambiguous.
  if (
    tasks.allPayments &&
    !tasks.failedPayments &&
    !tasks.successfulPayments
  ) {
    return {
      intent: "Payment Clarification",
      status: "needs_clarification",
      message: "Which payment records would you like to see?",
      clarification: [
        "Failed payments",
        "Successful payments",
        "All payment records"
      ],
      workflow: [
        "Understand the payment search request",
        "Detect that the payment status is not specified",
        "Pause execution and request clarification"
      ],
      verified: false,
      verificationMessage:
        "Execution paused until the user clarifies the request.",
      data: [],
      executionDetails: {
        tasksDetected: selectedTasks,
        executedSteps: 3,
        resultCount: 0,
        recovery: "Specify failed or successful payment records."
      }
    };
  }

  // Unknown intent recovery.
  if (selectedTasks.length === 0) {
    return {
      intent: "Intent Not Recognised",
      status: "needs_clarification",
      message:
        "I could not identify a supported business task. Try asking about failed payments, successful payments, product sales, revenue, or a business report.",
      clarification: [
        "Find failed payments",
        "Compare top 3 products by revenue",
        "Generate a business report"
      ],
      workflow: [
        "Read the user's command",
        "Check available business capabilities",
        "Request a clearer instruction"
      ],
      verified: false,
      verificationMessage: "No operation was executed.",
      data: [],
      executionDetails: {
        tasksDetected: [],
        executedSteps: 3,
        resultCount: 0,
        recovery: "Try one of the suggested commands."
      }
    };
  }

  const workflow = [
    "Understand the user's business goal",
    "Identify the required operations",
    "Validate access permissions"
  ];

  const output = [];
  const summaries = [];
  const executedTasks = [];

  // TASK 1: FAILED PAYMENTS
  if (tasks.failedPayments) {
    workflow.push("Retrieve payment records");
    workflow.push("Filter failed payment transactions");

    const failed = payments.filter(
      payment => payment.status === "Failed"
    );

    output.push(
      ...failed.map(item => ({
        ...item,
        category: "Failed Payment"
      }))
    );

    summaries.push(`Found ${failed.length} failed payments`);
    executedTasks.push("failed_payments");
  }

  // TASK 2: SUCCESSFUL PAYMENTS
  if (tasks.successfulPayments) {
    workflow.push("Filter successful payment transactions");

    const successful = payments.filter(
      payment => payment.status === "Successful"
    );

    output.push(
      ...successful.map(item => ({
        ...item,
        category: "Successful Payment"
      }))
    );

    summaries.push(`Found ${successful.length} successful payments`);
    executedTasks.push("successful_payments");
  }

  // TASK 3: PRODUCT ANALYSIS
  if (tasks.productAnalysis) {
    workflow.push("Retrieve product sales and revenue data");

    const rankedProducts = [...products].sort(
      (a, b) => b.revenue - a.revenue
    );

    const topMatch = text.match(/\btop\s+(\d+)\b/);

    const requestedCount = topMatch
      ? Number(topMatch[1])
      : rankedProducts.length;

    const safeCount = Math.max(
      1,
      Math.min(requestedCount, rankedProducts.length)
    );

    const selectedProducts = rankedProducts
      .slice(0, safeCount)
      .map((product, index) => ({
        ...product,
        rank: index + 1
      }));

    workflow.push("Calculate revenue rankings");
    workflow.push("Compare products using actual revenue values");

    output.push(
      ...selectedProducts.map(item => ({
        ...item,
        category: "Product Analysis"
      }))
    );

    summaries.push(
      `Ranked ${selectedProducts.length} products by revenue`
    );

    executedTasks.push("product_analysis");
  }

  // TASK 4: BUSINESS REPORT
  if (tasks.report) {
    workflow.push("Collect business metrics");

    const totalRevenue = products.reduce(
      (sum, product) => sum + product.revenue,
      0
    );

    const failed = payments.filter(
      payment => payment.status === "Failed"
    );

    const successful = payments.filter(
      payment => payment.status === "Successful"
    );

    const report = [
      { metric: "Total Products", value: products.length },
      {
        metric: "Total Product Sales",
        value: products.reduce((sum, p) => sum + p.sales, 0)
      },
      { metric: "Total Product Revenue", value: totalRevenue },
      { metric: "Total Payments", value: payments.length },
      { metric: "Failed Payments", value: failed.length },
      { metric: "Successful Payments", value: successful.length },
      {
        metric: "Failed Payment Amount",
        value: failed.reduce((sum, p) => sum + p.amount, 0)
      },
      {
        metric: "Successful Payment Amount",
        value: successful.reduce((sum, p) => sum + p.amount, 0)
      }
    ];

    workflow.push("Calculate business performance metrics");
    workflow.push("Generate the business report");

    output.push(
      ...report.map(item => ({
        ...item,
        category: "Business Report"
      }))
    );

    summaries.push("Generated business performance report");
    executedTasks.push("business_report");
  }

  // VERIFY THE RESULT
  workflow.push("Verify the results against the business data");
  workflow.push("Record the completed workflow in the audit history");

  const afterState = JSON.stringify({ payments, products });
  const stateUnchanged = beforeState === afterState;

  const verificationPassed =
    stateUnchanged && output.length > 0;

  return {
    intent: executedTasks.length > 1
      ? "Multi-Step Business Workflow"
      : executedTasks[0] === "failed_payments"
        ? "Find Failed Payments"
        : executedTasks[0] === "successful_payments"
          ? "Find Successful Payments"
          : executedTasks[0] === "product_analysis"
            ? "Analyse Product Sales"
            : "Generate Business Report",

    status: verificationPassed ? "completed" : "failed",

    message: verificationPassed
      ? summaries.join(". ") + "."
      : "The workflow could not be verified.",

    workflow,

    verified: verificationPassed,

    verificationMessage: verificationPassed
      ? `Verified: ${output.length} result records were generated, and the source business data remained unchanged.`
      : "Verification failed. Please review the workflow result.",

    data: output,

    executionDetails: {
      tasksDetected: executedTasks,
      executedSteps: workflow.length,
      resultCount: output.length,
      recovery: verificationPassed
        ? "No recovery required."
        : "Retry the command or narrow the requested operation."
    }
  };
}

// --------------------------------------------------
// MAIN INTENT API
// --------------------------------------------------

app.post("/api/intent", (req, res) => {
  const { command } = req.body || {};

  if (typeof command !== "string" || !command.trim()) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid command."
    });
  }

  try {
    const result = executeWorkflow(command.trim());

    // Save the complete result in SQLite.
    const historyItem = recordHistory(command.trim(), result);

    return res.json({
      success: true,
      result,
      history: historyItem
    });
  } catch (error) {
    console.error("Workflow execution error:", error);

    return res.status(500).json({
      success: false,
      message: "An error occurred while executing the workflow.",
      recovery: "Please retry the command."
    });
  }
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, () => {
  console.log(`WebIntentOS backend running on port ${PORT}`);
  console.log("SQLite database connected successfully.");
  console.log("Workflow execution engine ready.");
  console.log("Persistent workflow history enabled.");
});
