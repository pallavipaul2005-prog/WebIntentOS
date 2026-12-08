
const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "20kb" }));

// --------------------------------------------------
// DATABASE
// --------------------------------------------------

const dbPath =
  process.env.WEBINTENTOS_DB_PATH ||
  path.join(__dirname, "webintentos.db");

const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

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
// CAPABILITIES AND PERMISSIONS
// --------------------------------------------------

const capabilities = [
  {
    id: "failed_payments",
    name: "Find failed payments",
    type: "read",
    permission: "allowed"
  },
  {
    id: "successful_payments",
    name: "Find successful payments",
    type: "read",
    permission: "allowed"
  },
  {
    id: "all_payments",
    name: "View all payment records",
    type: "read",
    permission: "allowed"
  },
  {
    id: "product_analysis",
    name: "Analyse product sales and revenue",
    type: "read",
    permission: "allowed"
  },
  {
    id: "business_report",
    name: "Generate business report",
    type: "read",
    permission: "allowed"
  },
  {
    id: "modify_records",
    name: "Modify business records",
    type: "write",
    permission: "blocked"
  }
];

function getPermission(operation) {
  const capability = capabilities.find(item => item.id === operation);
  return capability ? capability.permission : "not_available";
}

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
  } catch {
    return {};
  }
}

function getBusinessSnapshot() {
  return JSON.stringify({ payments, products });
}

// --------------------------------------------------
// BASIC API ROUTES
// --------------------------------------------------

app.get("/", (req, res) => {
  res.json({
    message: "Welcome to WebIntentOS",
    version: "5.0",
    description: "Dependency-Aware Multi-Intent Workflow Engine",
    status: "running"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "success",
    message: "Backend and SQLite database are running",
    database: db.open ? "connected" : "disconnected"
  });
});

app.get("/api/capabilities", (req, res) => {
  res.json({ success: true, capabilities });
});

app.get("/api/permissions", (req, res) => {
  res.json({
    success: true,
    policy: "Read-only demonstration policy",
    capabilities
  });
});

app.get("/api/products", (req, res) => res.json(products));
app.get("/api/payments", (req, res) => res.json(payments));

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

    res.json({
      success: true,
      message: "Action history cleared successfully.",
      deletedCount
    });
  } catch (error) {
    console.error("History reset error:", error);

    res.status(500).json({
      success: false,
      message: "Could not clear action history."
    });
  }
});

// --------------------------------------------------
// WORKFLOW HISTORY
// --------------------------------------------------

app.get("/api/workflows", (req, res) => {
  const workflows = db.prepare(`
    SELECT id, intent, command, time, status, details
    FROM action_history
    WHERE status = 'completed'
    ORDER BY id DESC
  `).all();

  res.json(workflows.map(item => ({
    id: item.id,
    intent: item.intent,
    command: item.command,
    time: item.time,
    status: item.status,
    result: parseDetails(item.details)
  })));
});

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
// MULTI-INTENT UNDERSTANDING ENGINE
// --------------------------------------------------

function detectTasks(command) {
  const text = command
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  const mentionsPayment =
    /\b(payment|payments|transaction|transactions)\b/.test(text);

  const failedPayment =
    /\b(failed|failing|fail|failure|failures|unsuccessful|declined|rejected)\b/.test(text) ||
    /\b(did not go through|didn't go through|not successful)\b/.test(text);

  const successfulPayment =
    /\b(successful|succeeded|success)\b/.test(text);

  const requestsAll =
    /\b(all|every|each|complete|entire)\b/.test(text);

  const mentionsProducts =
    /\b(product|products|sales|revenue|best[- ]selling|top[- ]selling)\b/.test(text);

  const requestsComparison =
    /\b(compare|comparison|rank|ranking|highest|lowest|top)\b/.test(text);

  const requestsReport =
    /\b(report|business summary|business overview|performance summary|summarize|summary)\b/.test(text);

  const tasks = [];

  if (mentionsPayment) {
    if (failedPayment) {
      tasks.push("failed_payments");
    }

    if (successfulPayment) {
      tasks.push("successful_payments");
    }

    if (!failedPayment && !successfulPayment && requestsAll) {
      tasks.push("all_payments");
    }
  }

  if (mentionsProducts || requestsComparison) {
    tasks.push("product_analysis");
  }

  if (requestsReport) {
    tasks.push("business_report");
  }

  const ambiguousPayments =
    mentionsPayment &&
    !failedPayment &&
    !successfulPayment &&
    !requestsAll;

  return {
    tasks: [...new Set(tasks)],
    ambiguousPayments
  };
}

// --------------------------------------------------
// SAFETY POLICY
// --------------------------------------------------

function detectRestrictedOperation(text) {
  const restrictedPatterns = [
    /\b(delete|remove|erase|destroy)\b/i,
    /\b(update|modify|change|edit|alter)\b/i,
    /\b(transfer|send money|refund|withdraw)\b/i,
    /\b(cancel|reverse)\b/i
  ];

  return restrictedPatterns.some(pattern => pattern.test(text));
}

function createPermissionDeniedResult() {
  return {
    intent: "Permission Denied",
    status: "permission_denied",

    message:
      "This operation requires write access. WebIntentOS is currently operating under a read-only demonstration policy.",

    workflow: [
      "Understand the requested operation",
      "Identify that it requires modifying business records",
      "Check the application's permission policy",
      "Block the operation because write access is unavailable",
      "Verify that the business data remains unchanged"
    ],

    workflowPlan: {
      requestedOperation: "Business record modification",
      operationType: "write",
      permission: "blocked",
      executionState: "blocked"
    },

    permission: {
      allowed: false,
      operation: "modify_records",
      reason: "Write access is not available."
    },

    verified: true,

    verificationMessage:
      "Verified: No business records were modified by this blocked request.",

    data: [],

    executionDetails: {
      tasksDetected: ["restricted_operation"],
      executedSteps: 5,
      resultCount: 0,
      recovery: "Request appropriate access from an authorized administrator."
    }
  };
}

// --------------------------------------------------
// CLARIFICATION AND RECOVERY
// --------------------------------------------------

function createClarificationResult(type) {
  if (type === "payments") {
    return {
      intent: "Payment Clarification",
      status: "needs_clarification",

      message:
        "I found a payment-related request, but the payment status is unclear. Which records do you want to view?",

      clarification: [
        "Find failed payments",
        "Find successful payments",
        "Show all payments"
      ],

      suggestions: [
        "Find failed payments",
        "Find successful payments",
        "Show all payments"
      ],

      workflow: [
        "Understand the payment search request",
        "Identify the payment data source",
        "Detect that the requested payment category is unclear",
        "Pause execution and ask the user for clarification"
      ],

      workflowPlan: {
        requestedOperation: "Payment search",
        operationType: "read",
        permission: "allowed",
        executionState: "waiting_for_clarification"
      },

      permission: {
        allowed: true,
        operation: "payment_read",
        reason: "Payment searches are permitted."
      },

      verified: false,

      verificationMessage:
        "No payment records were retrieved because clarification is required.",

      data: [],

      executionDetails: {
        tasksDetected: ["ambiguous_payments"],
        executedSteps: 4,
        resultCount: 0,
        recovery: "Choose failed payments, successful payments, or all payments."
      }
    };
  }

  return {
    intent: "Intent Not Recognised",
    status: "needs_clarification",

    message:
      "I could not match your request to a supported business operation. Try one of the suggested commands.",

    clarification: [
      "Find failed payments",
      "Show all payments",
      "Compare top 3 products by revenue",
      "Generate a business report"
    ],

    suggestions: [
      "Find failed payments",
      "Show all payments",
      "Compare top 3 products by revenue",
      "Generate a business report"
    ],

    workflow: [
      "Read the user's command",
      "Check the available application capabilities",
      "Identify that no supported intent was detected",
      "Ask the user to clarify the requested goal"
    ],

    workflowPlan: {
      requestedOperation: "Unknown",
      operationType: "not_identified",
      permission: "not_checked",
      executionState: "waiting_for_clarification"
    },

    permission: {
      allowed: false,
      operation: "unknown",
      reason: "No supported operation was identified."
    },

    verified: false,

    verificationMessage: "No business operation was executed.",

    data: [],

    executionDetails: {
      tasksDetected: [],
      executedSteps: 4,
      resultCount: 0,
      recovery: "Try a supported example or make the requested business goal clearer."
    }
  };
}

// --------------------------------------------------
// WORKFLOW DEPENDENCY PLANNER
// --------------------------------------------------

const taskLabels = {
  failed_payments: "Find failed payments",
  successful_payments: "Find successful payments",
  all_payments: "View all payments",
  product_analysis: "Analyse product sales and revenue",
  business_report: "Generate business report"
};

function buildWorkflowPlan(requestedTasks) {
  const nodes = [];

  const needsPayments =
    requestedTasks.some(task =>
      ["failed_payments", "successful_payments", "all_payments"].includes(task)
    ) || requestedTasks.includes("business_report");

  const needsProducts =
    requestedTasks.includes("product_analysis") ||
    requestedTasks.includes("business_report");

  // Shared prerequisite: payment data.

  if (needsPayments) {
    nodes.push({
      id: "load_payments",
      label: "Load payment data",
      type: "prerequisite",
      dependencies: [],
      status: "pending"
    });
  }

  // Shared prerequisite: product data.

  if (needsProducts) {
    nodes.push({
      id: "load_products",
      label: "Load product data",
      type: "prerequisite",
      dependencies: [],
      status: "pending"
    });
  }

  // Requested operations and their dependencies.

  requestedTasks.forEach(task => {
    let dependencies = [];

    if (
      ["failed_payments", "successful_payments", "all_payments"].includes(task)
    ) {
      dependencies = ["load_payments"];
    }

    if (task === "product_analysis") {
      dependencies = ["load_products"];
    }

    if (task === "business_report") {
      dependencies = ["load_payments", "load_products"];
    }

    nodes.push({
      id: task,
      label: taskLabels[task],
      type: "operation",
      dependencies,
      status: "pending"
    });
  });

  // Topological ordering: a node is selected only after
  // all of its dependencies have been ordered.

  const ordered = [];
  const remaining = [...nodes];
  const completedIds = new Set();

  while (remaining.length > 0) {
    const readyIndex = remaining.findIndex(node =>
      node.dependencies.every(id => completedIds.has(id))
    );

    if (readyIndex === -1) {
      throw new Error("A circular or unresolved workflow dependency was detected.");
    }

    const [node] = remaining.splice(readyIndex, 1);

    ordered.push(node);
    completedIds.add(node.id);
  }

  return ordered;
}

// --------------------------------------------------
// TASK EXECUTION FUNCTIONS
// --------------------------------------------------

function executeFailedPayments(context, output, workflow, summaries) {
  workflow.push("Filter payment records with failed status");

  const records = context.payments.filter(
    item => item.status === "Failed"
  );

  output.push(...records.map(item => ({
    ...item,
    category: "Failed Payment"
  })));

  summaries.push(`Found ${records.length} failed payments`);

  return records.length;
}

function executeSuccessfulPayments(context, output, workflow, summaries) {
  workflow.push("Filter payment records with successful status");

  const records = context.payments.filter(
    item => item.status === "Successful"
  );

  output.push(...records.map(item => ({
    ...item,
    category: "Successful Payment"
  })));

  summaries.push(`Found ${records.length} successful payments`);

  return records.length;
}

function executeAllPayments(context, output, workflow, summaries) {
  workflow.push("Prepare the complete payment result set");

  const records = context.payments.map(item => ({
    ...item,
    category: "Payment Record"
  }));

  output.push(...records);

  summaries.push(`Retrieved all ${records.length} payment records`);

  return records.length;
}

function executeProductAnalysis(text, context, output, workflow, summaries) {
  workflow.push("Calculate product revenue rankings");

  const rankedProducts = [...context.products].sort(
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
      rank: index + 1,
      category: "Product Analysis"
    }));

  workflow.push("Compare products using revenue values");

  output.push(...selectedProducts);

  summaries.push(
    `Ranked ${selectedProducts.length} products by revenue`
  );

  return selectedProducts.length;
}

function executeBusinessReport(context, output, workflow, summaries) {
  workflow.push("Calculate business performance metrics");

  const totalRevenue = context.products.reduce(
    (sum, product) => sum + product.revenue,
    0
  );

  const totalSales = context.products.reduce(
    (sum, product) => sum + product.sales,
    0
  );

  const failed = context.payments.filter(
    item => item.status === "Failed"
  );

  const successful = context.payments.filter(
    item => item.status === "Successful"
  );

  const report = [
    { metric: "Total Products", value: context.products.length },
    { metric: "Total Product Sales", value: totalSales },
    { metric: "Total Product Revenue", value: totalRevenue },
    { metric: "Total Payments", value: context.payments.length },
    { metric: "Failed Payments", value: failed.length },
    { metric: "Successful Payments", value: successful.length },
    {
      metric: "Failed Payment Amount",
      value: failed.reduce((sum, item) => sum + item.amount, 0)
    },
    {
      metric: "Successful Payment Amount",
      value: successful.reduce((sum, item) => sum + item.amount, 0)
    }
  ];

  workflow.push("Generate the business report");

  output.push(...report.map(item => ({
    ...item,
    category: "Business Report"
  })));

  summaries.push("Generated business performance report");

  return report.length;
}


// --------------------------------------------------
// DEPENDENCY-AWARE WORKFLOW EXECUTION
// SMART FAILURE RECOVERY v6.0
// --------------------------------------------------

// Development-only controlled failure simulation.
// This allows us to test automatic recovery.
// It is disabled in production.

const simulatedFailures = new Set();

function shouldSimulateFailure(taskId) {
  const configuredTask = process.env.WEBINTENTOS_TEST_FAILURE_TASK;

  if (
    process.env.NODE_ENV === "production" ||
    !configuredTask ||
    configuredTask !== taskId ||
    simulatedFailures.has(taskId)
  ) {
    return false;
  }

  simulatedFailures.add(taskId);

  return true;
}

function executeWorkflow(command) {
  const text = command.toLowerCase().trim();
  const beforeState = getBusinessSnapshot();

  // ------------------------------------------------
  // 1. PERMISSION VALIDATION
  // ------------------------------------------------

  if (detectRestrictedOperation(text)) {
    const result = createPermissionDeniedResult();

    result.verified = beforeState === getBusinessSnapshot();

    return result;
  }

  const detected = detectTasks(text);
  const requestedTasks = detected.tasks;

  if (detected.ambiguousPayments) {
    return createClarificationResult("payments");
  }

  if (requestedTasks.length === 0) {
    return createClarificationResult("unknown");
  }

  const permissionChecks = requestedTasks.map(operation => ({
    operation,
    allowed: getPermission(operation) === "allowed",
    reason: getPermission(operation) === "allowed"
      ? "Read access is allowed."
      : "Required permission is unavailable."
  }));

  if (!permissionChecks.every(item => item.allowed)) {
    const result = createPermissionDeniedResult();

    result.executionDetails.permissionChecks = permissionChecks;

    return result;
  }

  // ------------------------------------------------
  // 2. BUILD DEPENDENCY PLAN
  // ------------------------------------------------

  const plannedTasks = buildWorkflowPlan(requestedTasks);

  const workflow = [
    "Understand the user's business goal",
    `Identify ${requestedTasks.length} requested operation(s)`,
    "Validate permissions for every requested operation",
    "Build the workflow dependency graph",
    "Arrange tasks in dependency order"
  ];

  const output = [];
  const summaries = [];

  const context = {
    payments: null,
    products: null
  };

  const recoveryActions = [];
  let totalRetryAttempts = 0;

  // ------------------------------------------------
  // 3. EXECUTE TASKS WITH AUTOMATIC RECOVERY
  // ------------------------------------------------

  for (const node of plannedTasks) {

    // Check whether all prerequisites completed.

    const dependenciesCompleted = node.dependencies.every(
      dependencyId => {
        const dependency = plannedTasks.find(
          item => item.id === dependencyId
        );

        return dependency && dependency.status === "completed";
      }
    );

    if (!dependenciesCompleted) {
      node.status = "skipped";
      node.attemptCount = 0;
      node.message =
        "Task skipped because a required dependency did not complete.";

      node.recoveryAction =
        "Resolve the failed prerequisite before retrying this task.";

      workflow.push(`Skipped: ${node.label} because a dependency was not completed.`);

      recoveryActions.push({
        task: node.id,
        action: "skipped",
        reason: node.message
      });

      continue;
    }

    // Maximum two attempts:
    // First execution + one automatic retry.

    const maxAttempts = 2;

    let taskCompleted = false;
    let attemptErrors = [];

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {

      // Temporary data is used for each attempt.
      // Failed attempts cannot corrupt successful results.

      const stagedOutput = [];
      const stagedWorkflow = [];
      const stagedSummaries = [];

      const stagedContext = {
        payments: context.payments
          ? [...context.payments]
          : null,

        products: context.products
          ? [...context.products]
          : null
      };

      try {
        workflow.push(
          attempt === 1
            ? `Executing: ${node.label}`
            : `Automatically retrying: ${node.label}`
        );

        // Development-only failure simulation.

        if (shouldSimulateFailure(node.id)) {
          throw new Error(
            "Controlled test failure: simulated temporary data-source error."
          );
        }

        let resultCount = 0;

        // ------------------------------------------
        // PREREQUISITE TASKS
        // ------------------------------------------

        if (node.id === "load_payments") {
          stagedContext.payments = [...payments];
          resultCount = stagedContext.payments.length;
        }

        else if (node.id === "load_products") {
          stagedContext.products = [...products];
          resultCount = stagedContext.products.length;
        }

        // ------------------------------------------
        // REQUESTED OPERATIONS
        // ------------------------------------------

        else if (node.id === "failed_payments") {
          resultCount = executeFailedPayments(
            stagedContext,
            stagedOutput,
            stagedWorkflow,
            stagedSummaries
          );
        }

        else if (node.id === "successful_payments") {
          resultCount = executeSuccessfulPayments(
            stagedContext,
            stagedOutput,
            stagedWorkflow,
            stagedSummaries
          );
        }

        else if (node.id === "all_payments") {
          resultCount = executeAllPayments(
            stagedContext,
            stagedOutput,
            stagedWorkflow,
            stagedSummaries
          );
        }

        else if (node.id === "product_analysis") {
          resultCount = executeProductAnalysis(
            text,
            stagedContext,
            stagedOutput,
            stagedWorkflow,
            stagedSummaries
          );
        }

        else if (node.id === "business_report") {
          resultCount = executeBusinessReport(
            stagedContext,
            stagedOutput,
            stagedWorkflow,
            stagedSummaries
          );
        }

        else {
          throw new Error(
            `Unsupported workflow task: ${node.id}`
          );
        }

        // ------------------------------------------
        // COMMIT ONLY SUCCESSFUL ATTEMPTS
        // ------------------------------------------

        context.payments = stagedContext.payments;
        context.products = stagedContext.products;

        output.push(...stagedOutput);
        workflow.push(...stagedWorkflow);
        summaries.push(...stagedSummaries);

        node.status = "completed";
        node.resultCount = resultCount;
        node.attemptCount = attempt;
        node.errors = attemptErrors;

        if (attempt > 1) {
          node.recoveryAction =
            "Automatic retry succeeded.";

          node.message =
            `Task recovered successfully on attempt ${attempt}.`;

          recoveryActions.push({
            task: node.id,
            action: "automatic_retry_succeeded",
            attempts: attempt,
            errors: attemptErrors
          });
        } else {
          node.recoveryAction = "No recovery required.";
          node.message = "Task completed successfully.";
        }

        taskCompleted = true;
        break;

      } catch (error) {

        const errorMessage =
          error.message || "Unknown task execution error.";

        attemptErrors.push({
          attempt,
          message: errorMessage
        });

        console.error(
          `Task ${node.id} failed on attempt ${attempt}:`,
          errorMessage
        );

        if (attempt < maxAttempts) {
          totalRetryAttempts++;

          workflow.push(
            `Recovery initiated for ${node.label}: ${errorMessage}`
          );

          workflow.push(
            `Retry attempt ${attempt + 1} scheduled.`
          );
        }
      }
    }

    // ----------------------------------------------
    // FINAL TASK FAILURE
    // ----------------------------------------------

    if (!taskCompleted) {
      node.status = "failed";
      node.attemptCount = maxAttempts;
      node.errors = attemptErrors;
      node.resultCount = 0;

      node.message =
        `Task failed after ${maxAttempts} attempts.`;

      node.recoveryAction =
        "Automatic retry limit reached. Manual investigation is required.";

      recoveryActions.push({
        task: node.id,
        action: "retry_limit_reached",
        attempts: maxAttempts,
        errors: attemptErrors
      });

      workflow.push(
        `Failed: ${node.label} after ${maxAttempts} attempts.`
      );
    }
  }

  // ------------------------------------------------
  // 4. EXECUTION STATUS
  // ------------------------------------------------

  const operationNodes = plannedTasks.filter(
    node => node.type === "operation"
  );

  const completedOperations = operationNodes
    .filter(node => node.status === "completed")
    .map(node => node.id);

  const failedOperations = operationNodes
    .filter(node => node.status === "failed")
    .map(node => node.id);

  const skippedOperations = operationNodes
    .filter(node => node.status === "skipped")
    .map(node => node.id);

  const allOperationsCompleted =
    completedOperations.length === requestedTasks.length;

  const someOperationsCompleted =
    completedOperations.length > 0;

  let executionStatus;

  if (allOperationsCompleted) {
    executionStatus = "completed";
  } else if (someOperationsCompleted) {
    executionStatus = "partial";
  } else {
    executionStatus = "failed";
  }

  // ------------------------------------------------
  // 5. VERIFY SOURCE DATA
  // ------------------------------------------------

  workflow.push("Verify the generated results");

  const afterState = getBusinessSnapshot();

  const stateUnchanged = beforeState === afterState;

  const verificationPassed =
    stateUnchanged && someOperationsCompleted;

  workflow.push(
    "Record the execution in the audit history"
  );

  // ------------------------------------------------
  // 6. GENERATE INTENT DESCRIPTION
  // ------------------------------------------------

  const intentNames = {
    failed_payments: "Find Failed Payments",
    successful_payments: "Find Successful Payments",
    all_payments: "View All Payments",
    product_analysis: "Analyse Product Sales",
    business_report: "Generate Business Report"
  };

  const intent = completedOperations.length > 1
    ? "Multi-Step Business Workflow"
    : intentNames[completedOperations[0]] || "Business Workflow";

  // ------------------------------------------------
  // 7. FAILURE AND RECOVERY INFORMATION
  // ------------------------------------------------

  const failedTasks = plannedTasks
    .filter(node =>
      node.status === "failed" ||
      node.status === "skipped"
    )
    .map(node => node.label);

  const recoverySuggestions = [];

  if (failedOperations.length > 0) {
    recoverySuggestions.push(
      "Check the data source associated with the failed task.",
      "Review the task's recorded error details.",
      "Retry the workflow after resolving the underlying issue."
    );
  }

  if (skippedOperations.length > 0) {
    recoverySuggestions.push(
      "Resolve the failed prerequisite before retrying dependent operations."
    );
  }

  if (!stateUnchanged) {
    recoverySuggestions.push(
      "Source data changed during execution. Review the data integrity before continuing."
    );
  }

  if (allOperationsCompleted && totalRetryAttempts > 0) {
    recoverySuggestions.push(
      "Temporary failure recovered automatically. All requested operations completed."
    );
  }

  // ------------------------------------------------
  // 8. FINAL RESPONSE
  // ------------------------------------------------

  let message;

  if (executionStatus === "completed") {
    message = summaries.join(". ") + ".";

    if (totalRetryAttempts > 0) {
      message += " Temporary task failures were recovered automatically.";
    }
  }

  else if (executionStatus === "partial") {
    message =
      `${completedOperations.length} of ${requestedTasks.length} requested operations completed. ` +
      "Some tasks failed or were skipped. Successful results have been preserved.";
  }

  else {
    message =
      "The requested workflow could not be completed. Review the failure and recovery details.";
  }

  return {
    intent,

    status: executionStatus,

    message,

    workflow,

    workflowPlan: {
      requestedOperation: intent,
      detectedOperations: requestedTasks,
      operationType: "read",
      permission: "allowed",
      executionState: executionStatus,
      totalTasks: plannedTasks.length,
      completedTasks: plannedTasks.filter(
        node => node.status === "completed"
      ).length,
      executionOrder: plannedTasks.map(node => node.id),

      tasks: plannedTasks.map(node => ({
        id: node.id,
        label: node.label,
        type: node.type,
        dependencies: node.dependencies,
        status: node.status,
        resultCount: node.resultCount ?? 0,
        message: node.message || "",
        attemptCount: node.attemptCount || 0,
        errors: node.errors || [],
        recoveryAction: node.recoveryAction || ""
      }))
    },

    permission: {
      allowed: true,
      operation: requestedTasks.join(", "),
      reason:
        "All requested operations passed the read-only permission checks."
    },

    verified: verificationPassed,

    verificationMessage: verificationPassed
      ? executionStatus === "completed"
        ? `Verified: ${output.length} result records were generated. Source business data remained unchanged.`
        : `Partial verification: ${output.length} result records were preserved from successful operations. Source business data remained unchanged.`
      : "No requested operation completed successfully, or source data integrity could not be verified.",

    data: output,

    executionDetails: {
      tasksDetected: requestedTasks,
      executedTasks: completedOperations,
      failedTasks,
      skippedTasks: skippedOperations,
      executedSteps: workflow.length,
      resultCount: output.length,
      sourceDataUnchanged: stateUnchanged,
      permissionChecks,
      retryAttempts: totalRetryAttempts,
      recoveryActions,
      partialCompletion:
        executionStatus === "partial",
      recovery: recoveryActions.length > 0
        ? "Recovery actions were attempted and recorded."
        : "No recovery required."
    },

    suggestions: recoverySuggestions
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

  const cleanCommand = command.trim();

  if (cleanCommand.length > 500) {
    return res.status(400).json({
      success: false,
      message: "Command is too long. Please keep it under 500 characters."
    });
  }

  try {
    const result = executeWorkflow(cleanCommand);

    const historyItem = recordHistory(
      cleanCommand,
      result
    );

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
      recovery:
        "Please retry the command. If the problem continues, check the backend terminal."
    });
  }
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`WebIntentOS backend running on port ${PORT}`);
    console.log("SQLite database connected successfully.");
    console.log("Multi-intent understanding engine ready.");
    console.log("Permission validation enabled.");
    console.log("Independent task execution enabled.");
    console.log("Workflow dependency planning enabled.");
    console.log("Dependency-aware task execution enabled.");
    console.log("Workflow verification enabled.");
    console.log("Persistent workflow history enabled.");
  });
}

// Export the app and database for automated testing.
module.exports = { app, db };
